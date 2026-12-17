import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../../domain/errors/DomainError';
import { normalizeInput } from '../../domain/labor/eraAndNormalize';
import { nextEmployeeNo, pinForEmployeeNo } from '../../domain/security/pin';
import {
  Clock,
  Hasher,
  IdGenerator,
  Mailer,
  RequestContext,
  UnitOfWork,
  UserEntity,
} from '../../domain/ports';
import { RepositoryHub } from '../../domain/ports/repositories';
import { Role } from '../../domain/value-objects/types';

export interface TokenIssuer {
  signAccess(payload: { sub: string; tenantId: string; role: Role; storeIds: string[] }): string;
  generateOpaque(): string;
}

export interface AuthTokensResult {
  accessToken: string;
  refreshToken: string;
  user: Omit<UserEntity, 'passwordHash' | 'pinHash'>;
}

function sanitizeUser(u: UserEntity): Omit<UserEntity, 'passwordHash' | 'pinHash'> {
  const { passwordHash: _p, pinHash: _pin, ...rest } = u;
  return rest;
}

export class AuthService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly tokens: TokenIssuer,
    private readonly mailer: Mailer,
  ) {}

  async registerTenant(input: {
    companyNameJa: string;
    companyNameKana: string;
    companyNameEn: string;
    storeNameJa: string;
    storeNameEn: string;
    prefecture: string;
    email: string;
    password: string;
    ownerSei?: string;
    ownerMei?: string;
    ownerName?: string;
    ownerNameRomaji?: string;
  }): Promise<AuthTokensResult> {
    const localPart = (input.email.split('@')[0] ?? '').replace(/[._-]+/g, ' ').trim();
    const derivedParts = localPart
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
    const rawOwner = normalizeInput(input.ownerName ?? '').trim();
    const ownerParts = rawOwner ? rawOwner.split(/\s+/).filter(Boolean) : [];
    const nameSei = normalizeInput(input.ownerSei ?? '') || ownerParts[0] || derivedParts[0] || 'Owner';
    const nameMei =
      normalizeInput(input.ownerMei ?? '') || ownerParts.slice(1).join(' ') || derivedParts.slice(1).join(' ');
    const romaji =
      normalizeInput(input.ownerNameRomaji ?? '') ||
      (ownerParts.length > 0 ? ownerParts.join(' ') : derivedParts.join(' ')) ||
      'Owner';
    const existing = await this.repos.findUserByEmailAnyTenant(input.email);
    if (existing) {
      throw new ConflictError('errors.emailExists', 'Email is already registered');
    }

    const nowIso = this.clock.nowIso();
    const tenantId = this.ids.uuid();
    const storeId = this.ids.uuid();
    const userId = this.ids.uuid();
    const passwordHash = await this.hasher.hashPassword(input.password);

    return this.uow.withTransaction(async () => {
      await this.repos.createTenant({
        id: tenantId,
        nameJa: normalizeInput(input.companyNameJa),
        nameKana: normalizeInput(input.companyNameKana),
        nameEn: normalizeInput(input.companyNameEn),
        plan: 'STANDARD',
        timezone: 'Asia/Tokyo',
        closingDay: 0,
        payDayRule: 'NEXT_MONTH_25',
        roundingMode: 'HALF_UP',
        weekStart: 0,
        legalHolidayWeekday: 0,
        isDemo: false,
        settings: {},
      });

      await this.repos.createStore({
        id: storeId,
        tenantId,
        nameJa: normalizeInput(input.storeNameJa),
        nameEn: normalizeInput(input.storeNameEn),
        code: `${tenantId.slice(0, 4)}-01`,
        postalCode: '150-0002',
        prefecture: input.prefecture,
        address: input.prefecture,
        lat: null,
        lng: null,
        geofenceMode: 'OFF',
        geofenceRadiusM: 150,
        businessHours: {},
        monthlyLaborBudgetYen: 1500000,
      });

      const defaultPositions = [
        { nameJa: 'レジ', nameEn: 'Cashier', color: '#165E83' },
        { nameJa: 'キッチン', nameEn: 'Kitchen', color: '#D9482B' },
        { nameJa: 'ホール', nameEn: 'Hall', color: '#5E8B3A' },
        { nameJa: '発注', nameEn: 'Ordering', color: '#E0A100' },
        { nameJa: '開店', nameEn: 'Opening', color: '#4BA3C7' },
        { nameJa: '閉店', nameEn: 'Closing', color: '#8B5CF6' },
      ];
      for (const p of defaultPositions) {
        await this.repos.createPosition({ id: this.ids.uuid(), tenantId, ...p });
      }

      const user = await this.repos.createUser({
        id: userId,
        tenantId,
        email: input.email.toLowerCase(),
        passwordHash,
        role: 'OWNER',
        locale: 'ja',
        nameSei,
        nameMei,
        kanaSei: nameSei,
        kanaMei: nameMei,
        romaji,
        birthDate: '1985-04-01',
        phone: '03-0000-0000',
        postalCode: '150-0002',
        address: input.prefecture,
        employeeNo: 'EMP-001',
        employmentType: 'FULL_TIME',
        hireDate: nowIso.slice(0, 10),
        status: 'ACTIVE',
        pinHash: await this.hasher.hashPassword(pinForEmployeeNo('EMP-001')),
        isStudentVisa: false,
        studentWeeklyLimitMin: null,
        contractedDaysPerWeek: 5,
        incomeWallTargetYen: null,
        failedLogins: 0,
        lockedUntil: null,
        storeIds: [storeId],
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId,
          actorId: userId,
          actorRole: 'OWNER',
          action: 'TENANT_REGISTER',
          entityType: 'tenant',
          entityId: tenantId,
          before: null,
          after: { nameEn: input.companyNameEn, storeId },
          reason: 'Owner self-registration',
          ip: null,
          userAgent: null,
          requestId: null,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );

      return this.issueTokens(user);
    });
  }

  async login(email: string, password: string, ip?: string, userAgent?: string): Promise<AuthTokensResult> {
    const user = await this.repos.findUserByEmailAnyTenant(email);
    if (!user || user.status === 'RETIRED') {
      throw new UnauthenticatedError('errors.invalidCredentials', 'Invalid email or password');
    }

    const nowMs = this.clock.now().getTime();
    if (user.lockedUntil && Date.parse(user.lockedUntil) > nowMs) {
      throw new UnauthenticatedError('errors.accountLocked', 'Account temporarily locked due to failed logins');
    }

    const ok = await this.hasher.verifyPassword(password, user.passwordHash);
    if (!ok) {
      const nextFails = user.failedLogins + 1;
      const lockedUntil = nextFails >= 5 ? new Date(nowMs + 15 * 60 * 1000).toISOString() : null;
      await this.repos.updateUser(user.tenantId, user.id, { failedLogins: nextFails, lockedUntil });
      if (lockedUntil) {
        await this.repos.createNotification({
          id: this.ids.uuid(),
          tenantId: user.tenantId,
          userId: user.id,
          type: 'SECURITY_LOCKOUT',
          params: { email: user.email },
          entityType: 'user',
          entityId: user.id,
          readAt: null,
          createdAt: this.clock.nowIso(),
        });
      }
      throw new UnauthenticatedError('errors.invalidCredentials', 'Invalid email or password');
    }

    const updated = await this.repos.updateUser(user.tenantId, user.id, {
      failedLogins: 0,
      lockedUntil: null,
    });
    return this.issueTokens(updated, ip, userAgent);
  }

  async demoLogin(role: Role): Promise<AuthTokensResult> {
    const demoTenant = await this.repos.findDemoTenant();
    if (!demoTenant) {
      throw new NotFoundError('errors.demoUnavailable', 'Demo tenant is not seeded');
    }
    const list = await this.repos.listUsers(demoTenant.id, { page: 1, pageSize: 10, role });
    const target = list.data[0];
    if (!target) {
      throw new NotFoundError('errors.demoUserNotFound', 'Demo user not found');
    }
    return this.issueTokens(target);
  }

  async googleLogin(email: string, name: string, ip?: string, userAgent?: string): Promise<AuthTokensResult> {
    const normalized = email.trim().toLowerCase();
    const existing = await this.repos.findUserByEmailAnyTenant(normalized);
    if (existing) {
      if (existing.status === 'RETIRED') {
        throw new ForbiddenError('errors.employeeInactive', 'This employee is inactive');
      }
      return this.issueTokens(existing, ip, userAgent);
    }
    const parts = name.trim().split(/\s+/);
    const nameSei = parts[0] || 'Google';
    const nameMei = parts.slice(1).join(' ') || 'User';
    return this.registerTenant({
      companyNameJa: `${nameSei}ワークスペース`,
      companyNameKana: 'グーグルワークスペース',
      companyNameEn: `${nameSei} Workspace`,
      storeNameJa: '本店',
      storeNameEn: 'Main Store',
      prefecture: 'Tokyo',
      email: normalized,
      password: this.ids.uuid() + 'Aa1!',
      ownerSei: nameSei,
      ownerMei: nameMei,
    });
  }

  async refresh(rawRefreshToken: string, ip?: string, userAgent?: string): Promise<AuthTokensResult> {
    const tokenHash = this.hasher.sha256(rawRefreshToken);
    const record = await this.repos.findRefreshTokenByHash(tokenHash);
    if (!record) {
      throw new UnauthenticatedError('errors.invalidRefresh', 'Invalid refresh token');
    }

    const nowIso = this.clock.nowIso();
    if (record.revokedAt) {
      // Reuse detection: revoke entire token family
      await this.repos.revokeRefreshTokenFamily(record.tenantId, record.familyId, nowIso);
      throw new UnauthenticatedError('errors.refreshReuseDetected', 'Refresh token reuse detected');
    }

    if (record.expiresAt <= nowIso) {
      throw new UnauthenticatedError('errors.refreshExpired', 'Refresh token expired');
    }

    const user = await this.repos.findUserById(record.tenantId, record.userId);
    if (!user || user.status === 'RETIRED') {
      throw new UnauthenticatedError();
    }

    const nextOpaque = this.tokens.generateOpaque();
    const nextId = this.ids.uuid();
    await this.repos.revokeRefreshTokenById(record.id, nowIso, nextId);
    await this.repos.saveRefreshToken({
      id: nextId,
      tenantId: user.tenantId,
      userId: user.id,
      familyId: record.familyId,
      tokenHash: this.hasher.sha256(nextOpaque),
      expiresAt: new Date(this.clock.now().getTime() + 7 * 86400000).toISOString(),
      revokedAt: null,
      replacedBy: null,
      ip: ip ?? null,
      userAgent: userAgent ?? null,
    });

    const accessToken = this.tokens.signAccess({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      storeIds: user.storeIds,
    });

    return { accessToken, refreshToken: nextOpaque, user: sanitizeUser(user) };
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.hasher.sha256(rawRefreshToken);
    const record = await this.repos.findRefreshTokenByHash(tokenHash);
    if (record && !record.revokedAt) {
      await this.repos.revokeRefreshTokenById(record.id, this.clock.nowIso());
    }
  }

  async getProfile(ctx: RequestContext): Promise<Omit<UserEntity, 'passwordHash' | 'pinHash'>> {
    const user = await this.repos.findUserById(ctx.tenantId, ctx.userId);
    if (!user) throw new NotFoundError();
    return sanitizeUser(user);
  }

  async updateProfile(
    ctx: RequestContext,
    patch: { locale?: 'en' | 'ja'; phone?: string; pin?: string },
  ): Promise<Omit<UserEntity, 'passwordHash' | 'pinHash'>> {
    const updateData: Partial<UserEntity> = {};
    if (patch.locale) updateData.locale = patch.locale;
    if (patch.phone) updateData.phone = normalizeInput(patch.phone);
    if (patch.pin) updateData.pinHash = await this.hasher.hashPassword(patch.pin);
    const updated = await this.repos.updateUser(ctx.tenantId, ctx.userId, updateData);
    return sanitizeUser(updated);
  }

  async createInvite(
    ctx: RequestContext,
    input: { email: string; role: Role; storeId: string; hourlyYen: number },
  ): Promise<{ inviteId: string; token: string; expiresAt: string }> {
    if (ctx.role === 'MANAGER' && input.role !== 'STAFF') {
      throw new ForbiddenError('errors.forbidden', 'Managers can only invite staff');
    }
    if (ctx.role === 'MANAGER' && !ctx.storeIds.includes(input.storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You can only invite staff to your own store');
    }
    const store = await this.repos.findStoreById(ctx.tenantId, input.storeId);
    if (!store) throw new NotFoundError();
    const existingUser = await this.repos.findUserByEmail(ctx.tenantId, input.email);
    if (existingUser) {
      throw new ConflictError('errors.emailExists', 'Email is already registered');
    }

    const rawToken = this.tokens.generateOpaque();
    const inviteId = this.ids.uuid();
    const expiresAt = new Date(this.clock.now().getTime() + 7 * 86400000).toISOString();

    await this.repos.createInvite({
      id: inviteId,
      tenantId: ctx.tenantId,
      email: input.email.toLowerCase(),
      role: input.role,
      storeId: input.storeId,
      payload: { hourlyYen: input.hourlyYen },
      tokenHash: this.hasher.sha256(rawToken),
      expiresAt,
      usedAt: null,
    });

    await this.mailer.send({
      to: input.email,
      subject: 'Kintai Flow (勤怠フロー) Invitation',
      text: `You have been invited to Kintai Flow. Token: ${rawToken}`,
    });

    return { inviteId, token: rawToken, expiresAt };
  }

  async acceptInvite(
    rawToken: string,
    input: { password: string; nameSei: string; nameMei: string; kanaSei: string; kanaMei: string; romaji: string; birthDate: string },
  ): Promise<AuthTokensResult> {
    const inv = await this.repos.findInviteByTokenHash(this.hasher.sha256(rawToken));
    const nowIso = this.clock.nowIso();
    if (!inv || inv.usedAt || inv.expiresAt <= nowIso) {
      throw new ValidationError('errors.invalidInvite', 'Invite token is invalid or expired');
    }

    const passwordHash = await this.hasher.hashPassword(input.password);
    const userId = this.ids.uuid();
    const existingUser = await this.repos.findUserByEmail(inv.tenantId, inv.email);
    if (existingUser) {
      throw new ConflictError('errors.emailExists', 'Email is already registered');
    }
    const empNo = nextEmployeeNo(await this.allTenantEmployeeNos(inv.tenantId));
    const pinHash = await this.hasher.hashPassword(pinForEmployeeNo(empNo));

    const user = await this.uow.withTransaction(async () => {
      await this.repos.markInviteUsed(inv.id, nowIso);
      const created = await this.repos.createUser({
        id: userId,
        tenantId: inv.tenantId,
        email: inv.email,
        passwordHash,
        role: inv.role,
        locale: 'ja',
        nameSei: normalizeInput(input.nameSei),
        nameMei: normalizeInput(input.nameMei),
        kanaSei: normalizeInput(input.kanaSei),
        kanaMei: normalizeInput(input.kanaMei),
        romaji: normalizeInput(input.romaji),
        birthDate: input.birthDate,
        phone: '090-0000-0000',
        postalCode: '150-0002',
        address: 'Tokyo',
        employeeNo: empNo,
        employmentType: 'ARUBAITO',
        hireDate: nowIso.slice(0, 10),
        status: 'ACTIVE',
        pinHash,
        isStudentVisa: false,
        studentWeeklyLimitMin: null,
        contractedDaysPerWeek: 3,
        incomeWallTargetYen: 1030000,
        failedLogins: 0,
        lockedUntil: null,
        storeIds: [inv.storeId],
      });
      const wage = Number(inv.payload.hourlyYen || 1280);
      await this.repos.addWage({
        id: this.ids.uuid(),
        tenantId: inv.tenantId,
        userId,
        hourlyYen: wage,
        effectiveFrom: nowIso.slice(0, 10),
        effectiveTo: null,
        kind: 'REGULAR',
        reason: 'Initial hire wage',
      });
      return created;
    });

    return this.issueTokens(user);
  }

  async issueSession(user: UserEntity, ip?: string, userAgent?: string): Promise<AuthTokensResult> {
    return this.issueTokens(user, ip, userAgent);
  }

  private async allTenantEmployeeNos(tenantId: string): Promise<string[]> {
    const out: string[] = [];
    for (let page = 1; ; page++) {
      const res = await this.repos.listUsers(tenantId, { page, pageSize: 100 });
      out.push(...res.data.map((u) => u.employeeNo));
      if (res.data.length === 0 || out.length >= res.meta.total) break;
    }
    return out;
  }

  private async issueTokens(user: UserEntity, ip?: string, userAgent?: string): Promise<AuthTokensResult> {
    const accessToken = this.tokens.signAccess({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      storeIds: user.storeIds,
    });
    const refreshToken = this.tokens.generateOpaque();
    await this.repos.saveRefreshToken({
      id: this.ids.uuid(),
      tenantId: user.tenantId,
      userId: user.id,
      familyId: this.ids.uuid(),
      tokenHash: this.hasher.sha256(refreshToken),
      expiresAt: new Date(this.clock.now().getTime() + 7 * 86400000).toISOString(),
      revokedAt: null,
      replacedBy: null,
      ip: ip ?? null,
      userAgent: userAgent ?? null,
    });
    return { accessToken, refreshToken, user: sanitizeUser(user) };
  }
}
