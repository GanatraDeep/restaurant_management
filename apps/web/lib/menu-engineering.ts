// Menu engineering (Kasavana & Smith): each dish is placed by how often it
// sells and how much it earns per plate, compared with the rest of the menu.
//
//  - Popular: its share of plates sold is at least 70% of an equal share
//    (with 20 dishes an equal share is 5%, so 3.5% or more counts as popular).
//  - High margin: it earns at least the menu's average per plate, weighted by
//    how many of each dish are sold.

export type MenuClass = "STAR" | "PLOWHORSE" | "PUZZLE" | "DOG";

export interface EngineeringInput {
  id: string;
  name: string;
  menuPrice: number | null;
  cost: number | null;
  soldPerMonth: number | null;
}

export interface EngineeredDish extends EngineeringInput {
  /** What one plate leaves after commission and cost to make. */
  margin: number;
  /** margin × plates sold a month. */
  monthly: number;
  /** Share of all plates sold, 0–1. */
  share: number;
  popular: boolean;
  highMargin: boolean;
  klass: MenuClass;
}

export interface Engineering {
  dishes: EngineeredDish[];
  /** Dishes left out, and why (no price, no cost, or no sales entered). */
  skipped: { id: string; name: string; reason: "price" | "cost" | "sold" }[];
  totalSold: number;
  /** The popularity line: 70% of an equal share. */
  popularShare: number;
  /** The margin line: average margin per plate, weighted by plates sold. */
  averageMargin: number;
  monthlyMargin: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function engineerMenu(items: EngineeringInput[], commissionPct = 0): Engineering {
  const skipped: Engineering["skipped"] = [];
  const usable: (EngineeringInput & { margin: number; sold: number })[] = [];
  for (const i of items) {
    if (!i.menuPrice) skipped.push({ id: i.id, name: i.name, reason: "price" });
    else if (i.cost == null) skipped.push({ id: i.id, name: i.name, reason: "cost" });
    else if (!i.soldPerMonth) skipped.push({ id: i.id, name: i.name, reason: "sold" });
    else usable.push({ ...i, margin: r2(i.menuPrice * (1 - commissionPct / 100) - i.cost), sold: i.soldPerMonth });
  }
  const totalSold = usable.reduce((n, i) => n + i.sold, 0);
  const popularShare = usable.length ? 0.7 / usable.length : 0;
  const averageMargin = totalSold ? r2(usable.reduce((n, i) => n + i.margin * i.sold, 0) / totalSold) : 0;
  const dishes = usable
    .map((i): EngineeredDish => {
      const share = i.sold / totalSold;
      const popular = share >= popularShare;
      const highMargin = i.margin >= averageMargin;
      const { sold: _sold, ...rest } = i;
      void _sold;
      return {
        ...rest,
        monthly: r2(i.margin * i.sold),
        share,
        popular,
        highMargin,
        klass: popular ? (highMargin ? "STAR" : "PLOWHORSE") : highMargin ? "PUZZLE" : "DOG",
      };
    })
    .sort((a, b) => b.monthly - a.monthly);
  return {
    dishes,
    skipped,
    totalSold,
    popularShare,
    averageMargin,
    monthlyMargin: r2(dishes.reduce((n, d) => n + d.monthly, 0)),
  };
}

export const MENU_CLASS: Record<MenuClass, { title: string; hi: string; what: string; action: string }> = {
  STAR: {
    title: "Stars",
    hi: "स्टार",
    what: "Sells a lot and earns well",
    action: "Keep it exactly as it is — protect the recipe, portion and photo, and keep it where people see it first.",
  },
  PLOWHORSE: {
    title: "Plowhorses",
    hi: "मेहनती घोड़े",
    what: "Sells a lot, earns little per plate",
    action: "Trim its cost (portion, packaging, a cheaper supplier) or raise the price a little — regulars rarely notice ₹10–20.",
  },
  PUZZLE: {
    title: "Puzzles",
    hi: "पहेली",
    what: "Earns well, but few people order it",
    action: "Promote it: better photo and name, move it up the menu, suggest it as an add-on, or try it as a combo.",
  },
  DOG: {
    title: "Dogs",
    hi: "कमज़ोर",
    what: "Few orders and a thin margin",
    action: "Rework it or take it off the menu — it uses prep time and stock without paying for them.",
  },
};
