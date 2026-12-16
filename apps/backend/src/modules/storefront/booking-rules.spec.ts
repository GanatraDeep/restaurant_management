import { bookingInstant, bookingProblem, bookingSlots } from './booking-rules';

const tz = 'Asia/Kolkata';
const week = (open: string, close: string) =>
  Array.from({ length: 7 }, () => ({ open, close, closed: false }));
const now = new Date('2026-12-10T12:00:00+05:30');

describe('booking rules', () => {
  it('turns local date and time into the right instant', () => {
    expect(bookingInstant('2026-12-10', '19:30', tz).toISOString()).toBe(
      '2026-12-10T14:00:00.000Z',
    );
  });

  it('offers slots inside opening hours, last seating 30 min before close', () => {
    const rules = { dayEndTime: '00:00', weeklyHours: week('11:00', '23:00') };
    const slots = bookingSlots(rules, tz, '2026-12-11', now);
    expect(slots[0]).toBe('11:00');
    expect(slots[slots.length - 1]).toBe('22:00');
    expect(slots).not.toContain('22:30');
  });

  it('skips slots too soon today', () => {
    const rules = { dayEndTime: '00:00', weeklyHours: week('11:00', '23:00') };
    const slots = bookingSlots(rules, tz, '2026-12-10', now);
    expect(slots[0]).toBe('12:30');
    expect(bookingProblem(rules, tz, '2026-12-10', '12:00', now)).toMatch(
      /30 minutes/,
    );
  });

  it('keeps after-midnight slots of a late night', () => {
    const rules = { dayEndTime: '04:00', weeklyHours: week('18:00', '02:00') };
    const slots = bookingSlots(rules, tz, '2026-12-12', now);
    expect(slots).toContain('00:30');
    expect(slots).toContain('01:00');
    expect(slots).not.toContain('01:30');
    expect(slots).toContain('18:00');
  });

  it('refuses closed days and dates too far ahead', () => {
    const closedWeek = week('11:00', '23:00').map((d) => ({
      ...d,
      closed: true,
    }));
    const rules = { dayEndTime: '00:00', weeklyHours: closedWeek };
    expect(bookingProblem(rules, tz, '2026-12-11', '13:00', now)).toMatch(
      /closed/,
    );
    expect(
      bookingProblem({ dayEndTime: '00:00' }, tz, '2027-01-15', '13:00', now),
    ).toMatch(/30 days/);
  });

  it('allows any time when no hours are set', () => {
    expect(
      bookingSlots({ dayEndTime: '00:00' }, tz, '2026-12-11', now),
    ).toHaveLength(48);
  });
});
