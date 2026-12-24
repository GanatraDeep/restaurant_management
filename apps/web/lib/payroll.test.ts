import assert from "node:assert/strict";
import { test } from "node:test";
import { maskAccount, payrollCsv, presetRange, rupeesInWords, type ReportLine } from "./payroll.ts";

test("amount in words, Indian numbering", () => {
  assert.equal(rupeesInWords(0), "Rupees Zero Only");
  assert.equal(rupeesInWords(19226), "Rupees Nineteen Thousand Two Hundred Twenty Six Only");
  assert.equal(rupeesInWords(125050.5), "Rupees One Lakh Twenty Five Thousand Fifty and Fifty Paise Only");
  assert.equal(rupeesInWords(30000000), "Rupees Three Crore Only");
  assert.equal(rupeesInWords(100), "Rupees One Hundred Only");
});

test("presets: months, weeks from Monday, days", () => {
  const now = new Date(2026, 11, 24); // Thu 24 Dec 2026
  assert.deepEqual(presetRange("thisMonth", now), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(presetRange("lastMonth", now), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(presetRange("thisWeek", now), { from: "2026-12-21", to: "2026-12-27" });
  assert.deepEqual(presetRange("lastWeek", now), { from: "2026-12-14", to: "2026-12-20" });
  assert.deepEqual(presetRange("yesterday", now), { from: "2026-12-23", to: "2026-12-23" });
  assert.deepEqual(presetRange("lastMonth", new Date(2027, 0, 5)), { from: "2026-12-01", to: "2026-12-31" });
});

test("CSV: a column per pay item, totals row, safe cells", () => {
  const line = (name: string, extra: Partial<ReportLine> = {}): ReportLine => ({
    name, payType: "MONTHLY", rate: 10000, payableDays: 30, presentDays: 28, hours: 250, overtimeHours: 2,
    earnings: [{ code: "BASIC", label: "Basic pay", amount: 10000 }],
    deductionItems: [], employer: [], gross: 10000, deductions: 0, net: 10000, employerCost: 10000, ...extra,
  });
  const csv = payrollCsv([
    line("=HYPERLINK(1)", { deductionItems: [{ code: "PF", label: "Provident Fund (PF)", amount: 1200 }], deductions: 1200, net: 8800 }),
    line('Sita "S"', { earnings: [{ code: "BASIC", label: "Basic pay", amount: 4000 }, { code: "BONUS", label: "Bonus", amount: 500 }], gross: 4500, net: 4500, employerCost: 4500 }),
  ]).split("\n");
  assert.match(csv[0], /^Employee,.*Basic pay,Bonus,Gross,Provident Fund \(PF\),Total deductions,Net pay,Cost to restaurant/);
  assert.ok(csv[1].startsWith("'=HYPERLINK(1)"));
  assert.ok(csv[2].startsWith('"Sita ""S"""'));
  assert.ok(csv[3].startsWith("TOTAL"));
  assert.ok(csv[3].includes(",14000,500,14500,1200,1200,13300,"));
});

test("account masking", () => {
  assert.equal(maskAccount("123456789012"), "XXXXXXXX9012");
  assert.equal(maskAccount("123"), "123");
  assert.equal(maskAccount(null), "");
});
