import { LocalDate } from '../value-objects/types';

const JA_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export interface EraDateResult {
  eraNameJa: string;
  eraYear: number;
  eraYearText: string;
  month: number;
  day: number;
  weekdayJa: string;
  formattedJa: string;
  formattedWithWeekdayJa: string;
}

/**
 * Convert ISO YYYY-MM-DD date to Japanese Imperial Era (和暦).
 * Boundaries:
 * - Reiwa: 2019-05-01 onward
 * - Heisei: 1989-01-08 .. 2019-04-30
 * - Showa: 1926-12-25 .. 1989-01-07
 */
export function eraOf(dateStr: LocalDate): EraDateResult {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    throw new Error(`Invalid date string for eraOf: ${dateStr}`);
  }

  let eraNameJa = '西暦';
  let eraYear = y;

  if (dateStr >= '2019-05-01') {
    eraNameJa = '令和';
    eraYear = y - 2018;
  } else if (dateStr >= '1989-01-08') {
    eraNameJa = '平成';
    eraYear = y - 1988;
  } else if (dateStr >= '1926-12-25') {
    eraNameJa = '昭和';
    eraYear = y - 1925;
  }

  const eraYearText = eraYear === 1 && eraNameJa !== '西暦' ? '元' : String(eraYear);
  const weekdayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const weekdayJa = JA_WEEKDAYS[weekdayIdx] ?? '';
  const formattedJa = `${eraNameJa}${eraYearText}年${m}月${d}日`;
  return {
    eraNameJa,
    eraYear,
    eraYearText,
    month: m,
    day: d,
    weekdayJa,
    formattedJa,
    formattedWithWeekdayJa: `${formattedJa}(${weekdayJa})`,
  };
}

/**
 * NFKC normalize (full-width alphanumerics/spaces -> half-width, half-width katakana -> full-width),
 * trim and collapse repeated whitespace.
 */
export function normalizeInput(raw: string): string {
  return raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
}

export function toHiragana(input: string): string {
  const normalized = normalizeInput(input);
  return normalized.replace(/[\u30A1-\u30F6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60),
  );
}

export function toKatakana(input: string): string {
  const normalized = normalizeInput(input);
  return normalized.replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60),
  );
}

export function isKanaOnly(input: string): boolean {
  const normalized = normalizeInput(input);
  return /^[\u3040-\u309F\u30A0-\u30FFー\s]+$/.test(normalized);
}

export function formatJapanesePostalCode(raw: string): string {
  const digits = normalizeInput(raw).replace(/[^0-9]/g, '');
  if (digits.length !== 7) {
    throw new Error('Postal code must contain 7 digits');
  }
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

export function formatJapanesePhone(raw: string): string {
  const digits = normalizeInput(raw).replace(/[^0-9]/g, '');
  if (digits.length === 11 && /^0[789]0/.test(digits)) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10 && digits.startsWith('03')) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return normalizeInput(raw);
}
