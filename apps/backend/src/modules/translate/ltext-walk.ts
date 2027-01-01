// Finds every bilingual text ({ en, hi?, gu?, mr? }) inside kitchen content
// (any JSON: arrays of lines, nested steps, variant notes…) and fills in the
// languages that need a machine translation.

export const TARGET_LANGS = ['hi', 'gu', 'mr'] as const;
export type TargetLang = (typeof TARGET_LANGS)[number];

const LKEYS = new Set(['en', 'hi', 'gu', 'mr']);

/** An LText: only language keys, with English written. */
export function isLText(v: unknown): v is Record<string, string | undefined> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  if (!keys.length || !keys.every((k) => LKEYS.has(k))) return false;
  const en = (v as Record<string, unknown>).en;
  return typeof en === 'string' && en.trim().length > 0;
}

/** Every LText in a value (depth-first), so callers can read and then set them. */
export function collectLTexts(
  value: unknown,
  out: Record<string, string | undefined>[] = [],
) {
  if (Array.isArray(value)) value.forEach((v) => collectLTexts(v, out));
  else if (isLText(value)) out.push(value);
  else if (value && typeof value === 'object')
    Object.values(value).forEach((v) => collectLTexts(v, out));
  return out;
}

/** Text worth translating: not just numbers, units or symbols. */
export function translatable(en: string) {
  return /\p{L}{2,}/u.test(en);
}

/**
 * What one field needs in one language:
 * - empty → translate;
 * - an earlier machine translation of a *different* English (the English was
 *   edited) → translate again;
 * - anything else is a person's own wording → keep.
 * `machineSourceOf` returns the English a machine translation came from, or
 * undefined when the text is not one of ours.
 */
export function needsTranslation(
  en: string,
  current: string | undefined,
  machineSourceOf: (text: string) => string | undefined,
) {
  if (!translatable(en)) return false;
  const cur = current?.trim();
  if (!cur) return true;
  const src = machineSourceOf(cur);
  return src !== undefined && src.trim() !== en.trim();
}
