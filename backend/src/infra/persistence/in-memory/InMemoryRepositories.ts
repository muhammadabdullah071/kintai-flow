import { canonicalAuditJson } from '../../../domain/audit/hashChain';
import {
  ConflictError,
  DoubleBookingError,
  NotFoundError,
} from '../../../domain/errors/DomainError';
import { DEFAULT_LAW_CONFIG } from '../../../domain/labor/defaultConfig';
import { LawConfig } from '../../../domain/labor/types';
import {
  LawConfigProvider,
  PaginatedResult,
  PaginationParams,
  StoreEntity,
  TenantEntity,
  UnitOfWork,
  UserEntity,
} from '../../../domain/ports';
import {
  AllowanceRecord,
  AttendanceBreakRecord,
  AttendanceRecord,
  AuditLogRecord,
  AvailabilityEntryRecord,
  AvailabilityPeriodRecord,
  IdempotencyRecord,
  InviteRecord,
  LawConfigRowRecord,
  LeaveGrantDbRecord,
  LeaveUsageDbRecord,
  NotificationRecord,
  PayrollPeriodRecord,
  PayrollSummaryRecord,
  PositionRecord,
  RefreshTokenRecord,
  RepositoryHub,
  ShiftRecord,
  ShiftRequestRecord,
  ShiftVersionRecord,
  StaffingRequirementRecord,
  WageRateRecord,
} from '../../../domain/ports/repositories';
import { Instant, LocalDate, Role, Yen } from '../../../domain/value-objects/types';

function paginate<T>(items: T[], params: PaginationParams): PaginatedResult<T> {
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    meta: { page, pageSize, total: items.length },
  };
}

export class InMemoryRepositories implements RepositoryHub, UnitOfWork, LawConfigProvider {
  public tenants = new Map<string, TenantEntity>();
  public stores = new Map<string, StoreEntity>();
  public users = new Map<string, UserEntity>();
  public positions = new Map<string, PositionRecord>();
  public userPositions = new Map<string, string[]>(); // `${tenantId}:${userId}` -> positionId[]
  public wages = new Map<string, WageRateRecord>();
  public allowances = new Map<string, AllowanceRecord>();
  public shifts = new Map<string, ShiftRecord>();
  public shiftVersions: ShiftVersionRecord[] = [];
  public availabilityPeriods = new Map<string, AvailabilityPeriodRecord>();
  public availabilityEntries = new Map<string, AvailabilityEntryRecord>();
  public staffingRequirements = new Map<string, StaffingRequirementRecord>();
  public shiftRequests = new Map<string, ShiftRequestRecord>();
  public attendance = new Map<string, AttendanceRecord>();
  public breaks = new Map<string, AttendanceBreakRecord>();
  public idempotencyKeys = new Map<string, IdempotencyRecord>();
  public payrollPeriods = new Map<string, PayrollPeriodRecord>();
  public payrollSummaries = new Map<string, PayrollSummaryRecord>();
  public leaveGrants = new Map<string, LeaveGrantDbRecord>();
  public leaveUsages: LeaveUsageDbRecord[] = [];
  public lawConfigs: LawConfigRowRecord[] = [];
  public notifications = new Map<string, NotificationRecord>();
  public auditLogs: AuditLogRecord[] = [];
  public auditHeads = new Map<string, { lastSeq: number; lastHash: string }>();
  public refreshTokens = new Map<string, RefreshTokenRecord>();
  public invites = new Map<string, InviteRecord>();

  private txDepth = 0;

  async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.txDepth > 0) {
      return fn();
    }
    this.txDepth += 1;
    const snap = this.snapshot();
    try {
      const result = await fn();
      return result;
    } catch (err) {
      this.restore(snap);
      throw err;
    } finally {
      this.txDepth -= 1;
    }
  }

  private snapshot(): string {
    return JSON.stringify({
      tenants: [...this.tenants.entries()],
      stores: [...this.stores.entries()],
      users: [...this.users.entries()],
      positions: [...this.positions.entries()],
      userPositions: [...this.userPositions.entries()],
      wages: [...this.wages.entries()],
      allowances: [...this.allowances.entries()],
      shifts: [...this.shifts.entries()],
      shiftVersions: this.shiftVersions,
      availabilityPeriods: [...this.availabilityPeriods.entries()],
      availabilityEntries: [...this.availabilityEntries.entries()],
      staffingRequirements: [...this.staffingRequirements.entries()],
      shiftRequests: [...this.shiftRequests.entries()],
      attendance: [...this.attendance.entries()],
      breaks: [...this.breaks.entries()],
      idempotencyKeys: [...this.idempotencyKeys.entries()],
      payrollPeriods: [...this.payrollPeriods.entries()],
      payrollSummaries: [...this.payrollSummaries.entries()],
      leaveGrants: [...this.leaveGrants.entries()],
      leaveUsages: this.leaveUsages,
      lawConfigs: this.lawConfigs,
      notifications: [...this.notifications.entries()],
      auditLogs: this.auditLogs,
      auditHeads: [...this.auditHeads.entries()],
      refreshTokens: [...this.refreshTokens.entries()],
      invites: [...this.invites.entries()],
    });
  }

  private restore(raw: string): void {
    const s = JSON.parse(raw);
    this.tenants = new Map(s.tenants);
    this.stores = new Map(s.stores);
    this.users = new Map(s.users);
    this.positions = new Map(s.positions);
    this.userPositions = new Map(s.userPositions);
    this.wages = new Map(s.wages);
    this.allowances = new Map(s.allowances);
    this.shifts = new Map(s.shifts);
    this.shiftVersions = s.shiftVersions;
    this.availabilityPeriods = new Map(s.availabilityPeriods);
    this.availabilityEntries = new Map(s.availabilityEntries);
    this.staffingRequirements = new Map(s.staffingRequirements);
    this.shiftRequests = new Map(s.shiftRequests);
    this.attendance = new Map(s.attendance);
    this.breaks = new Map(s.breaks);
    this.idempotencyKeys = new Map(s.idempotencyKeys);
    this.payrollPeriods = new Map(s.payrollPeriods);
    this.payrollSummaries = new Map(s.payrollSummaries);
    this.leaveGrants = new Map(s.leaveGrants);
    this.leaveUsages = s.leaveUsages;
    this.lawConfigs = s.lawConfigs;
    this.notifications = new Map(s.notifications);
    this.auditLogs = s.auditLogs;
    this.auditHeads = new Map(s.auditHeads);
    this.refreshTokens = new Map(s.refreshTokens);
    this.invites = new Map(s.invites);
  }

  clearAll(): void {
    this.tenants.clear();
    this.stores.clear();
    this.users.clear();
    this.positions.clear();
    this.userPositions.clear();
    this.wages.clear();
    this.allowances.clear();
    this.shifts.clear();
    this.shiftVersions = [];
    this.availabilityPeriods.clear();
    this.availabilityEntries.clear();
    this.staffingRequirements.clear();
    this.shiftRequests.clear();
    this.attendance.clear();
    this.breaks.clear();
    this.idempotencyKeys.clear();
    this.payrollPeriods.clear();
    this.payrollSummaries.clear();
    this.leaveGrants.clear();
    this.leaveUsages = [];
    this.lawConfigs = [];
    this.notifications.clear();
    this.auditLogs = [];
    this.auditHeads.clear();
    this.refreshTokens.clear();
    this.invites.clear();
  }

  async getConfigForDate(tenantId: string, date: LocalDate): Promise<LawConfig> {
    const overrides = this.lawConfigs
      .filter((r) => (r.tenantId === tenantId || r.tenantId === null) && r.effectiveFrom <= date)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

    const cfg: LawConfig = JSON.parse(JSON.stringify(DEFAULT_LAW_CONFIG));
    for (const o of overrides) {
      if (o.key in cfg) {
        (cfg as unknown as Record<string, unknown>)[o.key] = o.value;
      }
    }
    return cfg;
  }

  // Tenants
  async findTenantById(tenantId: string): Promise<TenantEntity | null> {
    return this.tenants.get(tenantId) ?? null;
  }
  async findDemoTenant(): Promise<TenantEntity | null> {
    for (const t of this.tenants.values()) {
      if (t.isDemo) return t;
    }
    return null;
  }
  async createTenant(t: TenantEntity): Promise<TenantEntity> {
    this.tenants.set(t.id, { ...t });
    return { ...t };
  }
  async updateTenant(tenantId: string, patch: Partial<TenantEntity>): Promise<TenantEntity> {
    const existing = this.tenants.get(tenantId);
    if (!existing) throw new NotFoundError();
    const { id: _id, isDemo: _isDemo, ...safePatch } = patch;
    const updated = { ...existing, ...safePatch, id: existing.id, isDemo: existing.isDemo };
    this.tenants.set(tenantId, updated);
    return { ...updated };
  }

  // Stores
  async listStores(tenantId: string): Promise<StoreEntity[]> {
    return [...this.stores.values()].filter((s) => s.tenantId === tenantId);
  }
  async findStoreById(tenantId: string, storeId: string): Promise<StoreEntity | null> {
    const s = this.stores.get(storeId);
    return s && s.tenantId === tenantId ? s : null;
  }
  async findStoreByCode(code: string): Promise<StoreEntity | null> {
    const needle = code.trim().toLowerCase();
    for (const s of this.stores.values()) {
      if (s.code.trim().toLowerCase() === needle) return s;
    }
    return null;
  }
  async createStore(store: StoreEntity): Promise<StoreEntity> {
    this.stores.set(store.id, { ...store });
    return { ...store };
  }
  async updateStore(tenantId: string, storeId: string, patch: Partial<StoreEntity>): Promise<StoreEntity> {
    const s = await this.findStoreById(tenantId, storeId);
    if (!s) throw new NotFoundError();
    const updated = { ...s, ...patch, tenantId };
    this.stores.set(storeId, updated);
    return updated;
  }

  // Users
  async findUserById(tenantId: string, userId: string): Promise<UserEntity | null> {
    const u = this.users.get(userId);
    return u && u.tenantId === tenantId ? { ...u } : null;
  }
  async findUserByEmailAnyTenant(email: string): Promise<UserEntity | null> {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === lower) return { ...u };
    }
    return null;
  }
  async findUserByEmail(tenantId: string, email: string): Promise<UserEntity | null> {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.tenantId === tenantId && u.email.toLowerCase() === lower) return { ...u };
    }
    return null;
  }
  async findUserByEmployeeNo(tenantId: string, storeId: string, employeeNo: string): Promise<UserEntity | null> {
    for (const u of this.users.values()) {
      if (
        u.tenantId === tenantId &&
        u.employeeNo === employeeNo &&
        (u.storeIds.includes(storeId) || u.role === 'OWNER')
      ) {
        return { ...u };
      }
    }
    return null;
  }
  async listUsers(
    tenantId: string,
    params: PaginationParams & { storeId?: string; storeIds?: string[]; role?: Role; status?: string },
  ): Promise<PaginatedResult<UserEntity>> {
    let items = [...this.users.values()].filter((u) => u.tenantId === tenantId);
    if (params.storeId) items = items.filter((u) => u.storeIds.includes(params.storeId!));
    if (params.storeIds) {
      const allowed = params.storeIds;
      items = items.filter((u) => u.storeIds.some((id) => allowed.includes(id)));
    }
    if (params.role) items = items.filter((u) => u.role === params.role);
    if (params.status) items = items.filter((u) => u.status === params.status);
    if (params.q) {
      const q = params.q.toLowerCase();
      items = items.filter(
        (u) =>
          `${u.nameSei}${u.nameMei}`.toLowerCase().includes(q) ||
          `${u.kanaSei}${u.kanaMei}`.toLowerCase().includes(q) ||
          u.romaji.toLowerCase().includes(q) ||
          u.employeeNo.toLowerCase().includes(q),
      );
    }
    items.sort((a, b) => a.employeeNo.localeCompare(b.employeeNo));
    return paginate(items, params);
  }
  async createUser(user: UserEntity): Promise<UserEntity> {
    this.users.set(user.id, { ...user });
    return { ...user };
  }
  async updateUser(tenantId: string, userId: string, patch: Partial<UserEntity>): Promise<UserEntity> {
    const u = await this.findUserById(tenantId, userId);
    if (!u) throw new NotFoundError();
    const updated = { ...u, ...patch, tenantId };
    this.users.set(userId, updated);
    return { ...updated };
  }

  // Positions
  async listPositions(tenantId: string): Promise<PositionRecord[]> {
    return [...this.positions.values()].filter((p) => p.tenantId === tenantId);
  }
  async createPosition(pos: PositionRecord): Promise<PositionRecord> {
    this.positions.set(pos.id, { ...pos });
    return { ...pos };
  }
  async listUserPositionIds(tenantId: string, userId: string): Promise<string[]> {
    return this.userPositions.get(`${tenantId}:${userId}`) ?? [];
  }
  async setUserPositions(tenantId: string, userId: string, positionIds: string[]): Promise<void> {
    this.userPositions.set(`${tenantId}:${userId}`, [...positionIds]);
  }

  // Wages & Allowances
  async listWages(tenantId: string, userId: string): Promise<WageRateRecord[]> {
    return [...this.wages.values()]
      .filter((w) => w.tenantId === tenantId && w.userId === userId)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  }
  async addWage(wage: WageRateRecord): Promise<WageRateRecord> {
    this.wages.set(wage.id, { ...wage });
    return { ...wage };
  }
  async getEffectiveWageYen(tenantId: string, userId: string, date: LocalDate): Promise<Yen> {
    const list = [...this.wages.values()]
      .filter(
        (w) =>
          w.tenantId === tenantId &&
          w.userId === userId &&
          w.effectiveFrom <= date &&
          (!w.effectiveTo || w.effectiveTo > date),
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    return list[0]?.hourlyYen ?? 1280;
  }
  async listAllowances(tenantId: string, userId: string): Promise<AllowanceRecord[]> {
    return [...this.allowances.values()].filter(
      (a) => a.tenantId === tenantId && a.userId === userId,
    );
  }
  async addAllowance(allowance: AllowanceRecord): Promise<AllowanceRecord> {
    this.allowances.set(allowance.id, { ...allowance });
    return { ...allowance };
  }

  // Shifts (with GiST exclusion semantics)
  private checkShiftOverlap(candidate: ShiftRecord, excludeShiftId?: string): void {
    if (!candidate.userId || candidate.status === 'CANCELLED') return;
    const cStart = Date.parse(candidate.startAt);
    const cEnd = Date.parse(candidate.endAt);
    for (const s of this.shifts.values()) {
      if (
        s.tenantId === candidate.tenantId &&
        s.id !== excludeShiftId &&
        s.userId === candidate.userId &&
        s.status !== 'CANCELLED'
      ) {
        const sStart = Date.parse(s.startAt);
        const sEnd = Date.parse(s.endAt);
        if (Math.max(cStart, sStart) < Math.min(cEnd, sEnd)) {
          throw new DoubleBookingError(s.id);
        }
      }
    }
  }

  async listShifts(
    tenantId: string,
    filter: { from?: Instant; to?: Instant; storeId?: string; userId?: string; publishedOnly?: boolean },
  ): Promise<ShiftRecord[]> {
    return [...this.shifts.values()]
      .filter((s) => {
        if (s.tenantId !== tenantId) return false;
        if (filter.storeId && s.storeId !== filter.storeId) return false;
        if (filter.userId && s.userId !== filter.userId) return false;
        if (filter.publishedOnly && s.status !== 'PUBLISHED' && s.status !== 'LOCKED') return false;
        if (filter.from && s.endAt <= filter.from) return false;
        if (filter.to && s.startAt >= filter.to) return false;
        return true;
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }

  async findShiftById(tenantId: string, shiftId: string): Promise<ShiftRecord | null> {
    const s = this.shifts.get(shiftId);
    return s && s.tenantId === tenantId ? { ...s } : null;
  }

  async createShift(shift: ShiftRecord): Promise<ShiftRecord> {
    this.checkShiftOverlap(shift);
    this.shifts.set(shift.id, { ...shift });
    return { ...shift };
  }

  async updateShift(
    tenantId: string,
    shiftId: string,
    expectedVersion: number,
    patch: Partial<ShiftRecord>,
  ): Promise<ShiftRecord> {
    const existing = await this.findShiftById(tenantId, shiftId);
    if (!existing) throw new NotFoundError();
    if (existing.version !== expectedVersion) {
      throw new ConflictError('errors.staleVersion', 'Shift was modified by another user; please refresh');
    }
    const next: ShiftRecord = {
      ...existing,
      ...patch,
      tenantId,
      version: existing.version + 1,
    };
    this.checkShiftOverlap(next, shiftId);
    this.shifts.set(shiftId, next);
    return { ...next };
  }

  async saveShiftVersion(v: ShiftVersionRecord): Promise<ShiftVersionRecord> {
    this.shiftVersions.push({ ...v });
    return { ...v };
  }
  async listShiftVersions(tenantId: string, storeId: string): Promise<ShiftVersionRecord[]> {
    return this.shiftVersions.filter((v) => v.tenantId === tenantId && v.storeId === storeId);
  }

  // Availability & Staffing
  async listAvailabilityPeriods(tenantId: string, storeId?: string): Promise<AvailabilityPeriodRecord[]> {
    return [...this.availabilityPeriods.values()].filter(
      (p) => p.tenantId === tenantId && (!storeId || p.storeId === storeId),
    );
  }
  async upsertAvailabilityPeriod(p: AvailabilityPeriodRecord): Promise<AvailabilityPeriodRecord> {
    this.availabilityPeriods.set(p.id, { ...p });
    return { ...p };
  }
  async listAvailabilityEntries(tenantId: string, periodId: string, userId?: string): Promise<AvailabilityEntryRecord[]> {
    return [...this.availabilityEntries.values()].filter(
      (e) => e.tenantId === tenantId && e.periodId === periodId && (!userId || e.userId === userId),
    );
  }
  async upsertAvailabilityEntry(e: AvailabilityEntryRecord): Promise<AvailabilityEntryRecord> {
    this.availabilityEntries.set(e.id, { ...e });
    return { ...e };
  }
  async listStaffingRequirements(tenantId: string, storeId: string): Promise<StaffingRequirementRecord[]> {
    return [...this.staffingRequirements.values()].filter(
      (r) => r.tenantId === tenantId && r.storeId === storeId,
    );
  }
  async upsertStaffingRequirement(r: StaffingRequirementRecord): Promise<StaffingRequirementRecord> {
    const key = `${r.tenantId}:${r.storeId}:${r.positionId}:${r.weekday}:${r.hour}`;
    this.staffingRequirements.set(key, { ...r });
    return { ...r };
  }

  // Requests
  async listShiftRequests(
    tenantId: string,
    params: PaginationParams & { status?: string; type?: string; userId?: string; userIds?: string[] },
  ): Promise<PaginatedResult<ShiftRequestRecord>> {
    let items = [...this.shiftRequests.values()].filter((r) => r.tenantId === tenantId);
    if (params.status) items = items.filter((r) => r.status === params.status);
    if (params.type) items = items.filter((r) => r.type === params.type);
    if (params.userId) {
      items = items.filter(
        (r) => r.requesterId === params.userId || r.targetUserId === params.userId,
      );
    }
    if (params.userIds) {
      const allowed = params.userIds;
      items = items.filter(
        (r) =>
          allowed.includes(r.requesterId) || (r.targetUserId !== null && allowed.includes(r.targetUserId)),
      );
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items, params);
  }
  async findShiftRequestById(tenantId: string, id: string): Promise<ShiftRequestRecord | null> {
    const r = this.shiftRequests.get(id);
    return r && r.tenantId === tenantId ? { ...r } : null;
  }
  async createShiftRequest(req: ShiftRequestRecord): Promise<ShiftRequestRecord> {
    this.shiftRequests.set(req.id, { ...req });
    return { ...req };
  }
  async updateShiftRequest(
    tenantId: string,
    id: string,
    expectedVersion: number,
    patch: Partial<ShiftRequestRecord>,
  ): Promise<ShiftRequestRecord> {
    const existing = await this.findShiftRequestById(tenantId, id);
    if (!existing) throw new NotFoundError();
    if (existing.version !== expectedVersion) {
      throw new ConflictError('errors.staleVersion', 'Request was modified; please refresh');
    }
    const updated: ShiftRequestRecord = {
      ...existing,
      ...patch,
      tenantId,
      version: existing.version + 1,
    };
    this.shiftRequests.set(id, updated);
    return { ...updated };
  }

  // Attendance & Breaks
  async findOpenAttendance(tenantId: string, userId: string): Promise<AttendanceRecord | null> {
    for (const a of this.attendance.values()) {
      if (a.tenantId === tenantId && a.userId === userId && a.clockOutAt === null) {
        return { ...a };
      }
    }
    return null;
  }
  async findAttendanceById(tenantId: string, id: string): Promise<AttendanceRecord | null> {
    const a = this.attendance.get(id);
    return a && a.tenantId === tenantId ? { ...a } : null;
  }
  async listAttendance(
    tenantId: string,
    params: PaginationParams & {
      from?: LocalDate;
      to?: LocalDate;
      storeId?: string;
      storeIds?: string[];
      userId?: string;
      flag?: string;
    },
  ): Promise<PaginatedResult<AttendanceRecord>> {
    let items = [...this.attendance.values()].filter((a) => a.tenantId === tenantId);
    if (params.storeId) items = items.filter((a) => a.storeId === params.storeId);
    if (params.storeIds) {
      const allowed = params.storeIds;
      items = items.filter((a) => allowed.includes(a.storeId));
    }
    if (params.userId) items = items.filter((a) => a.userId === params.userId);
    if (params.from) items = items.filter((a) => a.businessDate >= params.from!);
    if (params.to) items = items.filter((a) => a.businessDate <= params.to!);
    if (params.flag) items = items.filter((a) => a.flags.includes(params.flag!));
    items.sort((a, b) => b.clockInAt.localeCompare(a.clockInAt));
    return paginate(items, params);
  }
  async createAttendance(rec: AttendanceRecord): Promise<AttendanceRecord> {
    if (rec.clockOutAt === null) {
      const open = await this.findOpenAttendance(rec.tenantId, rec.userId);
      if (open) {
        throw new ConflictError('errors.alreadyClockedIn', 'Employee already has an open attendance record');
      }
    }
    this.attendance.set(rec.id, { ...rec });
    return { ...rec };
  }
  async updateAttendance(tenantId: string, id: string, patch: Partial<AttendanceRecord>): Promise<AttendanceRecord> {
    const existing = await this.findAttendanceById(tenantId, id);
    if (!existing) throw new NotFoundError();
    const updated: AttendanceRecord = {
      ...existing,
      ...patch,
      tenantId,
      version: existing.version + 1,
    };
    this.attendance.set(id, updated);
    return { ...updated };
  }
  async listBreaks(tenantId: string, attendanceId: string): Promise<AttendanceBreakRecord[]> {
    return [...this.breaks.values()]
      .filter((b) => b.tenantId === tenantId && b.attendanceId === attendanceId)
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }
  async createBreak(b: AttendanceBreakRecord): Promise<AttendanceBreakRecord> {
    this.breaks.set(b.id, { ...b });
    return { ...b };
  }
  async updateBreak(tenantId: string, id: string, patch: Partial<AttendanceBreakRecord>): Promise<AttendanceBreakRecord> {
    const existing = this.breaks.get(id);
    if (!existing || existing.tenantId !== tenantId) throw new NotFoundError();
    const updated = { ...existing, ...patch, tenantId };
    this.breaks.set(id, updated);
    return { ...updated };
  }

  // Idempotency
  async tryStartIdempotency(rec: IdempotencyRecord): Promise<{ inserted: boolean; existing?: IdempotencyRecord }> {
    const mapKey = `${rec.tenantId}:${rec.key}`;
    const existing = this.idempotencyKeys.get(mapKey);
    if (existing) {
      return { inserted: false, existing: { ...existing } };
    }
    this.idempotencyKeys.set(mapKey, { ...rec });
    return { inserted: true };
  }
  async completeIdempotency(tenantId: string, key: string, status: number, response: unknown): Promise<void> {
    const mapKey = `${tenantId}:${key}`;
    const existing = this.idempotencyKeys.get(mapKey);
    if (existing) {
      this.idempotencyKeys.set(mapKey, { ...existing, status, response });
    }
  }

  // Payroll
  async listPayrollPeriods(tenantId: string, storeId?: string): Promise<PayrollPeriodRecord[]> {
    return [...this.payrollPeriods.values()]
      .filter((p) => p.tenantId === tenantId && (!storeId || p.storeId === storeId || p.storeId === null))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }
  async findPayrollPeriodById(tenantId: string, periodId: string): Promise<PayrollPeriodRecord | null> {
    const p = this.payrollPeriods.get(periodId);
    return p && p.tenantId === tenantId ? { ...p } : null;
  }
  async createPayrollPeriod(p: PayrollPeriodRecord): Promise<PayrollPeriodRecord> {
    this.payrollPeriods.set(p.id, { ...p });
    return { ...p };
  }
  async updatePayrollPeriod(
    tenantId: string,
    periodId: string,
    patch: Partial<PayrollPeriodRecord>,
  ): Promise<PayrollPeriodRecord> {
    const p = await this.findPayrollPeriodById(tenantId, periodId);
    if (!p) throw new NotFoundError();
    const updated = { ...p, ...patch, tenantId };
    this.payrollPeriods.set(periodId, updated);
    return { ...updated };
  }
  async listPayrollSummaries(tenantId: string, periodId: string, userId?: string): Promise<PayrollSummaryRecord[]> {
    return [...this.payrollSummaries.values()].filter(
      (s) => s.tenantId === tenantId && s.periodId === periodId && (!userId || s.userId === userId),
    );
  }
  async findPayrollSummaryById(tenantId: string, summaryId: string): Promise<PayrollSummaryRecord | null> {
    const s = this.payrollSummaries.get(summaryId);
    return s && s.tenantId === tenantId ? { ...s } : null;
  }
  async upsertPayrollSummary(summary: PayrollSummaryRecord): Promise<PayrollSummaryRecord> {
    this.payrollSummaries.set(summary.id, { ...summary });
    return { ...summary };
  }

  // Leave
  async listLeaveGrants(tenantId: string, userId: string): Promise<LeaveGrantDbRecord[]> {
    return [...this.leaveGrants.values()].filter(
      (g) => g.tenantId === tenantId && g.userId === userId,
    );
  }
  async createLeaveGrant(g: LeaveGrantDbRecord): Promise<LeaveGrantDbRecord> {
    this.leaveGrants.set(g.id, { ...g });
    return { ...g };
  }
  async listLeaveUsages(tenantId: string, userId: string): Promise<LeaveUsageDbRecord[]> {
    const userGrantIds = new Set(
      [...this.leaveGrants.values()]
        .filter((g) => g.tenantId === tenantId && g.userId === userId)
        .map((g) => g.id),
    );
    return this.leaveUsages.filter((u) => u.tenantId === tenantId && userGrantIds.has(u.grantId));
  }
  async createLeaveUsage(u: LeaveUsageDbRecord): Promise<LeaveUsageDbRecord> {
    this.leaveUsages.push({ ...u });
    return { ...u };
  }

  // Law Config
  async listLawConfig(tenantId: string): Promise<LawConfigRowRecord[]> {
    return this.lawConfigs.filter((r) => r.tenantId === tenantId || r.tenantId === null);
  }
  async upsertLawConfig(row: LawConfigRowRecord): Promise<LawConfigRowRecord> {
    this.lawConfigs.push({ ...row });
    return { ...row };
  }

  // Notifications
  async listNotifications(
    tenantId: string,
    userId: string,
    params: PaginationParams,
  ): Promise<PaginatedResult<NotificationRecord>> {
    const items = [...this.notifications.values()]
      .filter((n) => n.tenantId === tenantId && n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items, params);
  }
  async createNotification(n: NotificationRecord): Promise<NotificationRecord> {
    this.notifications.set(n.id, { ...n });
    return { ...n };
  }
  async markNotificationsRead(tenantId: string, userId: string, ids?: string[]): Promise<number> {
    let count = 0;
    const now = new Date().toISOString();
    for (const [k, n] of this.notifications.entries()) {
      if (n.tenantId === tenantId && n.userId === userId && !n.readAt) {
        if (!ids || ids.includes(n.id)) {
          this.notifications.set(k, { ...n, readAt: now });
          count += 1;
        }
      }
    }
    return count;
  }

  // Audit Log (append-only hash chain)
  async appendAuditLog(
    entry: Omit<AuditLogRecord, 'seq' | 'prevHash' | 'hash'>,
    sha256: (s: string) => string,
  ): Promise<AuditLogRecord> {
    let head = this.auditHeads.get(entry.tenantId);
    if (!head) {
      head = { lastSeq: 0, lastHash: sha256(entry.tenantId) };
    }
    const seq = head.lastSeq + 1;
    const prevHash = head.lastHash;
    const canonical = canonicalAuditJson({
      tenantId: entry.tenantId,
      seq,
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before,
      after: entry.after,
      reason: entry.reason,
      createdAtIso: entry.createdAt,
    });
    const hash = sha256(`${prevHash}${canonical}`);
    const full: AuditLogRecord = { ...entry, seq, prevHash, hash };
    this.auditLogs.push(full);
    this.auditHeads.set(entry.tenantId, { lastSeq: seq, lastHash: hash });
    return { ...full };
  }

  async listAuditLogs(
    tenantId: string,
    params: PaginationParams & { actorId?: string; entityType?: string; entityId?: string; action?: string },
  ): Promise<PaginatedResult<AuditLogRecord>> {
    let items = this.auditLogs.filter((a) => a.tenantId === tenantId);
    if (params.actorId) items = items.filter((a) => a.actorId === params.actorId);
    if (params.entityType) items = items.filter((a) => a.entityType === params.entityType);
    if (params.entityId) items = items.filter((a) => a.entityId === params.entityId);
    if (params.action) items = items.filter((a) => a.action === params.action);
    items.sort((a, b) => b.seq - a.seq);
    return paginate(items, params);
  }

  async getAllAuditLogsForVerify(tenantId: string): Promise<AuditLogRecord[]> {
    return this.auditLogs.filter((a) => a.tenantId === tenantId).sort((a, b) => a.seq - b.seq);
  }

  // Refresh tokens & Invites
  async saveRefreshToken(rt: RefreshTokenRecord): Promise<void> {
    this.refreshTokens.set(rt.id, { ...rt });
  }
  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const rt of this.refreshTokens.values()) {
      if (rt.tokenHash === tokenHash) return { ...rt };
    }
    return null;
  }
  async revokeRefreshTokenFamily(tenantId: string, familyId: string, revokedAt: Instant): Promise<void> {
    for (const [k, rt] of this.refreshTokens.entries()) {
      if (rt.tenantId === tenantId && rt.familyId === familyId && !rt.revokedAt) {
        this.refreshTokens.set(k, { ...rt, revokedAt });
      }
    }
  }
  async revokeRefreshTokenById(id: string, revokedAt: Instant, replacedBy?: string): Promise<void> {
    const rt = this.refreshTokens.get(id);
    if (rt) {
      this.refreshTokens.set(id, { ...rt, revokedAt, replacedBy: replacedBy ?? null });
    }
  }

  async createInvite(inv: InviteRecord): Promise<InviteRecord> {
    this.invites.set(inv.id, { ...inv });
    return { ...inv };
  }
  async findInviteByTokenHash(tokenHash: string): Promise<InviteRecord | null> {
    for (const inv of this.invites.values()) {
      if (inv.tokenHash === tokenHash) return { ...inv };
    }
    return null;
  }
  async markInviteUsed(id: string, usedAt: Instant): Promise<void> {
    const inv = this.invites.get(id);
    if (inv) this.invites.set(id, { ...inv, usedAt });
  }
}
