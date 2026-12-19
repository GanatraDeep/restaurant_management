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
