import {
  dailySeries,
  hourlySeries,
  parsePeriod,
  presetRange,
} from './sales-overview';

const at = (iso: string) => new Date(iso);

describe('hourlySeries', () => {
  it('buckets by local hour with the report labels and fills quiet hours', () => {
    const s = hourlySeries(
      [
        { createdAt: at('2026-12-15T07:10:00Z'), amount: 100 }, // 12:40 IST
        { createdAt: at('2026-12-15T07:20:00Z'), amount: 50 }, // 12:50 IST
        { createdAt: at('2026-12-15T09:45:00Z'), amount: 30 }, // 15:15 IST
      ],
      'Asia/Kolkata',
      0,
    );
    expect(s).toEqual([
      { key: '12:00–13:00', amount: 150, orders: 2 },
      { key: '13:00–14:00', amount: 0, orders: 0 },
      { key: '14:00–15:00', amount: 0, orders: 0 },
      { key: '15:00–16:00', amount: 30, orders: 1 },
    ]);
  });

  it('puts after-midnight hours after the evening when the day ends late', () => {
    const s = hourlySeries(
      [
        { createdAt: at('2026-12-15T16:30:00Z'), amount: 10 }, // 22:00 IST
        { createdAt: at('2026-12-15T19:00:00Z'), amount: 20 }, // 00:30 IST
      ],
      'Asia/Kolkata',
      4,
    );
    expect(s.map((p) => p.key)).toEqual([
      '22:00–23:00',
      '23:00–00:00',
      '00:00–01:00',
    ]);
  });

  it('is empty with no orders', () => {
    expect(hourlySeries([], 'Asia/Kolkata', 0)).toEqual([]);
  });
});

describe('dailySeries', () => {
  it('lists every day in the range', () => {
    expect(
      dailySeries(
        [
          { day: '2026-12-01', amount: 5 },
          { day: '2026-12-03', amount: 7 },
          { day: '2026-12-09', amount: 1 },
        ],
        '2026-12-01',
        '2026-12-03',
      ),
    ).toEqual([
      { key: '2026-12-01', amount: 5, orders: 1 },
      { key: '2026-12-02', amount: 0, orders: 0 },
      { key: '2026-12-03', amount: 7, orders: 1 },
    ]);
  });
});

describe('parsePeriod', () => {
  it('defaults to today and accepts a single date', () => {
    expect(parsePeriod(undefined, undefined, '2026-12-15')).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
    });
    expect(parsePeriod('2026-12-01', undefined, '2026-12-15')).toEqual({
      from: '2026-12-01',
      to: '2026-12-01',
    });
  });
  it('rejects bad input', () => {
    expect(parsePeriod('2026-12-05', '2026-12-01', 'x')).toMatch(/before/);
    expect(parsePeriod('15-12-2026', undefined, 'x')).toMatch(/YYYY/);
    expect(parsePeriod('2025-01-01', '2026-12-01', 'x')).toMatch(/one year/);
  });
});

describe('presetRange', () => {
  it('counts from the business today', () => {
    const t = '2026-03-15';
    expect(presetRange('yesterday', t)).toEqual({
      from: '2026-03-14',
      to: '2026-03-14',
    });
    expect(presetRange('last7', t)).toEqual({ from: '2026-03-09', to: t });
    expect(presetRange('thisMonth', t)).toEqual({ from: '2026-03-01', to: t });
    expect(presetRange('lastMonth', t)).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(presetRange('lastMonth', '2026-01-10')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });
});
