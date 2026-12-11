import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { evaluateShiftClient } from './lib/laborRules';
import en from './locales/en.json';
import ja from './locales/ja.json';

describe('Frontend App, Labor Rules Parity & i18n Key Parity', () => {
  it('renders Landing Page with demo CTAs', () => {
    render(<App />);
    expect(screen.getByText(/Shifts and attendance, without the mistakes/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Try demo as Manager/i)[0]).toBeInTheDocument();
  });

  it('client laborRules mirror domain test vectors T1-T4, T7', () => {
    const t1 = evaluateShiftClient({ startHm: '17:00', endHm: '23:30', breakMinutes: 45, hourlyYen: 1200, isLegalHoliday: false });
    expect(t1.totalYen).toBe(7350);
    expect(t1.breakViolation).toBe(false);

    const t2 = evaluateShiftClient({ startHm: '09:00', endHm: '20:00', breakMinutes: 60, hourlyYen: 1200, isLegalHoliday: false });
    expect(t2.totalYen).toBe(12600);

    const t3 = evaluateShiftClient({ startHm: '18:00', endHm: '02:00', breakMinutes: 45, hourlyYen: 1200, isLegalHoliday: false });
    expect(t3.totalYen).toBe(9900);

    const t4 = evaluateShiftClient({ startHm: '14:00', endHm: '24:00', breakMinutes: 60, hourlyYen: 1200, isLegalHoliday: false });
    expect(t4.totalYen).toBe(11700);

    const t7 = evaluateShiftClient({ startHm: '10:00', endHm: '19:00', breakMinutes: 60, hourlyYen: 1200, isLegalHoliday: true });
    expect(t7.totalYen).toBe(12960);
  });

  it('has 100% EN/JA translation key parity', () => {
    const collectKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) => {
        const key = prefix ? `${prefix}.${k}` : k;
        return typeof v === 'object' && v !== null
          ? collectKeys(v as Record<string, unknown>, key)
          : [key];
      });
    expect(collectKeys(en).sort()).toEqual(collectKeys(ja).sort());
  });
});
