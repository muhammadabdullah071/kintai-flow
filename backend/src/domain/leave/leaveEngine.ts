import { PaidLeaveTableRow } from '../labor/types';
import { LocalDate } from '../value-objects/types';

export interface LeaveGrantRecord {
  id: string;
  grantedOn: LocalDate;
  days: number;
  expiresOn: LocalDate;
}

export interface LeaveUsageRecord {
  grantId: string;
  usedOn: LocalDate;
  days: number;
}

export interface LeaveBalanceResult {
  totalGrantedActive: number;
  totalUsedActive: number;
  remainingDays: number;
  obligationActive: boolean;
  obligationRemainingToTake: number;
  obligationDaysLeftInYear: number;
  obligationBadgeRed: boolean;
}

function monthsBetween(startDate: LocalDate, endDate: LocalDate): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  let months = (ey - sy) * 12 + (em - sm);
  if (ed < sd) months -= 1;
  return months;
}

function daysBetween(startDate: LocalDate, endDate: LocalDate): number {
  const s = Date.parse(`${startDate}T00:00:00Z`);
  const e = Date.parse(`${endDate}T00:00:00Z`);
  return Math.floor((e - s) / 86400000);
}

export function addYearsToLocalDate(dateStr: LocalDate, years: number): LocalDate {
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetYear = y + years;
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Look up statutory paid leave days per Labor Standards Act Art. 39.
 */
export function lookupGrantDays(
  hireDate: LocalDate,
  asOfDate: LocalDate,
  contractedDaysPerWeek: number,
  attendanceRate: number,
  table: PaidLeaveTableRow[],
  managerOverride = false,
): number {
  if (!managerOverride && attendanceRate < 0.8) {
    return 0;
  }
  const tenureMonths = monthsBetween(hireDate, asOfDate);
  if (tenureMonths < 6) return 0;

  const sorted = [...table].sort((a, b) => a.serviceMonths - b.serviceMonths);
  let matched: PaidLeaveTableRow | null = null;
  for (const row of sorted) {
    if (tenureMonths >= row.serviceMonths) {
      matched = row;
    }
  }
  if (!matched) return 0;

  if (contractedDaysPerWeek >= 5) return matched.daysFullTime;
  if (contractedDaysPerWeek === 4) return matched.days4PerWeek;
  if (contractedDaysPerWeek === 3) return matched.days3PerWeek;
  if (contractedDaysPerWeek === 2) return matched.days2PerWeek;
  if (contractedDaysPerWeek === 1) return matched.days1PerWeek;
  return 0;
}

/**
 * Allocate requested leave days across active grants in FIFO order (oldest grant first).
 */
export function allocateLeaveFifo(
  grants: LeaveGrantRecord[],
  usages: LeaveUsageRecord[],
  requestDays: number,
  asOfDate: LocalDate,
): { allocations: { grantId: string; days: number }[]; remainingAfter: number } {
  const activeGrants = grants
    .filter((g) => g.expiresOn > asOfDate)
    .sort((a, b) => a.grantedOn.localeCompare(b.grantedOn));

  const usedByGrant = new Map<string, number>();
  for (const u of usages) {
    usedByGrant.set(u.grantId, (usedByGrant.get(u.grantId) ?? 0) + u.days);
  }

  let needed = requestDays;
  const allocations: { grantId: string; days: number }[] = [];
  let totalAvailable = 0;

  for (const g of activeGrants) {
    const used = usedByGrant.get(g.id) ?? 0;
    const avail = Math.max(0, g.days - used);
    totalAvailable += avail;
    if (needed > 0 && avail > 0) {
      const take = Math.min(avail, needed);
      allocations.push({ grantId: g.id, days: take });
      needed -= take;
    }
  }

  if (needed > 0) {
    throw new Error('Insufficient paid leave balance');
  }

  return {
    allocations,
    remainingAfter: totalAvailable - requestDays,
  };
}

export function evaluateLeaveBalance(
  grants: LeaveGrantRecord[],
  usages: LeaveUsageRecord[],
  asOfDate: LocalDate,
): LeaveBalanceResult {
  const activeGrants = grants
    .filter((g) => g.expiresOn > asOfDate)
    .sort((a, b) => a.grantedOn.localeCompare(b.grantedOn));

  const usedByGrant = new Map<string, number>();
  for (const u of usages) {
    usedByGrant.set(u.grantId, (usedByGrant.get(u.grantId) ?? 0) + u.days);
  }

  let totalGrantedActive = 0;
  let totalUsedActive = 0;
  for (const g of activeGrants) {
    totalGrantedActive += g.days;
    totalUsedActive += Math.min(g.days, usedByGrant.get(g.id) ?? 0);
  }

  // Check most recent >=10 day grant within 1-year obligation window
  const latestTenPlus = [...activeGrants].reverse().find((g) => g.days >= 10);
  let obligationActive = false;
  let obligationRemainingToTake = 0;
  let obligationDaysLeftInYear = 0;
  let obligationBadgeRed = false;

  if (latestTenPlus) {
    const oneYearEnd = addYearsToLocalDate(latestTenPlus.grantedOn, 1);
    if (asOfDate < oneYearEnd) {
      obligationActive = true;
      const usedSinceGrant = usages
        .filter((u) => u.usedOn >= latestTenPlus.grantedOn && u.usedOn < oneYearEnd)
        .reduce((acc, u) => acc + u.days, 0);
      obligationRemainingToTake = Math.max(0, 5 - usedSinceGrant);
      obligationDaysLeftInYear = Math.max(0, daysBetween(asOfDate, oneYearEnd));
      obligationBadgeRed = obligationRemainingToTake > 0 && obligationDaysLeftInYear < 60;
    }
  }

  return {
    totalGrantedActive,
    totalUsedActive,
    remainingDays: Math.max(0, totalGrantedActive - totalUsedActive),
    obligationActive,
    obligationRemainingToTake,
    obligationDaysLeftInYear,
    obligationBadgeRed,
  };
}
