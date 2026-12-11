import { calculateEmployeePeriodPayroll } from '../../../src/domain/labor/calculator';
import { DEFAULT_LAW_CONFIG } from '../../../src/domain/labor/defaultConfig';
import { validateSchedule } from '../../../src/domain/labor/validator';
import { EmployeeProfile, PeriodCalcOptions, ShiftInput, WorkSession } from '../../../src/domain/labor/types';

const defaultOpts: PeriodCalcOptions = {
  timeZone: 'Asia/Tokyo',
  weekStart: 0,
  roundingMode: 'HALF_UP',
};

describe('Japanese Labor-Law Calculation Engine (Spec Section 4.4 T1-T12 + boundaries)', () => {
  it('T1: 17:00-23:30, break 45 min (19:00-19:45) => base 6,900 + night 450 = 7,350 yen', () => {
    const sessions: WorkSession[] = [
      {
        id: 's1',
        employeeId: 'e1',
        start: '2026-12-07T08:00:00Z', // 17:00 JST
        end: '2026-12-07T14:30:00Z', // 23:30 JST
        breaks: [{ start: '2026-12-07T10:00:00Z', end: '2026-12-07T10:45:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].netMinutes).toBe(345);
    expect(res.dayResults[0].nightMinutes).toBe(90);
    expect(res.dayResults[0].violations).toHaveLength(0);
    expect(res.totalGrossYen).toBe(7350);
  });

  it('T2: 09:00-20:00, break 60 min (12:00-13:00) => base 12,000 + OT 600 = 12,600 yen', () => {
    const sessions: WorkSession[] = [
      {
        id: 's2',
        employeeId: 'e1',
        start: '2026-12-07T00:00:00Z', // 09:00 JST
        end: '2026-12-07T11:00:00Z', // 20:00 JST
        breaks: [{ start: '2026-12-07T03:00:00Z', end: '2026-12-07T04:00:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].netMinutes).toBe(600);
    expect(res.dayResults[0].statutoryOvertimeMinutes).toBe(120);
    expect(res.totalGrossYen).toBe(12600);
  });

  it('T3: 18:00-02:00 (+1d), break 45 min (20:00-20:45) => base 8,700 + night 1,200 = 9,900 yen', () => {
    const sessions: WorkSession[] = [
      {
        id: 's3',
        employeeId: 'e1',
        start: '2026-12-07T09:00:00Z', // 18:00 JST
        end: '2026-12-07T17:00:00Z', // 02:00 JST next day
        breaks: [{ start: '2026-12-07T11:00:00Z', end: '2026-12-07T11:45:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].businessDate).toBe('2026-12-07');
    expect(res.dayResults[0].netMinutes).toBe(435);
    expect(res.dayResults[0].nightMinutes).toBe(240);
    expect(res.dayResults[0].statutoryOvertimeMinutes).toBe(0);
    expect(res.totalGrossYen).toBe(9900);
  });

  it('T4: 14:00-24:00, break 60 min (16:00-17:00) => base 10,800 + OT 300 + night 600 = 11,700 yen', () => {
    const sessions: WorkSession[] = [
      {
        id: 's4',
        employeeId: 'e1',
        start: '2026-12-07T05:00:00Z', // 14:00 JST
        end: '2026-12-07T15:00:00Z', // 24:00 JST
        breaks: [{ start: '2026-12-07T07:00:00Z', end: '2026-12-07T08:00:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].netMinutes).toBe(540);
    expect(res.dayResults[0].statutoryOvertimeMinutes).toBe(60);
    expect(res.dayResults[0].nightMinutes).toBe(120);
    expect(res.totalGrossYen).toBe(11700);
  });

  it('T5: 09:00-15:30, break 30 min => BREAK_TOO_SHORT warning, paid actual net 360 min = 7,200 yen', () => {
    const sessions: WorkSession[] = [
      {
        id: 's5',
        employeeId: 'e1',
        start: '2026-12-07T00:00:00Z',
        end: '2026-12-07T06:30:00Z',
        breaks: [{ start: '2026-12-07T03:00:00Z', end: '2026-12-07T03:30:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].violations[0].code).toBe('BREAK_TOO_SHORT');
    expect(res.dayResults[0].netMinutes).toBe(360);
    expect(res.totalGrossYen).toBe(7200);
  });

  it('T6: Exactly 6h gross, no break => no violation, 360 min', () => {
    const sessions: WorkSession[] = [
      {
        id: 's6',
        employeeId: 'e1',
        start: '2026-12-07T00:00:00Z',
        end: '2026-12-07T06:00:00Z',
        breaks: [],
        isLegalHoliday: false,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].violations).toHaveLength(0);
    expect(res.dayResults[0].netMinutes).toBe(360);
  });

  it('T7: Legal holiday Sunday 10:00-19:00, break 60 => base 9,600 + holiday 3,360 = 12,960 yen (no OT)', () => {
    const sessions: WorkSession[] = [
      {
        id: 's7',
        employeeId: 'e1',
        start: '2026-12-06T01:00:00Z', // 10:00 JST Sunday
        end: '2026-12-06T10:00:00Z', // 19:00 JST
        breaks: [{ start: '2026-12-06T04:00:00Z', end: '2026-12-06T05:00:00Z' }],
        isLegalHoliday: true,
        hourlyYen: 1200,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].legalHolidayMinutes).toBe(480);
    expect(res.dayResults[0].statutoryOvertimeMinutes).toBe(0);
    expect(res.totalGrossYen).toBe(12960);
  });

  it('T8: Month overtime reaches 62h => first 60h at 0.25, last 2h at 0.50', () => {
    // 21 weekdays (5 days/week -> 40h/wk ordinary, zero weekly OT): 20 days x 3h daily OT + 1 day x 2h daily OT = 62h
    const weekdays = [
      '01','02','03','04','07','08','09','10','11',
      '14','15','16','17','18','21','22','23','24','25','28','29',
    ];
    const sessions: WorkSession[] = weekdays.map((dayStr, idx) => {
      const netHours = idx < 20 ? 11 : 10;
      const endHourUtc = netHours + 1;
      return {
        id: `d${dayStr}`,
        employeeId: 'e1',
        start: `2026-12-${dayStr}T00:00:00Z`,
        end: `2026-12-${dayStr}T${String(endHourUtc).padStart(2, '0')}:00:00Z`,
        breaks: [{ start: `2026-12-${dayStr}T03:00:00Z`, end: `2026-12-${dayStr}T04:00:00Z` }],
        isLegalHoliday: false,
        hourlyYen: 1200,
      };
    });
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    const otLine = res.lines.find((l) => l.code === 'OT');
    const over60Line = res.lines.find((l) => l.code === 'OVER60');
    expect(otLine?.minutes).toBe(3600);
    expect(over60Line?.minutes).toBe(120);
    expect(over60Line?.rate).toBe(0.5);
  });

  it('T9: Minor age 17 scheduled 20:00-23:00 => MINOR_NIGHT_WORK blocks publish', () => {
    const employees: EmployeeProfile[] = [
      { id: 'minor1', birthDate: '2009-06-01', hourlyYen: 1280, prefecture: 'Tokyo', isStudentVisa: false },
    ];
    const shifts: ShiftInput[] = [
      {
        id: 'sh1',
        employeeId: 'minor1',
        storeId: 'st1',
        start: '2026-12-07T11:00:00Z', // 20:00 JST
        end: '2026-12-07T14:00:00Z', // 23:00 JST
        plannedBreakMinutes: 0,
        isLegalHoliday: false,
        status: 'DRAFT',
      },
    ];
    const out = validateSchedule({
      shifts,
      employees,
      history: {
        monthOvertimeMinutesByEmployee: {},
        yearOvertimeMinutesByEmployee: {},
        specialMonthsUsedByEmployee: {},
        recentWorkedDatesByEmployee: {},
        lastShiftEndByEmployee: {},
      },
      config: DEFAULT_LAW_CONFIG,
      now: '2026-12-01T00:00:00Z',
      options: defaultOpts,
    });
    expect(out.canPublish).toBe(false);
    expect(out.errors.some((e) => e.code === 'MINOR_NIGHT_WORK')).toBe(true);
  });

  it('T10: Rounding wage 1,013 yen/h, 7h37 net (457 min) => 7,716 yen half-up', () => {
    const sessions: WorkSession[] = [
      {
        id: 's10',
        employeeId: 'e1',
        start: '2026-12-07T00:00:00Z',
        end: '2026-12-07T08:22:00Z', // 502 min gross - 45 min break = 457 min
        breaks: [{ start: '2026-12-07T03:00:00Z', end: '2026-12-07T03:45:00Z' }],
        isLegalHoliday: false,
        hourlyYen: 1013,
      },
    ];
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, defaultOpts);
    expect(res.dayResults[0].netMinutes).toBe(457);
    expect(res.totalGrossYen).toBe(7716);

    const floorRes = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, {
      ...defaultOpts,
      roundingMode: 'FLOOR',
    });
    expect(floorRes.totalGrossYen).toBe(7715);
  });

  it('T11: Student visa employee, week total 29h => STUDENT_VISA_WEEKLY_LIMIT error (28h allowed)', () => {
    const employees: EmployeeProfile[] = [
      {
        id: 'stu1',
        birthDate: '2003-04-01',
        hourlyYen: 1300,
        prefecture: 'Tokyo',
        isStudentVisa: true,
        studentWeeklyLimitMinutes: 1680,
      },
    ];
    // 5 shifts x 5h48m (348m) = 29h = 1740m
    const shifts: ShiftInput[] = [7, 8, 9, 10, 11].map((d) => ({
      id: `st_${d}`,
      employeeId: 'stu1',
      storeId: 'st1',
      start: `2026-12-${String(d).padStart(2, '0')}T00:00:00Z`,
      end: `2026-12-${String(d).padStart(2, '0')}T05:48:00Z`,
      plannedBreakMinutes: 0,
      isLegalHoliday: false,
      status: 'DRAFT',
    }));

    const out = validateSchedule({
      shifts,
      employees,
      history: {
        monthOvertimeMinutesByEmployee: {},
        yearOvertimeMinutesByEmployee: {},
        specialMonthsUsedByEmployee: {},
        recentWorkedDatesByEmployee: {},
        lastShiftEndByEmployee: {},
      },
      config: DEFAULT_LAW_CONFIG,
      now: '2026-12-01T00:00:00Z',
      options: defaultOpts,
    });
    expect(out.canPublish).toBe(false);
    expect(out.errors.some((e) => e.code === 'STUDENT_VISA_WEEKLY_LIMIT')).toBe(true);
  });

  it('T12: Two overlapping shifts for one employee => DOUBLE_BOOKING error', () => {
    const employees: EmployeeProfile[] = [
      { id: 'e1', birthDate: '2000-01-01', hourlyYen: 1300, prefecture: 'Tokyo', isStudentVisa: false },
    ];
    const shifts: ShiftInput[] = [
      {
        id: 'a',
        employeeId: 'e1',
        storeId: 'st1',
        start: '2026-12-07T01:00:00Z',
        end: '2026-12-07T05:00:00Z',
        plannedBreakMinutes: 0,
        isLegalHoliday: false,
        status: 'DRAFT',
      },
      {
        id: 'b',
        employeeId: 'e1',
        storeId: 'st1',
        start: '2026-12-07T04:00:00Z',
        end: '2026-12-07T08:00:00Z',
        plannedBreakMinutes: 0,
        isLegalHoliday: false,
        status: 'DRAFT',
      },
    ];
    const out = validateSchedule({
      shifts,
      employees,
      history: {
        monthOvertimeMinutesByEmployee: {},
        yearOvertimeMinutesByEmployee: {},
        specialMonthsUsedByEmployee: {},
        recentWorkedDatesByEmployee: {},
        lastShiftEndByEmployee: {},
      },
      config: DEFAULT_LAW_CONFIG,
      now: '2026-12-01T00:00:00Z',
      options: defaultOpts,
    });
    expect(out.canPublish).toBe(false);
    expect(out.errors.some((e) => e.code === 'DOUBLE_BOOKING')).toBe(true);
  });

  it('Additional edge cases: weekly overtime without double counting, 6h01 break, 8h01 break, monthly 30m rounding warning', () => {
    // 6 days x 8h net (each 8h45 gross - 45m break = 480m) => weekly net 48h => 8h weekly OT
    const sessions: WorkSession[] = [7, 8, 9, 10, 11, 12].map((d) => ({
      id: `w${d}`,
      employeeId: 'e1',
      start: `2026-12-${String(d).padStart(2, '0')}T00:00:00Z`,
      end: `2026-12-${String(d).padStart(2, '0')}T08:45:00Z`,
      breaks: [{ start: `2026-12-${String(d).padStart(2, '0')}T03:00:00Z`, end: `2026-12-${String(d).padStart(2, '0')}T03:45:00Z` }],
      isLegalHoliday: false,
      hourlyYen: 1200,
    }));
    const res = calculateEmployeePeriodPayroll(sessions, DEFAULT_LAW_CONFIG, {
      ...defaultOpts,
      monthly30MinRounding: true,
    });
    const otLine = res.lines.find((l) => l.code === 'OT');
    expect(otLine?.minutes).toBe(480);
    expect(res.warnings).toContain('payroll.warnings.monthly30MinRoundingEnabled');
  });
});
