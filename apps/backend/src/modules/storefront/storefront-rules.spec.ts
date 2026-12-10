import { openState, paymentOptions, slugify } from './storefront-rules';

const week = (open: string, close: string) =>
  Array.from({ length: 7 }, () => ({ open, close, closed: false }));

describe('storefront rules', () => {
  const tz = 'Asia/Kolkata';
  // 2026-12-10 is a Thursday. 14:30 UTC = 20:00 IST.
  const at = (ist: string) => new Date(`2026-12-10T${ist}:00+05:30`);

  it('is always open without hours', () => {
    expect(openState({ dayEndTime: '00:00' }, tz, at('03:00')).open).toBe(true);
  });

  it('follows the day hours', () => {
    const rules = { dayEndTime: '00:00', weeklyHours: week('11:00', '23:00') };
    expect(openState(rules, tz, at('10:59')).open).toBe(false);
    expect(openState(rules, tz, at('11:00')).open).toBe(true);
    expect(openState(rules, tz, at('23:00')).open).toBe(false);
  });

  it('handles hours that run past midnight', () => {
    const rules = { dayEndTime: '04:00', weeklyHours: week('18:00', '02:00') };
    expect(openState(rules, tz, at('01:30')).open).toBe(true);
    expect(openState(rules, tz, at('02:30')).open).toBe(false);
    expect(openState(rules, tz, at('19:00')).open).toBe(true);
  });

  it('honours a closed special day', () => {
    const rules = {
      dayEndTime: '00:00',
      weeklyHours: week('11:00', '23:00'),
      overrides: { '2026-12-10': { open: null, close: null, closed: true } },
    };
    expect(openState(rules, tz, at('13:00')).open).toBe(false);
  });

  it('works out payment options', () => {
    expect(paymentOptions('BOTH', true)).toEqual({ payNow: true, cod: true });
    expect(paymentOptions('PAY_FIRST', true)).toEqual({ payNow: true, cod: false });
    expect(paymentOptions('PAY_FIRST', false)).toEqual({ payNow: false, cod: true });
    expect(paymentOptions('COD', true)).toEqual({ payNow: false, cod: true });
  });

  it('makes slugs', () => {
    expect(slugify('Café Mocha & Co.')).toBe('cafe-mocha-co');
    expect(slugify('A')).toMatch(/^a-[a-z0-9]{1,4}$/);
  });
});
