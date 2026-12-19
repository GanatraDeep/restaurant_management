import assert from "node:assert/strict";
import { test } from "node:test";
import { groupOrderItems } from "./order-lines.ts";

const item = (
  id: string,
  over: Partial<Parameters<typeof groupOrderItems>[0][number]> = {},
) => ({
  id,
  nameSnapshot: "Veg Kolhapuri",
  quantity: 2,
  lineTotal: "320.00",
  status: "SENT",
  ...over,
});

test("the same dish ordered in two rounds is one line", () => {
  const g = groupOrderItems([item("a"), item("b")]);
  assert.equal(g.length, 1);
  assert.equal(g[0].quantity, 4);
  assert.equal(g[0].lineTotal, 640);
  assert.deepEqual(
    g[0].items.map((i) => i.id),
    ["a", "b"],
  );
});

test("different add-ons, notes, prices or cancelled lines stay apart", () => {
  const g = groupOrderItems([
    item("a"),
    item("b", { modifiers: [{ nameSnapshot: "Extra butter" }] }),
    item("c", { kitchenNote: "less spicy" }),
    item("d", { quantity: 1, lineTotal: "150.00" }),
    item("e", { status: "CANCELLED" }),
    item("f", { quantity: 1, lineTotal: "160" }),
  ]);
  assert.deepEqual(
    g.map((x) => x.items.map((i) => i.id)),
    [["a", "f"], ["b"], ["c"], ["d"], ["e"]],
  );
  assert.equal(g[0].quantity, 3);
  assert.equal(g[0].lineTotal, 480);
});

test("add-ons in a different order still match", () => {
  const g = groupOrderItems([
    item("a", {
      modifiers: [{ nameSnapshot: "Cheese" }, { nameSnapshot: "Onion" }],
    }),
    item("b", {
      modifiers: [{ nameSnapshot: "Onion" }, { nameSnapshot: "Cheese" }],
    }),
  ]);
  assert.equal(g.length, 1);
});
