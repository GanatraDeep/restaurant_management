import assert from "node:assert/strict";
import { test } from "node:test";
import { draftToDto, emptyDraft, isExpired, offerHeadline, PRESETS, scopeText, whenText } from "./discount-rules.ts";

test("offer headlines read like a menu board", () => {
  const d = emptyDraft();
  assert.equal(offerHeadline({ ...d, kind: "PERCENT", value: 25 }), "25% off");
  assert.equal(offerHeadline({ ...d, kind: "PERCENT", value: 20, maxDiscount: 150 }), "20% off, up to ₹150");
  assert.equal(offerHeadline({ ...d, kind: "FLAT", value: 75 }), "₹75 off");
  assert.equal(offerHeadline({ ...d, kind: "BUY_X_GET_Y", value: 100, buyQty: 2, getQty: 1 }), "Buy 2 get 1 free");
  assert.equal(offerHeadline({ ...d, kind: "BUY_X_GET_Y", value: 50, buyQty: 1, getQty: 1 }), "Buy 1 get 1 at 50% off");
});

test("scope and timing summaries", () => {
  const names = new Map([["c1", "Starters"], ["c2", "Mains"], ["i1", "Coke"]]);
  const d = emptyDraft();
  assert.equal(scopeText(d, names), "Whole bill");
  assert.equal(scopeText({ ...d, scope: "CATEGORIES", categoryIds: ["c1", "c2"], excludeMenuItemIds: ["i1"] }, names), "Starters, Mains (except Coke)");
  assert.equal(whenText(d), "Always");
  assert.equal(whenText({ ...d, daysOfWeek: [6, 0], startTime: "15:00", endTime: "18:00" }), "Weekends · 15:00–18:00");
  assert.equal(whenText({ ...d, daysOfWeek: [1, 2, 3, 4, 5] }), "Weekdays");
  assert.ok(isExpired({ validUntil: "2020-01-01T00:00:00Z" }));
  assert.ok(!isExpired({ validUntil: null }));
});

test("presets fill a sensible draft and the DTO drops unused fields", () => {
  const now = new Date("2026-12-11T10:00:00Z");
  const opening = { ...emptyDraft(), ...PRESETS.find((p) => p.id === "opening")!.build(now) };
  assert.equal(opening.scope, "CATEGORIES");
  assert.ok(opening.validUntil && new Date(opening.validUntil) > now);
  const dto = draftToDto({ ...opening, categoryIds: ["c1"], menuItemIds: ["stale"], code: "ignored", orderSources: ["STOREFRONT", "BOGUS"] });
  assert.deepEqual(dto.menuItemIds, []);
  assert.equal(dto.code, null);
  assert.equal(dto.buyQty, null);
  assert.deepEqual(dto.orderSources, ["STOREFRONT"]);
  assert.equal(draftToDto({ ...emptyDraft(), trigger: "CODE", code: " open20 " }).code, "OPEN20");
});
