/**
 * Each round a table orders is saved as its own order line, so the kitchen
 * gets a KOT for only the new items. On the bill and the POS the same dish
 * ordered again is shown as one line with the quantities added up.
 */
export interface GroupableItem {
  id: string;
  nameSnapshot: string;
  quantity: number;
  lineTotal: string | number;
  status?: string;
  kitchenNote?: string | null;
  modifiers?: { nameSnapshot: string }[];
}

export interface ItemGroup<T extends GroupableItem> {
  key: string;
  /** The saved lines in this group, oldest first. */
  items: T[];
  nameSnapshot: string;
  quantity: number;
  lineTotal: number;
  modifiers: { nameSnapshot: string }[];
  kitchenNote: string | null;
  cancelled: boolean;
}

const cents = (v: string | number) => Math.round(Number(v) * 100);

/**
 * Same dish, same add-ons, same note and same price → one line. Cancelled
 * lines stay apart so they can still be shown struck through.
 */
export function groupOrderItems<T extends GroupableItem>(
  items: T[],
): ItemGroup<T>[] {
  const groups = new Map<string, ItemGroup<T>>();
  for (const item of items) {
    const cancelled = item.status === "CANCELLED";
    const mods = (item.modifiers ?? []).map((m) => m.nameSnapshot).sort();
    const unit =
      item.quantity > 0 ? Math.round(cents(item.lineTotal) / item.quantity) : 0;
    const key = JSON.stringify([
      item.nameSnapshot,
      mods,
      item.kitchenNote?.trim() || "",
      unit,
      cancelled,
    ]);
    const g = groups.get(key);
    if (g) {
      g.items.push(item);
      g.quantity += item.quantity;
      g.lineTotal = (cents(g.lineTotal) + cents(item.lineTotal)) / 100;
    } else {
      groups.set(key, {
        key,
        items: [item],
        nameSnapshot: item.nameSnapshot,
        quantity: item.quantity,
        lineTotal: cents(item.lineTotal) / 100,
        modifiers: item.modifiers ?? [],
        kitchenNote: item.kitchenNote?.trim() || null,
        cancelled,
      });
    }
  }
  return [...groups.values()];
}

/** A saved line, as the POS loads it with the open bill. */
export interface SavedLine {
  menuItemId?: string;
  nameSnapshot: string;
  unitPriceSnapshot?: string | number;
  kitchenNote?: string | null;
  modifiers?: {
    modifierId?: string;
    nameSnapshot: string;
    priceAdjSnapshot?: string | number;
  }[];
}

/** The menu item fields needed to repeat a line. */
export interface RepeatMenuItem {
  id: string;
  name: string;
  price: string | number;
  halfPrice?: string | number | null;
  variants?: { name: string; price: number }[];
}

export interface RepeatPortion {
  kind: "HALF" | "FULL" | "CUSTOM" | "VARIANT";
  customLabel?: string;
  customPrice?: number;
}

/** One more of a saved line, ready for the cart. */
export interface RepeatedLine {
  menuItemId: string;
  name: string;
  unitPrice: number;
  modifierIds: string[];
  modifierLabel: string;
  portion?: RepeatPortion;
  note: string;
}

const money = (v: string | number | null | undefined) =>
  Math.round(Number(v ?? 0) * 100) / 100;

/**
 * "+" on a saved line: the same dish with the same variant / portion, add-ons,
 * price and kitchen note, as a new cart line (so the kitchen gets a ticket for
 * the extra one). The server saves the variant or portion only as a suffix on
 * the name ("Pav Bhaji (Butter)"), so it is read back from there. Returns null
 * when the line can't be rebuilt exactly; the POS then opens the options picker.
 */
export function repeatSavedLine(
  line: SavedLine,
  menu: RepeatMenuItem | undefined,
): RepeatedLine | null {
  if (
    !menu ||
    !line.menuItemId ||
    line.menuItemId !== menu.id ||
    line.unitPriceSnapshot == null
  )
    return null;
  const mods = line.modifiers ?? [];
  if (mods.some((m) => !m.modifierId)) return null;
  if (!line.nameSnapshot.startsWith(menu.name)) return null;

  const modTotal = money(
    mods.reduce((n, m) => n + Number(m.priceAdjSnapshot ?? 0), 0),
  );
  const base = money(Number(line.unitPriceSnapshot) - modTotal);
  const rest = line.nameSnapshot.slice(menu.name.length);
  const variants = menu.variants ?? [];

  let portion: RepeatPortion | undefined;
  if (rest === "") {
    // No suffix: a plain item. With variants the server would pick the first one.
    if (variants.length > 0) return null;
  } else {
    const label = /^ \((.+)\)$/.exec(rest)?.[1];
    if (!label) return null;
    const variant = variants.find(
      (v) => v.name.toLowerCase() === label.toLowerCase(),
    );
    if (variant)
      portion = {
        kind: "VARIANT",
        customLabel: variant.name,
        customPrice: base,
      };
    else if (
      variants.length === 0 &&
      menu.halfPrice != null &&
      (label === "Half" || label === "Full")
    )
      portion = { kind: label === "Half" ? "HALF" : "FULL", customPrice: base };
    else
      portion = {
        kind: "CUSTOM",
        customLabel: label === "Custom" ? undefined : label,
        customPrice: base,
      };
  }

  return {
    menuItemId: menu.id,
    name: line.nameSnapshot,
    // A plain item is charged at today's menu price, as the server will.
    unitPrice: portion
      ? money(base + modTotal)
      : money(Number(menu.price) + modTotal),
    modifierIds: mods.map((m) => m.modifierId as string),
    modifierLabel: mods.map((m) => m.nameSnapshot).join(", "),
    portion,
    note: line.kitchenNote?.trim() ?? "",
  };
}
