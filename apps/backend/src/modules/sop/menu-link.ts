// Rasoi OS: Dish Library dishes ↔ POS menu items. Pure helpers (matching,
// the sync plan) so they can be tested without a database.

/** Lower-case, no punctuation, single spaces: "Paneer  Tikka!" → "paneer tikka". */
export function normName(s: string | null | undefined): string {
  return (s ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const NON_VEG =
  /\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|fish|prawns?|shrimps?|crab|lobster|squid|seafood|egg|eggs|omelet(te)?|keema|kheema|meat|turkey|duck|sausage|salami|pepperoni|tuna|salmon|murg|gosht|machli|anda|nalli)\b/;

/** Best guess from the name (the Dish Library has no veg flag); staff can change it on the Menu page. */
export function guessVeg(name: string): boolean {
  return !NON_VEG.test(normName(name));
}

export interface LinkDish {
  id: string;
  name: string;
  /** Every language's title, for matching a menu item named in Hindi too. */
  names: string[];
  menuPrice: number | null;
  cost: number | null;
  categoryName: string | null;
}

export interface LinkItem {
  id: string;
  name: string;
  price: number;
  sopId: string | null;
}

export type LinkStep =
  | { kind: 'link'; dishId: string; itemId: string; itemName: string }
  | {
      kind: 'add';
      dishId: string;
      price: number;
      isVeg: boolean;
      category: string;
    }
  | { kind: 'noPrice'; dishId: string }
  | { kind: 'price'; dishId: string; itemId: string; from: number; to: number };

export const NO_SECTION = 'Other dishes';

/**
 * What "Link to POS menu" would do in one branch:
 * - a dish already linked: its item's price follows the dish's menu price;
 * - an unlinked dish whose name matches an unlinked item: linked to it;
 * - otherwise, with `create`: added to the menu (in a category named like the
 *   dish's section) when it has a menu price; without one it is left out.
 */
export function planLinks(
  dishes: LinkDish[],
  items: LinkItem[],
  create: boolean,
): LinkStep[] {
  const steps: LinkStep[] = [];
  const free = items.filter((i) => !i.sopId);
  const taken = new Set<string>();
  for (const d of dishes) {
    const linked = items.find((i) => i.sopId === d.id);
    if (linked) {
      if (d.menuPrice !== null && Math.abs(linked.price - d.menuPrice) >= 0.005)
        steps.push({
          kind: 'price',
          dishId: d.id,
          itemId: linked.id,
          from: linked.price,
          to: d.menuPrice,
        });
      continue;
    }
    const keys = new Set(d.names.map(normName).filter(Boolean));
    const match = free.find(
      (i) => !taken.has(i.id) && keys.has(normName(i.name)),
    );
    if (match) {
      taken.add(match.id);
      steps.push({
        kind: 'link',
        dishId: d.id,
        itemId: match.id,
        itemName: match.name,
      });
      continue;
    }
    if (!create) continue;
    if (d.menuPrice === null || d.menuPrice <= 0)
      steps.push({ kind: 'noPrice', dishId: d.id });
    else
      steps.push({
        kind: 'add',
        dishId: d.id,
        price: d.menuPrice,
        isVeg: guessVeg(d.name),
        category: d.categoryName?.trim() || NO_SECTION,
      });
  }
  return steps;
}

/** The tax most of the branch's items use (new items get the same); 5% with none. */
export function usualTax(rates: number[]): number {
  if (!rates.length) return 5;
  const count = new Map<number, number>();
  for (const r of rates) count.set(r, (count.get(r) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}
