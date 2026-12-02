import {
  businessDate,
  businessDayBoundary,
  businessRange,
  type BusinessDayRules,
} from './time';

const TZ = 'Asia/Kolkata';
// 2026-11-29 is a Sunday.
const ist = (local: string) => new Date(`${local}+05:30`);

describe('business day', () => {
  it('defaults to plain calendar days', () => {
    const rules: BusinessDayRules = { dayEndTime: '00:00' };
    expect(businessDate(ist('2026-11-29T23:59:00'), TZ, rules)).toBe(
      '2026-11-29',
    );
    expect(businessDate(ist('2026-11-30T00:01:00'), TZ, rules)).toBe(
      '2026-11-30',
    );
    expect(businessRange('2026-11-29', '2026-11-29', TZ, rules)).toEqual({
      gte: ist('2026-11-29T00:00:00'),
      lt: ist('2026-11-30T00:00:00'),
    });
  });

  it('a standard day end keeps after-midnight bills on the evening before', () => {
    const rules: BusinessDayRules = { dayEndTime: '04:00' };
    expect(businessDate(ist('2026-11-30T02:30:00'), TZ, rules)).toBe(
      '2026-11-29',
    );
    expect(businessDate(ist('2026-11-30T04:00:00'), TZ, rules)).toBe(
      '2026-11-30',
    );
    expect(businessRange('2026-11-29', '2026-11-29', TZ, rules)).toEqual({
      gte: ist('2026-11-29T04:00:00'),
      lt: ist('2026-11-30T04:00:00'),
    });
  });

  it('a Sunday open till 03:00 pushes that night into Sunday', () => {
    const week = Array.from({ length: 7 }, () => ({
      open: '11:00',
      close: '00:00',
      closed: false,
    }));
    week[0] = { open: '11:00', close: '03:00', closed: false }; // Sunday
    const rules: BusinessDayRules = { dayEndTime: '00:00', weeklyHours: week };
    // Monday morning boundary moves to 03:00 …
    expect(businessDayBoundary('2026-11-30', rules)).toBe(180);
    expect(businessDate(ist('2026-11-30T02:45:00'), TZ, rules)).toBe(
      '2026-11-29',
    );
    expect(businessDate(ist('2026-11-30T03:05:00'), TZ, rules)).toBe(
      '2026-11-30',
    );
    // … every other morning stays at midnight.
    expect(businessDayBoundary('2026-11-29', rules)).toBe(0);
    expect(businessDate(ist('2026-11-29T00:30:00'), TZ, rules)).toBe(
      '2026-11-29',
    );
  });

  it('a one-off special day overrides the weekly hours', () => {
    const rules: BusinessDayRules = {
      dayEndTime: '00:00',
      overrides: {
        '2026-11-25': { open: '12:00', close: '02:30', closed: false },
      },
    };
    expect(businessDate(ist('2026-11-26T02:00:00'), TZ, rules)).toBe(
      '2026-11-25',
    );
    expect(businessDate(ist('2026-11-27T02:00:00'), TZ, rules)).toBe(
      '2026-11-27',
    );
  });

  it('a closed day or a same-day close does not move the boundary', () => {
    const rules: BusinessDayRules = {
      dayEndTime: '01:00',
      overrides: {
        '2026-11-25': { open: '11:00', close: '03:00', closed: true },
        '2026-11-26': { open: '11:00', close: '23:00', closed: false },
      },
    };
    expect(businessDayBoundary('2026-11-26', rules)).toBe(60);
    expect(businessDayBoundary('2026-11-27', rules)).toBe(60);
  });

  it('never goes past the next day’s opening time', () => {
    const rules: BusinessDayRules = {
      dayEndTime: '00:00',
      overrides: {
        '2026-11-25': { open: '11:00', close: '06:00', closed: false },
        '2026-11-26': { open: '05:00', close: '23:00', closed: false },
      },
    };
    expect(businessDayBoundary('2026-11-26', rules)).toBe(300);
  });
});
