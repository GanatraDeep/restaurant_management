// Imports kitchen content made elsewhere into RasoiOS:
//  - a RasoiOS bundle (JSON): categories, dishes, guides, playbooks,
//    checklists, AMC/licences and vendors, with photos inside it;
//  - a single-file "Kitchen SOP" HTML app: its dish data (MENU_SEED) and
//    menu sections. Only data is read — the file is never run.
//
// Dishes in that format keep a Regular and a separate Jain version of the
// ingredients and steps. Here a dish has one list where each line says which
// variants it belongs to, so the two versions are lined up: lines in both
// stay shared, the rest become Regular-only (left out for Jain) or Jain-only.

import {
  parseCostQty,
  sopSchema,
  type LText,
  type SopDto,
} from '@nodedr-restaurant/types';
import type { z } from 'zod';

type Raw = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const lt = (en: unknown, hi?: unknown): LText | undefined => {
  const e = str(en);
  if (!e) return undefined;
  const h = str(hi);
  return h
    ? { en: e.slice(0, 2000), hi: h.slice(0, 2000) }
    : { en: e.slice(0, 2000) };
};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Longest common subsequence alignment of two lists by a key. */
export function align<T>(a: T[], b: T[], key: (x: T) => string) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] =
        key(a[i]) === key(b[j])
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { a?: T; b?: T }[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(a[i]) === key(b[j])) out.push({ a: a[i++], b: b[j++] });
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ a: a[i++] });
    else out.push({ b: b[j++] });
  }
  while (i < n) out.push({ a: a[i++] });
  while (j < m) out.push({ b: b[j++] });
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export interface ImportContext {
  /** Category key in the source → RasoiOS category id. */
  categoryId: (key: string) => string | null;
  /** A photo value (data: URL, "img:<key>" or http URL) → stored URL, or null. */
  photo: (value: string) => string | null;
}

function photosOf(v: unknown, ctx: ImportContext): string[] {
  return list(v)
    .map((p) =>
      typeof p === 'string'
        ? p
        : str((p as Raw)?.dataUrl) || str((p as Raw)?.url),
    )
    .filter(Boolean)
    .map((p) => ctx.photo(p))
    .filter((u): u is string => !!u)
    .slice(0, 20);
}

/** One dish of the Kitchen SOP HTML format → a RasoiOS SOP. */
export function mapLegacyDish(d: Raw, ctx: ImportContext): SopDto {
  const hasJain =
    list(d.dietTags).includes('jain') ||
    list(d.jainSteps).length > 0 ||
    list(d.jainIngredients).length > 0;

  type Ing = { id: string; name: string; name_hi: string; qty: string };
  const ingOf = (x: unknown): Ing => {
    const r = x as Raw;
    return {
      id: str(r.id),
      name: str(r.name),
      name_hi: str(r.name_hi),
      qty: str(r.qty),
    };
  };
  const reg = list(d.ingredients)
    .map(ingOf)
    .filter((i) => i.name);
  const jain = list(d.jainIngredients)
    .map(ingOf)
    .filter((i) => i.name);
  const ingKey = (i: Ing) => i.id || norm(i.name);
  const ingredients: z.input<typeof sopSchema>['ingredients'] = [];
  const toIng = (i: Ing) => {
    const parsed = parseCostQty(i.qty);
    return {
      name: lt(i.name, i.name_hi)!,
      ...(i.qty ? { qty: i.qty.slice(0, 40) } : {}),
      ...(parsed ? { costQty: parsed.qty, costUnit: parsed.unit } : {}),
    };
  };
  if (hasJain && jain.length) {
    for (const p of align(reg, jain, ingKey)) {
      if (p.a && p.b) {
        ingredients.push({
          ...toIng(p.a),
          ...(p.a.qty !== p.b.qty && p.b.qty
            ? { variants: { JAIN: { qty: p.b.qty.slice(0, 30) } } }
            : {}),
        });
      } else if (p.a)
        ingredients.push({ ...toIng(p.a), variants: { JAIN: { omit: true } } });
      else if (p.b) ingredients.push({ ...toIng(p.b), only: ['JAIN'] });
    }
  } else {
    for (const i of reg) ingredients.push(toIng(i));
  }

  type Step = { en: string; hi: string };
  const stepsOf = (en: unknown, hi: unknown): Step[] => {
    const h = list(hi);
    return list(en)
      .map((s, i) => ({ en: str(s), hi: str(h[i]) }))
      .filter((s) => s.en);
  };
  const regSteps = stepsOf(d.steps, d.steps_hi);
  const jainSteps = stepsOf(d.jainSteps, d.jainSteps_hi);
  const steps: z.input<typeof sopSchema>['steps'] = [];
  if (hasJain && jainSteps.length) {
    for (const p of align(regSteps, jainSteps, (s) => norm(s.en))) {
      if (p.a && p.b) steps.push({ text: lt(p.a.en, p.a.hi)! });
      else if (p.a)
        steps.push({
          text: lt(p.a.en, p.a.hi)!,
          variants: { JAIN: { omit: true } },
        });
      else if (p.b) steps.push({ text: lt(p.b.en, p.b.hi)!, only: ['JAIN'] });
    }
  } else {
    for (const s of regSteps) steps.push({ text: lt(s.en, s.hi)! });
  }

  const lines = (v: unknown) =>
    list(v)
      .map((x) => x as Raw)
      .filter((x) => str(x.name))
      .slice(0, 30)
      .map((x) => ({
        name: lt(x.name, x.name_hi)!,
        ...(lt(x.details, x.details_hi)
          ? { details: lt(x.details, x.details_hi) }
          : {}),
        photos: photosOf(x.images, ctx).slice(0, 10),
      }));

  const notes = (en: unknown, hi: unknown) => lt(en, hi);
  const price = typeof d.price === 'number' && d.price >= 0 ? d.price : null;
  const jainMedia: Record<string, unknown> = {};
  const jainPhotos = photosOf(d.jainImages, ctx);
  if (jainPhotos.length) jainMedia.photos = jainPhotos;
  const jainCut = photosOf(d.jainCuttingImages, ctx);
  if (jainCut.length) jainMedia.cuttingPhotos = jainCut;
  for (const [from, to] of [
    ['jainPlating', 'plating'],
    ['jainPacking', 'packingNotes'],
    ['jainAllergen', 'allergenNotes'],
  ] as const) {
    const n = notes(d[from], d[`${from}_hi`]);
    if (n) jainMedia[to] = n;
  }
  if (str(d.jainVideoUrl)) jainMedia.videoUrl = str(d.jainVideoUrl);

  return sopSchema.parse({
    title: lt(d.name, d.name_hi) ?? { en: 'Untitled dish' },
    categoryId: ctx.categoryId(str(d.categoryId)),
    menuPrice: price,
    description: notes(d.menuDescription, d.menuDescription_hi),
    servingFormat: notes(d.servingFormat, d.servingFormat_hi),
    variants: hasJain ? ['JAIN'] : [],
    ingredients,
    steps,
    photos: [...photosOf(d._seedImages, ctx), ...photosOf(d.images, ctx)].slice(
      0,
      20,
    ),
    videoUrl: str(d.videoUrl) || null,
    cuttingPhotos: photosOf(d.cuttingImages, ctx),
    cuttingVideoUrl: str(d.cuttingVideoUrl) || null,
    doList: list(d.doList)
      .map((t, i) => lt(t, list(d.doList_hi)[i]))
      .filter(Boolean),
    dontList: list(d.dontList)
      .map((t, i) => lt(t, list(d.dontList_hi)[i]))
      .filter(Boolean),
    plating: notes(d.plating, d.plating_hi),
    packingNotes: notes(d.packing, d.packing_hi),
    allergenNotes: notes(d.allergen, d.allergen_hi),
    accompaniments: lines(d.accompaniments),
    packaging: lines(d.packaging),
    variantMedia: Object.keys(jainMedia).length ? { JAIN: jainMedia } : {},
    changeNote: 'Imported',
  });
}

/**
 * Reads the dish data and menu sections out of a Kitchen SOP HTML file. The
 * dishes are one JSON line (`const MENU_SEED = [...]`); the sections are a
 * plain object list that is read field by field. Nothing in the file runs.
 */
export function extractFromHtml(html: string): {
  categories: Raw[];
  dishes: Raw[];
} {
  const line = html
    .split('\n')
    .find((l) => l.trimStart().startsWith('const MENU_SEED'));
  if (!line) throw new Error('This file has no dish data (MENU_SEED) in it');
  const start = line.indexOf('[');
  const end = line.lastIndexOf(']');
  if (start < 0 || end < start)
    throw new Error('The dish data in this file could not be read');
  const dishes = JSON.parse(line.slice(start, end + 1)) as Raw[];
  if (!Array.isArray(dishes))
    throw new Error('The dish data in this file could not be read');

  const categories: Raw[] = [];
  const block =
    /const DEFAULT_CATEGORIES\s*=\s*\[([\s\S]*?)\];/.exec(html)?.[1] ?? '';
  for (const m of block.matchAll(/\{([^{}]*)\}/g)) {
    const field = (k: string) =>
      new RegExp(`${k}\\s*:\\s*'((?:[^'\\\\]|\\\\.)*)'`)
        .exec(m[1])?.[1]
        ?.replace(/\\(.)/g, '$1');
    const id = field('id');
    if (id)
      categories.push({
        id,
        name: field('name') ?? id,
        name_hi: field('name_hi'),
        code: field('code'),
      });
  }
  return { categories, dishes };
}
