export type Minutes = number; // integer minutes
export type Yen = number; // integer Japanese yen
export type Instant = string; // UTC ISO 8601
export type LocalDate = string; // YYYY-MM-DD in tenant timezone

export type Role = 'OWNER' | 'MANAGER' | 'STAFF';
export type RoundingMode = 'HALF_UP' | 'FLOOR' | 'CEIL';

/**
 * Exact rational rounding for monetary amounts in yen.
 * Avoids floating-point drift by keeping numerator/denominator as integers via BigInt.
 */
export function roundRationalYen(
  numerator: bigint,
  denominator: bigint,
  mode: RoundingMode = 'HALF_UP',
): Yen {
  if (denominator <= 0n) {
    throw new Error('Denominator must be positive');
  }
  if (numerator === 0n) return 0;

  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;

  let rounded = quotient;
  if (remainder > 0n) {
    if (mode === 'HALF_UP') {
      if (remainder * 2n >= denominator) {
        rounded += 1n;
      }
    } else if (mode === 'CEIL') {
      if (!negative) rounded += 1n;
    } else if (mode === 'FLOOR') {
      if (negative) rounded += 1n;
    }
  }

  return Number(negative ? -rounded : rounded);
}

/**
 * Multiply integer minutes * integer hourly rate * rational premium (e.g. 25 / 100)
 * divided by 60 minutes per hour, rounded once per pay line.
 */
export function computeWageLineAmountYen(
  minutes: Minutes,
  hourlyYen: Yen,
  rateBps: number, // e.g. 100 = 1.00, 25 = 0.25, 35 = 0.35, 50 = 0.50
  mode: RoundingMode = 'HALF_UP',
): Yen {
  const num = BigInt(Math.round(minutes)) * BigInt(Math.round(hourlyYen)) * BigInt(Math.round(rateBps));
  const den = 60n * 100n;
  return roundRationalYen(num, den, mode);
}
