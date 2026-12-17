import { DateTime } from 'luxon';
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
  UserEntity,
} from '../../domain/ports';
import { AttendanceRecord, RepositoryHub, ShiftRequestRecord, WageRateRecord } from '../../domain/ports/repositories';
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

  private assertCanViewUser(ctx: RequestContext, user: UserEntity): void {
    if (ctx.role === 'STAFF' && ctx.userId !== user.id) throw new ForbiddenError();
    if (
      ctx.role === 'MANAGER' &&
      ctx.userId !== user.id &&
      !user.storeIds.some((id) => ctx.storeIds.includes(id))
    ) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
  }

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
    const user = await this.repos.findUserById(ctx.tenantId, userId);
    if (!user) throw new NotFoundError();
    this.assertCanViewUser(ctx, user);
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
    const user = await this.repos.findUserById(ctx.tenantId, userId);
    if (!user) throw new NotFoundError();
    this.assertCanViewUser(ctx, user);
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
    const tenant = await this.repos.findTenantById(ctx.tenantId);
    const timeZone = tenant?.timezone || 'Asia/Tokyo';
    const asOf = DateTime.now().setZone(timeZone).toISODate() || this.clock.nowIso().slice(0, 10);
    const currentMonth = asOf.slice(0, 7);
    const cfg = await this.lawConfig.getConfigForDate(ctx.tenantId, asOf);
    const scope = ctx.role === 'MANAGER' ? { storeIds: ctx.storeIds } : {};
    const usersAll = await this.listAllUsers(ctx.tenantId, scope);
    const allAttendance = await this.listAllAttendance(ctx.tenantId, scope);

    const breakWarnings = allAttendance.filter((a) => a.flags.includes('BREAK_TOO_SHORT')).length;
    const missingClockOuts = allAttendance.filter(
      (a) => a.clockOutAt === null && a.businessDate < asOf,
    ).length;

    const ot36 = usersAll.map((u) => {
      const userAtt = allAttendance.filter(
        (a) => a.userId === u.id && a.businessDate.slice(0, 7) === currentMonth,
      );
      const monthOt = userAtt.reduce((acc, a) => acc + a.otMinutes, 0);
      const percent = Math.round((monthOt / cfg.overtime36MonthlyStandard) * 100);
      return {
        userId: u.id,
        employeeNo: u.employeeNo,
        name: `${u.nameSei} ${u.nameMei}`,
        nameSei: u.nameSei,
        nameMei: u.nameMei,
        romaji: u.romaji,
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

  private async listAttendanceInRange(
    tenantId: string,
    from: LocalDate,
    to: LocalDate,
    scope: { storeIds?: string[] },
  ): Promise<AttendanceRecord[]> {
    const all: AttendanceRecord[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listAttendance(tenantId, { page, pageSize: 100, from, to, ...scope });
      all.push(...res.data);
      if (all.length >= res.meta.total || res.data.length === 0) break;
    }
    return all;
  }

  private async listAllAttendance(
    tenantId: string,
    scope: { storeIds?: string[] },
  ): Promise<AttendanceRecord[]> {
    const all: AttendanceRecord[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listAttendance(tenantId, { page, pageSize: 100, ...scope });
      all.push(...res.data);
      if (all.length >= res.meta.total || res.data.length === 0) break;
    }
    return all;
  }

  private async listAllUsers(
    tenantId: string,
    scope: { storeIds?: string[] },
  ): Promise<UserEntity[]> {
    const all: UserEntity[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listUsers(tenantId, { page, pageSize: 100, ...scope });
      all.push(...res.data);
      if (res.data.length === 0 || all.length >= res.meta.total) break;
    }
    return all;
  }

  private async listAllRequests(
    tenantId: string,
    userIds?: string[],
  ): Promise<ShiftRequestRecord[]> {
    const all: ShiftRequestRecord[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.repos.listShiftRequests(tenantId, {
        page,
        pageSize: 100,
        ...(userIds ? { userIds } : {}),
      });
      all.push(...res.data);
      if (res.data.length === 0 || all.length >= res.meta.total) break;
    }
    return all;
  }

  async getDashboardMetrics(ctx: RequestContext) {
    const isManager = ctx.role === 'MANAGER';
    const tenant = await this.repos.findTenantById(ctx.tenantId);
    const timeZone = tenant?.timezone || 'Asia/Tokyo';
    const todayLocal = DateTime.now().setZone(timeZone);
    const today = todayLocal.toISODate() || DateTime.now().setZone('Asia/Tokyo').toISODate()!;
    const weekStart = todayLocal.minus({ days: 6 }).toISODate() || today;
    const trailingMonthStart = todayLocal.minus({ days: 29 }).toISODate() || today;
    const dayStartMs = todayLocal.startOf('day').toMillis();
    const dayEndMs = todayLocal.plus({ days: 1 }).startOf('day').toMillis();

    const allStores = await this.repos.listStores(ctx.tenantId);
    const stores = isManager ? allStores.filter((s) => ctx.storeIds.includes(s.id)) : allStores;
    const storeNameById = new Map(allStores.map((s) => [s.id, s]));
    const scope = isManager ? { storeIds: ctx.storeIds } : {};
    const allUsers = await this.listAllUsers(ctx.tenantId, {});
    const scopedUsers = isManager
      ? allUsers.filter((u) => u.storeIds.some((id) => ctx.storeIds.includes(id)))
      : allUsers;
    const userById = new Map(allUsers.map((u) => [u.id, u]));
    const todayAttendance = await this.listAttendanceInRange(ctx.tenantId, today, today, scope);
    const monthAttendance = await this.listAttendanceInRange(
      ctx.tenantId,
      trailingMonthStart,
      today,
      scope,
    );
    const weekAttendance = await this.listAttendanceInRange(ctx.tenantId, weekStart, today, scope);
    const allRequests = await this.listAllRequests(
      ctx.tenantId,
      isManager ? scopedUsers.map((u) => u.id) : undefined,
    );
    const allShifts = await this.repos.listShifts(ctx.tenantId, {});
    const shifts = isManager ? allShifts.filter((s) => ctx.storeIds.includes(s.storeId)) : allShifts;
    const todayShifts = shifts.filter(
      (s) => Date.parse(s.endAt) > dayStartMs && Date.parse(s.startAt) < dayEndMs,
    );

    const wagesByUser = new Map<string, WageRateRecord[]>();
    for (const u of allUsers) {
      wagesByUser.set(u.id, await this.repos.listWages(ctx.tenantId, u.id));
    }
    const hourlyWageFor = (userId: string, date: LocalDate): number => {
      const rows = wagesByUser.get(userId);
      if (!rows || rows.length === 0) return 0;
      let active: WageRateRecord | null = null;
      for (const row of rows) {
        if (row.effectiveFrom <= date && (!row.effectiveTo || row.effectiveTo >= date)) {
          if (!active || row.effectiveFrom > active.effectiveFrom) active = row;
        }
      }
      return active ? active.hourlyYen : 0;
    };
    const laborCostOf = (record: AttendanceRecord): number =>
      Math.round((record.netMinutes * hourlyWageFor(record.userId, record.businessDate)) / 60);

    const openByUser = new Map<string, AttendanceRecord>();
    for (const a of todayAttendance) {
      if (a.clockOutAt !== null) continue;
      const prev = openByUser.get(a.userId);
      if (!prev || a.clockInAt > prev.clockInAt) openByUser.set(a.userId, a);
    }
    const onDutyStaff = Array.from(openByUser.values()).map((a) => {
      const u = userById.get(a.userId);
      const store = storeNameById.get(a.storeId);
      return {
        id: a.userId,
        employeeNo: u?.employeeNo ?? '',
        nameSei: u?.nameSei ?? '',
        nameMei: u?.nameMei ?? '',
        romaji: u?.romaji ?? '',
        storeId: a.storeId,
        storeNameEn: store?.nameEn ?? '',
        storeNameJa: store?.nameJa ?? '',
        clockInAt: a.clockInAt,
      };
    });
    const onDutyNow = onDutyStaff.length;
    const pendingRequests = allRequests.filter(
      (r) => r.status === 'PENDING_MANAGER' || r.status === 'PENDING_PEER',
    ).length;

    const totalBudget = stores.reduce((acc, s) => acc + s.monthlyLaborBudgetYen, 0);
    const estimatedLaborYen = monthAttendance.reduce((acc, a) => acc + laborCostOf(a), 0);

    const weeklyCost = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = todayLocal.minus({ days: offset }).toISODate()!;
      const yen = weekAttendance
        .filter((a) => a.businessDate === date)
        .reduce((acc, a) => acc + laborCostOf(a), 0);
      weeklyCost.push({ date, yen });
    }

    const activeStaff = scopedUsers.filter((u) => u.role === 'STAFF' && u.status === 'ACTIVE');
    const toBrief = (u: UserEntity) => ({
      id: u.id,
      employeeNo: u.employeeNo,
      nameSei: u.nameSei,
      nameMei: u.nameMei,
      kanaSei: u.kanaSei,
      kanaMei: u.kanaMei,
      romaji: u.romaji,
      email: u.email,
      employmentType: u.employmentType,
      status: u.status,
    });
    const scopedManagers = scopedUsers.filter((u) => u.role === 'MANAGER' && u.status === 'ACTIVE');
    const currentManagerUser = isManager ? userById.get(ctx.userId) ?? null : null;
    const storesDetail = stores.map((s) => {
      const storeStaff = activeStaff.filter((u) => u.storeIds.includes(s.id));
      const storeManagers = scopedManagers.filter((u) => u.storeIds.includes(s.id));
      const primaryManager =
        storeManagers.find((m) => m.storeIds.length === 1) ?? storeManagers[0] ?? null;
      return {
        id: s.id,
        code: s.code,
        nameEn: s.nameEn,
        nameJa: s.nameJa,
        prefecture: s.prefecture,
        address: s.address,
        monthlyLaborBudgetYen: s.monthlyLaborBudgetYen,
        staffCount: storeStaff.length,
        onDutyCount: onDutyStaff.filter((o) => o.storeId === s.id).length,
        todayShiftCount: todayShifts.filter((sh) => sh.storeId === s.id).length,
        laborYen30d: monthAttendance
          .filter((a) => a.storeId === s.id)
          .reduce((acc, a) => acc + laborCostOf(a), 0),
        manager: primaryManager ? toBrief(primaryManager) : null,
        staff: storeStaff.map((u) => ({
          ...toBrief(u),
          onDuty: openByUser.has(u.id),
        })),
      };
    });

    return {
      onDutyNow,
      onDutyStaff,
      totalStaff: activeStaff.length,
      totalManagers: scopedManagers.length,
      managers: scopedManagers.map((m) => ({
        ...toBrief(m),
        storeIds: m.storeIds,
        storeNames: m.storeIds
          .map((id) => storeNameById.get(id)?.nameEn)
          .filter((name): name is string => Boolean(name)),
      })),
      currentManager: currentManagerUser ? toBrief(currentManagerUser) : null,
      todayShifts: todayShifts.length,
      pendingRequests,
      estimatedLaborYen,
      totalBudgetYen: totalBudget,
      storesCount: stores.length,
      stores: storesDetail,
      weeklyCost,
    };
  }
}
