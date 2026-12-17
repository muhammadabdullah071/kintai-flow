import { ClockActionType, ClockState, transitionClockState } from '../../domain/attendance/stateMachine';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PeriodLockedError,
  ValidationError,
} from '../../domain/errors/DomainError';
import { calculateEmployeePeriodPayroll, toZoneParts } from '../../domain/labor/calculator';
import {
  Clock,
  Hasher,
  HolidayCalendar,
  IdGenerator,
  LawConfigProvider,
  PaginatedResult,
  PaginationParams,
  RequestContext,
  UnitOfWork,
} from '../../domain/ports';
import {
  AttendanceBreakRecord,
  AttendanceRecord,
  RepositoryHub,
} from '../../domain/ports/repositories';
import { Instant, LocalDate } from '../../domain/value-objects/types';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export interface ClockActionInput {
  action: ClockActionType;
  idempotencyKey: string;
  clientReportedAt?: Instant;
  shiftId?: string;
  storeId?: string;
  lat?: number;
  lng?: number;
  source?: 'WEB' | 'KIOSK' | 'MANUAL';
}

export interface ClockActionResponse {
  replayed: boolean;
  state: ClockState;
  record: AttendanceRecord;
  breaks: AttendanceBreakRecord[];
}

export class AttendanceService {
  // Simple per-employee mutex promise chain to serialize concurrent clock actions safely
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly lawConfig: LawConfigProvider,
    private readonly calendar: HolidayCalendar,
  ) {}

  private async withUserLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    this.locks.set(key, run);
    try {
      return await run;
    } finally {
      if (this.locks.get(key) === run) {
        this.locks.delete(key);
      }
    }
  }

  async getState(ctx: RequestContext): Promise<{
    state: ClockState;
    openRecord: AttendanceRecord | null;
    breaks: AttendanceBreakRecord[];
  }> {
    const open = await this.repos.findOpenAttendance(ctx.tenantId, ctx.userId);
    if (!open) {
      return { state: 'IDLE', openRecord: null, breaks: [] };
    }
    const breaks = await this.repos.listBreaks(ctx.tenantId, open.id);
    const hasOpenBreak = breaks.some((b) => b.endAt === null);
    return {
      state: hasOpenBreak ? 'ON_BREAK' : 'WORKING',
      openRecord: open,
      breaks,
    };
  }

  async clockAction(ctx: RequestContext, input: ClockActionInput): Promise<ClockActionResponse> {
    if (!input.idempotencyKey) {
      throw new ValidationError('errors.missingIdempotencyKey', 'Idempotency-Key header is required');
    }

    const requestHash = this.hasher.sha256(
      JSON.stringify({
        userId: ctx.userId,
        action: input.action,
        shiftId: input.shiftId ?? null,
        storeId: input.storeId ?? null,
      }),
    );

    return this.withUserLock(`${ctx.tenantId}:${ctx.userId}`, async () => {
      let replayed = false;
      const result = await this.uow.withTransaction(async () => {
        const start = await this.repos.tryStartIdempotency({
          tenantId: ctx.tenantId,
          key: input.idempotencyKey,
          endpoint: '/attendance/clock',
          requestHash,
          status: 0,
          response: null,
          createdAt: this.clock.nowIso(),
        });

        if (!start.inserted && start.existing) {
          if (start.existing.requestHash !== requestHash) {
            throw new ValidationError(
              'errors.idempotencyMismatch',
              'Idempotency-Key reused with different request payload',
            );
          }
          if (start.existing.status === 0) {
            throw new ConflictError('errors.retryLater', 'Request in flight');
          }
          replayed = true;
          const stored = start.existing.response as ClockActionResponse;
          return { ...stored, replayed: true };
        }

        const tenant = await this.repos.findTenantById(ctx.tenantId);
        const tz = tenant?.timezone ?? 'Asia/Tokyo';
        const nowIso = this.clock.nowIso();

        const open = await this.repos.findOpenAttendance(ctx.tenantId, ctx.userId);
        const existingBreaks = open ? await this.repos.listBreaks(ctx.tenantId, open.id) : [];
        const currentState: ClockState = !open
          ? 'IDLE'
          : existingBreaks.some((b) => b.endAt === null)
            ? 'ON_BREAK'
            : 'WORKING';

        const nextState = transitionClockState(currentState, input.action);

        if (input.action === 'CLOCK_IN') {
          const user = await this.repos.findUserById(ctx.tenantId, ctx.userId);
          const storeId = input.storeId ?? ctx.storeIds[0] ?? user?.storeIds[0];
          if (!storeId) throw new ValidationError('errors.storeRequired', 'Store ID required');
          const store = await this.repos.findStoreById(ctx.tenantId, storeId);
          if (!store) throw new NotFoundError();
          if (ctx.role !== 'OWNER' && !ctx.storeIds.includes(storeId)) {
            throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
          }

          let geoDistanceM: number | null = null;
          const flags: string[] = [];
          if (
            store.geofenceMode !== 'OFF' &&
            store.lat !== null &&
            store.lng !== null &&
            input.lat !== undefined &&
            input.lng !== undefined
          ) {
            geoDistanceM = haversineMeters(store.lat, store.lng, input.lat, input.lng);
            if (geoDistanceM > store.geofenceRadiusM) {
              if (store.geofenceMode === 'BLOCK') {
                throw new ForbiddenError('errors.outsideGeofence', 'Outside store geofence');
              }
              flags.push('GEOFENCE_WARN');
            }
          }

          const businessDate = toZoneParts(nowIso, tz).localDate;
          // Anomaly detection against published shifts
          const dayShifts = await this.repos.listShifts(ctx.tenantId, {
            storeId,
            userId: ctx.userId,
            publishedOnly: true,
          });
          const matchingShift = input.shiftId
            ? dayShifts.find((s) => s.id === input.shiftId)
            : dayShifts.find((s) => toZoneParts(s.startAt, tz).localDate === businessDate);

          if (!matchingShift) {
            flags.push('UNSCHEDULED_ATTENDANCE');
          } else if (Date.parse(nowIso) - Date.parse(matchingShift.startAt) > 5 * 60000) {
            flags.push('LATE');
          }

          const created = await this.repos.createAttendance({
            id: this.ids.uuid(),
            tenantId: ctx.tenantId,
            storeId,
            userId: ctx.userId,
            shiftId: matchingShift?.id ?? null,
            businessDate,
            clockInAt: nowIso,
            clockOutAt: null,
            status: 'OPEN',
            source: input.source ?? 'WEB',
            clientReportedAt: input.clientReportedAt ?? null,
            geoDistanceM,
            flags,
            netMinutes: 0,
            nightMinutes: 0,
            otMinutes: 0,
            version: 1,
          });

          return { replayed: false, state: nextState, record: created, breaks: [] };
        }

        if (!open) throw new NotFoundError();

        if (input.action === 'BREAK_START') {
          const brk = await this.repos.createBreak({
            id: this.ids.uuid(),
            tenantId: ctx.tenantId,
            attendanceId: open.id,
            startAt: nowIso,
            endAt: null,
          });
          return {
            replayed: false,
            state: nextState,
            record: open,
            breaks: [...existingBreaks, brk],
          };
        }

        if (input.action === 'BREAK_END') {
          const activeBrk = existingBreaks.find((b) => b.endAt === null);
          if (!activeBrk) throw new ConflictError('errors.noOpenBreak', 'No active break');
          const updatedBrk = await this.repos.updateBreak(ctx.tenantId, activeBrk.id, { endAt: nowIso });
          const allBreaks = existingBreaks.map((b) => (b.id === activeBrk.id ? updatedBrk : b));
          return {
            replayed: false,
            state: nextState,
            record: open,
            breaks: allBreaks,
          };
        }

        // CLOCK_OUT: close any open break & compute exact labor minutes
        const finalizedBreaks: AttendanceBreakRecord[] = [];
        for (const b of existingBreaks) {
          if (b.endAt === null) {
            finalizedBreaks.push(await this.repos.updateBreak(ctx.tenantId, b.id, { endAt: nowIso }));
          } else {
            finalizedBreaks.push(b);
          }
        }

        const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, open.businessDate);
        const wage = await this.repos.getEffectiveWageYen(ctx.tenantId, ctx.userId, open.businessDate);
        const isHol = await this.calendar.isLegalHoliday(ctx.tenantId, open.businessDate);

        const calc = calculateEmployeePeriodPayroll(
          [
            {
              id: open.id,
              employeeId: ctx.userId,
              start: open.clockInAt,
              end: nowIso,
              breaks: finalizedBreaks.map((b) => ({ start: b.startAt, end: b.endAt! })),
              isLegalHoliday: isHol,
              hourlyYen: wage,
            },
          ],
          cfg,
          {
            timeZone: tz,
            weekStart: tenant?.weekStart ?? 0,
            roundingMode: tenant?.roundingMode ?? 'HALF_UP',
          },
        );

        const day = calc.dayResults[0];
        const nextFlags = [...open.flags];
        if (day?.violations.some((v) => v.code === 'BREAK_TOO_SHORT')) {
          nextFlags.push('BREAK_TOO_SHORT');
        }

        const closed = await this.repos.updateAttendance(ctx.tenantId, open.id, {
          clockOutAt: nowIso,
          status: 'PENDING_REVIEW',
          flags: [...new Set(nextFlags)],
          netMinutes: day?.netMinutes ?? 0,
          nightMinutes: day?.nightMinutes ?? 0,
          otMinutes: day?.statutoryOvertimeMinutes ?? 0,
        });

        return {
          replayed: false,
          state: nextState,
          record: closed,
          breaks: finalizedBreaks,
        };
      });

      if (!replayed) {
        await this.repos.completeIdempotency(ctx.tenantId, input.idempotencyKey, 200, result);
      }
      return result;
    });
  }

  async kioskClock(
    storeCode: string,
    employeeNo: string,
    pin: string,
    action: ClockActionType,
    idempotencyKey: string,
    locale: 'en' | 'ja' = 'ja',
  ): Promise<
    ClockActionResponse & {
      greeting: string;
      greetingEn: string;
      greetingJa: string;
      staffNameEn: string;
      staffNameJa: string;
      employeeId: string;
      storeId: string;
    }
  > {
    const store = await this.repos.findStoreByCode(storeCode);
    if (!store) throw new NotFoundError('errors.storeNotFound', 'Store not found');
    const user = await this.repos.findUserByEmployeeNo(store.tenantId, store.id, employeeNo);
    if (!user) throw new NotFoundError('errors.employeeNotFound', 'Employee not found at this store');
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenError('errors.employeeInactive', 'Employee is not active');
    }
    const ok = user.pinHash ? await this.hasher.verifyPassword(pin, user.pinHash) : false;
    if (!ok) throw new ForbiddenError('errors.invalidPin', 'Invalid kiosk PIN');

    const res = await this.clockAction(
      {
        tenantId: store.tenantId,
        userId: user.id,
        role: user.role,
        storeIds: user.storeIds,
        requestId: this.ids.uuid(),
      },
      {
        action,
        idempotencyKey,
        storeId: store.id,
        source: 'KIOSK',
      },
    );

    const jstTime = new Date().toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Tokyo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const staffNameEn = user.romaji || `${user.nameSei} ${user.nameMei}`;
    const staffNameJa = `${user.nameSei} ${user.nameMei}`;
    const actionEn =
      action === 'CLOCK_IN'
        ? 'Clocked In'
        : action === 'CLOCK_OUT'
          ? 'Clocked Out'
          : action === 'BREAK_START'
            ? 'Break Started'
            : 'Break Ended';
    const actionJa =
      action === 'CLOCK_IN'
        ? '出勤打刻'
        : action === 'CLOCK_OUT'
          ? '退勤打刻'
          : action === 'BREAK_START'
            ? '休憩開始'
            : '休憩終了';

    const greetingEn = `Hello, ${staffNameEn} — ${actionEn} at ${jstTime} JST (${store.nameEn})`;
    const greetingJa = `お疲れさまです、${staffNameJa}さん — ${actionJa} (${jstTime} JST / ${store.nameJa})`;

    return {
      ...res,
      greeting: locale === 'en' ? greetingEn : greetingJa,
      greetingEn,
      greetingJa,
      staffNameEn,
      staffNameJa,
      employeeId: user.id,
      storeId: store.id,
    };
  }

  async listAttendance(
    ctx: RequestContext,
    params: PaginationParams & {
      from?: LocalDate;
      to?: LocalDate;
      storeId?: string;
      userId?: string;
      flag?: string;
    },
  ): Promise<PaginatedResult<AttendanceRecord>> {
    if (ctx.role === 'MANAGER') {
      if (params.storeId && !ctx.storeIds.includes(params.storeId)) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
      return this.repos.listAttendance(ctx.tenantId, {
        ...params,
        storeIds: params.storeId ? undefined : ctx.storeIds,
      });
    }
    return this.repos.listAttendance(ctx.tenantId, {
      ...params,
      userId: ctx.role === 'STAFF' ? ctx.userId : params.userId,
    });
  }

  private assertCanManageRecord(ctx: RequestContext, record: AttendanceRecord): void {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    if (ctx.role === 'MANAGER' && !ctx.storeIds.includes(record.storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
  }

  async editTimestamps(
    ctx: RequestContext,
    attendanceId: string,
    input: { clockInAt?: Instant; clockOutAt?: Instant; reasonCode: string; reasonText: string },
  ): Promise<AttendanceRecord> {
    const existing = await this.repos.findAttendanceById(ctx.tenantId, attendanceId);
    if (!existing) throw new NotFoundError();
    this.assertCanManageRecord(ctx, existing);
    if (existing.status === 'LOCKED') throw new PeriodLockedError('locked');
    if (!input.reasonCode || !input.reasonText.trim()) {
      throw new ValidationError('errors.reasonRequired', 'Reason code and explanation are required');
    }

    const nextIn = input.clockInAt ?? existing.clockInAt;
    const nextOut = input.clockOutAt ?? existing.clockOutAt;
    if (nextOut && Date.parse(nextOut) <= Date.parse(nextIn)) {
      throw new ValidationError('errors.invalidRange', 'clockOutAt must be after clockInAt');
    }

    return this.uow.withTransaction(async () => {
      let netMinutes = existing.netMinutes;
      let nightMinutes = existing.nightMinutes;
      let otMinutes = existing.otMinutes;
      const tenant = await this.repos.findTenantById(ctx.tenantId);
      const tz = tenant?.timezone ?? 'Asia/Tokyo';
      const businessDate = toZoneParts(nextIn, tz).localDate;

      if (nextOut) {
        const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, businessDate);
        const wage = await this.repos.getEffectiveWageYen(ctx.tenantId, existing.userId, businessDate);
        const breaks = await this.repos.listBreaks(ctx.tenantId, existing.id);
        const isHol = await this.calendar.isLegalHoliday(ctx.tenantId, businessDate);
        const calc = calculateEmployeePeriodPayroll(
          [
            {
              id: existing.id,
              employeeId: existing.userId,
              start: nextIn,
              end: nextOut,
              breaks: breaks.filter((b) => b.endAt).map((b) => ({ start: b.startAt, end: b.endAt! })),
              isLegalHoliday: isHol,
              hourlyYen: wage,
            },
          ],
          cfg,
          {
            timeZone: tz,
            weekStart: tenant?.weekStart ?? 0,
            roundingMode: tenant?.roundingMode ?? 'HALF_UP',
          },
        );
        const d = calc.dayResults[0];
        if (d) {
          netMinutes = d.netMinutes;
          nightMinutes = d.nightMinutes;
          otMinutes = d.statutoryOvertimeMinutes;
        }
      }

      const updated = await this.repos.updateAttendance(ctx.tenantId, attendanceId, {
        clockInAt: nextIn,
        clockOutAt: nextOut,
        businessDate,
        netMinutes,
        nightMinutes,
        otMinutes,
        flags: [...new Set([...existing.flags, 'EDITED'])],
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'ATTENDANCE_EDIT',
          entityType: 'attendance',
          entityId: attendanceId,
          before: { clockInAt: existing.clockInAt, clockOutAt: existing.clockOutAt },
          after: { clockInAt: updated.clockInAt, clockOutAt: updated.clockOutAt },
          reason: `${input.reasonCode}: ${input.reasonText}`,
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

  async approveAttendance(ctx: RequestContext, attendanceId: string): Promise<AttendanceRecord> {
    const existing = await this.repos.findAttendanceById(ctx.tenantId, attendanceId);
    if (!existing) throw new NotFoundError();
    this.assertCanManageRecord(ctx, existing);
    if (existing.status === 'LOCKED') throw new PeriodLockedError('locked');

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateAttendance(ctx.tenantId, attendanceId, {
        status: 'APPROVED',
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'ATTENDANCE_APPROVE',
          entityType: 'attendance',
          entityId: attendanceId,
          before: { status: existing.status },
          after: { status: 'APPROVED' },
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
}
