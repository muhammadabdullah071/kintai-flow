import {
  ForbiddenError,
  NotFoundError,
  PeriodLockedError,
  ValidationError,
} from '../../domain/errors/DomainError';
import { addDaysToLocalDate, toZoneParts } from '../../domain/labor/calculator';
import { EmployeeProfile, ShiftInput } from '../../domain/labor/types';
import { validateSchedule, ValidateScheduleOutput } from '../../domain/labor/validator';
import {
  Clock,
  Hasher,
  HolidayCalendar,
  IdGenerator,
  LawConfigProvider,
  RequestContext,
  UnitOfWork,
} from '../../domain/ports';
import {
  AvailabilityEntryRecord,
  AvailabilityPeriodRecord,
  RepositoryHub,
  ShiftRecord,
  StaffingRequirementRecord,
} from '../../domain/ports/repositories';
import { Instant, LocalDate } from '../../domain/value-objects/types';

export interface NotificationDispatcher {
  notify(params: {
    tenantId: string;
    userId: string;
    type: string;
    params: Record<string, unknown>;
    entityType?: string;
    entityId?: string;
  }): Promise<void>;
}

export class ShiftService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly lawConfig: LawConfigProvider,
    private readonly calendar: HolidayCalendar,
    private readonly notifier?: NotificationDispatcher,
  ) {}

  private assertStoreAccess(ctx: RequestContext, storeId: string): void {
    if (ctx.role === 'MANAGER' && !ctx.storeIds.includes(storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
  }

  async listShifts(
    ctx: RequestContext,
    filter: { from?: Instant; to?: Instant; storeId?: string; userId?: string },
  ): Promise<ShiftRecord[]> {
    if (ctx.role === 'STAFF') {
      return this.repos.listShifts(ctx.tenantId, {
        ...filter,
        userId: ctx.userId,
        publishedOnly: true,
      });
    }
    const shifts = await this.repos.listShifts(ctx.tenantId, {
      ...filter,
      publishedOnly: false,
    });
    if (ctx.role === 'MANAGER') {
      return shifts.filter((s) => ctx.storeIds.includes(s.storeId));
    }
    return shifts;
  }

  async createShift(
    ctx: RequestContext,
    input: {
      storeId: string;
      userId: string | null;
      positionId: string | null;
      startAt: Instant;
      endAt: Instant;
      plannedBreakMin: number;
      note?: string;
    },
  ): Promise<ShiftRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const store = await this.repos.findStoreById(ctx.tenantId, input.storeId);
    if (!store) throw new NotFoundError();
    if (ctx.role === 'MANAGER' && !ctx.storeIds.includes(input.storeId)) {
      throw new ForbiddenError();
    }

    const startMs = Date.parse(input.startAt);
    const endMs = Date.parse(input.endAt);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs >= endMs) {
      throw new ValidationError('errors.invalidShiftRange', 'startAt must be before endAt');
    }
    if (endMs - startMs > 16 * 3600000) {
      throw new ValidationError('errors.shiftTooLong', 'Shift cannot exceed 16 hours');
    }

    if (input.userId) {
      const emp = await this.repos.findUserById(ctx.tenantId, input.userId);
      if (!emp) throw new NotFoundError();
      if (emp.status !== 'ACTIVE') {
        throw new ValidationError('errors.employeeInactive', 'Employee is not active');
      }
      if (!emp.storeIds.includes(input.storeId)) {
        throw new ValidationError('errors.employeeNotInStore', 'Employee is not assigned to this store');
      }
    }

    const shift: ShiftRecord = {
      id: this.ids.uuid(),
      tenantId: ctx.tenantId,
      storeId: input.storeId,
      userId: input.userId,
      positionId: input.positionId,
      startAt: input.startAt,
      endAt: input.endAt,
      plannedBreakMin: input.plannedBreakMin,
      note: input.note ?? '',
      status: 'DRAFT',
      version: 1,
      publishedAt: null,
      publishedVersion: null,
    };

    return this.uow.withTransaction(async () => {
      const created = await this.repos.createShift(shift);
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'SHIFT_CREATE',
          entityType: 'shift',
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

  async updateShift(
    ctx: RequestContext,
    shiftId: string,
    expectedVersion: number,
    patch: {
      userId?: string | null;
      positionId?: string | null;
      startAt?: Instant;
      endAt?: Instant;
      plannedBreakMin?: number;
      note?: string;
    },
  ): Promise<ShiftRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const existing = await this.repos.findShiftById(ctx.tenantId, shiftId);
    if (!existing) throw new NotFoundError();
    if (existing.status === 'LOCKED') throw new PeriodLockedError('locked');
    if (ctx.role === 'MANAGER' && !ctx.storeIds.includes(existing.storeId)) {
      throw new ForbiddenError();
    }

    const nextStart = patch.startAt ?? existing.startAt;
    const nextEnd = patch.endAt ?? existing.endAt;
    const nextStartMs = Date.parse(nextStart);
    const nextEndMs = Date.parse(nextEnd);
    if (Number.isNaN(nextStartMs) || Number.isNaN(nextEndMs) || nextStartMs >= nextEndMs) {
      throw new ValidationError('errors.invalidShiftRange', 'startAt must be before endAt');
    }
    if (nextEndMs - nextStartMs > 16 * 3600000) {
      throw new ValidationError('errors.shiftTooLong', 'Shift cannot exceed 16 hours');
    }
    const nextUserId = patch.userId !== undefined ? patch.userId : existing.userId;
    if (nextUserId) {
      const emp = await this.repos.findUserById(ctx.tenantId, nextUserId);
      if (!emp) throw new NotFoundError();
      if (emp.status !== 'ACTIVE') {
        throw new ValidationError('errors.employeeInactive', 'Employee is not active');
      }
      if (!emp.storeIds.includes(existing.storeId)) {
        throw new ValidationError('errors.employeeNotInStore', 'Employee is not assigned to this store');
      }
    }

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateShift(ctx.tenantId, shiftId, expectedVersion, patch);
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'SHIFT_UPDATE',
          entityType: 'shift',
          entityId: shiftId,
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

  async cancelShift(ctx: RequestContext, shiftId: string): Promise<void> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const existing = await this.repos.findShiftById(ctx.tenantId, shiftId);
    if (!existing) throw new NotFoundError();
    if (existing.status === 'LOCKED') throw new PeriodLockedError('locked');
    this.assertStoreAccess(ctx, existing.storeId);

    await this.uow.withTransaction(async () => {
      const updated = await this.repos.updateShift(ctx.tenantId, shiftId, existing.version, {
        status: 'CANCELLED',
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'SHIFT_CANCEL',
          entityType: 'shift',
          entityId: shiftId,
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
    });
  }

  async validateRange(
    ctx: RequestContext,
    storeId: string,
    from: Instant,
    to: Instant,
    overrideShifts?: ShiftRecord[],
  ): Promise<ValidateScheduleOutput> {
    const tenant = await this.repos.findTenantById(ctx.tenantId);
    if (!tenant) throw new NotFoundError();
    const store = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!store) throw new NotFoundError();
    this.assertStoreAccess(ctx, storeId);

    const shifts =
      overrideShifts ?? (await this.repos.listShifts(ctx.tenantId, { storeId, from, to }));
    const users: Awaited<ReturnType<RepositoryHub['listUsers']>>['data'] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listUsers(ctx.tenantId, { page, pageSize: 100 });
      users.push(...res.data);
      if (res.data.length === 0 || users.length >= res.meta.total) break;
    }

    const businessDate = toZoneParts(from, tenant.timezone).localDate;
    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, businessDate);

    const employees: EmployeeProfile[] = await Promise.all(
      users.map(async (u) => ({
        id: u.id,
        birthDate: u.birthDate,
        hourlyYen: await this.repos.getEffectiveWageYen(ctx.tenantId, u.id, businessDate),
        prefecture: store.prefecture,
        isStudentVisa: u.isStudentVisa,
        studentWeeklyLimitMinutes: u.studentWeeklyLimitMin ?? undefined,
        contractedDaysPerWeek: u.contractedDaysPerWeek,
        incomeWallTargetYen: u.incomeWallTargetYen ?? undefined,
      })),
    );

    const shiftInputs: ShiftInput[] = await Promise.all(
      shifts.map(async (s) => {
        const d = toZoneParts(s.startAt, tenant.timezone).localDate;
        const isHol = await this.calendar.isLegalHoliday(ctx.tenantId, d);
        return {
          id: s.id,
          employeeId: s.userId,
          storeId: s.storeId,
          start: s.startAt,
          end: s.endAt,
          plannedBreakMinutes: s.plannedBreakMin,
          isLegalHoliday: isHol,
          status: s.status,
        };
      }),
    );

    return validateSchedule({
      shifts: shiftInputs,
      employees,
      history: {
        monthOvertimeMinutesByEmployee: {},
        yearOvertimeMinutesByEmployee: {},
        specialMonthsUsedByEmployee: {},
        recentWorkedDatesByEmployee: {},
        lastShiftEndByEmployee: {},
      },
      config: cfg,
      now: this.clock.nowIso(),
      options: {
        timeZone: tenant.timezone,
        weekStart: tenant.weekStart,
        roundingMode: tenant.roundingMode,
      },
    });
  }

  async publishSchedule(
    ctx: RequestContext,
    storeId: string,
    from: Instant,
    to: Instant,
  ): Promise<{ publishedCount: number; versionId: string }> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const validation = await this.validateRange(ctx, storeId, from, to);
    if (!validation.canPublish) {
      throw new ValidationError('errors.scheduleHasViolations', 'Cannot publish schedule with compliance errors', {
        errors: validation.errors,
        warnings: validation.warnings,
      });
    }

    const shifts = await this.repos.listShifts(ctx.tenantId, { storeId, from, to });
    const drafts = shifts.filter((s) => s.status === 'DRAFT');
    const nowIso = this.clock.nowIso();
    const versionId = this.ids.uuid();

    return this.uow.withTransaction(async () => {
      const notifiedUsers = new Set<string>();
      for (const s of drafts) {
        await this.repos.updateShift(ctx.tenantId, s.id, s.version, {
          status: 'PUBLISHED',
          publishedAt: nowIso,
          publishedVersion: s.version + 1,
        });
        if (s.userId) notifiedUsers.add(s.userId);
      }

      const tenant = (await this.repos.findTenantById(ctx.tenantId))!;
      const weekStart = toZoneParts(from, tenant.timezone).localDate;
      await this.repos.saveShiftVersion({
        id: versionId,
        tenantId: ctx.tenantId,
        storeId,
        weekStart,
        snapshot: drafts,
        publishedBy: ctx.userId,
        createdAt: nowIso,
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'SCHEDULE_PUBLISH',
          entityType: 'shift_version',
          entityId: versionId,
          before: null,
          after: { storeId, from, to, count: drafts.length },
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );

      for (const uid of notifiedUsers) {
        await this.notifier?.notify({
          tenantId: ctx.tenantId,
          userId: uid,
          type: 'SHIFT_PUBLISHED',
          params: { storeId, from, to },
          entityType: 'shift_version',
          entityId: versionId,
        });
      }

      return { publishedCount: drafts.length, versionId };
    });
  }

  async copyWeek(
    ctx: RequestContext,
    storeId: string,
    sourceFrom: Instant,
    sourceTo: Instant,
    targetOffsetDays = 7,
  ): Promise<{ createdCount: number; conflicts: string[] }> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const store = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!store) throw new NotFoundError('errors.storeNotFound', 'Store not found');
    this.assertStoreAccess(ctx, storeId);
    const sourceShifts = await this.repos.listShifts(ctx.tenantId, {
      storeId,
      from: sourceFrom,
      to: sourceTo,
    });

    const shiftMs = targetOffsetDays * 86400000;
    let createdCount = 0;
    const conflicts: string[] = [];
    const targetFrom = new Date(Date.parse(sourceFrom) + shiftMs).toISOString();
    const targetTo = new Date(Date.parse(sourceTo) + shiftMs).toISOString();
    const existingTargets = await this.repos.listShifts(ctx.tenantId, {
      storeId,
      from: targetFrom,
      to: targetTo,
    });

    for (const s of sourceShifts) {
      if (s.status === 'CANCELLED') continue;
      const nextStart = new Date(Date.parse(s.startAt) + shiftMs).toISOString();
      const nextEnd = new Date(Date.parse(s.endAt) + shiftMs).toISOString();
      const duplicate = existingTargets.some(
        (t) =>
          t.status !== 'CANCELLED' &&
          t.startAt === nextStart &&
          t.endAt === nextEnd &&
          (t.userId ?? null) === (s.userId ?? null),
      );
      if (duplicate) {
        conflicts.push(s.id);
        continue;
      }
      try {
        const created = await this.repos.createShift({
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          storeId: s.storeId,
          userId: s.userId,
          positionId: s.positionId,
          startAt: nextStart,
          endAt: nextEnd,
          plannedBreakMin: s.plannedBreakMin,
          note: s.note,
          status: 'DRAFT',
          version: 1,
          publishedAt: null,
          publishedVersion: null,
        });
        existingTargets.push(created);
        createdCount += 1;
      } catch {
        conflicts.push(s.id);
      }
    }

    return { createdCount, conflicts };
  }

  async smartFillPreview(
    ctx: RequestContext,
    storeId: string,
    from: Instant,
    to: Instant,
  ): Promise<{
    suggestions: { shiftId: string; suggestedUserId: string; userName: string; reason: string }[];
  }> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const store = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!store) throw new NotFoundError('errors.storeNotFound', 'Store not found');
    this.assertStoreAccess(ctx, storeId);
    const shifts = await this.repos.listShifts(ctx.tenantId, { storeId, from, to });
    const openShifts = shifts.filter((s) => s.userId === null && s.status !== 'CANCELLED');
    const staffPage = await this.repos.listUsers(ctx.tenantId, { page: 1, pageSize: 100, storeId });
    const staff = staffPage.data.filter((u) => u.status === 'ACTIVE' && u.role === 'STAFF');

    const suggestions: { shiftId: string; suggestedUserId: string; userName: string; reason: string }[] = [];
    for (const open of openShifts) {
      // Score candidates by lowest scheduled hours & zero overlap
      let bestUser: (typeof staff)[number] | null = null;
      let bestHours = Infinity;
      for (const candidate of staff) {
        const candidateShifts = shifts.filter((s) => s.userId === candidate.id && s.status !== 'CANCELLED');
        const overlaps = candidateShifts.some(
          (cs) => Math.max(Date.parse(cs.startAt), Date.parse(open.startAt)) < Math.min(Date.parse(cs.endAt), Date.parse(open.endAt)),
        );
        if (overlaps) continue;
        const totalMin = candidateShifts.reduce(
          (acc, cs) => acc + (Date.parse(cs.endAt) - Date.parse(cs.startAt)) / 60000,
          0,
        );
        if (totalMin < bestHours) {
          bestHours = totalMin;
          bestUser = candidate;
        }
      }
      if (bestUser) {
        suggestions.push({
          shiftId: open.id,
          suggestedUserId: bestUser.id,
          userName: `${bestUser.nameSei} ${bestUser.nameMei}`,
          reason: `Lowest scheduled hours (${Math.round(bestHours / 60)}h) with no conflict`,
        });
      }
    }

    return { suggestions };
  }

  async getCoverage(
    ctx: RequestContext,
    storeId: string,
    from: Instant,
    to: Instant,
  ): Promise<{
    requirements: StaffingRequirementRecord[];
    scheduledByDayHour: Record<string, number>;
  }> {
    const store = await this.repos.findStoreById(ctx.tenantId, storeId);
    if (!store) throw new NotFoundError('errors.storeNotFound', 'Store not found');
    this.assertStoreAccess(ctx, storeId);
    const requirements = await this.repos.listStaffingRequirements(ctx.tenantId, storeId);
    const shifts = await this.repos.listShifts(ctx.tenantId, { storeId, from, to });
    const scheduledByDayHour: Record<string, number> = {};

    for (const s of shifts) {
      if (s.status === 'CANCELLED') continue;
      const parts = toZoneParts(s.startAt, 'Asia/Tokyo');
      const startH = Math.floor(parts.minuteOfDay / 60);
      const durH = Math.max(1, Math.ceil((Date.parse(s.endAt) - Date.parse(s.startAt)) / 3600000));
      for (let h = startH; h < Math.min(24, startH + durH); h++) {
        const key = `${parts.localDate}:${h}`;
        scheduledByDayHour[key] = (scheduledByDayHour[key] ?? 0) + 1;
      }
    }
    return { requirements, scheduledByDayHour };
  }

  async listAvailabilityPeriods(ctx: RequestContext, storeId?: string): Promise<AvailabilityPeriodRecord[]> {
    if (storeId && ctx.role !== 'OWNER' && !ctx.storeIds.includes(storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
    const periods = await this.repos.listAvailabilityPeriods(ctx.tenantId, storeId);
    if (ctx.role === 'OWNER') return periods;
    return periods.filter((p) => ctx.storeIds.includes(p.storeId));
  }

  async submitAvailability(
    ctx: RequestContext,
    input: {
      periodId: string;
      entries: { date: LocalDate; kind: 'AVAILABLE' | 'PREFERRED' | 'UNAVAILABLE'; startTime: string; endTime: string; note?: string }[];
    },
  ): Promise<AvailabilityEntryRecord[]> {
    const periods = await this.repos.listAvailabilityPeriods(ctx.tenantId);
    const period = periods.find((p) => p.id === input.periodId);
    if (!period) throw new NotFoundError('errors.periodNotFound', 'Availability period not found');
    if (ctx.role !== 'OWNER' && !ctx.storeIds.includes(period.storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
    for (const e of input.entries) {
      if (e.date < period.startDate || e.date > period.endDate) {
        throw new ValidationError('errors.availabilityDateOutOfRange', 'Date is outside the availability period', {
          date: e.date,
          startDate: period.startDate,
          endDate: period.endDate,
        });
      }
      if (e.kind !== 'UNAVAILABLE' && !(e.startTime < e.endTime)) {
        throw new ValidationError('errors.invalidTimeRange', 'startTime must be before endTime');
      }
    }
    const results: AvailabilityEntryRecord[] = [];
    for (const e of input.entries) {
      const saved = await this.repos.upsertAvailabilityEntry({
        id: this.ids.uuid(),
        tenantId: ctx.tenantId,
        periodId: input.periodId,
        userId: ctx.userId,
        date: e.date,
        kind: e.kind,
        startTime: e.startTime,
        endTime: e.endTime,
        note: e.note ?? '',
      });
      results.push(saved);
    }
    return results;
  }

  async getMyShifts(ctx: RequestContext, from?: Instant, to?: Instant): Promise<{
    shifts: ShiftRecord[];
    totalMinutes: number;
    weekStart: LocalDate;
  }> {
    const shifts = await this.repos.listShifts(ctx.tenantId, {
      userId: ctx.userId,
      from,
      to,
      publishedOnly: true,
    });
    const totalMinutes = shifts.reduce(
      (acc, s) => acc + Math.max(0, Math.floor((Date.parse(s.endAt) - Date.parse(s.startAt)) / 60000) - s.plannedBreakMin),
      0,
    );
    const weekStart = addDaysToLocalDate(this.clock.nowIso().slice(0, 10), 0);
    return { shifts, totalMinutes, weekStart };
  }
}
