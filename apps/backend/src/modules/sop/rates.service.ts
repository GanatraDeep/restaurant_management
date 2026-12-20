import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ingredientUnit,
  prepCosts,
  prepLineRate,
  rateBasis,
  type IngredientRateDto,
  type LText,
  type SopIngredient,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';

/** Ingredients are matched across dishes by their English name. */
export const rateKey = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim();

export type RateSource = 'DISH' | 'EXCEL' | 'RATE_BOOK' | 'FIRST_SEEN';

/** What the dishes say about one ingredient right now. */
export interface ScannedIngredient {
  key: string;
  name: string;
  basis: string;
  /** The rate most dishes use (ties: the higher one), or null if none has a rate. */
  rate: number | null;
  min: number | null;
  max: number | null;
  dishes: { id: string; title: string }[];
  /** Dishes that cost this ingredient in another unit — not touched by the book. */
  otherUnit: { id: string; title: string }[];
}

type DishRow = { id: string; title: unknown; ingredients: unknown };

/**
 * One pass over every dish: each ingredient's common rate, spread and dishes.
 * The book keeps one unit per ingredient (the one most dishes use); a dish that
 * costs it in another unit (per piece vs per kg) is counted in `otherUnit` and
 * left out of the rate, since the two rates can't be compared.
 */
export function scanIngredients(dishes: DishRow[]): ScannedIngredient[] {
  const by = new Map<
    string,
    {
      name: string;
      lines: { basis: string; rate: number | null; dish: string }[];
      dishes: Map<string, string>;
    }
  >();
  for (const d of dishes) {
    const title = (d.title as LText)?.en ?? '';
    for (const i of (d.ingredients as SopIngredient[]) ?? []) {
      const name = i?.name?.en?.trim();
      // A line made from a prep recipe takes its rate from that recipe.
      if (!name || i.prepId) continue;
      const key = rateKey(name);
      const e = by.get(key) ?? {
        name,
        lines: [] as { basis: string; rate: number | null; dish: string }[],
        dishes: new Map<string, string>(),
      };
      e.lines.push({
        basis: rateBasis(ingredientUnit(i)),
        rate: typeof i.rate === 'number' ? i.rate : null,
        dish: d.id,
      });
      e.dishes.set(d.id, title);
      by.set(key, e);
    }
  }
  const top = <K>(m: Map<K, number>, tie: (a: K, b: K) => number) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || tie(a[0], b[0]))[0]?.[0];
  const count = <K>(xs: K[]) => {
    const m = new Map<K, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  return [...by.entries()]
    .map(([key, e]) => {
      const basis =
        top(count(e.lines.map((l) => l.basis)), (a, b) => a.localeCompare(b)) ??
        'pc';
      const same = e.lines.filter((l) => l.basis === basis);
      const rates = same.flatMap((l) => (l.rate == null ? [] : [l.rate]));
      const other = new Set(
        e.lines.filter((l) => l.basis !== basis).map((l) => l.dish),
      );
      return {
        key,
        name: e.name,
        basis,
        rate: top(count(rates), (a, b) => b - a) ?? null,
        min: rates.length ? Math.min(...rates) : null,
        max: rates.length ? Math.max(...rates) : null,
        dishes: [...e.dishes.entries()].map(([id, title]) => ({ id, title })),
        otherUnit: [...other].map((id) => ({
          id,
          title: e.dishes.get(id) ?? '',
        })),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Rate book: every ingredient's rate across the menu, the vendor it comes
 * from (Directory) and a dated history of its rate — so cost creep shows and
 * re-pricing has evidence behind it.
 */
@Injectable()
export class RatesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Prep recipes (misos): works out each batch cost from its ingredients and
   * writes the matching rate (₹ per kg / L / portion) into every line made from
   * it, so dishes, the costing list and Excel all see the same numbers.
   * Lines whose units don't meet the batch's get no rate (shown as missing).
   */
  async syncPreps(restaurantId: string) {
    const sops = await this.prisma.sop.findMany({
      where: { restaurantId, isArchived: false },
      select: {
        id: true,
        isPrep: true,
        batchQty: true,
        batchUnit: true,
        batchPortions: true,
        ingredients: true,
        accompaniments: true,
        packaging: true,
        costExtras: true,
      },
    });
    if (!sops.some((s) => s.isPrep)) return 0;
    const costs = prepCosts(sops);
    let changed = 0;
    for (const s of sops) {
      const list = (s.ingredients as SopIngredient[]) ?? [];
      let dirty = false;
      const ingredients = list.map((i) => {
        if (!i?.prepId) return i;
        const rate = prepLineRate(i, costs.get(i.prepId));
        if (rate === (i.rate ?? null)) return i;
        dirty = true;
        return { ...i, rate };
      });
      if (!dirty) continue;
      changed++;
      await this.prisma.sop.update({
        where: { id: s.id },
        data: { ingredients: ingredients },
      });
    }
    return changed;
  }

  private dishes(restaurantId: string) {
    return this.prisma.sop.findMany({
      where: { restaurantId, isArchived: false },
      select: { id: true, title: true, ingredients: true },
    });
  }

  /**
   * Logs every ingredient whose common rate differs from the last one
   * recorded. Called after anything that can change rates (dish page, Excel,
   * rate book); the rate book also calls it on open, so nothing is missed.
   */
  async record(
    restaurantId: string,
    /** RECONCILE: catch-up on open — a first rate is FIRST_SEEN, a changed one came from a dish page. */
    source: RateSource | 'RECONCILE',
    byName: string | null,
    note?: string,
  ) {
    await this.syncPreps(restaurantId);
    const [scanned, book] = await Promise.all([
      this.dishes(restaurantId).then(scanIngredients),
      this.prisma.ingredientRate.findMany({
        where: { restaurantId },
        include: { vendor: { select: { name: true } } },
      }),
    ]);
    const have = new Map(book.map((b) => [b.nameKey, b]));
    let changed = 0;
    for (const s of scanned) {
      const old = have.get(s.key);
      const oldRate = old?.rate == null ? null : Number(old.rate);
      if (!old) {
        await this.prisma.ingredientRate.create({
          data: {
            restaurantId,
            nameKey: s.key,
            name: s.name,
            basis: s.basis,
            rate: s.rate,
          },
        });
      } else if (
        oldRate !== s.rate ||
        old.basis !== s.basis ||
        old.name !== s.name
      ) {
        await this.prisma.ingredientRate.update({
          where: { id: old.id },
          data: { rate: s.rate, basis: s.basis, name: s.name },
        });
      }
      if (s.rate !== null && s.rate !== oldRate) {
        await this.prisma.ingredientRateChange.create({
          data: {
            restaurantId,
            nameKey: s.key,
            rate: s.rate,
            basis: s.basis,
            vendorName: old?.vendor?.name ?? null,
            source:
              source !== 'RECONCILE'
                ? source
                : oldRate === null
                  ? 'FIRST_SEEN'
                  : 'DISH',
            note: note || null,
            byName,
          },
        });
        changed++;
      }
    }
    return { changed };
  }

  /** The rate book: one row per ingredient in the menu. */
  async list(restaurantId: string) {
    await this.record(restaurantId, 'RECONCILE', null);
    const [scanned, book, changes] = await Promise.all([
      this.dishes(restaurantId).then(scanIngredients),
      this.prisma.ingredientRate.findMany({
        where: { restaurantId },
        include: {
          vendor: { select: { id: true, name: true, phone: true } },
        },
      }),
      this.prisma.ingredientRateChange.findMany({
        where: { restaurantId },
        orderBy: { at: 'desc' },
        select: { nameKey: true, rate: true, at: true },
      }),
    ]);
    const byKey = new Map(book.map((b) => [b.nameKey, b]));
    const last2 = new Map<string, { rate: number; at: Date }[]>();
    for (const c of changes) {
      const l = last2.get(c.nameKey) ?? [];
      if (l.length < 2) l.push({ rate: Number(c.rate), at: c.at });
      last2.set(c.nameKey, l);
    }
    return scanned.map((s) => {
      const b = byKey.get(s.key);
      const [latest, previous] = last2.get(s.key) ?? [];
      return {
        key: s.key,
        name: s.name,
        basis: s.basis,
        rate: s.rate,
        min: s.min,
        max: s.max,
        varies: s.min !== null && s.max !== null && s.min !== s.max,
        dishes: s.dishes,
        otherUnit: s.otherUnit,
        vendor: b?.vendor ?? null,
        changedAt: latest?.at ?? null,
        previousRate: previous?.rate ?? null,
        changePct:
          previous && latest && previous.rate > 0
            ? Math.round(
                ((latest.rate - previous.rate) / previous.rate) * 1000,
              ) / 10
            : null,
      };
    });
  }

  history(restaurantId: string, key: string) {
    return this.prisma.ingredientRateChange.findMany({
      where: { restaurantId, nameKey: rateKey(key) },
      orderBy: { at: 'desc' },
      take: 200,
    });
  }

  /**
   * Sets one ingredient's rate in every dish that uses it (not a new recipe
   * version — the method hasn't changed) and/or links it to a vendor.
   */
  async set(restaurantId: string, dto: IngredientRateDto, byName: string) {
    const key = rateKey(dto.name);
    const dishes = await this.dishes(restaurantId);
    const using = dishes.filter((d) =>
      ((d.ingredients as SopIngredient[]) ?? []).some(
        (i) => i?.name?.en && !i.prepId && rateKey(i.name.en) === key,
      ),
    );
    if (!using.length)
      throw new NotFoundException(`No dish uses "${dto.name}"`);

    let vendorName: string | null | undefined;
    if (dto.vendorId) {
      const v = await this.prisma.vendor.findFirst({
        where: { id: dto.vendorId, restaurantId },
        select: { name: true },
      });
      if (!v) throw new NotFoundException('Vendor not found');
      vendorName = v.name;
    }
    // Make sure the ingredient is in the book (and earlier rates are logged) first.
    await this.record(restaurantId, 'RECONCILE', null);
    if (dto.vendorId !== undefined) {
      await this.prisma.ingredientRate.update({
        where: { restaurantId_nameKey: { restaurantId, nameKey: key } },
        data: { vendorId: dto.vendorId },
      });
    }
    let updated = 0;
    if (dto.rate !== undefined) {
      const basis = scanIngredients(dishes).find((r) => r.key === key)?.basis;
      // Only lines costed in the book's unit: a per-kg rate must never land on
      // a dish that counts the same ingredient per piece.
      const match = (i: SopIngredient) =>
        !!i?.name?.en &&
        !i.prepId &&
        rateKey(i.name.en) === key &&
        rateBasis(ingredientUnit(i)) === basis;
      for (const d of using) {
        const list = (d.ingredients as SopIngredient[]) ?? [];
        if (!list.some(match)) continue;
        updated++;
        const ingredients = list.map((i) =>
          match(i) ? { ...i, rate: dto.rate } : i,
        );
        await this.prisma.sop.update({
          where: { id: d.id },
          data: {
            ingredients: ingredients,
          },
        });
      }
      await this.record(restaurantId, 'RATE_BOOK', byName, dto.note);
    } else if (vendorName !== undefined && dto.note) {
      // Supplier changed at the same rate: still worth a line in the history.
      const cur = await this.prisma.ingredientRate.findUnique({
        where: { restaurantId_nameKey: { restaurantId, nameKey: key } },
      });
      if (cur?.rate != null)
        await this.prisma.ingredientRateChange.create({
          data: {
            restaurantId,
            nameKey: key,
            rate: cur.rate,
            basis: cur.basis,
            vendorName,
            source: 'RATE_BOOK',
            note: dto.note,
            byName,
          },
        });
    }
    return { dishes: dto.rate !== undefined ? updated : using.length };
  }
}
