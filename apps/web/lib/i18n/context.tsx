"use client";

// Lightweight client-side i18n (2026-09-27) — no routing/middleware
// involved, since this dashboard is a client-rendered SPA-style app and
// the QR ordering page is the one page a guest actually reads in their
// own language. A locale is just a piece of client state, persisted to
// localStorage so it survives a refresh, with a small dictionary lookup.
//
// Extending this: add a namespaced key (e.g. "menu.addItem") to every file
// in ./dictionaries, then call t("menu.addItem") wherever the English
// literal used to be. See nav-items.ts / sidebar-nav.tsx and
// app/order/[qrToken]/page.tsx for the two places this is wired up so far.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_LOCALE, isEnabledLocale, type Locale } from "./locales";
import en from "./dictionaries/en.json";
import es from "./dictionaries/es.json";
import fr from "./dictionaries/fr.json";
import gu from "./dictionaries/gu.json";
import hi from "./dictionaries/hi.json";
import mr from "./dictionaries/mr.json";
import phraseGu from "./phrases/gu.json";
import phraseHi from "./phrases/hi.json";
import phraseMr from "./phrases/mr.json";

const DICTIONARIES: Record<Locale, Record<string, string>> = { en, hi, gu, mr, es, fr };
const STORAGE_KEY = "nodedr-locale";

/**
 * Screen text keyed by its English (Staff, Payroll, Settings, Kitchen):
 * `<T s="Save changes" />` in JSX, `tr("Save changes")` for attributes and
 * toasts. English (and any phrase not in the file) shows as written.
 */
const PHRASES: Partial<Record<Locale, Record<string, string>>> = { hi: phraseHi, gu: phraseGu, mr: phraseMr };
let currentLocale: Locale = DEFAULT_LOCALE;

/** A screen phrase in the current language (outside React's render, e.g. toasts). */
export function tr(en: string, vars?: Record<string, string | number>): string {
  const text = PHRASES[currentLocale]?.[en] ?? en;
  if (!vars) return text;
  return Object.entries(vars).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, String(v)), text);
}

/** A screen phrase that re-renders when the language changes. */
export function T({ s }: { s: string }) {
  const { locale } = useI18n();
  return <>{PHRASES[locale]?.[s] ?? s}</>;
}

function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  for (const lang of navigator.languages ?? [navigator.language]) {
    const short = lang.slice(0, 2).toLowerCase();
    if (isEnabledLocale(short)) return short;
  }
  return DEFAULT_LOCALE;
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  children,
  fixedLocale,
}: {
  children: React.ReactNode;
  /**
   * Pins the starting language and never reads or writes the saved choice or
   * the browser language — for a shared public screen (the kiosk), where one
   * customer's language pick must not leak into the staff UI or stick for the
   * next customer.
   */
  fixedLocale?: Locale;
}) {
  // Starts at the fixed default on both server and first client render
  // (so hydration matches), then swaps to the saved/browser locale right
  // after mount — the same pattern the QR page already uses for
  // sessionStorage reads.
  const [locale, setLocaleState] = useState<Locale>(fixedLocale ?? DEFAULT_LOCALE);

  useEffect(() => {
    if (fixedLocale) return;
    const saved = localStorage.getItem(STORAGE_KEY);
    // A language that has since been switched off falls back to English.
    const start = isEnabledLocale(saved) ? saved : detectBrowserLocale();
    currentLocale = start;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocaleState(start);
  }, [fixedLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (!fixedLocale) {
        localStorage.setItem(STORAGE_KEY, next);
        // tr() reads this; set before the re-render so it sees the new language.
        currentLocale = next;
      }
      setLocaleState(next);
    },
    [fixedLocale],
  );

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const template = DICTIONARIES[locale][key] ?? PHRASES[locale]?.[key] ?? DICTIONARIES[DEFAULT_LOCALE][key] ?? key;
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (out, [name, value]) => out.replaceAll(`{${name}}`, String(value)),
        template,
      );
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}

export { ENABLED_LOCALES, LOCALES, LOCALE_LABELS } from "./locales";
export type { Locale } from "./locales";

/**
 * Kitchen labels written as an English + Hindi pair. `first` is the line in
 * the reader's language, `second` the smaller line under it: Hindi under
 * English for English readers, English under everyone else's language.
 */
export function first(en: string, hi: string): string {
  if (currentLocale === "hi") return hi;
  return tr(en);
}
export function second(en: string, hi: string): string {
  return currentLocale === "en" ? hi : en;
}
/** Both on one line: "English · हिंदी" (or "ગુજરાતી · English"). */
export function dual(en: string, hi: string, sep = " / "): string {
  return `${first(en, hi)}${sep}${second(en, hi)}`;
}
