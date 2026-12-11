import {
  computeWageLineAmountYen,
  Instant,
  LocalDate,
  Minutes,
  RoundingMode,
  Yen,
} from '../value-objects/types';
import {
  DayResult,
  LawConfig,
  PeriodCalcOptions,
  Violation,
  WageLine,
  WorkSession,
} from './types';

interface ZoneParts {
  localDate: LocalDate;
  minuteOfDay: Minutes; // 0..1439
  epochMinutes: Minutes;
}

const formattersCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formattersCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    });
    formattersCache.set(timeZone, fmt);
  }
  return fmt;
}

export function toZoneParts(utcIso: Instant, timeZone: string): ZoneParts {
  const ms = Date.parse(utcIso);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid UTC instant: ${utcIso}`);
  }
  const parts = getFormatter(timeZone).formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);

  return {
    localDate: `${year}-${month}-${day}`,
    minuteOfDay: hour * 60 + minute,
    epochMinutes: Math.floor(ms / 60000),
  };
}

export function addDaysToLocalDate(dateStr: LocalDate, deltaDays: number): LocalDate {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function weekdayOfLocalDate(dateStr: LocalDate): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekStartDateFor(dateStr: LocalDate, weekStart: number): LocalDate {
  const wd = weekdayOfLocalDate(dateStr);
  const diff = (wd - weekStart + 7) % 7;
  return addDaysToLocalDate(dateStr, -diff);
}

interface Interval {
  start: Minutes;
  end: Minutes;
}

function subtractIntervals(base: Interval, cuts: Interval[]): Interval[] {
  let current: Interval[] = [base];
  for (const cut of cuts) {
    const next: Interval[] = [];
    for (const seg of current) {
      if (cut.end <= seg.start || cut.start >= seg.end) {
        next.push(seg);
      } else {
        if (cut.start > seg.start) next.push({ start: seg.start, end: cut.start });
        if (cut.end < seg.end) next.push({ start: cut.end, end: seg.end });
      }
    }
    current = next;
  }
  return current;
}

/**
 * Computes intersection minutes between worked intervals (offset from 00:00 of start businessDate)
 * and all relevant night windows ([nightEnd-24h..nightEnd] and [nightStart..nightStart+7h] etc.).
 */
export function computeNightMinutesForIntervals(
  workedIntervals: Interval[],
  nightStartMin: Minutes, // e.g. 1320 (22:00)
  nightEndMin: Minutes, // e.g. 300 (05:00)
): Minutes {
  // Build night windows spanning day -1, day 0, day +1, day +2 relative to businessDate 00:00
  const nightWindows: Interval[] = [];
  for (let dayOffset = -1; dayOffset <= 2; dayOffset++) {
    const base = dayOffset * 1440;
    if (nightStartMin > nightEndMin) {
      nightWindows.push({ start: base + nightStartMin, end: base + 1440 + nightEndMin });
    } else {
      nightWindows.push({ start: base + nightStartMin, end: base + nightEndMin });
    }
  }

  let total = 0;
  for (const w of workedIntervals) {
    for (const nw of nightWindows) {
      const overlapStart = Math.max(w.start, nw.start);
      const overlapEnd = Math.min(w.end, nw.end);
      if (overlapEnd > overlapStart) {
        total += overlapEnd - overlapStart;
      }
    }
  }
  return total;
}

export interface PeriodWageSummary {
  dayResults: DayResult[];
  lines: WageLine[];
  totalGrossYen: Yen;
  warnings: string[];
}

export function calculateEmployeePeriodPayroll(
  sessions: WorkSession[],
  config: LawConfig,
  options: PeriodCalcOptions,
): PeriodWageSummary {
  const warnings: string[] = [];
  if (options.monthly30MinRounding) {
    warnings.push('payroll.warnings.monthly30MinRoundingEnabled');
  }

  // Sort sessions chronologically by start time
  const sorted = [...sessions].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  // Pre-compute per-session normalized data
  interface NormalizedSession {
    session: WorkSession;
    businessDate: LocalDate;
    grossMinutes: Minutes;
    breakMinutes: Minutes;
    netMinutes: Minutes;
    nightMinutes: Minutes;
    workedIntervals: Interval[]; // relative to businessDate 00:00
    violations: Violation[];
  }

  const normalized: NormalizedSession[] = sorted.map((s) => {
    const startParts = toZoneParts(s.start, options.timeZone);
    const endParts = toZoneParts(s.end, options.timeZone);
    const grossMinutes = Math.max(0, endParts.epochMinutes - startParts.epochMinutes);

    const startRel = startParts.minuteOfDay;
    const endRel = startRel + grossMinutes;

    let breakMinutes = 0;
    let workedIntervals: Interval[];
    let nightMinutes: Minutes;

    if (s.breaks.length > 0) {
      const breakCuts: Interval[] = s.breaks.map((b) => {
        const bStart = toZoneParts(b.start, options.timeZone);
        const bEnd = toZoneParts(b.end, options.timeZone);
        const bStartRel = startRel + (bStart.epochMinutes - startParts.epochMinutes);
        const bEndRel = startRel + (bEnd.epochMinutes - startParts.epochMinutes);
        breakMinutes += Math.max(0, bEndRel - bStartRel);
        return { start: bStartRel, end: bEndRel };
      });
      workedIntervals = subtractIntervals({ start: startRel, end: endRel }, breakCuts);
      nightMinutes = computeNightMinutesForIntervals(
        workedIntervals,
        config.nightStartMinute,
        config.nightEndMinute,
      );
    } else {
      breakMinutes = Math.max(0, s.unpositionedBreakMinutes ?? 0);
      workedIntervals = [{ start: startRel, end: endRel }];
      const grossNight = computeNightMinutesForIntervals(
        workedIntervals,
        config.nightStartMinute,
        config.nightEndMinute,
      );
      const nonNightGross = Math.max(0, grossMinutes - grossNight);
      const breakInNight = Math.max(0, breakMinutes - nonNightGross);
      nightMinutes = Math.max(0, grossNight - breakInNight);
    }

    const netMinutes = Math.max(0, grossMinutes - breakMinutes);
    const violations: Violation[] = [];

    // Step 3: Break requirement check (strictly > 360 -> 45, strictly > 480 -> 60)
    const requiredBreak =
      grossMinutes > 480
        ? config.breakOver8hMinutes
        : grossMinutes > 360
          ? config.breakOver6hMinutes
          : 0;

    if (breakMinutes < requiredBreak) {
      violations.push({
        code: 'BREAK_TOO_SHORT',
        severity: 'WARN',
        employeeId: s.employeeId,
        shiftIds: s.id ? [s.id] : [],
        date: startParts.localDate,
        params: { required: requiredBreak, actual: breakMinutes },
        messageKey: 'violations.BREAK_TOO_SHORT',
        suggestion: {
          action: 'ADD_BREAK',
          payload: { requiredBreakMinutes: requiredBreak },
        },
      });
    }

    return {
      session: s,
      businessDate: startParts.localDate,
      grossMinutes,
      breakMinutes,
      netMinutes,
      nightMinutes,
      workedIntervals,
      violations,
    };
  });

  // Group by businessDate in chronological order for daily OT
  const dayMap = new Map<LocalDate, NormalizedSession[]>();
  for (const ns of normalized) {
    const list = dayMap.get(ns.businessDate) ?? [];
    list.push(ns);
    dayMap.set(ns.businessDate, list);
  }

  const orderedDates = [...dayMap.keys()].sort();
  const weeklyOrdinaryCounter = new Map<LocalDate, Minutes>();
  let cumulativeMonthOtMinutes = 0;

  // Track exact wage accumulation by rate bucket (key = `${code}:${hourlyYen}`)
  interface LineBucket {
    code: WageLine['code'];
    hourlyYen: Yen;
    rateBps: number;
    minutes: Minutes;
    dates: Set<LocalDate>;
  }
  const buckets = new Map<string, LineBucket>();
  const addBucket = (
    code: WageLine['code'],
    hourlyYen: Yen,
    rateBps: number,
    minutes: Minutes,
    date: LocalDate,
  ) => {
    if (minutes <= 0) return;
    const key = `${code}:${hourlyYen}:${rateBps}`;
    let b = buckets.get(key);
    if (!b) {
      b = { code, hourlyYen, rateBps, minutes: 0, dates: new Set() };
      buckets.set(key, b);
    }
    b.minutes += minutes;
    b.dates.add(date);
  };

  const dayResults: DayResult[] = [];

  for (const date of orderedDates) {
    const daySessions = dayMap.get(date)!;
    let dayGross = 0;
    let dayBreak = 0;
    let dayNet = 0;
    let dayNight = 0;
    let dayDailyOt = 0;
    let dayOtNight = 0;
    let dayHoliday = 0;
    let dayHolidayNight = 0;
    let dayOver60 = 0;
    let dayOver60Night = 0;
    const dayViolations: Violation[] = [];

    let dayNonHolidayNetSoFar = 0;
    const wkKey = weekStartDateFor(date, options.weekStart);

    for (const ns of daySessions) {
      dayGross += ns.grossMinutes;
      dayBreak += ns.breakMinutes;
      dayNet += ns.netMinutes;
      dayNight += ns.nightMinutes;
      dayViolations.push(...ns.violations);

      // Base pay (1.00) on all actual recorded net minutes
      addBucket('BASE', ns.session.hourlyYen, 100, ns.netMinutes, date);
      // Night pay (+0.25) on all night minutes
      addBucket('NIGHT', ns.session.hourlyYen, config.premiumNightBps, ns.nightMinutes, date);

      if (ns.session.isLegalHoliday) {
        // Step 7: Statutory holiday (0.35), excluded from OT counters
        dayHoliday += ns.netMinutes;
        dayHolidayNight += ns.nightMinutes;
        addBucket(
          'HOLIDAY',
          ns.session.hourlyYen,
          config.premiumLegalHolidayBps,
          ns.netMinutes,
          date,
        );
      } else {
        // Step 5: Daily overtime beyond legalDailyMinutes (480)
        const prevDayNet = dayNonHolidayNetSoFar;
        const newDayNet = prevDayNet + ns.netMinutes;
        dayNonHolidayNetSoFar = newDayNet;

        const dailyOtForSession =
          Math.max(0, newDayNet - config.legalDailyMinutes) -
          Math.max(0, prevDayNet - config.legalDailyMinutes);
        const ordinaryForSession = ns.netMinutes - dailyOtForSession;

        // Step 6: Weekly overtime without double counting
        const prevWeekOrd = weeklyOrdinaryCounter.get(wkKey) ?? 0;
        const newWeekOrd = prevWeekOrd + ordinaryForSession;
        weeklyOrdinaryCounter.set(wkKey, newWeekOrd);

        const weeklyOtForSession =
          Math.max(0, newWeekOrd - config.legalWeeklyMinutes) -
          Math.max(0, prevWeekOrd - config.legalWeeklyMinutes);

        const sessionTotalOt = dailyOtForSession + weeklyOtForSession;

        // Step 8: Monthly 60h tier (>3600m)
        const prevMonthOt = cumulativeMonthOtMinutes;
        const newMonthOt = prevMonthOt + sessionTotalOt;
        cumulativeMonthOtMinutes = newMonthOt;

        const sessionOver60 =
          Math.max(0, newMonthOt - 3600) - Math.max(0, prevMonthOt - 3600);
        const sessionStdOt = sessionTotalOt - sessionOver60;

        // Overlap of overtime with night (conservative tail-minute allocation if single session)
        const sessionOtNight = Math.min(ns.nightMinutes, sessionTotalOt);
        const sessionOver60Night = Math.min(sessionOtNight, sessionOver60);

        dayDailyOt += sessionTotalOt;
        dayOtNight += sessionOtNight;
        dayOver60 += sessionOver60;
        dayOver60Night += sessionOver60Night;

        addBucket('OT', ns.session.hourlyYen, config.premiumOvertimeBps, sessionStdOt, date);
        addBucket('OVER60', ns.session.hourlyYen, config.premiumOver60hBps, sessionOver60, date);
      }
    }

    dayResults.push({
      businessDate: date,
      grossMinutes: dayGross,
      breakMinutes: dayBreak,
      netMinutes: dayNet,
      nightMinutes: dayNight,
      statutoryOvertimeMinutes: dayDailyOt,
      overtimeNightMinutes: dayOtNight,
      legalHolidayMinutes: dayHoliday,
      legalHolidayNightMinutes: dayHolidayNight,
      over60hMinutes: dayOver60,
      over60hNightMinutes: dayOver60Night,
      violations: dayViolations,
    });
  }

  // Step 10: Single per-line rounding per period
  const lines: WageLine[] = [];
  let totalGrossYen: Yen = 0;

  // Merge buckets of same code & rateBps if single wage or preserve per-rate cleanly
  for (const b of buckets.values()) {
    let effectiveMinutes = b.minutes;
    if (options.monthly30MinRounding) {
      effectiveMinutes = Math.round(effectiveMinutes / 30) * 30;
    }
    const amountYen = computeWageLineAmountYen(
      effectiveMinutes,
      b.hourlyYen,
      b.rateBps,
      options.roundingMode as RoundingMode,
    );
    totalGrossYen += amountYen;
    lines.push({
      code: b.code,
      minutes: effectiveMinutes,
      rate: b.rateBps / 100,
      amountYen,
      contributingDates: [...b.dates].sort(),
    });
  }

  return {
    dayResults,
    lines,
    totalGrossYen,
    warnings,
  };
}
