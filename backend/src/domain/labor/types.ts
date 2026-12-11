import { Instant, LocalDate, Minutes, RoundingMode, Yen } from '../value-objects/types';

export interface IncomeWallThresholdConfig {
  id: string;
  labelJa: string;
  labelEn: string;
  amountYen: Yen;
  basis: 'CALENDAR_YEAR_GROSS' | 'SOCIAL_INSURANCE_RULE';
  effectiveFrom: LocalDate;
  sourceUrl: string;
}

export interface PaidLeaveTableRow {
  serviceMonths: number; // e.g. 6, 18, 30, 42, 54, 66, 78
  daysFullTime: number;
  days4PerWeek: number;
  days3PerWeek: number;
  days2PerWeek: number;
  days1PerWeek: number;
}

export interface LawConfig {
  legalDailyMinutes: Minutes; // default 480
  legalWeeklyMinutes: Minutes; // default 2400
  breakOver6hMinutes: Minutes; // default 45
  breakOver8hMinutes: Minutes; // default 60
  nightStartMinute: Minutes; // default 22*60 = 1320
  nightEndMinute: Minutes; // default 5*60 = 300
  premiumOvertimeBps: number; // 25 = 0.25
  premiumNightBps: number; // 25 = 0.25
  premiumLegalHolidayBps: number; // 35 = 0.35
  premiumOver60hBps: number; // 50 = 0.50
  legalHolidayMinPerWeek: number; // default 1
  overtime36MonthlyStandard: Minutes; // 2700 (45h)
  overtime36YearlyStandard: Minutes; // 21600 (360h)
  overtime36SpecialYearly: Minutes; // 43200 (720h)
  overtime36SpecialMonthlyInclHoliday: Minutes; // < 6000 (100h)
  overtime36MultiMonthAvg: Minutes; // 4800 (80h)
  overtime36SpecialMaxMonths: number; // 6
  minorAge: number; // 18
  studentVisaWeeklyMinutes: Minutes; // 1680 (28h)
  minRestIntervalMinutes: Minutes; // 660 (11h)
  maxConsecutiveDays: number; // 6
  minWageByPrefecture: Record<string, Yen>;
  paidLeaveTable: PaidLeaveTableRow[];
  incomeWallThresholds: IncomeWallThresholdConfig[];
  recordRetentionYears: number; // 5
  effectiveFrom: LocalDate;
  sourceNote: string;
  sourceUrl: string;
  verifiedOn: LocalDate;
}

export interface BreakInterval {
  start: Instant;
  end: Instant;
}

export interface WorkSession {
  id?: string;
  employeeId: string;
  start: Instant;
  end: Instant;
  breaks: BreakInterval[];
  /** Optional duration-only break fallback when break timestamps aren't positioned */
  unpositionedBreakMinutes?: Minutes;
  isLegalHoliday: boolean;
  hourlyYen: Yen;
}

export type ViolationSeverity = 'ERROR' | 'WARN' | 'INFO';

export type ViolationCode =
  | 'BREAK_TOO_SHORT'
  | 'DOUBLE_BOOKING'
  | 'WEEKLY_OVER_40H'
  | 'NO_WEEKLY_REST_DAY'
  | 'CONSECUTIVE_DAYS_EXCEEDED'
  | 'SHORT_REST_INTERVAL'
  | 'MINOR_NIGHT_WORK'
  | 'MINOR_OVER_LIMIT'
  | 'STUDENT_VISA_WEEKLY_LIMIT'
  | 'OT36_APPROACHING'
  | 'BELOW_MIN_WAGE'
  | 'LEAVE_5_DAY_OBLIGATION'
  | 'INCOME_WALL_RISK'
  | 'MISSING_CLOCK_OUT'
  | 'UNSCHEDULED_ATTENDANCE';

export interface ViolationSuggestion {
  action: 'ADD_BREAK' | 'REDUCE_HOURS' | 'MOVE_SHIFT' | 'REASSIGN';
  payload: Record<string, unknown>;
}

export interface Violation {
  code: ViolationCode;
  severity: ViolationSeverity;
  employeeId: string;
  shiftIds: string[];
  date: LocalDate;
  params: Record<string, unknown>;
  messageKey: string;
  suggestion?: ViolationSuggestion;
}

export interface DayResult {
  businessDate: LocalDate;
  grossMinutes: Minutes;
  breakMinutes: Minutes;
  netMinutes: Minutes;
  nightMinutes: Minutes;
  statutoryOvertimeMinutes: Minutes;
  overtimeNightMinutes: Minutes;
  legalHolidayMinutes: Minutes;
  legalHolidayNightMinutes: Minutes;
  over60hMinutes: Minutes;
  over60hNightMinutes: Minutes;
  violations: Violation[];
}

export type WageLineCode =
  | 'BASE'
  | 'OT'
  | 'NIGHT'
  | 'HOLIDAY'
  | 'OVER60'
  | 'TRANSPORT'
  | 'LEAVE'
  | 'ADJUSTMENT';

export interface WageLine {
  code: WageLineCode;
  minutes: Minutes;
  rate: number; // decimal representation e.g. 1.0, 0.25, 0.35, 0.50
  amountYen: Yen;
  contributingDates?: LocalDate[];
}

export interface EmployeeProfile {
  id: string;
  birthDate: LocalDate;
  hourlyYen: Yen;
  prefecture: string;
  isStudentVisa: boolean;
  studentWeeklyLimitMinutes?: Minutes;
  isVacationPeriod?: boolean;
  contractedDaysPerWeek?: number;
  incomeWallTargetYen?: Yen;
  ytdGrossYen?: Yen;
}

export interface ShiftInput {
  id: string;
  employeeId: string | null;
  storeId: string;
  start: Instant;
  end: Instant;
  plannedBreakMinutes: Minutes;
  isLegalHoliday: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'LOCKED';
}

export interface ClosedHoursHistory {
  monthOvertimeMinutesByEmployee: Record<string, Minutes>;
  yearOvertimeMinutesByEmployee: Record<string, Minutes>;
  specialMonthsUsedByEmployee: Record<string, number>;
  recentWorkedDatesByEmployee: Record<string, LocalDate[]>;
  lastShiftEndByEmployee: Record<string, Instant>;
}

export interface CostBreakdown {
  totalBaseYen: Yen;
  totalOvertimeYen: Yen;
  totalNightYen: Yen;
  totalHolidayYen: Yen;
  totalOver60Yen: Yen;
  totalYen: Yen;
}

export interface PeriodCalcOptions {
  timeZone: string;
  weekStart: number; // 0 = Sunday .. 6 = Saturday
  roundingMode: RoundingMode;
  monthly30MinRounding?: boolean;
  assignByStartDate?: boolean;
  blockWeeklyOver40h?: boolean;
  specialClause36Enabled?: boolean;
}
