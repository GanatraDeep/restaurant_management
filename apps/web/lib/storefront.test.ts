import assert from "node:assert/strict";
import { test } from "node:test";
import { addToCart, cartTotals, demoStore, offerText, qtyOfItem, serviceTypes, setQty } from "./storefront/store.ts";
import { getTemplate, normaliseSections, onColor, resolveTheme, TEMPLATES } from "./storefront/templates.ts";
import { FOOD_ICON_KEYS, iconForName } from "./storefront/food-icons.ts";

test("there are many distinct, complete templates", () => {
  assert.ok(TEMPLATES.length >= 10);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  for (const t of TEMPLATES) {
    assert.ok(t.demo.categories.length >= 3, t.id);
    assert.ok(t.demo.categories.every((c) => c.items.length >= 2), t.id);
  }
  assert.equal(getTemplate("nope").id, TEMPLATES[0].id);
});

test("owner overrides apply on top of the template, bad values are ignored", () => {
  const t = getTemplate("cafe");
  const r = resolveTheme(t, { primary: "#123456", accent: "red", font: "mono", radius: 99, menuLayout: "list" });
  assert.equal(r.tokens.primary, "#123456");
  assert.equal(r.tokens.accent, t.theme.accent);
  assert.equal(r.tokens.font, "mono");
  assert.equal(r.tokens.radius, t.theme.radius);
  assert.equal(r.menuLayout, "list");
});

test("text colour on a solid colour is readable", () => {
  assert.equal(onColor("#ffc61a"), "#141414");
  assert.equal(onColor("#7c4a2d"), "#ffffff");
});

test("sections keep the stored order and add new ones", () => {
  const s = normaliseSections([{ id: "menu", visible: true }, { id: "hero", visible: false }, { id: "bogus", visible: true }]);
  assert.deepEqual(s.slice(0, 2), [{ id: "menu", visible: true }, { id: "hero", visible: false }]);
  assert.equal(s.length, 10);
});

test("cart merges identical lines and totals up", () => {
  const base = { menuItemId: "a", name: "A", label: "", unitPrice: 100, modifierIds: ["x", "y"] };
  let cart = addToCart([], base);
  cart = addToCart(cart, { ...base, modifierIds: ["y", "x"] }, 2);
  cart = addToCart(cart, { ...base, menuItemId: "b", unitPrice: 49.5 });
  assert.equal(cart.length, 2);
  assert.deepEqual(cartTotals(cart), { count: 4, subtotal: 349.5 });
  assert.equal(qtyOfItem(cart, "a"), 3);
  cart = setQty(cart, cart[0].key, 0);
  assert.equal(cart.length, 1);
});

test("service types and offers read well", () => {
  assert.deepEqual(serviceTypes({ delivery: true, takeaway: false }), ["DELIVERY"]);
  assert.equal(offerText({ code: "X", kind: "PERCENT", value: 10, minOrderAmount: 500, maxDiscount: 100 }), "10% off on ₹500+ (up to ₹100)");
  assert.equal(offerText({ code: "Y", kind: "FLAT", value: 50, minOrderAmount: 0 }), "₹50 off");
});

test("demo store mirrors the live shape", () => {
  const d = demoStore(getTemplate("biryani"));
  assert.equal(d.info.branches.length, 1);
  assert.ok(d.info.featured.length > 0);
  assert.ok(Object.keys(d.icons).length >= 6);
});

test("dishes get a sensible line icon from their name", () => {
  assert.equal(iconForName("Cold Brew Coffee"), "cup");
  assert.equal(iconForName("Cappuccino"), "coffee");
  assert.equal(iconForName("Margherita Pizza"), "pizza");
  assert.equal(iconForName("Chicken Biryani"), "chicken");
  assert.equal(iconForName("Veg Biryani"), "pot");
  assert.equal(iconForName("Mango Lassi"), "milk");
  assert.equal(iconForName("Kesar Kulfi"), "iceCream");
  assert.equal(iconForName("Something New"), "plate");
  assert.equal(iconForName("House special", "Desserts"), "dessert");
  // every template's demo dishes and hero use a known icon, no emoji left
  const keys = new Set<string>(FOOD_ICON_KEYS);
  for (const t of TEMPLATES) {
    assert.ok(keys.has(t.heroIcon), t.id);
    for (const c of t.demo.categories) for (const i of c.items) assert.ok(keys.has(i.icon), `${t.id}/${i.name}`);
    assert.doesNotMatch(JSON.stringify(t.demo), /\p{Extended_Pictographic}/u, t.id);
  }
});
