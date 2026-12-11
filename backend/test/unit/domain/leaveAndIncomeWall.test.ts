import { DEFAULT_LAW_CONFIG } from '../../../src/domain/labor/defaultConfig';
import {
  allocateLeaveFifo,
  evaluateLeaveBalance,
  lookupGrantDays,
} from '../../../src/domain/leave/leaveEngine';
import { projectIncomeWall } from '../../../src/domain/income-wall/incomeWall';

describe('Paid Leave Engine (Art. 39) & Income Wall Projector', () => {
  it('grants statutory days by tenure and weekly contracted days', () => {
    expect(lookupGrantDays('2026-01-01', '2026-07-01', 5, 0.9, DEFAULT_LAW_CONFIG.paidLeaveTable)).toBe(10);
    expect(lookupGrantDays('2026-01-01', '2026-07-01', 3, 0.85, DEFAULT_LAW_CONFIG.paidLeaveTable)).toBe(5);
    expect(lookupGrantDays('2020-01-01', '2026-07-01', 5, 0.95, DEFAULT_LAW_CONFIG.paidLeaveTable)).toBe(20);
    expect(lookupGrantDays('2026-01-01', '2026-07-01', 5, 0.75, DEFAULT_LAW_CONFIG.paidLeaveTable)).toBe(0);
    expect(lookupGrantDays('2026-01-01', '2026-07-01', 5, 0.75, DEFAULT_LAW_CONFIG.paidLeaveTable, true)).toBe(10);
  });

  it('consumes oldest non-expired grant first (FIFO) and detects 5-day obligation warning', () => {
    const grants = [
      { id: 'g1', grantedOn: '2025-01-01', days: 5, expiresOn: '2027-01-01' },
      { id: 'g2', grantedOn: '2026-01-01', days: 10, expiresOn: '2028-01-01' },
    ];
    const usages = [{ grantId: 'g1', usedOn: '2026-03-01', days: 2 }];

    const alloc = allocateLeaveFifo(grants, usages, 4, '2026-12-01');
    expect(alloc.allocations).toEqual([
      { grantId: 'g1', days: 3 },
      { grantId: 'g2', days: 1 },
    ]);
    expect(alloc.remainingAfter).toBe(9);

    const bal = evaluateLeaveBalance(grants, usages, '2026-12-01');
    expect(bal.remainingDays).toBe(13);
    expect(bal.obligationActive).toBe(true);
    expect(bal.obligationRemainingToTake).toBe(3);
    expect(bal.obligationBadgeRed).toBe(true);
  });

  it('projects income wall headroom, percent, and safe weekly hours', () => {
    const proj = projectIncomeWall({
      ytdGrossYen: 800000,
      scheduledFutureEstimateYen: 75500,
      hourlyYen: 1200,
      personalTargetYen: 1030000,
      thresholds: DEFAULT_LAW_CONFIG.incomeWallThresholds,
      asOfDate: '2026-11-01',
    });
    expect(proj.projectedAnnualYen).toBe(875500);
    expect(proj.percentUsed).toBe(85);
    expect(proj.remainingYen).toBe(154500);
    expect(proj.gaugeColor).toBe('YELLOW');
    expect(proj.safeWeeklyHours).toBeGreaterThan(0);
  });
});
