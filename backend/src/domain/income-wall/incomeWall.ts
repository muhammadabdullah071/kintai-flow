import { IncomeWallThresholdConfig } from '../labor/types';
import { LocalDate, Yen } from '../value-objects/types';

export interface IncomeWallInput {
  ytdGrossYen: Yen;
  scheduledFutureEstimateYen: Yen;
  hourlyYen: Yen;
  personalTargetYen?: Yen;
  thresholds: IncomeWallThresholdConfig[];
  asOfDate: LocalDate;
}

export interface IncomeWallProjection {
  ytdGrossYen: Yen;
  scheduledFutureEstimateYen: Yen;
  projectedAnnualYen: Yen;
  activeTargetYen: Yen;
  activeThresholdLabelJa: string;
  activeThresholdLabelEn: string;
  sourceUrl: string;
  effectiveFrom: LocalDate;
  percentUsed: number;
  remainingYen: Yen;
  remainingHours: number;
  safeWeeklyHours: number;
  gaugeColor: 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED';
}

export function projectIncomeWall(input: IncomeWallInput): IncomeWallProjection {
  const projectedAnnualYen = input.ytdGrossYen + input.scheduledFutureEstimateYen;

  // Pick lowest applicable configured threshold or personal cap
  const sortedThresholds = [...input.thresholds].sort((a, b) => a.amountYen - b.amountYen);
  const lowestConfig = sortedThresholds[0];
  let activeTargetYen = lowestConfig?.amountYen ?? 1030000;
  let activeThresholdLabelJa = lowestConfig?.labelJa ?? '103万円の壁';
  let activeThresholdLabelEn = lowestConfig?.labelEn ?? '1.03M Yen Threshold';
  const sourceUrl = lowestConfig?.sourceUrl ?? '';
  const effectiveFrom = lowestConfig?.effectiveFrom ?? input.asOfDate;

  if (input.personalTargetYen && input.personalTargetYen > 0 && input.personalTargetYen < activeTargetYen) {
    activeTargetYen = input.personalTargetYen;
    activeThresholdLabelJa = '個人目標上限';
    activeThresholdLabelEn = 'Personal Annual Cap';
  }

  const percentUsed = activeTargetYen > 0 ? Math.round((projectedAnnualYen / activeTargetYen) * 100) : 0;
  const remainingYen = Math.max(0, activeTargetYen - projectedAnnualYen);
  const remainingHours = input.hourlyYen > 0 ? Math.floor(remainingYen / input.hourlyYen) : 0;

  // Weeks remaining in calendar year from asOfDate
  const [y] = input.asOfDate.split('-').map(Number);
  const yearEndMs = Date.parse(`${y}-12-31T00:00:00Z`);
  const nowMs = Date.parse(`${input.asOfDate}T00:00:00Z`);
  const weeksLeft = Math.max(1, Math.ceil((yearEndMs - nowMs) / (7 * 86400000)));
  const safeWeeklyHours = Number((remainingHours / weeksLeft).toFixed(1));

  let gaugeColor: IncomeWallProjection['gaugeColor'] = 'GREEN';
  if (percentUsed >= 100) gaugeColor = 'RED';
  else if (percentUsed >= 90) gaugeColor = 'ORANGE';
  else if (percentUsed >= 70) gaugeColor = 'YELLOW';

  return {
    ytdGrossYen: input.ytdGrossYen,
    scheduledFutureEstimateYen: input.scheduledFutureEstimateYen,
    projectedAnnualYen,
    activeTargetYen,
    activeThresholdLabelJa,
    activeThresholdLabelEn,
    sourceUrl,
    effectiveFrom,
    percentUsed,
    remainingYen,
    remainingHours,
    safeWeeklyHours,
    gaugeColor,
  };
}
