import {
  computePay,
  datesBetween,
  type PayInput,
  type PayProfile,
} from './pay.calc';

const profile = (over: Partial<PayProfile> = {}): PayProfile => ({
  payType: 'MONTHLY',
  rate: 15000,
  monthDays: 0,
  weeklyOffs: [],
  deductAbsent: false,
  shiftHours: 9,
  overtimeRate: 0,
  pfEnabled: false,
  pfPercent: 12,
  pfEmployerPercent: 12,
  pfWageCap: 15000,
  esiEnabled: false,
  esiPercent: 0.75,
  esiEmployerPercent: 3.25,
  tdsPercent: 0,
  professionalTax: 0,
  insurance: 0,
  components: [],
  ...over,
});

const run = (
  over: Partial<Omit<PayInput, 'profile'>> & {
    profile?: Partial<PayProfile>;
  } = {},
) =>
  computePay({
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    hoursByDay: {},
    marks: {},
    ledger: [],
    adjustments: [],
    roundNet: false,
    ...over,
    profile: profile(over.profile),
  });

const everyDay = (start: string, end: string, h = 9) =>
  Object.fromEntries(datesBetween(start, end).map((d) => [d, h]));

describe('computePay - monthly', () => {
  it('pays the full salary for a full month', () => {
    const r = run();
    expect(r).toMatchObject({
      basic: 15000,
      gross: 15000,
      net: 15000,
      periodDays: 30,
      payableDays: 30,
    });
  });

  it('takes a day off per unpaid leave / absence (calendar days)', () => {
    const r = run({
      marks: {
        '2026-11-03': 'UNPAID_LEAVE',
        '2026-11-04': 'ABSENT',
        '2026-11-05': 'PAID_LEAVE',
      },
    });
    expect(r.basic).toBe(14000); // 15000 - 2 x 500
    expect(r.payableDays).toBe(28);
    expect(r.attendance).toMatchObject({
      unpaidLeave: 1,
      absent: 1,
      paidLeave: 1,
    });
  });

  it('uses a fixed 30-day month for a day’s pay when set', () => {
    const r = run({
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      profile: { monthDays: 30 },
      marks: { '2026-12-10': 'ABSENT' },
    });
    expect(r.basic).toBe(14500);
  });

  it('with deductAbsent, a working day with no punch is unpaid; weekly offs are not', () => {
    // Nov 2026: Sundays are 1, 8, 15, 22, 29. Punches on every other day but the 2nd and 3rd.
    const hours = everyDay('2026-11-01', '2026-11-30');
    for (const d of [
      '2026-11-01',
      '2026-11-08',
      '2026-11-15',
      '2026-11-22',
      '2026-11-29',
      '2026-11-02',
      '2026-11-03',
    ])
      delete hours[d];
    const r = run({
      hoursByDay: hours,
      profile: { deductAbsent: true, weeklyOffs: [0] },
    });
    expect(r.attendance).toMatchObject({
      weeklyOff: 5,
      noPunch: 2,
      present: 23,
    });
    expect(r.basic).toBe(14000);
  });

  it('pays a part month by days, and only from the joining date', () => {
    const r = run({
      periodStart: '2026-11-01',
      periodEnd: '2026-11-15',
      profile: { joinedOn: '2026-11-06' },
    });
    expect(r.payableDays).toBe(10);
    expect(r.basic).toBe(5000);
  });

  it('spans two months: full December + 10 days of January', () => {
    const r = run({ periodStart: '2026-12-01', periodEnd: '2027-01-10' });
    expect(r.basic).toBe(round(15000 + (10 * 15000) / 31));
  });
});

describe('computePay - daily and hourly', () => {
  it('daily pays days present plus paid leave / holidays', () => {
    const r = run({
      profile: { payType: 'DAILY', rate: 600 },
      hoursByDay: { '2026-11-02': 8, '2026-11-03': 9, '2026-11-04': 10 },
      marks: { '2026-11-05': 'HOLIDAY', '2026-11-04': 'HOLIDAY' },
    });
    expect(r.presentDays).toBe(3);
    expect(r.payableDays).toBe(4);
    expect(r.basic).toBe(2400);
  });

  it('hourly pays shift hours at the rate and hours beyond it at the overtime rate', () => {
    const r = run({
      profile: {
        payType: 'HOURLY',
        rate: 100,
        shiftHours: 8,
        overtimeRate: 50,
      },
      hoursByDay: { '2026-11-02': 8, '2026-11-03': 10.5 },
    });
    expect(r.hours).toBe(18.5);
    expect(r.basic).toBe(1600); // 16 h x 100
    expect(r.overtimeHours).toBe(2.5);
    expect(r.earnings.find((e) => e.code === 'OT')?.amount).toBe(125);
    expect(r.gross).toBe(1725);
  });
});

describe('computePay - statutory, components, ledger', () => {
  it('PF on basic capped, ESI and TDS on wages, PT and insurance a month', () => {
    const r = run({
      profile: {
        rate: 20000,
        pfEnabled: true,
        esiEnabled: true,
        tdsPercent: 1,
        professionalTax: 200,
        insurance: 300,
        components: [{ name: 'HRA', kind: 'EARNING', percent: 10 }],
      },
    });
    const d = Object.fromEntries(
      r.deductionItems.map((x) => [x.code, x.amount]),
    );
    expect(r.gross).toBe(22000);
    expect(d.PF).toBe(1800); // 12% of 15000 cap
    expect(d.ESI).toBe(165); // 0.75% of 22000
    expect(d.TDS).toBe(220);
    expect(d.PT).toBe(200);
    expect(d.INS).toBe(300);
    expect(r.employer.map((e) => [e.code, e.amount])).toEqual([
      ['PF_ER', 1800],
      ['ESI_ER', 715],
    ]);
    expect(r.net).toBe(22000 - 1800 - 165 - 220 - 200 - 300);
    expect(r.employerCost).toBe(22000 + 1800 + 715);
  });

  it('pro-rates fixed allowances by attendance and monthly deductions by period', () => {
    const r = run({
      periodStart: '2026-11-01',
      periodEnd: '2026-11-15',
      profile: {
        professionalTax: 200,
        components: [{ name: 'Food', kind: 'EARNING', amount: 1000 }],
      },
      marks: { '2026-11-02': 'UNPAID_LEAVE' },
    });
    expect(r.earnings.find((e) => e.label === 'Food')?.amount).toBe(466.67); // 1000 x 0.5 x 14/15
    expect(r.deductionItems.find((e) => e.code === 'PT')?.amount).toBe(100);
  });

  it('pays bonuses and dues, takes fines, recovers advances by instalment', () => {
    const r = run({
      ledger: [
        { id: 'b', type: 'BONUS', date: '2026-11-10', amount: 1000 },
        {
          id: 'f',
          type: 'FINE',
          date: '2026-11-11',
          amount: 200,
          note: 'Broken plate',
        },
        {
          id: 'a1',
          type: 'ADVANCE',
          date: '2026-10-01',
          amount: 5000,
          installment: 2000,
        },
        { id: 'a2', type: 'ADVANCE', date: '2026-11-05', amount: 1000 },
      ],
    });
    const adv = r.deductionItems.filter((d) => d.code === 'ADVANCE');
    expect(adv.map((a) => [a.ledgerId, a.amount])).toEqual([
      ['a1', 2000],
      ['a2', 1000],
    ]);
    expect(r.gross).toBe(16000);
    expect(r.net).toBe(16000 - 200 - 3000);
  });

  it('never recovers an advance past net pay', () => {
    const r = run({
      profile: { rate: 3000 },
      ledger: [{ id: 'a', type: 'ADVANCE', date: '2026-10-01', amount: 10000 }],
    });
    expect(r.deductionItems.find((d) => d.code === 'ADVANCE')?.amount).toBe(
      3000,
    );
    expect(r.net).toBe(0);
  });

  it('never goes below zero: fixed deductions are cut, fines wait', () => {
    const r = run({
      periodStart: '2026-11-03',
      periodEnd: '2026-11-03',
      profile: { deductAbsent: true, professionalTax: 200, insurance: 300 },
      ledger: [{ id: 'f', type: 'FINE', date: '2026-11-01', amount: 100 }],
    });
    expect(r.gross).toBe(0);
    expect(r.net).toBe(0);
    expect(r.deductionItems).toEqual([]);
    expect(
      r.warnings.some((w) => w.includes('waits for the next payroll')),
    ).toBe(true);
  });

  it('owner adjustments and round-off', () => {
    const r = run({
      profile: { rate: 10000 },
      marks: { '2026-11-03': 'ABSENT' },
      adjustments: [
        { label: 'Festival', kind: 'EARNING', amount: 500 },
        { label: 'Uniform', kind: 'DEDUCTION', amount: 150.5 },
      ],
      roundNet: true,
    });
    // 10000 - 333.33 = 9666.67; +500 -150.5 = 10016.17 -> 10016
    expect(r.net).toBe(10016);
    expect(r.deductionItems.find((d) => d.code === 'ROUND')?.amount).toBe(0.17);
  });
});

function round(n: number) {
  return Math.round(n * 100) / 100;
}
