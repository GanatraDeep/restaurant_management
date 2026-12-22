import assert from "node:assert/strict";
import { test } from "node:test";
import { groupOrderItems, repeatSavedLine } from "./order-lines.ts";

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

const menu = {
  id: "m1",
  name: "Pav Bhaji",
  price: "90.00",
  halfPrice: null,
  variants: [] as { name: string; price: number }[],
};

test("repeats a plain saved line with its add-ons and note", () => {
  const r = repeatSavedLine(
    {
      menuItemId: "m1",
      nameSnapshot: "Pav Bhaji",
      unitPriceSnapshot: "110.00",
      kitchenNote: "less spicy",
      modifiers: [
        {
          modifierId: "x",
          nameSnapshot: "Extra butter",
          priceAdjSnapshot: "20.00",
        },
      ],
    },
    menu,
  );
  assert.deepEqual(r, {
    menuItemId: "m1",
    name: "Pav Bhaji",
    unitPrice: 110,
    modifierIds: ["x"],
    modifierLabel: "Extra butter",
    portion: undefined,
    note: "less spicy",
  });
});

test("reads the variant back from the name, at the saved price", () => {
  const r = repeatSavedLine(
    {
      menuItemId: "m1",
      nameSnapshot: "Pav Bhaji (Butter)",
      unitPriceSnapshot: "100.00",
    },
    {
      ...menu,
      variants: [
        { name: "Plain", price: 90 },
        { name: "Butter", price: 100 },
      ],
    },
  );
  assert.deepEqual(r?.portion, {
    kind: "VARIANT",
    customLabel: "Butter",
    customPrice: 100,
  });
  assert.equal(r?.unitPrice, 100);
});

test("half / full and custom portions", () => {
  assert.deepEqual(
    repeatSavedLine(
      {
        menuItemId: "m1",
        nameSnapshot: "Pav Bhaji (Half)",
        unitPriceSnapshot: "50",
      },
      { ...menu, halfPrice: "50" },
    )?.portion,
    { kind: "HALF", customPrice: 50 },
  );
  assert.deepEqual(
    repeatSavedLine(
      {
        menuItemId: "m1",
        nameSnapshot: "Pav Bhaji (Jumbo)",
        unitPriceSnapshot: "150",
      },
      menu,
    )?.portion,
    { kind: "CUSTOM", customLabel: "Jumbo", customPrice: 150 },
  );
});

test("gives up when the line can't be rebuilt exactly", () => {
  const variants = [{ name: "Plain", price: 90 }];
  assert.equal(
    repeatSavedLine(
      { menuItemId: "m1", nameSnapshot: "Pav Bhaji", unitPriceSnapshot: "90" },
      { ...menu, variants },
    ),
    null,
  );
  assert.equal(
    repeatSavedLine(
      { menuItemId: "m1", nameSnapshot: "Bhaji Pav", unitPriceSnapshot: "90" },
      menu,
    ),
    null,
  );
  assert.equal(
    repeatSavedLine(
      {
        menuItemId: "m1",
        nameSnapshot: "Pav Bhaji",
        unitPriceSnapshot: "90",
        modifiers: [{ nameSnapshot: "X" }],
      },
      menu,
    ),
    null,
  );
  assert.equal(
    repeatSavedLine(
      { menuItemId: "m1", nameSnapshot: "Pav Bhaji", unitPriceSnapshot: "90" },
      undefined,
    ),
    null,
  );
});
