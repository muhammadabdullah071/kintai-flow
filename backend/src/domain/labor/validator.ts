import { computeWageLineAmountYen, Instant, LocalDate, Minutes, Yen } from '../value-objects/types';
import { addDaysToLocalDate, toZoneParts, weekStartDateFor } from './calculator';
import {
  ClosedHoursHistory,
  CostBreakdown,
  EmployeeProfile,
  LawConfig,
  PeriodCalcOptions,
  ShiftInput,
  Violation,
} from './types';

export interface ValidateScheduleInput {
  shifts: ShiftInput[];
  employees: EmployeeProfile[];
  history: ClosedHoursHistory;
  config: LawConfig;
  now: Instant;
  options: PeriodCalcOptions;
}

export interface ValidateScheduleOutput {
  errors: Violation[];
  warnings: Violation[];
  costEstimate: CostBreakdown;
  canPublish: boolean;
}

function computeAgeAtDate(birthDate: LocalDate, targetDate: LocalDate): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = targetDate.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age -= 1;
  }
  return age;
}

function shiftOverlapsNight(
  startMinuteOfDay: Minutes,
  grossMinutes: Minutes,
  nightStartMin: Minutes,
  nightEndMin: Minutes,
): boolean {
  const s = startMinuteOfDay;
  const e = s + grossMinutes;
  for (let d = -1; d <= 2; d++) {
    const base = d * 1440;
    const nStart = base + nightStartMin;
    const nEnd = base + 1440 + nightEndMin;
    if (Math.min(e, nEnd) > Math.max(s, nStart)) {
      return true;
    }
  }
  return false;
}

export function validateSchedule(input: ValidateScheduleInput): ValidateScheduleOutput {
  const { shifts, employees, history, config, options } = input;
  const empById = new Map(employees.map((e) => [e.id, e]));
  const errors: Violation[] = [];
  const warnings: Violation[] = [];

  const activeShifts = shifts.filter((s) => s.status !== 'CANCELLED' && s.employeeId !== null);

  // Group shifts by employee
  const byEmployee = new Map<string, ShiftInput[]>();
  for (const s of activeShifts) {
    if (!s.employeeId) continue;
    const list = byEmployee.get(s.employeeId) ?? [];
    list.push(s);
    byEmployee.set(s.employeeId, list);
  }

  let totalBaseYen: Yen = 0;
  let totalOvertimeYen: Yen = 0;
  const totalNightYen: Yen = 0;
  let totalHolidayYen: Yen = 0;
  const totalOver60Yen: Yen = 0;

  for (const [empId, empShifts] of byEmployee.entries()) {
    const emp = empById.get(empId);
    if (!emp) continue;

    // Sort chronologically
    const sorted = [...empShifts].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

    // 0. Minimum wage check
    const minWage = config.minWageByPrefecture[emp.prefecture];
    if (minWage !== undefined && emp.hourlyYen < minWage) {
      errors.push({
        code: 'BELOW_MIN_WAGE',
        severity: 'ERROR',
        employeeId: empId,
        shiftIds: [],
        date: toZoneParts(sorted[0].start, options.timeZone).localDate,
        params: { actual: emp.hourlyYen, required: minWage, prefecture: emp.prefecture },
        messageKey: 'violations.BELOW_MIN_WAGE',
      });
    }

    // 1. Double-booking + Short rest interval + Individual shift rules
    const weeklyNetByWeek = new Map<LocalDate, { net: Minutes; shiftIds: string[]; dates: Set<LocalDate> }>();
    const workedDates = new Set<LocalDate>(history.recentWorkedDatesByEmployee[empId] ?? []);
    let prevEndMs = history.lastShiftEndByEmployee[empId]
      ? Date.parse(history.lastShiftEndByEmployee[empId])
      : null;

    const weekOver40Flagged = new Set<LocalDate>();
    let periodOvertimeAdded: Minutes = 0;

    for (let i = 0; i < sorted.length; i++) {
      const s = sorted[i];
      const startMs = Date.parse(s.start);
      const endMs = Date.parse(s.end);
      const startParts = toZoneParts(s.start, options.timeZone);
      const grossMinutes = Math.max(0, Math.floor((endMs - startMs) / 60000));
      const netMinutes = Math.max(0, grossMinutes - s.plannedBreakMinutes);
      const businessDate = startParts.localDate;
      workedDates.add(businessDate);

      // Overlap check against subsequent shifts
      if (i > 0) {
        const prev = sorted[i - 1];
        const prevEnd = Date.parse(prev.end);
        if (startMs < prevEnd) {
          errors.push({
            code: 'DOUBLE_BOOKING',
            severity: 'ERROR',
            employeeId: empId,
            shiftIds: [prev.id, s.id],
            date: businessDate,
            params: { conflictingShiftId: prev.id },
            messageKey: 'violations.DOUBLE_BOOKING',
          });
        }
      }

      // Short rest interval (< 11h default)
      if (prevEndMs !== null && startMs >= prevEndMs) {
        const gapMin = Math.floor((startMs - prevEndMs) / 60000);
        if (gapMin < config.minRestIntervalMinutes) {
          warnings.push({
            code: 'SHORT_REST_INTERVAL',
            severity: 'WARN',
            employeeId: empId,
            shiftIds: [s.id],
            date: businessDate,
            params: { actual: gapMin, required: config.minRestIntervalMinutes },
            messageKey: 'violations.SHORT_REST_INTERVAL',
          });
        }
      }
      prevEndMs = Math.max(prevEndMs ?? 0, endMs);

      // Break rule check
      const reqBreak =
        grossMinutes > 480
          ? config.breakOver8hMinutes
          : grossMinutes > 360
            ? config.breakOver6hMinutes
            : 0;
      if (s.plannedBreakMinutes < reqBreak) {
        errors.push({
          code: 'BREAK_TOO_SHORT',
          severity: 'ERROR',
          employeeId: empId,
          shiftIds: [s.id],
          date: businessDate,
          params: { required: reqBreak, actual: s.plannedBreakMinutes },
          messageKey: 'violations.BREAK_TOO_SHORT',
          suggestion: {
            action: 'ADD_BREAK',
            payload: { shiftId: s.id, plannedBreakMinutes: reqBreak },
          },
        });
      }

      // Minor rules (< 18)
      const age = computeAgeAtDate(emp.birthDate, businessDate);
      if (age < config.minorAge) {
        if (
          shiftOverlapsNight(
            startParts.minuteOfDay,
            grossMinutes,
            config.nightStartMinute,
            config.nightEndMinute,
          )
        ) {
          errors.push({
            code: 'MINOR_NIGHT_WORK',
            severity: 'ERROR',
            employeeId: empId,
            shiftIds: [s.id],
            date: businessDate,
            params: { age },
            messageKey: 'violations.MINOR_NIGHT_WORK',
          });
        }
        if (netMinutes > config.legalDailyMinutes) {
          errors.push({
            code: 'MINOR_OVER_LIMIT',
            severity: 'ERROR',
            employeeId: empId,
            shiftIds: [s.id],
            date: businessDate,
            params: { actual: netMinutes, limit: config.legalDailyMinutes },
            messageKey: 'violations.MINOR_OVER_LIMIT',
          });
        }
      }

      // Weekly accumulation
      const wk = weekStartDateFor(businessDate, options.weekStart);
      const wkRec = weeklyNetByWeek.get(wk) ?? { net: 0, shiftIds: [], dates: new Set<LocalDate>() };
      wkRec.net += netMinutes;
      wkRec.shiftIds.push(s.id);
      wkRec.dates.add(businessDate);
      weeklyNetByWeek.set(wk, wkRec);

      // Daily OT & cost estimation
      const dailyOt = s.isLegalHoliday ? 0 : Math.max(0, netMinutes - config.legalDailyMinutes);
      periodOvertimeAdded += dailyOt;

      const baseYen = computeWageLineAmountYen(netMinutes, emp.hourlyYen, 100, options.roundingMode);
      const otYen = computeWageLineAmountYen(dailyOt, emp.hourlyYen, config.premiumOvertimeBps, options.roundingMode);
      const holYen = s.isLegalHoliday
        ? computeWageLineAmountYen(netMinutes, emp.hourlyYen, config.premiumLegalHolidayBps, options.roundingMode)
        : 0;

      totalBaseYen += baseYen;
      totalOvertimeYen += otYen;
      totalHolidayYen += holYen;
    }

    // Weekly checks (40h, student 28h, minor 40h, weekly rest day)
    for (const [wk, rec] of weeklyNetByWeek.entries()) {
      if (rec.net > config.legalWeeklyMinutes && !weekOver40Flagged.has(wk)) {
        weekOver40Flagged.add(wk);
        const weeklyOtMin = rec.net - config.legalWeeklyMinutes;
        periodOvertimeAdded += weeklyOtMin;
        const v: Violation = {
          code: 'WEEKLY_OVER_40H',
          severity: options.blockWeeklyOver40h ? 'ERROR' : 'WARN',
          employeeId: empId,
          shiftIds: rec.shiftIds,
          date: wk,
          params: { actual: rec.net, limit: config.legalWeeklyMinutes },
          messageKey: 'violations.WEEKLY_OVER_40H',
        };
        if (options.blockWeeklyOver40h) errors.push(v);
        else warnings.push(v);
      }

      const age = computeAgeAtDate(emp.birthDate, wk);
      if (age < config.minorAge && rec.net > config.legalWeeklyMinutes) {
        errors.push({
          code: 'MINOR_OVER_LIMIT',
          severity: 'ERROR',
          employeeId: empId,
          shiftIds: rec.shiftIds,
          date: wk,
          params: { actual: rec.net, limit: config.legalWeeklyMinutes },
          messageKey: 'violations.MINOR_OVER_LIMIT',
        });
      }

      if (emp.isStudentVisa) {
        const cap = emp.studentWeeklyLimitMinutes ?? config.studentVisaWeeklyMinutes;
        if (rec.net > cap) {
          errors.push({
            code: 'STUDENT_VISA_WEEKLY_LIMIT',
            severity: 'ERROR',
            employeeId: empId,
            shiftIds: rec.shiftIds,
            date: wk,
            params: { actual: rec.net, limit: cap },
            messageKey: 'violations.STUDENT_VISA_WEEKLY_LIMIT',
          });
        }
      }

      if (rec.dates.size >= 7) {
        errors.push({
          code: 'NO_WEEKLY_REST_DAY',
          severity: 'ERROR',
          employeeId: empId,
          shiftIds: rec.shiftIds,
          date: wk,
          params: { workedDays: rec.dates.size },
          messageKey: 'violations.NO_WEEKLY_REST_DAY',
        });
      }
    }

    // Consecutive days check (> 6 days)
    const sortedDates = [...workedDates].sort();
    let streak = 0;
    let prevDate: LocalDate | null = null;
    for (const d of sortedDates) {
      if (prevDate && addDaysToLocalDate(prevDate, 1) === d) {
        streak += 1;
      } else {
        streak = 1;
      }
      prevDate = d;
      if (streak > config.maxConsecutiveDays) {
        warnings.push({
          code: 'CONSECUTIVE_DAYS_EXCEEDED',
          severity: 'WARN',
          employeeId: empId,
          shiftIds: [],
          date: d,
          params: { consecutiveDays: streak, max: config.maxConsecutiveDays },
          messageKey: 'violations.CONSECUTIVE_DAYS_EXCEEDED',
        });
        break;
      }
    }

    // 36 Agreement monthly check
    const mtdOt = (history.monthOvertimeMinutesByEmployee[empId] ?? 0) + periodOvertimeAdded;
    const cap36 = options.specialClause36Enabled
      ? config.overtime36SpecialMonthlyInclHoliday - 1
      : config.overtime36MonthlyStandard;
    if (mtdOt >= cap36) {
      errors.push({
        code: 'OT36_APPROACHING',
        severity: 'ERROR',
        employeeId: empId,
        shiftIds: [],
        date: toZoneParts(sorted[0].start, options.timeZone).localDate,
        params: { actual: mtdOt, limit: cap36, percent: Math.round((mtdOt / cap36) * 100) },
        messageKey: 'violations.OT36_APPROACHING',
      });
    } else if (mtdOt >= Math.floor(cap36 * 0.8)) {
      warnings.push({
        code: 'OT36_APPROACHING',
        severity: 'WARN',
        employeeId: empId,
        shiftIds: [],
        date: toZoneParts(sorted[0].start, options.timeZone).localDate,
        params: { actual: mtdOt, limit: cap36, percent: Math.round((mtdOt / cap36) * 100) },
        messageKey: 'violations.OT36_APPROACHING',
      });
    }

    // Income wall risk check
    if (emp.incomeWallTargetYen && emp.ytdGrossYen !== undefined) {
      const projected = emp.ytdGrossYen + totalBaseYen;
      if (projected > emp.incomeWallTargetYen) {
        warnings.push({
          code: 'INCOME_WALL_RISK',
          severity: 'WARN',
          employeeId: empId,
          shiftIds: [],
          date: toZoneParts(sorted[0].start, options.timeZone).localDate,
          params: { projectedYen: projected, targetYen: emp.incomeWallTargetYen },
          messageKey: 'violations.INCOME_WALL_RISK',
        });
      }
    }
  }

  return {
    errors,
    warnings,
    costEstimate: {
      totalBaseYen,
      totalOvertimeYen,
      totalNightYen,
      totalHolidayYen,
      totalOver60Yen,
      totalYen: totalBaseYen + totalOvertimeYen + totalNightYen + totalHolidayYen + totalOver60Yen,
    },
    canPublish: errors.length === 0,
  };
}
