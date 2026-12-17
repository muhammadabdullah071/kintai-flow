import {
  ForbiddenError,
  NotFoundError,
  PeriodLockedError,
  ValidationError,
} from '../../domain/errors/DomainError';
import { calculateEmployeePeriodPayroll } from '../../domain/labor/calculator';
import { WorkSession } from '../../domain/labor/types';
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
  PayrollPeriodRecord,
  PayrollSummaryRecord,
  RepositoryHub,
} from '../../domain/ports/repositories';
import { CsvEncoding, CsvLayout, exportPayrollCsv, PayrollCsvRow } from '../../infra/csv/payrollCsvExporter';

export class PayrollService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly lawConfig: LawConfigProvider,
    private readonly calendar: HolidayCalendar,
  ) {}

  private async listAllUsers(tenantId: string, storeId?: string) {
    const all: Awaited<ReturnType<RepositoryHub['listUsers']>>['data'] = [];
    for (let page = 1; ; page++) {
      const res = await this.repos.listUsers(tenantId, { page, pageSize: 100, storeId });
      all.push(...res.data);
      if (res.data.length < 100 || all.length >= res.meta.total) break;
    }
    return all;
  }

  private async listAllAttendance(
    tenantId: string,
    filter: Pick<Parameters<RepositoryHub['listAttendance']>[1], 'from' | 'to' | 'storeId' | 'userId'>,
  ) {
    const all: Awaited<ReturnType<RepositoryHub['listAttendance']>>['data'] = [];
    for (let page = 1; ; page++) {
      const res = await this.repos.listAttendance(tenantId, { ...filter, page, pageSize: 100 });
      all.push(...res.data);
      if (res.data.length < 100 || all.length >= res.meta.total) break;
    }
    return all;
  }

  private assertPeriodAccess(ctx: RequestContext, period: PayrollPeriodRecord): void {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    if (ctx.role === 'MANAGER') {
      if (!period.storeId || !ctx.storeIds.includes(period.storeId)) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
    }
  }

  async listPeriods(ctx: RequestContext, storeId?: string): Promise<PayrollPeriodRecord[]> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    if (ctx.role === 'MANAGER' && storeId && !ctx.storeIds.includes(storeId)) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
    const periods = await this.repos.listPayrollPeriods(ctx.tenantId, storeId);
    if (ctx.role === 'MANAGER') {
      return periods.filter((p) => p.storeId !== null && ctx.storeIds.includes(p.storeId));
    }
    return periods;
  }

  async calculatePeriod(ctx: RequestContext, periodId: string): Promise<PayrollSummaryRecord[]> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const period = await this.repos.findPayrollPeriodById(ctx.tenantId, periodId);
    if (!period) throw new NotFoundError();
    this.assertPeriodAccess(ctx, period);
    if (period.status !== 'OPEN') throw new PeriodLockedError(periodId);

    const tenant = await this.repos.findTenantById(ctx.tenantId);
    if (!tenant) throw new NotFoundError();

    const users = await this.listAllUsers(ctx.tenantId, period.storeId ?? undefined);

    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, period.startDate);
    const summaries: PayrollSummaryRecord[] = [];

    for (const user of users) {
      const attendance = await this.listAllAttendance(ctx.tenantId, {
        userId: user.id,
        from: period.startDate,
        to: period.endDate,
        storeId: period.storeId ?? undefined,
      });

      const closedRecords = attendance.filter((a) => a.clockOutAt !== null);
      const sessions: WorkSession[] = await Promise.all(
        closedRecords.map(async (a) => {
          const breaks = await this.repos.listBreaks(ctx.tenantId, a.id);
          const wage = await this.repos.getEffectiveWageYen(ctx.tenantId, user.id, a.businessDate);
          const isHol = await this.calendar.isLegalHoliday(ctx.tenantId, a.businessDate);
          return {
            id: a.id,
            employeeId: user.id,
            start: a.clockInAt,
            end: a.clockOutAt!,
            breaks: breaks.filter((b) => b.endAt !== null).map((b) => ({ start: b.startAt, end: b.endAt! })),
            isLegalHoliday: isHol,
            hourlyYen: wage,
          };
        }),
      );

      const calc = calculateEmployeePeriodPayroll(sessions, cfg, {
        timeZone: tenant.timezone,
        weekStart: tenant.weekStart,
        roundingMode: tenant.roundingMode,
      });

      // Add transportation allowance
      const allowances = await this.repos.listAllowances(ctx.tenantId, user.id);
      let transportYen = 0;
      const workDays = calc.dayResults.length;
      for (const al of allowances) {
        if (al.type === 'TRANSPORT') {
          const raw = al.unit === 'PER_DAY' ? al.amountYen * workDays : al.amountYen;
          transportYen += al.capYen ? Math.min(raw, al.capYen) : raw;
        }
      }

      const summaryId = this.ids.uuid();
      const lines: {
        id: string;
        tenantId: string;
        summaryId: string;
        code: string;
        minutes: number;
        rate: number;
        amountYen: number;
        details: Record<string, unknown>;
      }[] = calc.lines.map((l) => ({
        id: this.ids.uuid(),
        tenantId: ctx.tenantId,
        summaryId,
        code: l.code,
        minutes: l.minutes,
        rate: l.rate,
        amountYen: l.amountYen,
        details: { contributingDates: l.contributingDates ?? [] },
      }));

      if (transportYen > 0) {
        lines.push({
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          summaryId,
          code: 'TRANSPORT',
          minutes: workDays * 60,
          rate: 1,
          amountYen: transportYen,
          details: { workDays },
        });
      }

      const grossYen = calc.totalGrossYen + transportYen;
      const summary: PayrollSummaryRecord = {
        id: summaryId,
        tenantId: ctx.tenantId,
        periodId,
        userId: user.id,
        totals: {
          workDays,
          netMinutes: calc.dayResults.reduce((a, d) => a + d.netMinutes, 0),
          nightMinutes: calc.dayResults.reduce((a, d) => a + d.nightMinutes, 0),
          otMinutes: calc.dayResults.reduce((a, d) => a + d.statutoryOvertimeMinutes, 0),
          holidayMinutes: calc.dayResults.reduce((a, d) => a + d.legalHolidayMinutes, 0),
          over60Minutes: calc.dayResults.reduce((a, d) => a + d.over60hMinutes, 0),
          dayResults: calc.dayResults,
        },
        grossYen,
        status: 'DRAFT',
        version: 1,
        calcHash: this.hasher.sha256(JSON.stringify(lines)),
        lines,
      };

      await this.repos.upsertPayrollSummary(summary);
      summaries.push(summary);
    }

    return summaries;
  }

  async getSummaries(ctx: RequestContext, periodId: string): Promise<PayrollSummaryRecord[]> {
    const period = await this.repos.findPayrollPeriodById(ctx.tenantId, periodId);
    if (!period) throw new NotFoundError();
    if (ctx.role !== 'STAFF') this.assertPeriodAccess(ctx, period);
    return this.repos.listPayrollSummaries(
      ctx.tenantId,
      periodId,
      ctx.role === 'STAFF' ? ctx.userId : undefined,
    );
  }

  async explainSummary(ctx: RequestContext, summaryId: string): Promise<{
    summary: PayrollSummaryRecord;
    dayBreakdown: unknown;
  }> {
    const summary = await this.repos.findPayrollSummaryById(ctx.tenantId, summaryId);
    if (!summary) throw new NotFoundError();
    if (ctx.role === 'STAFF' && summary.userId !== ctx.userId) throw new ForbiddenError();
    if (ctx.role === 'MANAGER') {
      const period = await this.repos.findPayrollPeriodById(ctx.tenantId, summary.periodId);
      if (period) this.assertPeriodAccess(ctx, period);
    }
    return {
      summary,
      dayBreakdown: summary.totals.dayResults ?? [],
    };
  }

  async confirmPeriod(ctx: RequestContext, periodId: string): Promise<PayrollPeriodRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const period = await this.repos.findPayrollPeriodById(ctx.tenantId, periodId);
    if (!period) throw new NotFoundError();
    this.assertPeriodAccess(ctx, period);
    if (period.status !== 'OPEN') throw new PeriodLockedError(periodId);

    const nowIso = this.clock.nowIso();
    return this.uow.withTransaction(async () => {
      // Lock attendance records inside the period
      const attendance = await this.listAllAttendance(ctx.tenantId, {
        from: period.startDate,
        to: period.endDate,
        storeId: period.storeId ?? undefined,
      });
      for (const a of attendance) {
        await this.repos.updateAttendance(ctx.tenantId, a.id, { status: 'LOCKED' });
      }

      const updated = await this.repos.updatePayrollPeriod(ctx.tenantId, periodId, {
        status: 'CONFIRMED',
        confirmedBy: ctx.userId,
        confirmedAt: nowIso,
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'PAYROLL_CONFIRM',
          entityType: 'payroll_period',
          entityId: periodId,
          before: { status: period.status },
          after: { status: 'CONFIRMED' },
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );
      return updated;
    });
  }

  async reopenPeriod(ctx: RequestContext, periodId: string, reason: string): Promise<PayrollPeriodRecord> {
    if (ctx.role !== 'OWNER') throw new ForbiddenError('errors.ownerOnly', 'Only Owner can reopen a confirmed period');
    if (!reason || !reason.trim()) {
      throw new ValidationError('errors.reasonRequired', 'Reopen reason is required');
    }
    const period = await this.repos.findPayrollPeriodById(ctx.tenantId, periodId);
    if (!period) throw new NotFoundError();
    if (period.status !== 'CONFIRMED') {
      throw new ValidationError('errors.periodNotConfirmed', 'Only a confirmed period can be reopened', {
        status: period.status,
      });
    }

    const nowIso = this.clock.nowIso();
    return this.uow.withTransaction(async () => {
      const attendance = await this.listAllAttendance(ctx.tenantId, {
        from: period.startDate,
        to: period.endDate,
        storeId: period.storeId ?? undefined,
      });
      for (const a of attendance) {
        if (a.status === 'LOCKED') {
          await this.repos.updateAttendance(ctx.tenantId, a.id, { status: 'APPROVED' });
        }
      }

      const updated = await this.repos.updatePayrollPeriod(ctx.tenantId, periodId, {
        status: 'OPEN',
        confirmedBy: null,
        confirmedAt: null,
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'PAYROLL_REOPEN',
          entityType: 'payroll_period',
          entityId: periodId,
          before: { status: period.status },
          after: { status: 'OPEN' },
          reason,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );
      return updated;
    });
  }

  async exportCsv(
    ctx: RequestContext,
    periodId: string,
    encoding: CsvEncoding,
    layout: CsvLayout,
    lang: 'en' | 'ja',
  ) {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const period = await this.repos.findPayrollPeriodById(ctx.tenantId, periodId);
    if (!period) throw new NotFoundError();
    this.assertPeriodAccess(ctx, period);

    const summaries = await this.repos.listPayrollSummaries(ctx.tenantId, periodId);
    const store = period.storeId ? await this.repos.findStoreById(ctx.tenantId, period.storeId) : null;

    const csvRows: PayrollCsvRow[] = [];
    for (const s of summaries) {
      const u = await this.repos.findUserById(ctx.tenantId, s.userId);
      const lineAmount = (code: string) =>
        s.lines.filter((l) => l.code === code).reduce((acc, l) => acc + l.amountYen, 0);

      csvRows.push({
        employeeNo: u?.employeeNo ?? 'EMP',
        nameJa: u ? `${u.nameSei} ${u.nameMei}` : s.userId,
        nameEn: u?.romaji ?? s.userId,
        storeName: store ? (lang === 'ja' ? store.nameJa : store.nameEn) : 'All Stores',
        workDays: Number(s.totals.workDays ?? 0),
        netMinutes: Number(s.totals.netMinutes ?? 0),
        otMinutes: Number(s.totals.otMinutes ?? 0),
        nightMinutes: Number(s.totals.nightMinutes ?? 0),
        holidayMinutes: Number(s.totals.holidayMinutes ?? 0),
        over60Minutes: Number(s.totals.over60Minutes ?? 0),
        baseYen: lineAmount('BASE'),
        otYen: lineAmount('OT'),
        nightYen: lineAmount('NIGHT'),
        holidayYen: lineAmount('HOLIDAY'),
        over60Yen: lineAmount('OVER60'),
        transportYen: lineAmount('TRANSPORT'),
        leaveYen: lineAmount('LEAVE'),
        adjustmentYen: lineAmount('ADJUSTMENT'),
        grossYen: s.grossYen,
      });
    }

    return exportPayrollCsv({
      rows: csvRows,
      periodYm: period.startDate.slice(0, 7).replace('-', ''),
      storeCode: store?.code ?? 'all',
      encoding,
      layout,
      lang,
    });
  }
}
