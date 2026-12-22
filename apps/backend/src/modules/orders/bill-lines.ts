/**
 * Every round a table orders is saved as its own order line (the kitchen
 * prints a KOT for just the new items), but the guest's bill should read
 * "Veg Kolhapuri × 4", not the same dish twice. Lines with the same name,
 * add-ons, unit price and tax rate are added together, in first-seen order.
 */
export interface BillLine {
  nameSnapshot: string;
  quantity: number;
  unitPriceSnapshot: number;
  lineTotal: number;
  taxRateSnapshot: number;
  modifiers: { nameSnapshot: string; priceAdjSnapshot: number }[];
}

const paise = (v: number) => Math.round(v * 100);

export function mergeBillLines<T extends BillLine>(items: T[]): T[] {
  const merged = new Map<string, T>();
  for (const item of items) {
    const key = JSON.stringify([
      item.nameSnapshot,
      paise(item.unitPriceSnapshot),
      item.taxRateSnapshot,
      item.modifiers
        .map((m) => `${m.nameSnapshot}|${paise(m.priceAdjSnapshot)}`)
        .sort(),
    ]);
    const line = merged.get(key);
    if (line) {
      line.quantity += item.quantity;
      line.lineTotal = (paise(line.lineTotal) + paise(item.lineTotal)) / 100;
    } else {
      merged.set(key, { ...item, modifiers: [...item.modifiers] });
    }
  }
  return [...merged.values()];
}
