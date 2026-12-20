import assert from "node:assert/strict";
import { test } from "node:test";
import { engineerMenu } from "./menu-engineering.ts";

const dish = (id: string, menuPrice: number | null, cost: number | null, soldPerMonth: number | null) => ({ id, name: id, menuPrice, cost, soldPerMonth });

test("sorts dishes into stars, plowhorses, puzzles and dogs", () => {
  const e = engineerMenu([
    dish("star", 400, 100, 300), // margin 300, popular
    dish("plow", 250, 150, 300), // margin 100, popular
    dish("puzzle", 500, 100, 20), // margin 400, rare
    dish("dog", 200, 150, 20), // margin 50, rare
  ]);
  const k = Object.fromEntries(e.dishes.map((d) => [d.id, d.klass]));
  assert.deepEqual(k, { star: "STAR", plow: "PLOWHORSE", puzzle: "PUZZLE", dog: "DOG" });
  assert.equal(e.totalSold, 640);
  assert.equal(e.popularShare, 0.7 / 4);
  // Weighted: (300×300 + 100×300 + 400×20 + 50×20) / 640
  assert.equal(e.averageMargin, 201.56);
  assert.equal(e.dishes[0].id, "star"); // biggest monthly margin first
  assert.equal(e.dishes[0].monthly, 90000);
});

test("commission comes off the price before the margin", () => {
  const e = engineerMenu([dish("a", 400, 100, 10)], 25);
  assert.equal(e.dishes[0].margin, 200);
});

test("dishes without a price, a cost or sales are listed as skipped, not guessed", () => {
  const e = engineerMenu([dish("a", null, 10, 5), dish("b", 100, null, 5), dish("c", 100, 20, null), dish("d", 100, 20, 0)]);
  assert.equal(e.dishes.length, 0);
  assert.deepEqual(e.skipped.map((s) => s.reason), ["price", "cost", "sold", "sold"]);
  assert.equal(e.averageMargin, 0);
});
