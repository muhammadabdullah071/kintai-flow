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
import { pinForEmployeeNo } from '../../domain/security/pin';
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
    const code = normalizeInput(input.code).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(code)) {
      throw new ValidationError(
        'errors.invalidStoreCode',
        'Store code must be 2-41 characters of lowercase letters, digits, or hyphens',
      );
    }
    const codeOwner = await this.repos.findStoreByCode(code);
    if (codeOwner) {
      throw new ConflictError('errors.storeCodeExists', 'Store code is already in use');
    }
    const store: StoreEntity = {
      id: this.ids.uuid(),
      tenantId: ctx.tenantId,
      nameJa: normalizeInput(input.nameJa),
      nameEn: normalizeInput(input.nameEn),
      code,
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

    const { id: _id, tenantId: _tenantId, ...rest } = patch as Partial<StoreEntity> & {
      id?: string;
      tenantId?: string;
    };
    const safe: Partial<StoreEntity> = { ...rest };
    if (safe.code !== undefined) {
      const code = normalizeInput(String(safe.code)).trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(code)) {
        throw new ValidationError(
          'errors.invalidStoreCode',
          'Store code must be 2-41 characters of lowercase letters, digits, or hyphens',
        );
      }
      const codeOwner = await this.repos.findStoreByCode(code);
      if (codeOwner && codeOwner.id !== storeId) {
        throw new ConflictError('errors.storeCodeExists', 'Store code is already in use');
      }
      safe.code = code;
    }

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateStore(ctx.tenantId, storeId, safe);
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
    params: PaginationParams & { storeId?: string; storeIds?: string[]; role?: Role; status?: string },
  ): Promise<PaginatedResult<Omit<UserEntity, 'passwordHash' | 'pinHash'>>> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    let scopedParams = params;
    if (ctx.role === 'MANAGER') {
      if (params.storeId && !ctx.storeIds.includes(params.storeId)) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
      scopedParams = { ...params, storeIds: params.storeId ? undefined : ctx.storeIds };
    }
    const res = await this.repos.listUsers(ctx.tenantId, scopedParams);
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
    if (
      ctx.role === 'MANAGER' &&
      ctx.userId !== userId &&
      !u.storeIds.some((id) => ctx.storeIds.includes(id))
    ) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
    return sanitizeUser(u);
  }

  private assertManagerCanManageUser(ctx: RequestContext, user: UserEntity): void {
    if (ctx.role !== 'MANAGER') return;
    if (user.role !== 'STAFF' || !user.storeIds.some((id) => ctx.storeIds.includes(id))) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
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

    if (ctx.role === 'MANAGER') {
      const outside = input.storeIds.find((id) => !ctx.storeIds.includes(id));
      if (outside) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
    }

    const dup = await this.repos.findUserByEmail(ctx.tenantId, input.email);
    if (dup) throw new ConflictError('errors.emailExists', 'Email already exists in tenant');

    const stores: StoreEntity[] = [];
    for (const storeId of Array.from(new Set(input.storeIds))) {
      const store = await this.repos.findStoreById(ctx.tenantId, storeId);
      if (!store) throw new NotFoundError('errors.storeNotFound', 'Store not found');
      stores.push(store);
    }
    if (stores.length === 0) {
      throw new ValidationError('errors.storeRequired', 'At least one store is required');
    }

    const employeeNo = normalizeInput(input.employeeNo);
    const existingAll: UserEntity[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listUsers(ctx.tenantId, { page, pageSize: 100 });
      existingAll.push(...res.data);
      if (res.data.length === 0 || existingAll.length >= res.meta.total) break;
    }
    if (existingAll.some((u) => u.employeeNo === employeeNo)) {
      throw new ConflictError('errors.employeeNoExists', 'Employee number already exists in this organization');
    }

    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, input.hireDate);
    let requiredMinWage = 0;
    for (const store of stores) {
      const min = cfg.minWageByPrefecture[store.prefecture];
      if (min && min > requiredMinWage) requiredMinWage = min;
    }
    if (requiredMinWage && input.hourlyYen < requiredMinWage) {
      throw new ValidationError('violations.BELOW_MIN_WAGE', 'Hourly wage is below prefecture minimum wage', {
        required: requiredMinWage,
        actual: input.hourlyYen,
      });
    }

    const passwordHash = await this.hasher.hashPassword(input.password);
    const pinHash = await this.hasher.hashPassword(pinForEmployeeNo(employeeNo));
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
        employeeNo,
        employmentType: input.employmentType,
        hireDate: input.hireDate,
        status: 'ACTIVE',
        pinHash,
        isStudentVisa: input.isStudentVisa ?? false,
        studentWeeklyLimitMin: input.isStudentVisa ? 1680 : null,
        contractedDaysPerWeek: input.contractedDaysPerWeek ?? 3,
        incomeWallTargetYen: input.incomeWallTargetYen ?? null,
        failedLogins: 0,
        lockedUntil: null,
        storeIds: Array.from(new Set(input.storeIds)),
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
    if (ctx.userId === userId) {
      throw new ValidationError('errors.cannotDeactivateSelf', 'You cannot deactivate your own account');
    }
    this.assertManagerCanManageUser(ctx, existing);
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
    if (ctx.role === 'MANAGER' && ctx.userId !== userId) {
      this.assertManagerCanManageUser(ctx, u);
    }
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
    if (ctx.userId !== userId) {
      this.assertManagerCanManageUser(ctx, user);
    }

    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, input.effectiveFrom);
    let requiredMinWage = 0;
    for (const storeId of user.storeIds) {
      const store = await this.repos.findStoreById(ctx.tenantId, storeId);
      const min = store ? cfg.minWageByPrefecture[store.prefecture] : undefined;
      if (min && min > requiredMinWage) requiredMinWage = min;
    }
    if (requiredMinWage && input.hourlyYen < requiredMinWage) {
      throw new ValidationError('violations.BELOW_MIN_WAGE', 'Hourly wage is below prefecture minimum wage', {
        required: requiredMinWage,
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
