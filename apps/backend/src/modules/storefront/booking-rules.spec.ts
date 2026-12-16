import {
  bookedTableIds,
  bookingInstant,
  bookingProblem,
  bookingSlots,
  tableFit,
} from './booking-rules';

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

describe('bookedTableIds', () => {
  const at = new Date('2026-12-17T14:00:00Z');
  const b = (tableId: string | null, iso: string, durationMinutes = 90) => ({
    tableId,
    reservedAt: new Date(iso),
    durationMinutes,
  });

  it('finds bookings that overlap the 90-minute window', () => {
    const ids = bookedTableIds(
      [
        b('a', '2026-12-17T13:00:00Z'), // 13:00–14:30 overlaps
        b('b', '2026-12-17T12:30:00Z'), // ends 14:00 exactly: free
        b('c', '2026-12-17T15:29:00Z'), // starts before 15:30: overlaps
        b('d', '2026-12-17T15:30:00Z'), // starts as ours ends: free
        b(null, '2026-12-17T14:00:00Z'),
      ],
      at,
    );
    expect([...ids].sort()).toEqual(['a', 'c']);
  });
});

describe('tableFit', () => {
  it('rejects small tables and flags much bigger ones', () => {
    expect(tableFit(2, 4)).toBe('small');
    expect(tableFit(4, 4)).toBe('ok');
    expect(tableFit(4, 2)).toBe('ok');
    expect(tableFit(6, 2)).toBe('large');
    expect(tableFit(8, 4)).toBe('ok');
    expect(tableFit(10, 4)).toBe('large');
    expect(tableFit(3, 1)).toBe('ok');
  });
});
