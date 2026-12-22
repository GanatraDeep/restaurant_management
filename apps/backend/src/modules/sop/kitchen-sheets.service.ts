import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  checklistTemplateSchema,
  cleanChannelPrices,
  complianceSchema,
  kitchenGuideSchema,
  parseCostQty,
  playbookSchema,
  sopSchema,
  vendorSchema,
  type ChecklistItem,
  type ComplianceDto,
  type KitchenGuideDto,
  type LText,
  type PlaybookDto,
  type SessionUser,
  type SopChannelPrice,
  type SopDto,
  type SopIngredient,
  type SopLine,
  type SopStep,
  type VariantChange,
  type VendorDto,
} from '@nodedr-restaurant/types';
import { pushDishPrice } from './menu-link.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AMC_CYCLES,
  AMC_KINDS,
  buildKitchenWorkbook,
  CHANNEL_LABELS,
  CHECK_KINDS,
  nameKey,
  PAGE_KINDS,
  PAGE_SCOPE_SECTION,
  PAGE_SECTIONS,
  readKitchenRows,
  readKitchenWorkbook,
  rowSignature,
  SHEET_BY_ID,
  SHEET_SCOPES,
  VEHICLE_FIT,
  VENDOR_CATS,
  type CellValue,
  type KitchenSheetData,
  type RowError,
  type SheetId,
  type SheetRows,
} from './kitchen-sheets';
import { KitchenService } from './kitchen.service';
import { SopService } from './sop.service';

const json = (v: unknown) => v as Prisma.InputJsonValue;
type Lt = Partial<LText> | null | undefined;
const hiOf = (t: Lt) => t?.hi ?? '';
const enOf = (t: Lt) => t?.en ?? '';

/** JSON with sorted keys and no empty fields, so stored and rebuilt content compare equal. */
export function stable(v: unknown): string {
  const norm = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(norm);
    if (x && typeof x === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(x).sort()) {
        const val = (x as Record<string, unknown>)[k];
        // A blank and an empty value are the same thing here.
        if (val === undefined || val === null) continue;
        if (Array.isArray(val) && !val.length) continue;
        out[k] = norm(val);
      }
      return out;
    }
    return x;
  };
  return JSON.stringify(norm(v));
}

/**
 * New text for a line that replaces an old one: the sheet's English and
 * Hindi, keeping the old Hindi / Gujarati / Marathi when the English is the
 * same and the sheet leaves the Hindi empty.
 */
export function mergeText(old: Lt, next: LText): LText {
  if (!old || nameKey(old.en ?? '') !== nameKey(next.en)) return next;
  return {
    ...(old as LText),
    en: next.en,
    ...(next.hi ? { hi: next.hi } : {}),
  };
}

/** Takes the first unused old line whose English matches (so repeats pair up in order). */
function taker<T>(old: T[], textOf: (x: T) => string) {
  const used = new Set<number>();
  return (en: string): T | undefined => {
    const i = old.findIndex(
      (x, j) => !used.has(j) && nameKey(textOf(x)) === nameKey(en),
    );
    if (i < 0) return undefined;
    used.add(i);
    return old[i];
  };
}

/** Variant data for one line from the sheet's For / Jain quantity, keeping other variants. */
function withJain<
  T extends { variants?: Record<string, VariantChange>; only?: string[] },
>(old: T | undefined, forWhat: 'ALL' | 'REGULAR' | 'JAIN', jainQty?: string) {
  const variants = { ...(old?.variants ?? {}) };
  delete variants.JAIN;
  const only = (old?.only ?? []).filter((v) => v !== 'JAIN');
  if (forWhat === 'REGULAR') variants.JAIN = { omit: true };
  if (forWhat === 'JAIN') only.push('JAIN');
  if (jainQty && forWhat !== 'REGULAR') variants.JAIN = { qty: jainQty };
  return {
    variants: Object.keys(variants).length ? variants : undefined,
    only: only.length ? only : undefined,
  };
}

const forLabel = (l: {
  only?: string[];
  variants?: Record<string, { omit?: boolean }>;
}) =>
  l.only?.includes('JAIN')
    ? 'Jain only'
    : l.variants?.JAIN?.omit
      ? 'Regular only'
      : 'All';

const COST_KEYS = ['rate', 'wastePct', 'costQty', 'costUnit', 'cost'];
/** A dish without its costing (what staff see); a change here is a new recipe version. */
function recipeOf(d: SopDto) {
  const strip = (lines: unknown[]) =>
    lines.map((l) =>
      Object.fromEntries(
        Object.entries(l as object).filter(([k]) => !COST_KEYS.includes(k)),
      ),
    );
  const rest: Record<string, unknown> = { ...d };
  delete rest.changeNote;
  delete rest.menuPrice;
  delete rest.channelPrices;
  delete rest.costExtras;
  return stable({
    ...rest,
    ingredients: strip(d.ingredients),
    packaging: strip(d.packaging),
    accompaniments: strip(d.accompaniments),
  });
}

export interface SheetSummary {
  key: string;
  label: string;
  added: number;
  updated: number;
  unchanged: number;
  /** The first few names added / updated, for the preview. */
  addedNames: string[];
  updatedNames: string[];
}

/** Counts what an import adds / updates / leaves alone, keeping a few names. */
class Counter {
  added = 0;
  updated = 0;
  unchanged = 0;
  addedNames: string[] = [];
  updatedNames: string[] = [];
  constructor(
    public key: string,
    public label: string,
  ) {}
  add(name: string) {
    this.added++;
    if (this.addedNames.length < 30) this.addedNames.push(name);
  }
  update(name: string) {
    this.updated++;
    if (this.updatedNames.length < 30) this.updatedNames.push(name);
  }
}

/**
 * Rasoi OS Excel templates, exports and imports for every kind of kitchen
 * content. An import first runs as a preview (nothing saved) and then, once
 * confirmed, saves; both go through the same code so the preview is exact.
 */
@Injectable()
export class KitchenSheetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sops: SopService,
    private readonly kitchen: KitchenService,
  ) {}

  private sheetsFor(scope: string) {
    const sheets = SHEET_SCOPES[scope];
    if (!sheets)
      throw new BadRequestException(`Unknown Excel scope "${scope}"`);
    return sheets;
  }

  private async names(restaurantId: string, branchId: string | null) {
    const [r, b] = await Promise.all([
      this.prisma.restaurant.findUnique({
        where: { id: restaurantId },
        select: { name: true },
      }),
      branchId
        ? this.prisma.branch.findUnique({
            where: { id: branchId },
            select: { name: true },
          })
        : null,
    ]);
    return { restaurantName: r?.name ?? 'your kitchen', branchName: b?.name };
  }

  /** A blank template with a few example rows on each sheet. */
  async template(restaurantId: string, branchId: string | null, scope: string) {
    const sheets = this.sheetsFor(scope);
    return buildKitchenWorkbook(
      sheets,
      exampleRows(PAGE_SCOPE_SECTION[scope]),
      {
        ...(await this.names(restaurantId, branchId)),
        mode: 'template',
      },
    );
  }

  /** Everything that is in Rasoi OS now, in the template's layout, ready to edit and upload. */
  async export(restaurantId: string, branchId: string | null, scope: string) {
    const sheets = this.sheetsFor(scope);
    const rows = await this.currentRows(
      restaurantId,
      branchId,
      sheets,
      PAGE_SCOPE_SECTION[scope],
    );
    return buildKitchenWorkbook(sheets, rows, {
      ...(await this.names(restaurantId, branchId)),
      mode: 'export',
    });
  }

  // ------------------------------------------------------------------ Export

  private async currentRows(
    restaurantId: string,
    branchId: string | null,
    sheets: SheetId[],
    pageSection?: string,
  ): Promise<SheetRows> {
    const want = (id: SheetId) => sheets.includes(id);
    const out: SheetRows = {};
    const dishSheets: SheetId[] = [
      'dishes',
      'ingredients',
      'steps',
      'dodont',
      'sides',
      'prices',
      'rates',
    ];

    if (want('sections') || dishSheets.some(want)) {
      const cats = await this.prisma.sopCategory.findMany({
        where: { restaurantId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const catName = new Map(cats.map((c) => [c.id, enOf(c.name as LText)]));
      if (want('sections'))
        out.sections = cats.map((c) => ({
          name: enOf(c.name as LText),
          nameHi: hiOf(c.name as LText),
          code: c.code ?? '',
          color: c.color ?? '',
          staff: c.staffVisible ? 'Yes' : 'No',
        }));
      const order = new Map(cats.map((c, i) => [c.id, i]));
      const sops = (
        await this.prisma.sop.findMany({
          where: { restaurantId, isArchived: false },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        })
      ).sort(
        (a, b) =>
          (order.get(a.categoryId ?? '') ?? 999) -
          (order.get(b.categoryId ?? '') ?? 999),
      );

      // The most common rate of each ingredient goes on the rates sheet; a
      // dish's own rate only shows on its ingredient row when it differs.
      const common = new Map<string, { rate: number; waste?: number }>();
      if (want('rates')) {
        const tally = new Map<string, Map<string, number>>();
        for (const s of sops)
          for (const i of (s.ingredients as SopIngredient[]) ?? []) {
            // A line made from a prep recipe is costed from that recipe.
            if (i.rate == null || i.prepId) continue;
            const k = nameKey(i.name.en);
            const t = tally.get(k) ?? new Map<string, number>();
            const v = `${i.rate}|${i.wastePct ?? ''}`;
            t.set(v, (t.get(v) ?? 0) + 1);
            tally.set(k, t);
          }
        out.rates = [];
        for (const s of sops)
          for (const i of (s.ingredients as SopIngredient[]) ?? []) {
            const k = nameKey(i.name.en);
            if (common.has(k) || !tally.has(k)) continue;
            const [best] = [...tally.get(k)!.entries()].sort(
              (a, b) => b[1] - a[1],
            );
            const [rate, waste] = best[0].split('|');
            common.set(k, {
              rate: Number(rate),
              waste: waste ? Number(waste) : undefined,
            });
            const unit = i.costUnit ?? parseCostQty(i.qty)?.unit;
            out.rates.push({
              name: i.name.en,
              rate: Number(rate),
              per:
                unit === 'g' || unit === 'kg'
                  ? 'kg'
                  : unit === 'ml' || unit === 'l'
                    ? 'L'
                    : unit === 'pc'
                      ? 'pc'
                      : '',
              waste: waste ? Number(waste) : null,
            });
          }
      }

      const prepName = new Map(
        sops.filter((s) => s.isPrep).map((s) => [s.id, enOf(s.title as LText)]),
      );
      if (want('dishes'))
        out.dishes = sops.map((s) => ({
          name: enOf(s.title as LText),
          nameHi: hiOf(s.title as LText),
          section: s.categoryId ? (catName.get(s.categoryId) ?? '') : '',
          price: s.menuPrice == null ? null : Number(s.menuPrice),
          jain: s.variants.includes('JAIN') ? 'Yes' : 'No',
          description: enOf(s.description as Lt),
          descriptionHi: hiOf(s.description as Lt),
          serving: enOf(s.servingFormat as Lt),
          servingHi: hiOf(s.servingFormat as Lt),
          prep: s.prepMinutes,
          yield: s.yieldText ?? '',
          isPrep: s.isPrep ? 'Yes' : '',
          batch:
            s.isPrep && s.batchQty && s.batchUnit
              ? `${s.batchQty} ${s.batchUnit}`
              : '',
          portions: s.isPrep ? s.batchPortions : null,
          video: s.videoUrl ?? '',
          plating: enOf(s.plating as Lt),
          platingHi: hiOf(s.plating as Lt),
          packing: enOf(s.packingNotes as Lt),
          packingHi: hiOf(s.packingNotes as Lt),
          allergens: enOf(s.allergenNotes as Lt),
          allergensHi: hiOf(s.allergenNotes as Lt),
          photos: ((s.photos as string[]) ?? []).join('\n'),
        }));
      if (want('ingredients'))
        out.ingredients = sops.flatMap((s) =>
          ((s.ingredients as SopIngredient[]) ?? []).map((i) => {
            const c = common.get(nameKey(i.name.en));
            const sameAsCommon =
              c &&
              c.rate === i.rate &&
              (c.waste ?? null) === (i.wastePct ?? null);
            return {
              dish: enOf(s.title as LText),
              name: i.name.en,
              nameHi: hiOf(i.name),
              qty: i.qty ?? '',
              for: forLabel(i),
              jainQty: i.variants?.JAIN?.qty ?? '',
              rate: sameAsCommon || i.prepId ? null : (i.rate ?? null),
              waste: sameAsCommon ? null : (i.wastePct ?? null),
              prep: i.prepId ? (prepName.get(i.prepId) ?? '') : '',
            };
          }),
        );
      if (want('steps'))
        out.steps = sops.flatMap((s) =>
          ((s.steps as SopStep[]) ?? []).map((st) => ({
            dish: enOf(s.title as LText),
            text: st.text.en,
            textHi: hiOf(st.text),
            minutes: st.minutes ?? null,
            critical: st.critical ? 'Yes' : 'No',
            for: forLabel(st),
          })),
        );
      if (want('dodont'))
        out.dodont = sops.flatMap((s) => [
          ...((s.doList as LText[]) ?? []).map((t) => ({
            dish: enOf(s.title as LText),
            type: 'Do',
            text: t.en,
            textHi: hiOf(t),
          })),
          ...((s.dontList as LText[]) ?? []).map((t) => ({
            dish: enOf(s.title as LText),
            type: "Don't",
            text: t.en,
            textHi: hiOf(t),
          })),
        ]);
      if (want('sides'))
        out.sides = sops.flatMap((s) => {
          const line = (type: string) => (l: SopLine) => ({
            dish: enOf(s.title as LText),
            type,
            name: l.name.en,
            nameHi: hiOf(l.name),
            qty: l.qty ?? '',
            details: enOf(l.details),
            detailsHi: hiOf(l.details),
            cost: l.cost ?? null,
          });
          return [
            ...((s.accompaniments as SopLine[]) ?? []).map(
              line('Accompaniment'),
            ),
            ...((s.packaging as SopLine[]) ?? []).map(line('Packaging')),
          ];
        });
      if (want('prices'))
        out.prices = sops.flatMap((s) =>
          cleanChannelPrices((s.channelPrices as SopChannelPrice[]) ?? []).map(
            (p) => ({
              dish: enOf(s.title as LText),
              channel: p.channel || 'Menu',
              version: p.variant === 'JAIN' ? 'Jain' : p.variant || 'Regular',
              price: p.price,
            }),
          ),
        );
    }

    if (want('pages')) {
      const guides = await this.kitchen.listGuides(restaurantId, pageSection);
      out.pages = guides.flatMap((g) => {
        const base = {
          section: PAGE_SECTIONS[g.section] ?? g.section,
          page: enOf(g.title as LText),
          pageHi: hiOf(g.title as LText),
        };
        const first = {
          kind: PAGE_KINDS[g.kind] ?? g.kind,
          frequency: enOf(g.frequency as Lt),
          target: enOf(g.target as Lt),
        };
        const lines: Record<string, CellValue>[] = [];
        const add = (r: Record<string, CellValue>) =>
          lines.push({ ...base, ...(lines.length ? {} : first), ...r });
        if (g.kind === 'TABLE')
          for (const r of (g.rows as { item: LText; notes?: Lt }[]) ?? [])
            add({
              text: r.item.en,
              textHi: hiOf(r.item),
              note: enOf(r.notes),
              noteHi: hiOf(r.notes),
            });
        else if (g.kind === 'CHECKLIST')
          for (const gr of (g.groups as { name: LText; items: LText[] }[]) ??
            [])
            for (const it of gr.items)
              add({ group: gr.name.en, text: it.en, textHi: hiOf(it) });
        else
          for (const p of (g.points as LText[]) ?? [])
            add({ text: p.en, textHi: hiOf(p) });
        for (const t of (g.doList as LText[]) ?? [])
          add({ group: 'Do', text: t.en, textHi: hiOf(t) });
        for (const t of (g.dontList as LText[]) ?? [])
          add({ group: "Don't", text: t.en, textHi: hiOf(t) });
        if (!lines.length) add({});
        return lines;
      });
    }

    if (want('delivery') || want('vehicles')) {
      const playbooks = await this.sops.listPlaybooks(restaurantId);
      if (want('delivery'))
        out.delivery = playbooks.flatMap((p) => {
          const rows: Record<string, CellValue>[] = [];
          for (const s of (p.sections as PlaybookDto['sections']) ?? []) {
            const head = {
              channel: CHANNEL_LABELS[p.channel] ?? p.channel,
              heading: s.heading.en,
              headingHi: hiOf(s.heading),
            };
            const items = s.items.length ? s.items : [null];
            for (const it of items)
              rows.push({
                ...head,
                ...(rows.length ? {} : { title: enOf(p.title as LText) }),
                text: it?.en ?? '',
                textHi: hiOf(it),
              });
          }
          return rows;
        });
      if (want('vehicles'))
        out.vehicles = playbooks.flatMap((p) =>
          ((p.vehicles as PlaybookDto['vehicles']) ?? []).map((v) => ({
            channel: CHANNEL_LABELS[p.channel] ?? p.channel,
            name: v.name.en,
            nameHi: hiOf(v.name),
            fit: VEHICLE_FIT[v.tier] ?? v.tier,
            capacity: enOf(v.capacity),
          })),
        );
    }

    if (want('checklists') && branchId) {
      const templates = await this.sops.listTemplates(branchId);
      out.checklists = templates.flatMap((t) =>
        ((t.items as ChecklistItem[]) ?? []).map((it, i) => ({
          name: enOf(t.name as LText),
          nameHi: hiOf(t.name as LText),
          ...(i === 0
            ? {
                frequency: t.frequency === 'WEEKLY' ? 'Weekly' : 'Daily',
                due: t.dueTime ?? '',
              }
            : {}),
          group: enOf(it.group),
          item: it.label.en,
          itemHi: hiOf(it.label),
          type: CHECK_KINDS[it.kind] ?? 'Tick',
          min: it.min ?? null,
          max: it.max ?? null,
          unit: it.unit ?? '',
        })),
      );
    }

    if (want('amc') && branchId) {
      const items = await this.prisma.complianceItem.findMany({
        where: { branchId, isActive: true },
        orderBy: [{ group: 'asc' }, { name: 'asc' }],
      });
      out.amc = items.map((c) => ({
        kind: AMC_KINDS[c.kind] ?? c.kind,
        name: c.name,
        group: c.group ?? '',
        number: c.number ?? '',
        provider: c.provider ?? '',
        phone: c.providerPhone ?? '',
        issued: c.issuedOn,
        expires: c.expiresOn,
        cycle: AMC_CYCLES[c.cycle ?? 'NONE'],
        remind: c.remindDays,
        cost: c.cost == null ? null : Number(c.cost),
        notes: c.notes ?? '',
      }));
    }

    if (want('vendors')) {
      const vendors = await this.kitchen.listVendors(restaurantId);
      out.vendors = vendors.map((v) => ({
        category: VENDOR_CATS[v.category] ?? v.category,
        name: v.name,
        contact: v.contactPerson ?? '',
        phone: v.phone ?? '',
        altPhone: v.altPhone ?? '',
        website: v.website ?? '',
        notes: v.notes ?? '',
      }));
    }
    return out;
  }

  // ------------------------------------------------------------------ Import

  async import(
    restaurantId: string,
    branchId: string | null,
    user: SessionUser,
    file: { originalname: string; buffer: Buffer },
    scope: string,
    apply: boolean,
  ) {
    const allowed = new Set(this.sheetsFor(scope));
    let read: Awaited<ReturnType<typeof readKitchenWorkbook>>;
    try {
      read = await readKitchenWorkbook(file.buffer, file.originalname);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    // Only the sheets this screen works with; others in the file are left alone.
    const rows = Object.fromEntries(
      Object.entries(read.rows).filter(([id]) => allowed.has(id as SheetId)),
    );
    // Example rows from the blank template, left exactly as they were, are not data.
    const examples = exampleRows();
    let skippedExamples = 0;
    for (const [id, list] of Object.entries(rows) as [
      SheetId,
      typeof read.rows.dishes,
    ][]) {
      const def = SHEET_BY_ID[id];
      const sigs = new Set(
        (examples[id] ?? []).map((r) => rowSignature(def, r)),
      );
      // On list sheets a dish / page / playbook / checklist is skipped only
      // when all its rows are examples: one real line that happens to match an
      // example is never dropped from the middle of real content.
      const group = GROUP_KEY[id];
      const isExample = (r: Record<string, string>) =>
        sigs.has(rowSignature(def, r));
      const realGroups = new Set(
        group ? list!.filter((r) => !isExample(r)).map(group) : [],
      );
      rows[id] = list!.filter((r) => {
        const example = isExample(r) && !(group && realGroups.has(group(r)));
        if (example) skippedExamples++;
        return !example;
      });
    }
    const ignored = Object.keys(read.rows)
      .filter((id) => !allowed.has(id as SheetId))
      .map((id) => SHEET_BY_ID[id as SheetId].name);
    if (!Object.keys(rows).length)
      throw new BadRequestException(
        `This file has none of the sheets this screen imports (${[...allowed].map((id) => SHEET_BY_ID[id].name).join(', ')}). Download the template from here.`,
      );
    const { data, errors } = readKitchenRows(rows, {
      pageSection: PAGE_SCOPE_SECTION[scope],
    });
    errors.unshift(
      ...read.errors.filter((e) =>
        [...allowed].some((id) => SHEET_BY_ID[id].name === e.sheet),
      ),
    );
    const summary = await this.save(
      restaurantId,
      branchId,
      user,
      data,
      errors,
      apply,
      PAGE_SCOPE_SECTION[scope],
    );
    return {
      applied: apply,
      summary,
      errors: errors.slice(0, 200),
      errorCount: errors.length,
      ignoredSheets: ignored,
      skippedExamples,
    };
  }

  private async save(
    restaurantId: string,
    branchId: string | null,
    user: SessionUser,
    d: KitchenSheetData,
    errors: RowError[],
    apply: boolean,
    pageSection?: string,
  ): Promise<SheetSummary[]> {
    const has = (id: SheetId) => d.present.includes(id);
    const summary: SheetSummary[] = [];
    const counter = (key: string, label: string): Counter => {
      const c = new Counter(key, label);
      summary.push(c);
      return c;
    };
    const err = (sheet: SheetId, row: number, message: string) =>
      errors.push({ sheet: SHEET_BY_ID[sheet].name, row, message });

    if (
      has('sections') ||
      has('dishes') ||
      has('ingredients') ||
      has('steps') ||
      has('dodont') ||
      has('sides') ||
      has('prices') ||
      has('rates')
    ) {
      if (has('prices'))
        await this.saveChannels(restaurantId, d, apply, counter, err);
      await this.saveDishes(restaurantId, user, d, apply, counter, err);
    }
    if (has('pages'))
      await this.savePages(
        restaurantId,
        user,
        d,
        apply,
        counter('pages', 'Kitchen pages'),
        err,
        pageSection,
      );
    if (has('delivery') || has('vehicles'))
      await this.savePlaybooks(
        restaurantId,
        d,
        apply,
        counter('playbooks', 'Delivery playbooks'),
        err,
      );
    if (has('checklists') || has('amc')) {
      if (!branchId) {
        if (has('checklists'))
          err(
            'checklists',
            1,
            'Pick an outlet first — checklists belong to one outlet.',
          );
        if (has('amc'))
          err(
            'amc',
            1,
            'Pick an outlet first — AMC & licences belong to one outlet.',
          );
      } else {
        if (has('checklists'))
          await this.saveChecklists(
            branchId,
            d,
            apply,
            counter('checklists', 'Checklists'),
            err,
          );
        if (has('amc'))
          await this.saveAmc(
            branchId,
            d,
            apply,
            counter('amc', 'AMC & licences'),
            err,
          );
      }
    }
    if (has('vendors'))
      await this.saveVendors(
        restaurantId,
        d,
        apply,
        counter('vendors', 'Vendors'),
        err,
      );
    return summary;
  }

  // ---------------------------------------------------------- Dishes & co.

  /**
   * Channel names on the Channel Prices sheet that aren't set up yet are added
   * to Costing → Target & channels with 0% commission (up to 8 channels).
   */
  private async saveChannels(
    restaurantId: string,
    d: KitchenSheetData,
    apply: boolean,
    counter: (key: string, label: string) => Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const settings = await this.kitchen.costSettings(restaurantId);
    const have = new Set(settings.channels.map((c) => nameKey(c.name)));
    const fresh = new Map<string, { name: string; row: number }>();
    for (const { list } of d.prices.values())
      for (const p of list)
        if (p.channel && !have.has(nameKey(p.channel)))
          if (!fresh.has(nameKey(p.channel)))
            fresh.set(nameKey(p.channel), { name: p.channel, row: p.row });
    if (!fresh.size) return;
    const room = 8 - settings.channels.length;
    const add = [...fresh.values()];
    for (const x of add.slice(Math.max(0, room)))
      err(
        'prices',
        x.row,
        `"${x.name}" isn't a channel yet and there is room for only 8 — add it under Costing → Target & channels`,
      );
    const ok = add.slice(0, Math.max(0, room));
    if (!ok.length) return;
    const c = counter('channels', 'Sales channels');
    for (const x of ok) c.add(`${x.name} (0% commission)`);
    if (apply)
      await this.kitchen.saveCostSettings(restaurantId, {
        foodCostTarget: settings.foodCostTarget,
        channels: [
          ...settings.channels,
          ...ok.map((x) => ({ name: x.name, commissionPct: 0 })),
        ],
      });
  }

  private async saveDishes(
    restaurantId: string,
    user: SessionUser,
    d: KitchenSheetData,
    apply: boolean,
    counter: (key: string, label: string) => Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const cats = await this.prisma.sopCategory.findMany({
      where: { restaurantId },
    });
    const catByName = new Map(
      cats.map((c) => [nameKey(enOf(c.name as LText)), c]),
    );
    const sectionId = new Map(
      cats.map((c) => [nameKey(enOf(c.name as LText)), c.id]),
    );
    let secCount: Counter | null = d.present.includes('sections')
      ? counter('sections', 'Dish Library sections')
      : null;
    // Sections named on the Dishes sheet are created too, and counted.
    const sec = () =>
      (secCount ??= counter('sections', 'Dish Library sections'));
    let colourAt = cats.length;
    const addSection = async (
      name: LText,
      extra: { code?: string; color?: string; staffVisible?: boolean } = {},
    ) => {
      const id = apply
        ? (
            await this.kitchen.createCategory(restaurantId, {
              name,
              code: extra.code,
              color:
                extra.color ??
                ['maroon', 'teal', 'lavender', 'sage', 'peach', 'gold'][
                  colourAt++ % 6
                ],
              staffVisible: extra.staffVisible,
            })
          ).id
        : `new:${nameKey(name.en)}`;
      sectionId.set(nameKey(name.en), id);
      return id;
    };

    for (const s of d.sections) {
      const k = nameKey(s.name.en);
      const old = catByName.get(k);
      if (!old) {
        if (sectionId.has(k)) continue; // twice on the sheet
        await addSection(s.name, s);
        sec().add(s.name.en);
        continue;
      }
      const name = mergeText(old.name as LText, s.name);
      const next = {
        name,
        code: s.code ?? old.code ?? undefined,
        color: s.color ?? old.color ?? undefined,
        staffVisible: s.staffVisible ?? old.staffVisible,
      };
      const before = {
        name: old.name,
        code: old.code ?? undefined,
        color: old.color ?? undefined,
        staffVisible: old.staffVisible,
      };
      if (stable(next) === stable(before)) sec().unchanged++;
      else {
        if (apply)
          await this.kitchen.updateCategory(restaurantId, old.id, next);
        sec().update(s.name.en);
      }
    }

    const dishSheets = d.present.some((id) =>
      [
        'dishes',
        'ingredients',
        'steps',
        'dodont',
        'sides',
        'prices',
        'rates',
      ].includes(id),
    );
    if (!dishSheets) return;
    const dc = counter('dishes', 'Dishes');
    const existing = await this.prisma.sop.findMany({
      where: { restaurantId, isArchived: false },
    });
    const byTitle = new Map(
      existing.map((s) => [nameKey(enOf(s.title as LText)), s]),
    );

    const keys = new Set<string>([
      ...d.dishes.keys(),
      ...d.ingredients.keys(),
      ...d.steps.keys(),
      ...d.dodont.keys(),
      ...d.sides.keys(),
      ...d.prices.keys(),
    ]);
    // Ingredient rates reach every dish that uses them.
    if (d.rates.size)
      for (const s of existing)
        if (
          ((s.ingredients as SopIngredient[]) ?? []).some((i) =>
            d.rates.has(nameKey(i.name.en)),
          )
        )
          keys.add(nameKey(enOf(s.title as LText)));
    const usedRates = new Set<string>();

    for (const k of keys) {
      const row = d.dishes.get(k);
      const old = byTitle.get(k);
      if (!row && !old) {
        const first =
          (d.ingredients.get(k) &&
            (['ingredients', d.ingredients.get(k)![0].row] as const)) ||
          (d.steps.get(k) && (['steps', d.steps.get(k)![0].row] as const)) ||
          (d.dodont.get(k) && (['dodont', d.dodont.get(k)!.row] as const)) ||
          (d.sides.get(k) && (['sides', d.sides.get(k)!.row] as const)) ||
          (d.prices.get(k) && (['prices', d.prices.get(k)!.row] as const));
        if (first)
          err(
            first[0],
            first[1],
            `There is no dish called "${d.dishNames.get(k) ?? k}" — add it on the Dishes sheet (same spelling)`,
          );
        continue;
      }
      let base: SopDto;
      if (old) {
        const parsed = sopSchema.safeParse(storedSop(old));
        if (!parsed.success) {
          err(
            row ? 'dishes' : 'ingredients',
            row?.row ?? 1,
            `"${enOf(old.title as LText)}" could not be read to update it — edit it in the app instead`,
          );
          continue;
        }
        base = parsed.data;
      } else base = sopSchema.parse({ title: row!.title });
      const next: SopDto = { ...base };

      if (row) {
        next.title = mergeText(base.title, row.title);
        if (row.section) {
          const sk = nameKey(row.section);
          next.categoryId =
            sectionId.get(sk) ?? (await addSection({ en: row.section }));
          if (
            !catByName.has(sk) &&
            !d.sections.some((s) => nameKey(s.name.en) === sk)
          ) {
            sec().add(row.section);
            catByName.set(sk, { id: next.categoryId } as (typeof cats)[number]);
          }
        }
        if (row.menuPrice !== undefined) next.menuPrice = row.menuPrice;
        for (const f of [
          'description',
          'servingFormat',
          'plating',
          'packingNotes',
          'allergenNotes',
        ] as const)
          if (row[f]) next[f] = mergeText(base[f], row[f]);
        if (row.prepMinutes !== undefined) next.prepMinutes = row.prepMinutes;
        if (row.yieldText !== undefined) next.yieldText = row.yieldText;
        if (row.isPrep !== undefined) next.isPrep = row.isPrep;
        if (row.batch) {
          next.batchQty = row.batch.qty;
          next.batchUnit = row.batch.unit;
        }
        if (row.batchPortions !== undefined)
          next.batchPortions = row.batchPortions;
        if (row.videoUrl !== undefined) next.videoUrl = row.videoUrl;
        if (row.photos) {
          next.photos = row.photos;
          if (!next.coverUrl || !row.photos.includes(next.coverUrl))
            next.coverUrl = row.photos[0] ?? null;
        }
      }

      const rateFor = (name: string) => {
        const r = d.rates.get(nameKey(name));
        if (r) usedRates.add(nameKey(name));
        return r;
      };
      const ings = d.ingredients.get(k);
      if (ings) {
        const take = taker(base.ingredients, (l) => l.name.en);
        next.ingredients = ings.map((i) => {
          const o = take(i.name.en);
          const parsed = parseCostQty(i.qty);
          const sameQty = o && (o.qty ?? '') === (i.qty ?? '');
          const r = rateFor(i.name.en);
          const line: SopIngredient = {
            ...(o ?? {}),
            name: mergeText(o?.name, i.name),
            qty: i.qty,
            ...withJain(o, i.for, i.jainQty),
            costQty: sameQty ? o.costQty : parsed?.qty,
            costUnit: sameQty ? o.costUnit : parsed?.unit,
            rate: i.rate ?? r?.rate ?? o?.rate ?? undefined,
            wastePct: i.wastePct ?? r?.wastePct ?? o?.wastePct ?? undefined,
          };
          return line;
        });
      } else if (d.rates.size) {
        next.ingredients = base.ingredients.map((i) => {
          const r = rateFor(i.name.en);
          return r
            ? {
                ...i,
                rate: r.rate,
                ...(r.wastePct !== undefined ? { wastePct: r.wastePct } : {}),
              }
            : i;
        });
      }

      const steps = d.steps.get(k);
      if (steps) {
        const take = taker(base.steps, (l) => l.text.en);
        next.steps = steps.map((s) => {
          const o = take(s.text.en);
          return {
            ...(o ?? {}),
            text: mergeText(o?.text, s.text),
            minutes: s.minutes,
            critical: s.critical || undefined,
            ...withJain(o, s.for),
          };
        });
      }

      const dd = d.dodont.get(k);
      if (dd) {
        const keep = (old: LText[], list: LText[]) => {
          const take = taker(old, (t) => t.en);
          return list.map((t) => mergeText(take(t.en), t));
        };
        next.doList = keep(base.doList, dd.do);
        next.dontList = keep(base.dontList, dd.dont);
      }

      const sides = d.sides.get(k);
      if (sides) {
        const lines = (old: SopLine[], list: typeof sides.packaging) => {
          const take = taker(old, (l) => l.name.en);
          return list.map((l) => {
            const o = take(l.name.en);
            return {
              ...(o ?? {}),
              name: mergeText(o?.name, l.name),
              qty: l.qty,
              details: l.details ? mergeText(o?.details, l.details) : undefined,
              cost: l.cost ?? o?.cost ?? undefined,
            };
          });
        };
        next.accompaniments = lines(base.accompaniments, sides.accompaniments);
        next.packaging = lines(base.packaging, sides.packaging);
      }

      const prices = d.prices.get(k);
      if (prices)
        next.channelPrices = prices.list.map((p) => ({
          channel: p.channel,
          variant: p.variant,
          price: p.price,
        }));

      // Jain version: as the Dishes sheet says, or on when lines are marked Jain / Regular only.
      const jainLines =
        next.ingredients.some(
          (i) => i.only?.includes('JAIN') || i.variants?.JAIN,
        ) ||
        next.steps.some((s) => s.only?.includes('JAIN') || s.variants?.JAIN);
      const wantJain =
        row?.jain ?? (jainLines || base.variants.includes('JAIN'));
      next.variants = wantJain
        ? [...new Set([...base.variants, 'JAIN'])]
        : base.variants.filter((v) => v !== 'JAIN');

      const checked = sopSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err(
          row ? 'dishes' : 'ingredients',
          row?.row ?? ings?.[0]?.row ?? 1,
          `"${next.title.en}": ${i.path.join('.')}: ${i.message}`,
        );
        continue;
      }
      const dto = checked.data;
      if (!old) {
        if (apply)
          await this.sops.createSop(restaurantId, user, {
            ...dto,
            changeNote: 'Imported from Excel',
          });
        dc.add(dto.title.en);
        byTitle.set(k, {
          title: dto.title,
        } as unknown as (typeof existing)[number]);
        continue;
      }
      const recipeChanged = recipeOf(dto) !== recipeOf(base);
      const costChanged = stable(dto) !== stable(base);
      if (recipeChanged) {
        if (apply)
          await this.sops.updateSop(restaurantId, user, old.id, {
            ...dto,
            changeNote: 'Updated from Excel',
          });
        dc.update(dto.title.en);
      } else if (costChanged) {
        // Only rates / prices changed: no new recipe version, nobody re-reads it.
        if (apply)
          await this.prisma.sop.update({
            where: { id: old.id },
            data: {
              ingredients: json(dto.ingredients),
              accompaniments: json(dto.accompaniments),
              packaging: json(dto.packaging),
              menuPrice: dto.menuPrice ?? null,
              channelPrices: json(cleanChannelPrices(dto.channelPrices ?? [])),
            },
          });
        if (apply)
          await pushDishPrice(
            this.prisma,
            old.id,
            old.menuPrice,
            dto.menuPrice ?? null,
          );
        dc.update(`${dto.title.en} (cost)`);
      } else dc.unchanged++;
    }
    for (const [k, r] of d.rates)
      if (!usedRates.has(k))
        err(
          'rates',
          r.row,
          'No dish uses this ingredient (check the spelling)',
        );
    await this.linkPreps(restaurantId, d, existing, apply, err);
  }

  /**
   * Prep recipes (misos): links each ingredient line to the prep it is made
   * from — the "Made from prep" column, or a line named exactly like a prep.
   * Runs after the dishes are saved, so preps added by this file count too.
   */
  private async linkPreps(
    restaurantId: string,
    d: KitchenSheetData,
    existing: { title: unknown; isPrep: boolean }[],
    apply: boolean,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    if (!d.ingredients.size) return;
    const preps = new Set(
      existing
        .filter((s) => s.isPrep)
        .map((s) => nameKey(enOf(s.title as LText))),
    );
    for (const r of d.dishes.values()) {
      const k = nameKey(r.title.en);
      if (r.isPrep) preps.add(k);
      else if (r.isPrep === false) preps.delete(k);
    }
    for (const lines of d.ingredients.values())
      for (const l of lines)
        if (l.prep && !preps.has(nameKey(l.prep)))
          err(
            'ingredients',
            l.row,
            `No prep recipe called "${l.prep}" — add it on the Dishes sheet with Prep recipe = Yes`,
          );
    if (!apply || !preps.size) return;
    const fresh = await this.prisma.sop.findMany({
      where: { restaurantId, isArchived: false },
      select: { id: true, title: true, isPrep: true, ingredients: true },
    });
    const prepId = new Map(
      fresh
        .filter((s) => s.isPrep)
        .map((s) => [nameKey(enOf(s.title as LText)), s.id]),
    );
    for (const s of fresh) {
      const k = nameKey(enOf(s.title as LText));
      const rows = d.ingredients.get(k);
      if (!rows) continue;
      let dirty = false;
      const ingredients = ((s.ingredients as SopIngredient[]) ?? []).map(
        (line, j) => {
          const want = rows[j]?.prep ?? line?.name?.en ?? '';
          const id = prepId.get(nameKey(want));
          if (!id || id === s.id || id === line.prepId) return line;
          dirty = true;
          return { ...line, prepId: id };
        },
      );
      if (dirty)
        await this.prisma.sop.update({
          where: { id: s.id },
          data: { ingredients: json(ingredients) },
        });
    }
  }

  // ---------------------------------------------------------------- Pages

  private async savePages(
    restaurantId: string,
    user: SessionUser,
    d: KitchenSheetData,
    apply: boolean,
    c: Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
    pageSection?: string,
  ) {
    const guides = await this.kitchen.listGuides(restaurantId, pageSection);
    const byKey = new Map(
      guides.map((g) => [`${g.section}:${nameKey(enOf(g.title as LText))}`, g]),
    );
    for (const [k, p] of d.pages) {
      const old = byKey.get(k);
      const hasLines =
        p.points.length > 0 || p.doList.length > 0 || p.dontList.length > 0;
      const namedGroups = p.groups.filter(
        (g) => g.name.en !== 'General',
      ).length;
      const kind =
        p.kind ??
        old?.kind ??
        (namedGroups
          ? 'CHECKLIST'
          : p.rows.some((r) => r.notes)
            ? 'TABLE'
            : p.section === 'CLEANING'
              ? 'STEPS'
              : 'POINTS');
      const base: KitchenGuideDto = old
        ? kitchenGuideSchema.parse({
            section: old.section,
            kind: old.kind,
            title: old.title,
            color: old.color ?? undefined,
            frequency: old.frequency ?? undefined,
            target: old.target ?? undefined,
            featured: old.featured,
            points: old.points,
            rows: old.rows,
            groups: old.groups,
            doList: old.doList,
            dontList: old.dontList,
            logKind: old.logKind ?? undefined,
            photos: old.photos,
          })
        : kitchenGuideSchema.parse({
            section: p.section,
            kind,
            title: p.title,
          });
      const keepText = (oldList: LText[], list: LText[]) => {
        const take = taker(oldList, (t) => t.en);
        return list.map((t) => mergeText(take(t.en), t));
      };
      const next: KitchenGuideDto = {
        ...base,
        kind: kind as KitchenGuideDto['kind'],
        title: mergeText(base.title, p.title),
        frequency: p.frequency
          ? mergeText(base.frequency, p.frequency)
          : base.frequency,
        target: p.target ? mergeText(base.target, p.target) : base.target,
      };
      if (hasLines) {
        next.doList = keepText(base.doList, p.doList);
        next.dontList = keepText(base.dontList, p.dontList);
        if (kind === 'TABLE') {
          const take = taker(base.rows, (r) => r.item.en);
          next.rows = p.rows.map((r) => {
            const o = take(r.item.en);
            return {
              item: mergeText(o?.item, r.item),
              ...(r.notes ? { notes: mergeText(o?.notes, r.notes) } : {}),
            };
          });
        } else if (kind === 'CHECKLIST') {
          next.groups = p.groups.map((g) => {
            const og = base.groups.find(
              (x) => nameKey(x.name.en) === nameKey(g.name.en),
            );
            return {
              name: mergeText(og?.name, g.name),
              items: keepText(og?.items ?? [], g.items),
            };
          });
        } else next.points = keepText(base.points, p.points);
      }
      const checked = kitchenGuideSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err(
          'pages',
          p.row,
          `"${p.title.en}": ${i.path.join('.')}: ${i.message}`,
        );
        continue;
      }
      if (!old) {
        if (apply)
          await this.kitchen.createGuide(restaurantId, user, checked.data);
        c.add(checked.data.title.en);
      } else if (stable(checked.data) !== stable(base)) {
        if (apply)
          await this.kitchen.updateGuide(
            restaurantId,
            user,
            old.id,
            checked.data,
          );
        c.update(checked.data.title.en);
      } else c.unchanged++;
    }
  }

  // ------------------------------------------------------------- Playbooks

  private async savePlaybooks(
    restaurantId: string,
    d: KitchenSheetData,
    apply: boolean,
    c: Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const existing = await this.sops.listPlaybooks(restaurantId);
    const byChannel = new Map(existing.map((p) => [p.channel, p]));
    for (const channel of new Set([
      ...d.playbooks.keys(),
      ...d.vehicles.keys(),
    ])) {
      const p = d.playbooks.get(channel);
      const v = d.vehicles.get(channel);
      const old = byChannel.get(channel);
      if (!old && !p) {
        err(
          'vehicles',
          v!.row,
          `${CHANNEL_LABELS[channel]} has no playbook yet — add its headings on the Delivery sheet`,
        );
        continue;
      }
      const base = old
        ? playbookSchema.safeParse({
            channel: old.channel,
            title: old.title,
            sections: old.sections,
            vehicles: old.vehicles,
          })
        : null;
      if (base && !base.success) {
        err(
          p ? 'delivery' : 'vehicles',
          (p ?? v)!.row,
          `The ${CHANNEL_LABELS[channel]} playbook could not be read to update it`,
        );
        continue;
      }
      const b = base?.data;
      const next = {
        channel,
        title: p?.title
          ? mergeText(b?.title, p.title)
          : (b?.title ?? { en: CHANNEL_LABELS[channel] }),
        sections: p
          ? p.sections.map((s) => {
              const os = b?.sections.find(
                (x) => nameKey(x.heading.en) === nameKey(s.heading.en),
              );
              const take = taker(os?.items ?? [], (t) => t.en);
              return {
                heading: mergeText(os?.heading, s.heading),
                items: s.items.map((t) => mergeText(take(t.en), t)),
                ...(os?.photos?.length ? { photos: os.photos } : {}),
              };
            })
          : b!.sections,
        vehicles: v
          ? v.list.map((x) => {
              const ov = b?.vehicles.find(
                (o) => nameKey(o.name.en) === nameKey(x.name.en),
              );
              return {
                name: mergeText(ov?.name, x.name),
                tier: x.tier,
                ...(x.capacity
                  ? { capacity: mergeText(ov?.capacity, x.capacity) }
                  : {}),
              };
            })
          : (b?.vehicles ?? []),
      };
      const checked = playbookSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err(
          'delivery',
          p?.row ?? 1,
          `${CHANNEL_LABELS[channel]}: ${i.path.join('.')}: ${i.message}`,
        );
        continue;
      }
      if (!old) {
        if (apply) await this.sops.createPlaybook(restaurantId, checked.data);
        c.add(CHANNEL_LABELS[channel]);
      } else if (stable(checked.data) !== stable(b)) {
        if (apply)
          await this.sops.updatePlaybook(restaurantId, old.id, checked.data);
        c.update(CHANNEL_LABELS[channel]);
      } else c.unchanged++;
    }
  }

  // ------------------------------------------------------------ Checklists

  private async saveChecklists(
    branchId: string,
    d: KitchenSheetData,
    apply: boolean,
    c: Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const existing = await this.sops.listTemplates(branchId);
    const byName = new Map(
      existing.map((t) => [nameKey(enOf(t.name as LText)), t]),
    );
    for (const [k, cl] of d.checklists) {
      const old = byName.get(k);
      const oldItems = ((old?.items as ChecklistItem[]) ?? []).slice();
      const take = taker(oldItems, (i) => i.label.en);
      const ids = new Set(oldItems.map((i) => i.id));
      let n = oldItems.length;
      const freshId = () => {
        let id: string;
        do id = `i${(++n).toString(36)}`;
        while (ids.has(id));
        ids.add(id);
        return id;
      };
      // Reusing an item's id keeps its tick history.
      const items = cl.items.map((it) => {
        const o = take(it.label.en);
        return {
          ...it,
          id: o?.id ?? freshId(),
          label: mergeText(o?.label, it.label),
          ...(it.group ? { group: mergeText(o?.group, it.group) } : {}),
        };
      });
      const next = {
        name: old ? mergeText(old.name as LText, cl.name) : cl.name,
        frequency:
          cl.frequency ??
          (old?.frequency as 'DAILY' | 'WEEKLY' | undefined) ??
          'DAILY',
        dueTime: cl.dueTime ?? old?.dueTime ?? null,
        items,
        isActive: old?.isActive ?? true,
      };
      const checked = checklistTemplateSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err(
          'checklists',
          cl.row,
          `"${cl.name.en}": ${i.path.join('.')}: ${i.message}`,
        );
        continue;
      }
      if (!old) {
        if (apply) await this.sops.createTemplate(branchId, checked.data);
        c.add(checked.data.name.en);
        continue;
      }
      const before = checklistTemplateSchema.safeParse({
        name: old.name,
        frequency: old.frequency,
        dueTime: old.dueTime,
        items: old.items,
        isActive: old.isActive,
      });
      if (before.success && stable(before.data) === stable(checked.data))
        c.unchanged++;
      else {
        if (apply)
          await this.sops.updateTemplate(branchId, old.id, checked.data);
        c.update(checked.data.name.en);
      }
    }
  }

  // ------------------------------------------------------- AMC & licences

  private async saveAmc(
    branchId: string,
    d: KitchenSheetData,
    apply: boolean,
    c: Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const existing = await this.prisma.complianceItem.findMany({
      where: { branchId, isActive: true },
    });
    const byName = new Map(existing.map((x) => [nameKey(x.name), x]));
    const day = (dt: Date | null) =>
      dt ? dt.toISOString().slice(0, 10) : null;
    for (const a of d.amc) {
      const old = byName.get(nameKey(a.name));
      if (!old && !a.kind) {
        err('amc', a.row, 'Type is empty');
        continue;
      }
      const base: Partial<ComplianceDto> = old
        ? {
            kind: old.kind as ComplianceDto['kind'],
            name: old.name,
            number: old.number ?? undefined,
            provider: old.provider ?? undefined,
            providerPhone: old.providerPhone ?? undefined,
            issuedOn: day(old.issuedOn),
            expiresOn: day(old.expiresOn),
            remindDays: old.remindDays,
            cost: old.cost == null ? null : Number(old.cost),
            notes: old.notes ?? undefined,
            group: old.group ?? undefined,
            cycle: (old.cycle ?? 'NONE') as ComplianceDto['cycle'],
          }
        : {};
      const set = <K extends keyof ComplianceDto>(
        key: K,
        v: ComplianceDto[K] | undefined,
      ) => (v === undefined ? {} : { [key]: v });
      const next = {
        ...base,
        name: old ? old.name : a.name,
        ...set('kind', a.kind as ComplianceDto['kind']),
        ...set('group', a.group),
        ...set('number', a.number),
        ...set('provider', a.provider),
        ...set('providerPhone', a.providerPhone),
        ...set('issuedOn', a.issuedOn),
        ...set('expiresOn', a.expiresOn),
        ...set('cycle', a.cycle as ComplianceDto['cycle']),
        ...set('remindDays', a.remindDays),
        ...set('cost', a.cost),
        ...set('notes', a.notes),
      };
      const checked = complianceSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err('amc', a.row, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      if (!old) {
        if (apply) await this.sops.createCompliance(branchId, checked.data);
        c.add(checked.data.name);
      } else {
        const before = complianceSchema.safeParse(base);
        if (before.success && stable(before.data) === stable(checked.data))
          c.unchanged++;
        else {
          if (apply)
            await this.sops.updateCompliance(branchId, old.id, checked.data);
          c.update(checked.data.name);
        }
      }
    }
  }

  // --------------------------------------------------------------- Vendors

  private async saveVendors(
    restaurantId: string,
    d: KitchenSheetData,
    apply: boolean,
    c: Counter,
    err: (sheet: SheetId, row: number, message: string) => void,
  ) {
    const existing = await this.kitchen.listVendors(restaurantId);
    const byName = new Map(existing.map((x) => [nameKey(x.name), x]));
    for (const v of d.vendors) {
      const old = byName.get(nameKey(v.name));
      if (!old && !v.category) {
        err('vendors', v.row, 'Category is empty');
        continue;
      }
      const base: Partial<VendorDto> = old
        ? {
            category: old.category as VendorDto['category'],
            name: old.name,
            contactPerson: old.contactPerson ?? undefined,
            phone: old.phone ?? undefined,
            altPhone: old.altPhone ?? undefined,
            website: old.website ?? undefined,
            notes: old.notes ?? undefined,
            photoUrl: old.photoUrl ?? null,
          }
        : {};
      const next = Object.fromEntries(
        Object.entries({
          ...base,
          name: old ? old.name : v.name,
          category: v.category ?? base.category,
          contactPerson: v.contactPerson ?? base.contactPerson,
          phone: v.phone ?? base.phone,
          altPhone: v.altPhone ?? base.altPhone,
          website: v.website ?? base.website,
          notes: v.notes ?? base.notes,
        }).filter(([, x]) => x !== undefined),
      );
      const checked = vendorSchema.safeParse(next);
      if (!checked.success) {
        const i = checked.error.issues[0];
        err('vendors', v.row, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      if (!old) {
        if (apply) await this.kitchen.createVendor(restaurantId, checked.data);
        c.add(checked.data.name);
      } else {
        const before = vendorSchema.safeParse(base);
        if (before.success && stable(before.data) === stable(checked.data))
          c.unchanged++;
        else {
          if (apply)
            await this.kitchen.updateVendor(restaurantId, old.id, checked.data);
          c.update(checked.data.name);
        }
      }
    }
  }
}

/** Which rows belong together on the list sheets (one dish, page, playbook…). */
const GROUP_KEY: Partial<
  Record<SheetId, (r: Record<string, string>) => string>
> = {
  ingredients: (r) => nameKey(r.dish ?? ''),
  steps: (r) => nameKey(r.dish ?? ''),
  dodont: (r) => nameKey(r.dish ?? ''),
  sides: (r) => nameKey(r.dish ?? ''),
  prices: (r) => nameKey(r.dish ?? ''),
  pages: (r) => `${nameKey(r.section ?? '')}:${nameKey(r.page ?? '')}`,
  delivery: (r) => nameKey(r.channel ?? ''),
  vehicles: (r) => nameKey(r.channel ?? ''),
  checklists: (r) => nameKey(r.name ?? ''),
};

/** A stored dish in the shape of the dish form (what sopSchema reads). */
export function storedSop(s: {
  title: unknown;
  category: string | null;
  categoryId: string | null;
  menuPrice: unknown;
  channelPrices?: unknown;
  description: unknown;
  servingFormat: unknown;
  photos: unknown;
  videoUrl: string | null;
  cuttingPhotos: unknown;
  cuttingVideoUrl: string | null;
  doList: unknown;
  dontList: unknown;
  packingNotes: unknown;
  allergenNotes: unknown;
  variantMedia: unknown;
  costExtras: unknown;
  yieldText: string | null;
  isPrep?: boolean;
  batchQty?: number | null;
  batchUnit?: string | null;
  batchPortions?: number | null;
  prepMinutes: number | null;
  variants: string[];
  ingredients: unknown;
  steps: unknown;
  packaging: unknown;
  accompaniments: unknown;
  plating: unknown;
  quiz: unknown;
  audioUrl: string | null;
  coverUrl: string | null;
}) {
  const opt = <T>(v: T | null) => (v === null ? undefined : v);
  return {
    title: s.title,
    category: opt(s.category),
    categoryId: s.categoryId,
    menuPrice: s.menuPrice == null ? null : Number(s.menuPrice),
    channelPrices: Array.isArray(s.channelPrices) ? s.channelPrices : [],
    description: opt(s.description),
    servingFormat: opt(s.servingFormat),
    photos: s.photos ?? [],
    videoUrl: s.videoUrl,
    cuttingPhotos: s.cuttingPhotos ?? [],
    cuttingVideoUrl: s.cuttingVideoUrl,
    doList: s.doList ?? [],
    dontList: s.dontList ?? [],
    packingNotes: opt(s.packingNotes),
    allergenNotes: opt(s.allergenNotes),
    variantMedia: s.variantMedia ?? {},
    costExtras: s.costExtras ?? [],
    yieldText: opt(s.yieldText),
    isPrep: s.isPrep ?? false,
    batchQty: s.batchQty ?? null,
    batchUnit: s.batchUnit ?? null,
    batchPortions: s.batchPortions ?? null,
    prepMinutes: opt(s.prepMinutes),
    variants: s.variants,
    ingredients: s.ingredients ?? [],
    steps: s.steps ?? [],
    packaging: s.packaging ?? [],
    accompaniments: s.accompaniments ?? [],
    plating: opt(s.plating),
    quiz: s.quiz ?? [],
    audioUrl: s.audioUrl,
    coverUrl: s.coverUrl,
  };
}

// ---------------------------------------------------------------------------
// Example rows for the blank templates
// ---------------------------------------------------------------------------

export function exampleRows(pageSection?: string): SheetRows {
  const pages: Record<string, CellValue>[] = [
    {
      section: 'Cleaning',
      page: 'Leafy greens',
      pageHi: 'पत्तेदार सब्ज़ियां',
      kind: 'Steps',
      frequency: 'Every delivery',
      text: 'Remove roots and yellow leaves',
      textHi: 'जड़ें और पीली पत्तियां हटाएं',
    },
    {
      section: 'Cleaning',
      page: 'Leafy greens',
      text: 'Soak 10 minutes in **cold water with salt**',
      textHi: 'नमक वाले ठंडे पानी में 10 मिनट भिगोएं',
    },
    {
      section: 'Cleaning',
      page: 'Leafy greens',
      text: 'Rinse twice under running water and drain on a clean cloth',
    },
    {
      section: 'Storage',
      page: 'Refrigerator',
      pageHi: 'फ्रिज',
      kind: 'Table',
      target: '1–4°C',
      text: 'Paneer',
      textHi: 'पनीर',
      note: '3 days, in water, airtight box',
    },
    {
      section: 'Storage',
      page: 'Refrigerator',
      text: 'Cut onions',
      note: '1 day, covered',
    },
    {
      section: 'Hygiene',
      page: 'Hand washing',
      pageHi: 'हाथ धोना',
      kind: 'Points',
      frequency: 'Check every shift',
      text: 'Wash hands for 20 seconds with soap before starting work',
    },
    {
      section: 'Hygiene',
      page: 'Hand washing',
      group: "Don't",
      text: 'Never wipe hands on the apron',
    },
    {
      section: 'Party',
      page: 'Event packing list',
      pageHi: 'इवेंट पैकिंग लिस्ट',
      kind: 'Checklist',
      group: 'Serving',
      text: 'Chafing dishes',
    },
    {
      section: 'Party',
      page: 'Event packing list',
      group: 'Serving',
      text: 'Serving spoons',
    },
    {
      section: 'Party',
      page: 'Event packing list',
      group: 'Cleaning',
      text: 'Garbage bags',
    },
  ];
  return {
    sections: [
      {
        name: 'Starters',
        nameHi: 'स्टार्टर्स',
        code: 'STR',
        color: 'maroon',
        staff: 'Yes',
      },
      {
        name: 'Main Course',
        nameHi: 'मेन कोर्स',
        code: 'MC',
        color: 'teal',
        staff: 'Yes',
      },
    ],
    dishes: [
      {
        name: 'Paneer Tikka',
        nameHi: 'पनीर टिक्का',
        section: 'Starters',
        price: 249,
        jain: 'Yes',
        description:
          'Cottage cheese marinated in spiced yoghurt, grilled in the tandoor',
        serving: 'Half plate, 6 pieces',
        prep: 20,
        yield: '1 plate',
        plating: 'Onion rings and lemon wedge on the side',
        packing: 'Pack chutney separately',
        allergens: 'Dairy',
      },
      {
        name: 'Dal Tadka',
        nameHi: 'दाल तड़का',
        section: 'Main Course',
        price: 199,
        jain: 'No',
        serving: '300 ml bowl',
        prep: 15,
      },
    ],
    ingredients: [
      {
        dish: 'Paneer Tikka',
        name: 'Paneer',
        nameHi: 'पनीर',
        qty: '200 g',
        for: 'All',
        rate: 360,
      },
      {
        dish: 'Paneer Tikka',
        name: 'Hung curd',
        nameHi: 'हंग कर्ड',
        qty: '60 g',
        for: 'All',
        rate: 180,
      },
      {
        dish: 'Paneer Tikka',
        name: 'Ginger garlic paste',
        qty: '10 g',
        for: 'Regular only',
        rate: 220,
      },
      {
        dish: 'Paneer Tikka',
        name: 'Hing',
        nameHi: 'हींग',
        qty: 'a pinch',
        for: 'Jain only',
      },
      {
        dish: 'Paneer Tikka',
        name: 'Onion',
        nameHi: 'प्याज़',
        qty: '1 pc',
        for: 'Regular only',
        rate: 8,
      },
      {
        dish: 'Dal Tadka',
        name: 'Toor dal',
        nameHi: 'तूर दाल',
        qty: '80 g',
        rate: 160,
        waste: 0,
      },
    ],
    steps: [
      {
        dish: 'Paneer Tikka',
        text: 'Cut paneer into 6 equal cubes',
        textHi: 'पनीर के 6 बराबर टुकड़े काटें',
        minutes: 3,
        critical: 'No',
        for: 'All',
      },
      {
        dish: 'Paneer Tikka',
        text: 'Mix curd, spices and ginger garlic paste; coat the paneer',
        for: 'Regular only',
      },
      {
        dish: 'Paneer Tikka',
        text: 'Mix curd, spices and hing; coat the paneer',
        for: 'Jain only',
      },
      {
        dish: 'Paneer Tikka',
        text: 'Grill **8 minutes** until charred at the edges',
        minutes: 8,
        critical: 'Yes',
        for: 'All',
      },
    ],
    dodont: [
      {
        dish: 'Paneer Tikka',
        type: 'Do',
        text: 'Rest the marinated paneer for at least 15 minutes',
      },
      {
        dish: 'Paneer Tikka',
        type: "Don't",
        text: 'Do not overcook — paneer turns rubbery',
      },
    ],
    sides: [
      {
        dish: 'Paneer Tikka',
        type: 'Accompaniment',
        name: 'Mint chutney',
        nameHi: 'पुदीना चटनी',
        qty: '30 ml',
        cost: 4,
      },
      {
        dish: 'Paneer Tikka',
        type: 'Packaging',
        name: '500 ml rectangle box',
        qty: '1',
        cost: 9,
      },
    ],
    prices: [
      {
        dish: 'Paneer Tikka',
        channel: 'Zomato',
        version: 'Regular',
        price: 349,
      },
      { dish: 'Paneer Tikka', channel: 'Menu', version: 'Jain', price: 309 },
    ],
    rates: [
      { name: 'Paneer', rate: 360, per: 'kg' },
      { name: 'Onion', rate: 40, per: 'kg', waste: 10 },
    ],
    pages: pageSection
      ? pages.filter((p) => p.section === PAGE_SECTIONS[pageSection])
      : pages,
    delivery: [
      {
        channel: 'Zomato',
        title: 'Zomato orders',
        heading: 'Before packing',
        text: 'Check the order slip against the KOT',
      },
      {
        channel: 'Zomato',
        heading: 'Before packing',
        text: 'Seal every container with tape',
      },
      {
        channel: 'Zomato',
        heading: 'Handover',
        text: 'Hand over only after the rider shows the order number',
      },
    ],
    vehicles: [
      {
        channel: 'Zomato',
        name: 'Scooter with top box',
        fit: 'Best',
        capacity: 'Up to 8 boxes',
      },
      { channel: 'Zomato', name: 'Bicycle', fit: 'No' },
    ],
    checklists: [
      {
        name: 'Opening',
        nameHi: 'ओपनिंग',
        frequency: 'Daily',
        due: '11:00',
        group: 'Gas & water',
        item: 'Gas pipeline checked for leaks',
        type: 'Tick',
      },
      {
        name: 'Opening',
        group: 'Fridge',
        item: 'Main fridge temperature',
        type: 'Temperature',
        min: 1,
        max: 4,
        unit: '°C',
      },
      {
        name: 'Closing',
        frequency: 'Daily',
        due: '23:30',
        item: 'All burners off and gas valve closed',
        type: 'Tick',
      },
    ],
    amc: [
      {
        kind: 'Licence',
        name: 'FSSAI licence',
        group: 'Licences',
        number: '12345678901234',
        issued: new Date(Date.UTC(2026, 3, 1)),
        expires: new Date(Date.UTC(2027, 2, 31)),
        cycle: 'Yearly',
        remind: 30,
        cost: 2000,
      },
      {
        kind: 'AMC',
        name: 'Chimney cleaning',
        group: 'Equipment',
        provider: 'CleanAir Services',
        phone: '9800000000',
        expires: new Date(Date.UTC(2027, 0, 15)),
        cycle: 'Monthly',
        remind: 5,
        cost: 1500,
      },
    ],
    vendors: [
      {
        category: 'Vegetables & Fruits',
        name: 'Fresh Farm Veggies',
        contact: 'Ramesh',
        phone: '9800000001',
        notes: 'Delivers by 9 am, pay weekly',
      },
      { category: 'Gas', name: 'City Gas Agency', phone: '9800000002' },
    ],
  };
}
