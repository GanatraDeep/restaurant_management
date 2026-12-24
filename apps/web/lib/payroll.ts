// Pure helpers for the payroll screens: amount in words for payslips, date
// presets for a payroll run, and the owner's CSV report. No React, so they
// can be tested with node --test.

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}

/** 125050.5 -> "Rupees One Lakh Twenty Five Thousand Fifty and Fifty Paise Only" (Indian numbering). */
export function rupeesInWords(amount: number): string {
  const a = Math.max(0, Math.round(amount * 100) / 100);
  let r = Math.floor(a);
  const paise = Math.round((a - r) * 100);
  if (r === 0 && paise === 0) return "Rupees Zero Only";
  const parts: string[] = [];
  const crore = Math.floor(r / 10_000_000);
  r %= 10_000_000;
  const lakh = Math.floor(r / 100_000);
  r %= 100_000;
  const thousand = Math.floor(r / 1000);
  r %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? rupeesInWords(crore).replace(/^Rupees | Only$/g, "") : below1000(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (r) parts.push(below1000(r));
  const words = parts.join(" ");
  return `Rupees ${words || "Zero"}${paise ? ` and ${below100(paise)} Paise` : ""} Only`;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export type RangePreset = "today" | "yesterday" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";

/** Local-date range for a preset; weeks start on Monday. */
export function presetRange(p: RangePreset, now = new Date()): { from: string; to: string } {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (x: Date, n: number) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);
  const monday = add(d, -((d.getDay() + 6) % 7));
  switch (p) {
    case "today":
      return { from: ymd(d), to: ymd(d) };
    case "yesterday":
      return { from: ymd(add(d, -1)), to: ymd(add(d, -1)) };
    case "thisWeek":
      return { from: ymd(monday), to: ymd(add(monday, 6)) };
    case "lastWeek":
      return { from: ymd(add(monday, -7)), to: ymd(add(monday, -1)) };
    case "thisMonth":
      return { from: ymd(new Date(d.getFullYear(), d.getMonth(), 1)), to: ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    case "lastMonth":
      return { from: ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: ymd(new Date(d.getFullYear(), d.getMonth(), 0)) };
  }
}

export interface ReportItem {
  code: string;
  label: string;
  amount: number;
}
export interface ReportLine {
  name: string;
  code?: string | null;
  designation?: string | null;
  payType: string;
  rate: number;
  payableDays: number;
  presentDays: number;
  hours: number;
  overtimeHours: number;
  earnings: ReportItem[];
  deductionItems: ReportItem[];
  employer: ReportItem[];
  gross: number;
  deductions: number;
  net: number;
  employerCost: number;
  bankAccount?: string | null;
  ifsc?: string | null;
  upiId?: string | null;
}

/** Every earning / deduction / employer column used by any line, in first-seen order. */
export function reportColumns(lines: ReportLine[]) {
  const cols = (k: "earnings" | "deductionItems" | "employer") => {
    const seen = new Map<string, string>();
    for (const l of lines) for (const i of l[k]) if (!seen.has(i.code)) seen.set(i.code, i.label);
    return [...seen].map(([code, label]) => ({ code, label }));
  };
  return { earnings: cols("earnings"), deductions: cols("deductionItems"), employer: cols("employer") };
}

/** Totals per column across all lines (several rows of one code add up). */
export function columnTotals(lines: ReportLine[], k: "earnings" | "deductionItems" | "employer") {
  const t = new Map<string, number>();
  for (const l of lines) for (const i of l[k]) t.set(i.code, Math.round(((t.get(i.code) ?? 0) + i.amount) * 100) / 100);
  return t;
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Formula injection: a cell starting with = + - @ is text in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The owner's detailed payroll report as CSV: one row per employee, one column per pay item, and a totals row. */
export function payrollCsv(lines: ReportLine[]): string {
  const cols = reportColumns(lines);
  const sum = (l: ReportLine, k: "earnings" | "deductionItems" | "employer", code: string) =>
    Math.round(l[k].filter((i) => i.code === code).reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const head = [
    "Employee", "Code", "Designation", "Pay type", "Rate", "Payable days", "Days present", "Hours", "Overtime hours",
    ...cols.earnings.map((c) => c.label), "Gross",
    ...cols.deductions.map((c) => c.label), "Total deductions", "Net pay",
    ...cols.employer.map((c) => c.label), "Cost to restaurant",
    "Bank account", "IFSC", "UPI",
  ];
  const rows = lines.map((l) => [
    l.name, l.code, l.designation, l.payType, l.rate, l.payableDays, l.presentDays, l.hours, l.overtimeHours,
    ...cols.earnings.map((c) => sum(l, "earnings", c.code)), l.gross,
    ...cols.deductions.map((c) => sum(l, "deductionItems", c.code)), l.deductions, l.net,
    ...cols.employer.map((c) => sum(l, "employer", c.code)), l.employerCost,
    l.bankAccount, l.ifsc, l.upiId,
  ]);
  const total = (f: (l: ReportLine) => number) => Math.round(lines.reduce((s, l) => s + f(l), 0) * 100) / 100;
  const totals = [
    "TOTAL", "", "", "", "", total((l) => l.payableDays), total((l) => l.presentDays), total((l) => l.hours), total((l) => l.overtimeHours),
    ...cols.earnings.map((c) => total((l) => sum(l, "earnings", c.code))), total((l) => l.gross),
    ...cols.deductions.map((c) => total((l) => sum(l, "deductionItems", c.code))), total((l) => l.deductions), total((l) => l.net),
    ...cols.employer.map((c) => total((l) => sum(l, "employer", c.code))), total((l) => l.employerCost),
    "", "", "",
  ];
  return [head, ...rows, totals].map((r) => r.map(csvCell).join(",")).join("\n");
}

/** "XXXX1234" for a bank account on a payslip. */
export function maskAccount(a: string | null | undefined) {
  if (!a) return "";
  return a.length <= 4 ? a : `${"X".repeat(Math.min(8, a.length - 4))}${a.slice(-4)}`;
}
