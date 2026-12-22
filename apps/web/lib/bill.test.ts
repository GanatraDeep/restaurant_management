import assert from "node:assert/strict";
import { test } from "node:test";
import { discountSummary, parseMoney, paymentBreakdown, planPayment, planSplit } from "./bill.ts";

test("a blank entry pays the whole balance", () => {
  const p = planPayment({ remaining: 180, entered: null, method: "UPI" });
  assert.deepEqual(p, { valid: true, applied: 180, tendered: undefined, change: 0, balanceAfter: 0, partial: false, clamped: false });
});

test("cash above the balance becomes change", () => {
  const p = planPayment({ remaining: 180, entered: 200, method: "CASH" });
  assert.equal(p.applied, 180);
  assert.equal(p.tendered, 200);
  assert.equal(p.change, 20);
  assert.equal(p.partial, false);
});

test("a smaller amount is a part payment with the rest still due", () => {
  const p = planPayment({ remaining: 180, entered: 100, method: "CASH" });
  assert.equal(p.applied, 100);
  assert.equal(p.balanceAfter, 80);
  assert.equal(p.partial, true);
  assert.equal(p.change, 0);
});

test("card and UPI cannot be over-tendered: capped, and flagged", () => {
  const p = planPayment({ remaining: 100, entered: 150, method: "CARD" });
  assert.equal(p.applied, 100);
  assert.equal(p.change, 0);
  assert.equal(p.clamped, true);
});

test("zero, negative or junk is not recordable while money is owed", () => {
  for (const entered of [0, -5, Number.NaN]) {
    assert.equal(planPayment({ remaining: 100, entered, method: "CASH" }).valid, false);
  }
});

test("a bill already covered (points / gift card) needs no payment", () => {
  const p = planPayment({ remaining: 0, entered: null, method: "CASH" });
  assert.equal(p.valid, true);
  assert.equal(p.partial, false);
});

test("cents survive float arithmetic", () => {
  const p = planPayment({ remaining: 0.3, entered: 0.1, method: "CASH" });
  assert.equal(p.balanceAfter, 0.2);
});

test("discount shows percentage and amount together", () => {
  const f = (n: number) => `Rs ${n.toFixed(2)}`;
  assert.equal(discountSummary(10, 20, f), "10% (Rs 20.00)");
  assert.equal(discountSummary(12.5, 25, f), "12.50% (Rs 25.00)");
});

test("money input parsing", () => {
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney("  "), null);
  assert.equal(parseMoney("12.345"), 12.35);
  assert.ok(Number.isNaN(parseMoney("abc")));
});

test("split: 100 UPI + blank cash pays the rest in cash", () => {
  const p = planSplit({ remaining: 150, lines: [{ method: "UPI", entered: 100 }, { method: "CASH", entered: null }] });
  assert.equal(p.valid, true);
  assert.deepEqual(p.payments, [{ method: "UPI", amount: 100 }, { method: "CASH", amount: 50 }]);
  assert.equal(p.rest, 50);
  assert.equal(p.partial, false);
});

test("split: cash handed over above its share is change", () => {
  const p = planSplit({ remaining: 150, lines: [{ method: "UPI", entered: 100 }, { method: "CASH", entered: 100 }] });
  assert.deepEqual(p.payments, [{ method: "UPI", amount: 100 }, { method: "CASH", amount: 50, tendered: 100 }]);
  assert.equal(p.change, 50);
  assert.equal(p.balanceAfter, 0);
});

test("split: short of the bill leaves a part payment", () => {
  const p = planSplit({ remaining: 150, lines: [{ method: "UPI", entered: 60 }, { method: "CASH", entered: 40 }] });
  assert.equal(p.valid, true);
  assert.equal(p.partial, true);
  assert.equal(p.balanceAfter, 50);
});

test("split: card + UPI over the bill is refused", () => {
  const p = planSplit({ remaining: 150, lines: [{ method: "UPI", entered: 100 }, { method: "CARD", entered: 80 }] });
  assert.equal(p.valid, false);
});

test("split: a blank middle line pays nothing", () => {
  const p = planSplit({
    remaining: 150,
    lines: [{ method: "UPI", entered: 100 }, { method: "CARD", entered: null }, { method: "CASH", entered: null }],
  });
  assert.deepEqual(p.payments, [{ method: "UPI", amount: 100 }, { method: "CASH", amount: 50 }]);
});

test("paymentBreakdown lists payments oldest first and what is still unpaid", () => {
  const b = paymentBreakdown(
    [
      { id: "b", method: "CASH", amount: "3", createdAt: "2026-12-12T10:39:30Z" },
      { id: "a", method: "UPI", amount: "7.00", createdAt: "2026-12-12T10:39:00Z" },
    ],
    "10",
  );
  assert.deepEqual(b.lines.map((l) => [l.label, l.amount]), [["Paid via UPI", 7], ["Paid via Cash", 3]]);
  assert.equal(b.paid, 10);
  assert.equal(b.notPaid, 0);
  const part = paymentBreakdown([{ id: "a", method: "UPI", amount: 4 }], 10.5);
  assert.equal(part.notPaid, 6.5);
  assert.equal(paymentBreakdown([], "12").notPaid, 12);
});
