// Payroll maths for one employee over any date range, kept free of the
// database so every rule can be unit-tested. Money is in rupees, 2 dp.
//
// The rules, in short:
// - MONTHLY: a full calendar month inside the range pays the full salary;
//   a part month pays its payable days x a day's pay (salary / monthDays,
//   or / the month's calendar days when monthDays is 0). Unpaid leave and
//   marked absences take a day's pay off; with deductAbsent, so does a
//   working day (not a weekly off, holiday or leave) with no punch.
// - DAILY: rate x (days present + paid leave + holidays).
// - HOURLY: rate x punched hours, plus shiftHours for each paid leave /
//   holiday day; overtime hours are paid at the overtime rate instead.
// - Overtime: hours beyond shiftHours in a day x overtimeRate (for monthly
//   and daily staff, on top of their pay).
// - Fixed monthly amounts (allowances, PT, insurance, fixed deductions) are
//   pro-rated by the share of a month the range covers, and allowances also
//   by attendance. Percent components are a % of basic.
// - PF on basic (capped at pfWageCap a month), ESI and TDS on gross wages.
// - Open bonuses / dues / fines are paid or taken in full; advances are
//   recovered by their instalment, never taking net pay below zero.

export const round2 = (n: number) =>
  Math.round((n + Number.EPSILON) * 100) / 100;

export type PayType = 'MONTHLY' | 'DAILY' | 'HOURLY';
export type DayKind = 'PAID_LEAVE' | 'UNPAID_LEAVE' | 'HOLIDAY' | 'ABSENT';

export interface PayComponent {
  name: string;
  kind: 'EARNING' | 'DEDUCTION';
  /** Fixed rupees a month (pro-rated). */
  amount?: number;
  /** Or a % of basic. */
  percent?: number;
}

export interface PayProfile {
  payType: PayType;
  rate: number;
  monthDays: number;
  weeklyOffs: number[];
  deductAbsent: boolean;
  shiftHours: number;
  overtimeRate: number;
  pfEnabled: boolean;
  pfPercent: number;
  pfEmployerPercent: number;
  pfWageCap: number;
  esiEnabled: boolean;
  esiPercent: number;
  esiEmployerPercent: number;
  tdsPercent: number;
  professionalTax: number;
  insurance: number;
  components: PayComponent[];
  joinedOn?: string | null;
  leftOn?: string | null;
}

export interface OpenLedgerItem {
  id: string;
  type:
    'ADVANCE' | 'BONUS' | 'DUE' | 'FINE' | 'OTHER_EARNING' | 'OTHER_DEDUCTION';
  date: string;
  note?: string | null;
  /** For an advance: what is still to recover. Otherwise the amount. */
  amount: number;
  /** Advance: per-payroll instalment (null = all of it). */
  installment?: number | null;
}

export interface Adjustment {
  label: string;
  kind: 'EARNING' | 'DEDUCTION';
  amount: number;
}

export interface PayItem {
  code: string;
  label: string;
  amount: number;
  note?: string;
  /** The ledger row it pays / recovers. */
  ledgerId?: string;
}

export interface PayInput {
  periodStart: string;
  periodEnd: string;
  profile: PayProfile;
  /** Punched hours by local date (YYYY-MM-DD); a key means a punch that day. */
  hoursByDay: Record<string, number>;
  /** Marked days by local date. */
  marks: Record<string, DayKind>;
  ledger: OpenLedgerItem[];
  adjustments: Adjustment[];
  roundNet: boolean;
}

export interface PayResult {
  warnings: string[];
  periodDays: number;
  payableDays: number;
  presentDays: number;
  hours: number;
  overtimeHours: number;
  basic: number;
  gross: number;
  deductions: number;
  net: number;
  employerCost: number;
  earnings: PayItem[];
  deductionItems: PayItem[];
  employer: PayItem[];
  attendance: {
    present: number;
    paidLeave: number;
    unpaidLeave: number;
    holiday: number;
    absent: number;
    noPunch: number;
    weeklyOff: number;
    notEmployed: number;
  };
}

const DAY_MS = 86_400_000;
const toUtc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysInMonth = (y: number, m: number) =>
  new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Every date from start to end, inclusive. */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let t = toUtc(start); t <= toUtc(end); t += DAY_MS) out.push(iso(t));
  return out;
}

type DayState =
  'PRESENT' | 'WEEKLY_OFF' | 'NO_PUNCH' | 'NOT_EMPLOYED' | DayKind;

export function computePay(input: PayInput): PayResult {
  const p = input.profile;
  const dates = datesBetween(input.periodStart, input.periodEnd);
  const shift = p.shiftHours > 0 ? p.shiftHours : 9;

  // What each day was.
  const state = new Map<string, DayState>();
  let hours = 0;
  let overtimeHours = 0;
  let presentDays = 0;
  for (const d of dates) {
    const h = input.hoursByDay[d];
    const punched = h !== undefined;
    if (punched) {
      presentDays++;
      hours += h;
      if (p.overtimeRate > 0) overtimeHours += Math.max(0, h - shift);
    }
    const employed =
      (!p.joinedOn || d >= p.joinedOn) && (!p.leftOn || d <= p.leftOn);
    const mark = input.marks[d];
    const weekday = new Date(toUtc(d)).getUTCDay();
    state.set(
      d,
      !employed
        ? 'NOT_EMPLOYED'
        : punched
          ? 'PRESENT'
          : mark
            ? mark
            : p.weeklyOffs.includes(weekday)
              ? 'WEEKLY_OFF'
              : 'NO_PUNCH',
    );
  }
  hours = round2(hours);
  overtimeHours = round2(overtimeHours);
  const count = (k: DayState) =>
    [...state.values()].filter((s) => s === k).length;
  const attendance = {
    present: presentDays,
    paidLeave: count('PAID_LEAVE'),
    unpaidLeave: count('UNPAID_LEAVE'),
    holiday: count('HOLIDAY'),
    absent: count('ABSENT'),
    noPunch: count('NO_PUNCH'),
    weeklyOff: count('WEEKLY_OFF'),
    notEmployed: count('NOT_EMPLOYED'),
  };
  const unpaid = (s: DayState) =>
    s === 'UNPAID_LEAVE' ||
    s === 'ABSENT' ||
    s === 'NOT_EMPLOYED' ||
    (p.deductAbsent && s === 'NO_PUNCH');

  // The share of a month the range covers (a full calendar month = 1).
  const months = new Map<string, string[]>();
  for (const d of dates) {
    const k = d.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), d]);
  }
  let monthFraction = 0;
  for (const [k, ds] of months) {
    const [y, m] = k.split('-').map(Number);
    monthFraction += ds.length / daysInMonth(y, m - 1);
  }
  monthFraction = Math.round(monthFraction * 10000) / 10000;

  // Basic pay and payable days.
  let basic = 0;
  let payableDays = 0;
  const basicNote: string[] = [];
  if (p.payType === 'MONTHLY') {
    for (const [k, ds] of months) {
      const [y, m] = k.split('-').map(Number);
      const dim = daysInMonth(y, m - 1);
      const perDay = p.rate / (p.monthDays > 0 ? p.monthDays : dim);
      const lost = ds.filter((d) => unpaid(state.get(d)!)).length;
      const pay =
        ds.length === dim
          ? Math.max(0, p.rate - lost * perDay)
          : Math.max(0, (ds.length - lost) * perDay);
      basic += pay;
      payableDays += ds.length - lost;
    }
    basicNote.push(`₹${p.rate}/month`);
  } else {
    const paidOff = attendance.paidLeave + attendance.holiday;
    payableDays = presentDays + paidOff;
    if (p.payType === 'DAILY') {
      basic = p.rate * payableDays;
      basicNote.push(`${payableDays} days × ₹${p.rate}`);
    } else {
      // Overtime hours are paid at the overtime rate instead (below).
      const paidHours = hours - overtimeHours + paidOff * shift;
      basic = p.rate * paidHours;
      basicNote.push(`${round2(paidHours)} h × ₹${p.rate}`);
    }
  }
  basic = round2(basic);
  const activeDays = dates.length - attendance.notEmployed;
  const attendanceRatio =
    activeDays > 0 ? Math.min(1, payableDays / activeDays) : 0;

  const earnings: PayItem[] = [
    {
      code: 'BASIC',
      label: 'Basic pay',
      amount: basic,
      note: basicNote.join(' '),
    },
  ];
  const deductionItems: PayItem[] = [];
  const employer: PayItem[] = [];

  const fixedDeductions: PayItem[] = [];
  const percentDeductions: PayItem[] = [];
  for (const c of p.components) {
    const amount = round2(
      c.percent
        ? (basic * c.percent) / 100
        : (c.amount ?? 0) *
            monthFraction *
            (c.kind === 'EARNING' ? attendanceRatio : 1),
    );
    if (!amount) continue;
    (c.kind === 'EARNING'
      ? earnings
      : c.percent
        ? percentDeductions
        : fixedDeductions
    ).push({
      code: `${c.kind === 'EARNING' ? 'ALLOW' : 'DED'}:${c.name}`,
      label: c.name,
      amount,
      note: c.percent ? `${c.percent}% of basic` : undefined,
    });
  }
  if (overtimeHours > 0 && p.overtimeRate > 0) {
    earnings.push({
      code: 'OT',
      label: 'Overtime',
      amount: round2(overtimeHours * p.overtimeRate),
      note: `${overtimeHours} h × ₹${p.overtimeRate}`,
    });
  }
  // Wages for ESI / TDS: before one-off bonuses and dues.
  const wages = round2(earnings.reduce((s, e) => s + e.amount, 0));

  const LEDGER_LABEL: Record<string, string> = {
    BONUS: 'Bonus',
    DUE: 'Dues paid',
    OTHER_EARNING: 'Other earning',
    FINE: 'Fine',
    OTHER_DEDUCTION: 'Other deduction',
  };
  const ledgerDeductions: PayItem[] = [];
  for (const l of input.ledger) {
    if (l.type === 'ADVANCE') continue;
    const into =
      l.type === 'FINE' || l.type === 'OTHER_DEDUCTION'
        ? ledgerDeductions
        : earnings;
    into.push({
      code: l.type,
      label: LEDGER_LABEL[l.type],
      amount: round2(l.amount),
      note: l.note ?? undefined,
      ledgerId: l.id,
    });
  }
  const adjDeductions: PayItem[] = [];
  for (const a of input.adjustments) {
    if (!(a.amount > 0)) continue;
    (a.kind === 'EARNING' ? earnings : adjDeductions).push({
      code: 'ADJ',
      label: a.label || 'Adjustment',
      amount: round2(a.amount),
    });
  }
  const gross = round2(earnings.reduce((s, e) => s + e.amount, 0));

  if (p.pfEnabled) {
    const cap = p.pfWageCap > 0 ? p.pfWageCap * monthFraction : Infinity;
    const base = Math.min(basic, cap);
    const emp = round2((base * p.pfPercent) / 100);
    if (emp)
      deductionItems.push({
        code: 'PF',
        label: 'Provident Fund (PF)',
        amount: emp,
        note: `${p.pfPercent}% of ₹${round2(base)}`,
      });
    const er = round2((base * p.pfEmployerPercent) / 100);
    if (er)
      employer.push({
        code: 'PF_ER',
        label: 'Employer PF',
        amount: er,
        note: `${p.pfEmployerPercent}% of ₹${round2(base)}`,
      });
  }
  if (p.esiEnabled) {
    const emp = round2((wages * p.esiPercent) / 100);
    if (emp)
      deductionItems.push({
        code: 'ESI',
        label: 'ESI',
        amount: emp,
        note: `${p.esiPercent}% of ₹${wages}`,
      });
    const er = round2((wages * p.esiEmployerPercent) / 100);
    if (er)
      employer.push({
        code: 'ESI_ER',
        label: 'Employer ESI',
        amount: er,
        note: `${p.esiEmployerPercent}% of ₹${wages}`,
      });
  }
  if (p.tdsPercent > 0) {
    const tds = round2((gross * p.tdsPercent) / 100);
    if (tds)
      deductionItems.push({
        code: 'TDS',
        label: 'TDS',
        amount: tds,
        note: `${p.tdsPercent}% of ₹${gross}`,
      });
  }
  deductionItems.push(...percentDeductions);

  // The rest only takes what is left: net pay never goes below zero.
  const warnings: string[] = [];
  let room = round2(gross - deductionItems.reduce((s, d) => s + d.amount, 0));
  const fit = (item: PayItem, whole: boolean) => {
    const take = round2(Math.min(item.amount, Math.max(0, room)));
    if (take < item.amount) {
      if (whole || take <= 0) {
        warnings.push(
          `${item.label}${item.note ? ` (${item.note})` : ''} ₹${item.amount} not taken: not enough pay${item.ledgerId ? ' - it waits for the next payroll' : ''}`,
        );
        return;
      }
      warnings.push(
        `${item.label} cut to ₹${take} (of ₹${item.amount}): not enough pay`,
      );
    }
    deductionItems.push({ ...item, amount: take });
    room = round2(room - take);
  };
  adjDeductions.forEach((d) => fit(d, false));
  ledgerDeductions.forEach((d) => fit(d, true));
  fixedDeductions.forEach((d) => fit(d, false));
  const monthly = (code: string, label: string, perMonth: number) => {
    const amount = round2(perMonth * monthFraction);
    if (amount)
      fit(
        {
          code,
          label,
          amount,
          note:
            monthFraction === 1
              ? undefined
              : `₹${perMonth}/month × ${monthFraction}`,
        },
        false,
      );
  };
  monthly('PT', 'Professional tax', p.professionalTax);
  monthly('INS', 'Insurance', p.insurance);

  // Advances last, oldest first, never past what is left to pay.
  for (const a of [...input.ledger]
    .filter((l) => l.type === 'ADVANCE')
    .sort((x, y) => x.date.localeCompare(y.date))) {
    if (room <= 0) break;
    const want =
      a.installment && a.installment > 0
        ? Math.min(a.installment, a.amount)
        : a.amount;
    const take = round2(Math.min(want, room));
    if (take <= 0) continue;
    deductionItems.push({
      code: 'ADVANCE',
      label: 'Advance recovery',
      amount: take,
      note: `${a.note ? `${a.note} · ` : ''}given ${a.date}, ₹${round2(a.amount - take)} left after this`,
      ledgerId: a.id,
    });
    room = round2(room - take);
  }

  let deductions = round2(deductionItems.reduce((s, d) => s + d.amount, 0));
  let net = round2(gross - deductions);
  if (input.roundNet) {
    const diff = round2(Math.round(net) - net);
    if (diff > 0)
      earnings.push({ code: 'ROUND', label: 'Round off', amount: diff });
    if (diff < 0)
      deductionItems.push({ code: 'ROUND', label: 'Round off', amount: -diff });
    net = Math.round(net);
  }
  const grossOut = round2(earnings.reduce((s, e) => s + e.amount, 0));
  deductions = round2(deductionItems.reduce((s, d) => s + d.amount, 0));
  const employerCost = round2(
    grossOut + employer.reduce((s, e) => s + e.amount, 0),
  );

  return {
    warnings,
    periodDays: dates.length,
    payableDays: round2(payableDays),
    presentDays,
    hours,
    overtimeHours,
    basic,
    gross: grossOut,
    deductions,
    net: round2(grossOut - deductions),
    employerCost,
    earnings,
    deductionItems,
    employer,
    attendance,
  };
}
