import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldOpenExternally } from "./external-links.ts";

const base = "https://fcartel.divtech.cloud/pos";

test("other sites and app schemes open in the default browser", () => {
  assert.equal(shouldOpenExternally("https://wa.me/919999999999", base), true);
  assert.equal(shouldOpenExternally("https://maps.google.com/?q=1", base, "_blank"), true);
  assert.equal(shouldOpenExternally("mailto:hi@example.com", base), true);
  assert.equal(shouldOpenExternally("tel:+919999999999", base), true);
  assert.equal(shouldOpenExternally("upi://pay?pa=x@y", base), true);
});

test("this site's new-tab links open outside, but in-app navigation stays", () => {
  assert.equal(shouldOpenExternally("/s/nodedr-bistro-demo", base, "_blank"), true);
  assert.equal(shouldOpenExternally("/terms", base, "_blank"), true);
  assert.equal(shouldOpenExternally("/orders", base), false);
  assert.equal(shouldOpenExternally("/orders", base, "_self"), false);
  // Needs the app's login (and the second screen): stays in the app.
  assert.equal(shouldOpenExternally("/customer-display", base, "_blank"), false);
});

test("non-links are left alone", () => {
  assert.equal(shouldOpenExternally("javascript:void(0)", base), false);
  assert.equal(shouldOpenExternally("blob:https://fcartel.divtech.cloud/x", base, "_blank"), false);
  assert.equal(shouldOpenExternally("http://[bad", base), false);
});
