import { DateTime } from 'luxon';

const JA_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function formatJstTime(isoUtc: string): string {
  return DateTime.fromISO(isoUtc, { zone: 'utc' }).setZone('Asia/Tokyo').toFormat('HH:mm');
}

export function formatJstDate(isoUtc: string): string {
  return DateTime.fromISO(isoUtc, { zone: 'utc' }).setZone('Asia/Tokyo').toFormat('yyyy-MM-dd');
}

export function formatJstDateTimeLocal(isoUtc: string): string {
  return DateTime.fromISO(isoUtc, { zone: 'utc' }).setZone('Asia/Tokyo').toFormat("yyyy-MM-dd'T'HH:mm");
}

export function jstDateTimeLocalToIso(value: string): string | null {
  const dt = DateTime.fromISO(value, { zone: 'Asia/Tokyo' });
  return dt.isValid ? dt.toUTC().toISO() : null;
}

export function formatEraJa(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  let era = '西暦';
  let yr = y;
  if (dateStr >= '2019-05-01') {
    era = '令和';
    yr = y - 2018;
  } else if (dateStr >= '1989-01-08') {
    era = '平成';
    yr = y - 1988;
  }
  const yrStr = yr === 1 && era !== '西暦' ? '元' : String(yr);
  const wd = JA_WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? '';
  return `${era}${yrStr}年${m}月${d}日(${wd})`;
}

export function formatYen(amount: number): string {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(amount);
}
