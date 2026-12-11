/**
 * Client-side mirror of Japanese Labor Standards Act rules for instant
 * shift-board feedback and the landing-page Live Compliance Simulator.
 * The backend domain engine remains authoritative.
 */
export interface ClientShiftEvalInput {
  startHm: string; // e.g. "17:00"
  endHm: string; // e.g. "23:30" (if <= start, treated as overnight +1d)
  breakMinutes: number;
  hourlyYen: number;
  isLegalHoliday: boolean;
}

export interface ClientShiftEvalOutput {
  grossMinutes: number;
  netMinutes: number;
  requiredBreakMinutes: number;
  breakViolation: boolean;
  nightMinutes: number;
  overtimeMinutes: number;
  holidayMinutes: number;
  baseYen: number;
  overtimeYen: number;
  nightYen: number;
  holidayYen: number;
  totalYen: number;
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function roundHalfUpYen(minutes: number, hourlyYen: number, rate: number): number {
  return Math.floor((minutes * hourlyYen * rate) / 60 + 0.5);
}

export function evaluateShiftClient(input: ClientShiftEvalInput): ClientShiftEvalOutput {
  const s = parseHm(input.startHm);
  let e = parseHm(input.endHm);
  if (e <= s) e += 1440;

  const grossMinutes = e - s;
  const breakMinutes = Math.max(0, input.breakMinutes);
  const netMinutes = Math.max(0, grossMinutes - breakMinutes);
  const requiredBreakMinutes = grossMinutes > 480 ? 60 : grossMinutes > 360 ? 45 : 0;
  const breakViolation = breakMinutes < requiredBreakMinutes;

  // Night windows [00:00, 05:00) and [22:00, 29:00)
  const nightWindows = [
    [0, 300],
    [1320, 1740],
  ];
  let nightGross = 0;
  for (const [nwS, nwE] of nightWindows) {
    const ov = Math.min(e, nwE) - Math.max(s, nwS);
    if (ov > 0) nightGross += ov;
  }
  const nonNightGross = Math.max(0, grossMinutes - nightGross);
  const breakInNight = Math.max(0, breakMinutes - nonNightGross);
  const nightMinutes = Math.max(0, nightGross - breakInNight);

  const overtimeMinutes = input.isLegalHoliday ? 0 : Math.max(0, netMinutes - 480);
  const holidayMinutes = input.isLegalHoliday ? netMinutes : 0;

  const baseYen = roundHalfUpYen(netMinutes, input.hourlyYen, 1.0);
  const overtimeYen = roundHalfUpYen(overtimeMinutes, input.hourlyYen, 0.25);
  const nightYen = roundHalfUpYen(nightMinutes, input.hourlyYen, 0.25);
  const holidayYen = roundHalfUpYen(holidayMinutes, input.hourlyYen, 0.35);

  return {
    grossMinutes,
    netMinutes,
    requiredBreakMinutes,
    breakViolation,
    nightMinutes,
    overtimeMinutes,
    holidayMinutes,
    baseYen,
    overtimeYen,
    nightYen,
    holidayYen,
    totalYen: baseYen + overtimeYen + nightYen + holidayYen,
  };
}
