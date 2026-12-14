import { ShiftRequestStatus, ShiftRequestType } from '../requests/stateMachine';
import { Instant, LocalDate, Minutes, Role, RoundingMode, Yen } from '../value-objects/types';
import {
  PaginatedResult,
  PaginationParams,
  StoreEntity,
  TenantEntity,
  UserEntity,
} from './index';

export interface PositionRecord {
  id: string;
  tenantId: string;
  nameJa: string;
  nameEn: string;
  color: string;
}

export interface WageRateRecord {
  id: string;
  tenantId: string;
  userId: string;
  hourlyYen: Yen;
  effectiveFrom: LocalDate;
  effectiveTo: LocalDate | null;
  kind: 'REGULAR' | 'PROBATION';
  reason: string;
}

export interface AllowanceRecord {
  id: string;
  tenantId: string;
  userId: string;
  type: 'TRANSPORT' | 'OTHER';
  amountYen: Yen;
  unit: 'PER_DAY' | 'PER_MONTH';
  capYen: Yen | null;
  effectiveFrom: LocalDate;
}

export interface ShiftRecord {
  id: string;
  tenantId: string;
  storeId: string;
  userId: string | null;
  positionId: string | null;
  startAt: Instant;
  endAt: Instant;
  plannedBreakMin: Minutes;
  note: string;
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'LOCKED';
  version: number;
  publishedAt: Instant | null;
  publishedVersion: number | null;
}

export interface ShiftVersionRecord {
  id: string;
  tenantId: string;
  storeId: string;
  weekStart: LocalDate;
  snapshot: unknown;
  publishedBy: string;
  createdAt: Instant;
}

export interface AvailabilityPeriodRecord {
  id: string;
  tenantId: string;
  storeId: string;
  startDate: LocalDate;
  endDate: LocalDate;
  deadlineAt: Instant;
}

export interface AvailabilityEntryRecord {
  id: string;
  tenantId: string;
  periodId: string;
  userId: string;
  date: LocalDate;
  kind: 'AVAILABLE' | 'PREFERRED' | 'UNAVAILABLE';
  startTime: string;
  endTime: string;
  note: string;
}

export interface StaffingRequirementRecord {
  id: string;
  tenantId: string;
  storeId: string;
  positionId: string;
  weekday: number;
  hour: number;
  requiredCount: number;
}

export interface ShiftRequestRecord {
  id: string;
  tenantId: string;
  type: ShiftRequestType;
  status: ShiftRequestStatus;
  requesterId: string;
  targetUserId: string | null;
  shiftId: string | null;
  counterShiftId: string | null;
  dates: LocalDate[];
  reason: string;
  managerId: string | null;
  managerComment: string | null;
  decidedAt: Instant | null;
  expiresAt: Instant | null;
  version: number;
  createdAt: Instant;
}

export interface AttendanceRecord {
  id: string;
  tenantId: string;
  storeId: string;
  userId: string;
  shiftId: string | null;
  businessDate: LocalDate;
  clockInAt: Instant;
  clockOutAt: Instant | null;
  status: 'OPEN' | 'PENDING_REVIEW' | 'APPROVED' | 'LOCKED';
  source: 'WEB' | 'KIOSK' | 'MANUAL';
  clientReportedAt: Instant | null;
  geoDistanceM: number | null;
  flags: string[];
  netMinutes: Minutes;
  nightMinutes: Minutes;
  otMinutes: Minutes;
  version: number;
}

export interface AttendanceBreakRecord {
  id: string;
  tenantId: string;
  attendanceId: string;
  startAt: Instant;
  endAt: Instant | null;
}

export interface IdempotencyRecord {
  tenantId: string;
  key: string;
  endpoint: string;
  requestHash: string;
  status: number; // 0 = in-flight, >0 = completed HTTP status
  response: unknown;
  createdAt: Instant;
}

export interface PayrollPeriodRecord {
  id: string;
  tenantId: string;
  storeId: string | null;
  startDate: LocalDate;
  endDate: LocalDate;
  payDate: LocalDate;
  status: 'OPEN' | 'CONFIRMED' | 'EXPORTED';
  confirmedBy: string | null;
  confirmedAt: Instant | null;
}

export interface PayrollLineRecord {
  id: string;
  tenantId: string;
  summaryId: string;
  code: string;
  minutes: Minutes;
  rate: number;
  amountYen: Yen;
  details: Record<string, unknown>;
}

export interface PayrollSummaryRecord {
  id: string;
  tenantId: string;
  periodId: string;
  userId: string;
  totals: Record<string, unknown>;
  grossYen: Yen;
  status: 'DRAFT' | 'CONFIRMED' | 'EXPORTED';
  version: number;
  calcHash: string;
  lines: PayrollLineRecord[];
}

export interface NotificationRecord {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  params: Record<string, unknown>;
  entityType: string | null;
  entityId: string | null;
  readAt: Instant | null;
  createdAt: Instant;
}

export interface AuditLogRecord {
  id: string;
  tenantId: string;
  seq: number;
  actorId: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  prevHash: string;
  hash: string;
  createdAt: Instant;
}

export interface RefreshTokenRecord {
  id: string;
  tenantId: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Instant;
  revokedAt: Instant | null;
  replacedBy: string | null;
  ip: string | null;
  userAgent: string | null;
}

export interface InviteRecord {
  id: string;
  tenantId: string;
  email: string;
  role: Role;
  storeId: string;
  payload: Record<string, unknown>;
  tokenHash: string;
  expiresAt: Instant;
  usedAt: Instant | null;
}

export interface LawConfigRowRecord {
  id: string;
  tenantId: string | null;
  key: string;
  value: unknown;
  effectiveFrom: LocalDate;
  sourceNote: string;
  sourceUrl: string;
  verifiedOn: LocalDate;
}

export interface LeaveGrantDbRecord {
  id: string;
  tenantId: string;
  userId: string;
  grantedOn: LocalDate;
  days: number;
  expiresOn: LocalDate;
  source: string;
}

export interface LeaveUsageDbRecord {
  id: string;
  tenantId: string;
  grantId: string;
  requestId: string | null;
  usedOn: LocalDate;
  days: number;
}

export interface RepositoryHub {
  findTenantById(tenantId: string): Promise<TenantEntity | null>;
  findDemoTenant(): Promise<TenantEntity | null>;
  createTenant(t: TenantEntity): Promise<TenantEntity>;
  updateTenant(tenantId: string, patch: Partial<TenantEntity>): Promise<TenantEntity>;

  listStores(tenantId: string): Promise<StoreEntity[]>;
  findStoreById(tenantId: string, storeId: string): Promise<StoreEntity | null>;
  findStoreByCode(code: string): Promise<StoreEntity | null>;
  createStore(store: StoreEntity): Promise<StoreEntity>;
  updateStore(tenantId: string, storeId: string, patch: Partial<StoreEntity>): Promise<StoreEntity>;

  findUserById(tenantId: string, userId: string): Promise<UserEntity | null>;
  findUserByEmailAnyTenant(email: string): Promise<UserEntity | null>;
  findUserByEmail(tenantId: string, email: string): Promise<UserEntity | null>;
  findUserByEmployeeNo(tenantId: string, storeId: string, employeeNo: string): Promise<UserEntity | null>;
  listUsers(
    tenantId: string,
    params: PaginationParams & { storeId?: string; storeIds?: string[]; role?: Role; status?: string },
  ): Promise<PaginatedResult<UserEntity>>;
  createUser(user: UserEntity): Promise<UserEntity>;
  updateUser(tenantId: string, userId: string, patch: Partial<UserEntity>): Promise<UserEntity>;

  listPositions(tenantId: string): Promise<PositionRecord[]>;
  createPosition(pos: PositionRecord): Promise<PositionRecord>;
  listUserPositionIds(tenantId: string, userId: string): Promise<string[]>;
  setUserPositions(tenantId: string, userId: string, positionIds: string[]): Promise<void>;

  listWages(tenantId: string, userId: string): Promise<WageRateRecord[]>;
  addWage(wage: WageRateRecord): Promise<WageRateRecord>;
  getEffectiveWageYen(tenantId: string, userId: string, date: LocalDate): Promise<Yen>;

  listAllowances(tenantId: string, userId: string): Promise<AllowanceRecord[]>;
  addAllowance(allowance: AllowanceRecord): Promise<AllowanceRecord>;

  listShifts(
    tenantId: string,
    filter: { from?: Instant; to?: Instant; storeId?: string; userId?: string; publishedOnly?: boolean },
  ): Promise<ShiftRecord[]>;
  findShiftById(tenantId: string, shiftId: string): Promise<ShiftRecord | null>;
  createShift(shift: ShiftRecord): Promise<ShiftRecord>;
  updateShift(tenantId: string, shiftId: string, expectedVersion: number, patch: Partial<ShiftRecord>): Promise<ShiftRecord>;
  saveShiftVersion(v: ShiftVersionRecord): Promise<ShiftVersionRecord>;
  listShiftVersions(tenantId: string, storeId: string): Promise<ShiftVersionRecord[]>;

  listAvailabilityPeriods(tenantId: string, storeId?: string): Promise<AvailabilityPeriodRecord[]>;
  upsertAvailabilityPeriod(p: AvailabilityPeriodRecord): Promise<AvailabilityPeriodRecord>;
  listAvailabilityEntries(tenantId: string, periodId: string, userId?: string): Promise<AvailabilityEntryRecord[]>;
  upsertAvailabilityEntry(e: AvailabilityEntryRecord): Promise<AvailabilityEntryRecord>;

  listStaffingRequirements(tenantId: string, storeId: string): Promise<StaffingRequirementRecord[]>;
  upsertStaffingRequirement(r: StaffingRequirementRecord): Promise<StaffingRequirementRecord>;

  listShiftRequests(
    tenantId: string,
    params: PaginationParams & { status?: string; type?: string; userId?: string; userIds?: string[] },
  ): Promise<PaginatedResult<ShiftRequestRecord>>;
  findShiftRequestById(tenantId: string, id: string): Promise<ShiftRequestRecord | null>;
  createShiftRequest(req: ShiftRequestRecord): Promise<ShiftRequestRecord>;
  updateShiftRequest(
    tenantId: string,
    id: string,
    expectedVersion: number,
    patch: Partial<ShiftRequestRecord>,
  ): Promise<ShiftRequestRecord>;

  findOpenAttendance(tenantId: string, userId: string): Promise<AttendanceRecord | null>;
  findAttendanceById(tenantId: string, id: string): Promise<AttendanceRecord | null>;
  listAttendance(
    tenantId: string,
    params: PaginationParams & {
      from?: LocalDate;
      to?: LocalDate;
      storeId?: string;
      storeIds?: string[];
      userId?: string;
      flag?: string;
    },
  ): Promise<PaginatedResult<AttendanceRecord>>;
  createAttendance(rec: AttendanceRecord): Promise<AttendanceRecord>;
  updateAttendance(tenantId: string, id: string, patch: Partial<AttendanceRecord>): Promise<AttendanceRecord>;
  listBreaks(tenantId: string, attendanceId: string): Promise<AttendanceBreakRecord[]>;
  createBreak(b: AttendanceBreakRecord): Promise<AttendanceBreakRecord>;
  updateBreak(tenantId: string, id: string, patch: Partial<AttendanceBreakRecord>): Promise<AttendanceBreakRecord>;

  tryStartIdempotency(rec: IdempotencyRecord): Promise<{ inserted: boolean; existing?: IdempotencyRecord }>;
  completeIdempotency(tenantId: string, key: string, status: number, response: unknown): Promise<void>;

  listPayrollPeriods(tenantId: string, storeId?: string): Promise<PayrollPeriodRecord[]>;
  findPayrollPeriodById(tenantId: string, periodId: string): Promise<PayrollPeriodRecord | null>;
  createPayrollPeriod(p: PayrollPeriodRecord): Promise<PayrollPeriodRecord>;
  updatePayrollPeriod(tenantId: string, periodId: string, patch: Partial<PayrollPeriodRecord>): Promise<PayrollPeriodRecord>;
  listPayrollSummaries(tenantId: string, periodId: string, userId?: string): Promise<PayrollSummaryRecord[]>;
  findPayrollSummaryById(tenantId: string, summaryId: string): Promise<PayrollSummaryRecord | null>;
  upsertPayrollSummary(summary: PayrollSummaryRecord): Promise<PayrollSummaryRecord>;

  listLeaveGrants(tenantId: string, userId: string): Promise<LeaveGrantDbRecord[]>;
  createLeaveGrant(g: LeaveGrantDbRecord): Promise<LeaveGrantDbRecord>;
  listLeaveUsages(tenantId: string, userId: string): Promise<LeaveUsageDbRecord[]>;
  createLeaveUsage(u: LeaveUsageDbRecord): Promise<LeaveUsageDbRecord>;

  listLawConfig(tenantId: string): Promise<LawConfigRowRecord[]>;
  upsertLawConfig(row: LawConfigRowRecord): Promise<LawConfigRowRecord>;

  listNotifications(tenantId: string, userId: string, params: PaginationParams): Promise<PaginatedResult<NotificationRecord>>;
  createNotification(n: NotificationRecord): Promise<NotificationRecord>;
  markNotificationsRead(tenantId: string, userId: string, ids?: string[]): Promise<number>;

  appendAuditLog(entry: Omit<AuditLogRecord, 'seq' | 'prevHash' | 'hash'>, sha256: (s: string) => string): Promise<AuditLogRecord>;
  listAuditLogs(
    tenantId: string,
    params: PaginationParams & { actorId?: string; entityType?: string; entityId?: string; action?: string },
  ): Promise<PaginatedResult<AuditLogRecord>>;
  getAllAuditLogsForVerify(tenantId: string): Promise<AuditLogRecord[]>;

  saveRefreshToken(rt: RefreshTokenRecord): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshTokenFamily(tenantId: string, familyId: string, revokedAt: Instant): Promise<void>;
  revokeRefreshTokenById(id: string, revokedAt: Instant, replacedBy?: string): Promise<void>;

  createInvite(inv: InviteRecord): Promise<InviteRecord>;
  findInviteByTokenHash(tokenHash: string): Promise<InviteRecord | null>;
  markInviteUsed(id: string, usedAt: Instant): Promise<void>;
}

export interface TenantSettingsUpdate {
  roundingMode?: RoundingMode;
  closingDay?: number;
  weekStart?: number;
  legalHolidayWeekday?: number;
}
