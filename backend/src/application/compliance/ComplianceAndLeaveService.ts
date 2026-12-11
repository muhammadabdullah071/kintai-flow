import { verifyAuditChainRows } from '../../domain/audit/hashChain';
import { ForbiddenError, NotFoundError } from '../../domain/errors/DomainError';
import { projectIncomeWall } from '../../domain/income-wall/incomeWall';
import { evaluateLeaveBalance } from '../../domain/leave/leaveEngine';
import {
  Clock,
  Hasher,
  IdGenerator,
  LawConfigProvider,
  RequestContext,
  UnitOfWork,
} from '../../domain/ports';
import { RepositoryHub } from '../../domain/ports/repositories';
import { LocalDate } from '../../domain/value-objects/types';

export class ComplianceAndLeaveService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly lawConfig: LawConfigProvider,
  ) {}

  async verifyAuditChain(ctx: RequestContext) {
    if (ctx.role !== 'OWNER') throw new ForbiddenError();
    const rows = await this.repos.getAllAuditLogsForVerify(ctx.tenantId);
    return verifyAuditChainRows(
      ctx.tenantId,
      rows.map((r) => ({
        tenantId: r.tenantId,
        seq: r.seq,
        actorId: r.actorId,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        before: r.before,
        after: r.after,
        reason: r.reason,
        createdAtIso: r.createdAt,
        prevHash: r.prevHash,
        hash: r.hash,
      })),
      this.hasher.sha256,
    );
  }

  async getLeaveBalance(ctx: RequestContext, userId: string) {
    if (ctx.role === 'STAFF' && ctx.userId !== userId) throw new ForbiddenError();
    const user = await this.repos.findUserById(ctx.tenantId, userId);
    if (!user) throw new NotFoundError();
    const grants = await this.repos.listLeaveGrants(ctx.tenantId, userId);
    const usages = await this.repos.listLeaveUsages(ctx.tenantId, userId);
    const asOf = this.clock.nowIso().slice(0, 10);
    return {
      balance: evaluateLeaveBalance(grants, usages, asOf),
      grants,
      usages,
    };
  }

  async getIncomeWall(ctx: RequestContext, userId: string) {
    if (ctx.role === 'STAFF' && ctx.userId !== userId) throw new ForbiddenError();
    const user = await this.repos.findUserById(ctx.tenantId, userId);
    if (!user) throw new NotFoundError();
    const asOf = this.clock.nowIso().slice(0, 10);
    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, asOf);
    const hourlyYen = await this.repos.getEffectiveWageYen(ctx.tenantId, userId, asOf);

    const att = await this.repos.listAttendance(ctx.tenantId, {
      page: 1,
      pageSize: 100,
      userId,
      from: `${asOf.slice(0, 4)}-01-01`,
      to: asOf,
    });
    const ytdGrossYen = att.data.reduce(
      (acc, a) => acc + Math.round((a.netMinutes * hourlyYen) / 60),
      0,
    );

    const futureShifts = await this.repos.listShifts(ctx.tenantId, {
      userId,
      from: this.clock.nowIso(),
      publishedOnly: true,
    });
    const scheduledFutureEstimateYen = futureShifts.reduce((acc, s) => {
      const min = Math.max(0, Math.floor((Date.parse(s.endAt) - Date.parse(s.startAt)) / 60000) - s.plannedBreakMin);
      return acc + Math.round((min * hourlyYen) / 60);
    }, 0);

    return projectIncomeWall({
      ytdGrossYen,
      scheduledFutureEstimateYen,
      hourlyYen,
      personalTargetYen: user.incomeWallTargetYen ?? undefined,
      thresholds: cfg.incomeWallThresholds,
      asOfDate: asOf,
    });
  }

  async getComplianceSummary(ctx: RequestContext) {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const asOf = this.clock.nowIso().slice(0, 10);
    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, asOf);
    const usersPage = await this.repos.listUsers(ctx.tenantId, { page: 1, pageSize: 100 });
    const attPage = await this.repos.listAttendance(ctx.tenantId, { page: 1, pageSize: 100 });

    const breakWarnings = attPage.data.filter((a) => a.flags.includes('BREAK_TOO_SHORT')).length;
    const missingClockOuts = attPage.data.filter((a) => a.clockOutAt === null).length;

    const ot36 = usersPage.data.map((u) => {
      const userAtt = attPage.data.filter((a) => a.userId === u.id);
      const monthOt = userAtt.reduce((acc, a) => acc + a.otMinutes, 0);
      const percent = Math.round((monthOt / cfg.overtime36MonthlyStandard) * 100);
      return {
        userId: u.id,
        name: `${u.nameSei} ${u.nameMei}`,
        otMinutes: monthOt,
        limitMinutes: cfg.overtime36MonthlyStandard,
        percent,
      };
    });

    const penalty = breakWarnings * 4 + missingClockOuts * 3 + ot36.filter((o) => o.percent >= 80).length * 5;
    const score = Math.max(0, 100 - penalty);

    return {
      score,
      breakWarnings,
      missingClockOuts,
      ot36,
      lawConfigEffectiveFrom: cfg.effectiveFrom,
      lawConfigVerifiedOn: cfg.verifiedOn,
      lawConfigSourceUrl: cfg.sourceUrl,
    };
  }

  async listLawConfigVersions(ctx: RequestContext) {
    if (ctx.role !== 'OWNER' && ctx.role !== 'MANAGER') throw new ForbiddenError();
    const asOf = this.clock.nowIso().slice(0, 10);
    const resolved = await this.lawConfig.getConfigForDate(ctx.tenantId, asOf);
    const overrides = await this.repos.listLawConfig(ctx.tenantId);
    return { resolved, overrides };
  }

  async addLawConfigVersion(
    ctx: RequestContext,
    input: { key: string; value: unknown; effectiveFrom: LocalDate; sourceNote: string; sourceUrl: string },
  ) {
    if (ctx.role !== 'OWNER') throw new ForbiddenError();
    return this.uow.withTransaction(async () => {
      const row = await this.repos.upsertLawConfig({
        id: this.ids.uuid(),
        tenantId: ctx.tenantId,
        key: input.key,
        value: input.value,
        effectiveFrom: input.effectiveFrom,
        sourceNote: input.sourceNote,
        sourceUrl: input.sourceUrl,
        verifiedOn: this.clock.nowIso().slice(0, 10),
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'LAW_CONFIG_VERSION',
          entityType: 'law_config',
          entityId: row.id,
          before: null,
          after: row,
          reason: input.sourceNote,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: this.clock.nowIso(),
        },
        this.hasher.sha256,
      );
      return row;
    });
  }

  async getDashboardMetrics(ctx: RequestContext) {
    const stores = await this.repos.listStores(ctx.tenantId);
    const usersPage = await this.repos.listUsers(ctx.tenantId, { page: 1, pageSize: 100 });
    const attPage = await this.repos.listAttendance(ctx.tenantId, { page: 1, pageSize: 100 });
    const reqPage = await this.repos.listShiftRequests(ctx.tenantId, { page: 1, pageSize: 100 });
    const shifts = await this.repos.listShifts(ctx.tenantId, {});

    const onDutyNow = attPage.data.filter((a) => a.clockOutAt === null).length;
    const pendingRequests = reqPage.data.filter(
      (r) => r.status === 'PENDING_MANAGER' || r.status === 'PENDING_PEER',
    ).length;

    const totalBudget = stores.reduce((acc, s) => acc + s.monthlyLaborBudgetYen, 0);
    const estimatedLaborYen = attPage.data.reduce((acc, a) => acc + Math.round((a.netMinutes * 1300) / 60), 0);

    return {
      onDutyNow,
      totalStaff: usersPage.meta.total,
      todayShifts: shifts.length,
      pendingRequests,
      estimatedLaborYen,
      totalBudgetYen: totalBudget,
      storesCount: stores.length,
    };
  }
}
