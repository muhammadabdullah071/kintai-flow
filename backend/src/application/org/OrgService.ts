import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  formatJapanesePhone,
  formatJapanesePostalCode,
  normalizeInput,
  toHiragana,
} from '../../domain/labor/eraAndNormalize';
import {
  Clock,
  Hasher,
  IdGenerator,
  LawConfigProvider,
  PaginatedResult,
  PaginationParams,
  RequestContext,
  StoreEntity,
  UnitOfWork,
  UserEntity,
} from '../../domain/ports';
import { PositionRecord, RepositoryHub, WageRateRecord } from '../../domain/ports/repositories';
import { LocalDate, Role, Yen } from '../../domain/value-objects/types';

function sanitizeUser(u: UserEntity): Omit<UserEntity, 'passwordHash' | 'pinHash'> {
  const { passwordHash: _p, pinHash: _pin, ...rest } = u;
  return rest;
}

export class OrgService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly lawConfig: LawConfigProvider,
  ) {}

  async listStores(ctx: RequestContext): Promise<StoreEntity[]> {
    const all = await this.repos.listStores(ctx.tenantId);
    if (ctx.role === 'OWNER') return all;
    return all.filter((s) => ctx.storeIds.includes(s.id));
  }

  async createStore(
    ctx: RequestContext,
    input: {
      nameJa: string;
      nameEn: string;
      code: string;
      postalCode: string;
      prefecture: string;
      address: string;
      monthlyLaborBudgetYen?: Yen;
    },
  ): Promise<StoreEntity> {
    if (ctx.role !== 'OWNER') throw new ForbiddenError();
    const store: StoreEntity = {
      id: this.ids.uuid(),
      tenantId: ctx.tenantId,
      nameJa: normalizeInput(input.nameJa),
      nameEn: normalizeInput(input.nameEn),
      code: normalizeInput(input.code),
      postalCode: formatJapanesePostalCode(input.postalCode),
      prefecture: normalizeInput(input.prefecture),
      address: normalizeInput(input.address),
      lat: null,
      lng: null,
      geofenceMode: 'OFF',
      geofenceRadiusM: 150,
      businessHours: {},
      monthlyLaborBudgetYen: input.monthlyLaborBudgetYen ?? 1500000,
    };
    return this.uow.withTransaction(async () => {
      const created = await this.repos.createStore(store);
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'STORE_CREATE',
          entityType: 'store',
          entityId: created.id,
          before: null,
          after: created,
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
      return created;
    });
  }

  async getStore(ctx: RequestContext, storeId: string): Promise<StoreEntity> {
    const store = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!store) throw new NotFoundError();
    if (ctx.role !== 'OWNER' && !ctx.storeIds.includes(storeId)) {
      throw new ForbiddenError();
    }
    return store;
  }

  async updateStore(
    ctx: RequestContext,
    storeId: string,
    patch: Partial<StoreEntity>,
  ): Promise<StoreEntity> {
    if (ctx.role !== 'OWNER') throw new ForbiddenError();
    const existing = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!existing) throw new NotFoundError();

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateStore(ctx.tenantId, storeId, patch);
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'STORE_UPDATE',
          entityType: 'store',
          entityId: storeId,
          before: existing,
          after: updated,
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
      return updated;
    });
  }

  async listUsers(
    ctx: RequestContext,
    params: PaginationParams & { storeId?: string; role?: Role; status?: string },
  ): Promise<PaginatedResult<Omit<UserEntity, 'passwordHash' | 'pinHash'>>> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const res = await this.repos.listUsers(ctx.tenantId, params);
    return {
      data: res.data.map(sanitizeUser),
      meta: res.meta,
    };
  }

  async getUser(
    ctx: RequestContext,
    userId: string,
  ): Promise<Omit<UserEntity, 'passwordHash' | 'pinHash'>> {
    const u = await this.repos.findUserById(ctx.tenantId, userId);
    if (!u) throw new NotFoundError();
    if (ctx.role === 'STAFF' && ctx.userId !== userId) {
      throw new ForbiddenError();
    }
    return sanitizeUser(u);
  }

  async createEmployee(
    ctx: RequestContext,
    input: {
      email: string;
      password: string;
      role: Role;
      nameSei: string;
      nameMei: string;
      kanaSei: string;
      kanaMei: string;
      romaji: string;
      birthDate: LocalDate;
      phone: string;
      postalCode: string;
      address: string;
      employeeNo: string;
      employmentType: 'ARUBAITO' | 'PART' | 'FULL_TIME';
      hireDate: LocalDate;
      storeIds: string[];
      hourlyYen: Yen;
      isStudentVisa?: boolean;
      contractedDaysPerWeek?: number;
      incomeWallTargetYen?: Yen | null;
    },
  ): Promise<Omit<UserEntity, 'passwordHash' | 'pinHash'>> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    if (ctx.role === 'MANAGER' && input.role !== 'STAFF') {
      throw new ForbiddenError('errors.forbidden', 'Managers can only create staff');
    }

    const dup = await this.repos.findUserByEmail(ctx.tenantId, input.email);
    if (dup) throw new ConflictError('errors.emailExists', 'Email already exists in tenant');

    const store = input.storeIds[0]
      ? await this.repos.findStoreById(ctx.tenantId, input.storeIds[0])
      : null;
    if (input.storeIds[0] && !store) throw new NotFoundError();

    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, input.hireDate);
    if (store && cfg.minWageByPrefecture[store.prefecture] && input.hourlyYen < cfg.minWageByPrefecture[store.prefecture]) {
      throw new ValidationError('violations.BELOW_MIN_WAGE', 'Hourly wage is below prefecture minimum wage', {
        required: cfg.minWageByPrefecture[store.prefecture],
        actual: input.hourlyYen,
      });
    }

    const passwordHash = await this.hasher.hashPassword(input.password);
    const userId = this.ids.uuid();

    const created = await this.uow.withTransaction(async () => {
      const u = await this.repos.createUser({
        id: userId,
        tenantId: ctx.tenantId,
        email: input.email.toLowerCase(),
        passwordHash,
        role: input.role,
        locale: 'ja',
        nameSei: normalizeInput(input.nameSei),
        nameMei: normalizeInput(input.nameMei),
        kanaSei: toHiragana(input.kanaSei),
        kanaMei: toHiragana(input.kanaMei),
        romaji: normalizeInput(input.romaji),
        birthDate: input.birthDate,
        phone: formatJapanesePhone(input.phone),
        postalCode: formatJapanesePostalCode(input.postalCode),
        address: normalizeInput(input.address),
        employeeNo: normalizeInput(input.employeeNo),
        employmentType: input.employmentType,
        hireDate: input.hireDate,
        status: 'ACTIVE',
        pinHash: null,
        isStudentVisa: input.isStudentVisa ?? false,
        studentWeeklyLimitMin: input.isStudentVisa ? 1680 : null,
        contractedDaysPerWeek: input.contractedDaysPerWeek ?? 3,
        incomeWallTargetYen: input.incomeWallTargetYen ?? null,
        failedLogins: 0,
        lockedUntil: null,
        storeIds: input.storeIds,
      });

      await this.repos.addWage({
        id: this.ids.uuid(),
        tenantId: ctx.tenantId,
        userId,
        hourlyYen: input.hourlyYen,
        effectiveFrom: input.hireDate,
        effectiveTo: null,
        kind: 'REGULAR',
        reason: 'Initial wage',
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'EMPLOYEE_CREATE',
          entityType: 'user',
          entityId: userId,
          before: null,
          after: sanitizeUser(u),
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
      return u;
    });

    return sanitizeUser(created);
  }

  async deactivateEmployee(ctx: RequestContext, userId: string): Promise<void> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const existing = await this.repos.findUserById(ctx.tenantId, userId);
    if (!existing) throw new NotFoundError();
    await this.uow.withTransaction(async () => {
      await this.repos.updateUser(ctx.tenantId, userId, { status: 'RETIRED' });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'EMPLOYEE_DEACTIVATE',
          entityType: 'user',
          entityId: userId,
          before: { status: existing.status },
          after: { status: 'RETIRED' },
          reason: 'Deactivated',
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
    });
  }

  async listWages(ctx: RequestContext, userId: string): Promise<WageRateRecord[]> {
    const u = await this.repos.findUserById(ctx.tenantId, userId);
    if (!u) throw new NotFoundError();
    if (ctx.role === 'STAFF' && ctx.userId !== userId) throw new ForbiddenError();
    return this.repos.listWages(ctx.tenantId, userId);
  }

  async addWage(
    ctx: RequestContext,
    userId: string,
    input: { hourlyYen: Yen; effectiveFrom: LocalDate; kind: 'REGULAR' | 'PROBATION'; reason: string },
  ): Promise<WageRateRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const user = await this.repos.findUserById(ctx.tenantId, userId);
    if (!user) throw new NotFoundError();

    const store = user.storeIds[0]
      ? await this.repos.findStoreById(ctx.tenantId, user.storeIds[0])
      : null;
    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, input.effectiveFrom);
    if (store && cfg.minWageByPrefecture[store.prefecture] && input.hourlyYen < cfg.minWageByPrefecture[store.prefecture]) {
      throw new ValidationError('violations.BELOW_MIN_WAGE', 'Hourly wage is below prefecture minimum wage', {
        required: cfg.minWageByPrefecture[store.prefecture],
        actual: input.hourlyYen,
      });
    }

    return this.uow.withTransaction(async () => {
      const created = await this.repos.addWage({
        id: this.ids.uuid(),
        tenantId: ctx.tenantId,
        userId,
        hourlyYen: input.hourlyYen,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: null,
        kind: input.kind,
        reason: input.reason,
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'WAGE_UPDATE',
          entityType: 'wage_rate',
          entityId: created.id,
          before: null,
          after: created,
          reason: input.reason,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
      return created;
    });
  }

  async listPositions(ctx: RequestContext): Promise<PositionRecord[]> {
    return this.repos.listPositions(ctx.tenantId);
  }

  async createPosition(
    ctx: RequestContext,
    input: { nameJa: string; nameEn: string; color: string },
  ): Promise<PositionRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    return this.repos.createPosition({
      id: this.ids.uuid(),
      tenantId: ctx.tenantId,
      nameJa: normalizeInput(input.nameJa),
      nameEn: normalizeInput(input.nameEn),
      color: input.color,
    });
  }
}
