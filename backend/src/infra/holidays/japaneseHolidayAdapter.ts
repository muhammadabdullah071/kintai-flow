import holidayJp from '@holiday-jp/holiday_jp';
import { LocalDate } from '../../domain/value-objects/types';

export function isJapaneseNationalHoliday(dateStr: LocalDate): { isHoliday: boolean; nameJa?: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const hol = holidayJp.between(dt, dt);
  if (hol.length > 0) {
    return { isHoliday: true, nameJa: hol[0].name };
  }
  return { isHoliday: false };
}

export function listJapaneseNationalHolidays(year: number): { date: LocalDate; nameJa: string }[] {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  return holidayJp.between(start, end).map((h) => {
    const dt = h.date;
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return { date: `${yy}-${mm}-${dd}`, nameJa: h.name };
  });
}
