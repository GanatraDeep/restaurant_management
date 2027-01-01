"use client";

import { ArrowLeft, ArrowUp, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LText } from "@nodedr-restaurant/types";
import { useI18n, T, tr } from "@/lib/i18n/context";
import { SECTION_COLOR, SECTION_ICONS } from "@/components/kitchen/icons";
import { BACK, boldParts, tone, type Tone } from "@/lib/kitchen";
import { ltext } from "@/lib/sop";
import { cn } from "@/lib/utils";

/** The reader's language first, with a second language under it (Hindi for English readers). */
export function useBi() {
  const { locale } = useI18n();
  const second = locale === "en" ? "hi" : "en";
  return {
    lang: locale,
    main: (t: Partial<LText> | null | undefined) => (t ? ltext(t as LText, locale) : ""),
    sub: (t: Partial<LText> | null | undefined) => {
      if (!t) return "";
      const m = ltext(t as LText, locale);
      const s = (t as Record<string, string | undefined>)[second]?.trim() ?? "";
      return s && s !== m ? s : "";
    },
  };
}

/** Text that may carry **bold** markers. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {boldParts(text).map((p, i) => (p.bold ? <b key={i} className="font-semibold">{p.text}</b> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export function Bi({ t, className, subClassName, rich }: { t: Partial<LText> | null | undefined; className?: string; subClassName?: string; rich?: boolean }) {
  const { main, sub } = useBi();
  const m = main(t);
  const s = sub(t);
  if (!m) return null;
  return (
    <span className={className}>
      {rich ? <Rich text={m} /> : m}
      {s && <span className={cn("mt-0.5 block text-[0.87em] font-normal text-muted-foreground", subClassName)} lang="hi">{rich ? <Rich text={s} /> : s}</span>}
    </span>
  );
}

/** The chrome-yellow contextual Back button ("Back to Cleaning"). */
export function BackButton({ href, label }: { href?: string; label: string }) {
  const router = useRouter();
  const cls = cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full pl-2.5 pr-4 text-[13px] font-extrabold", BACK);
  return href ? (
    <Link href={href} className={cls}><ArrowLeft className="h-4 w-4" /> {label}</Link>
  ) : (
    <button type="button" onClick={() => router.back()} className={cls}><ArrowLeft className="h-4 w-4" /> {label}</button>
  );
}

/** A section's icon in its colour, on a soft tile. */
export function SectionIcon({ section, size = "md", className }: { section: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = SECTION_ICONS[section];
  if (!Icon) return null;
  const c = SECTION_COLOR[section] ?? SECTION_COLOR.settings;
  const box = size === "lg" ? "h-12 w-12 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const ico = size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center", box, c.soft, c.text, className)}>
      <Icon className={ico} strokeWidth={2.1} />
    </span>
  );
}

/** Header every kitchen page shares: back button, icon, eyebrow, title (two languages), actions. */
export function KitchenHeader({
  back,
  eyebrow,
  title,
  sub,
  actions,
  icon,
}: {
  back?: { href?: string; label: string };
  eyebrow?: string;
  title: Partial<LText>;
  sub?: Partial<LText>;
  actions?: ReactNode;
  /** Section key (see SECTION_ICONS): shows that section's icon beside the title. */
  icon?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      {back && <div><BackButton {...back} /></div>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
        {icon && <SectionIcon section={icon} size="lg" className="mt-0.5" />}
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{eyebrow}</p>}
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
            <Bi t={title} subClassName="text-sm" />
          </h1>
          {sub && <p className="mt-1 text-sm text-muted-foreground"><Bi t={sub} /></p>}
        </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** A pastel quick tab (the draft's coloured tiles). */
export function QuickTab({
  href,
  onClick,
  title,
  meta,
  toneKey,
  featured,
  badge,
  code,
  icon,
}: {
  href?: string;
  onClick?: () => void;
  title: Partial<LText>;
  meta?: ReactNode;
  toneKey: Tone | string | null | undefined;
  featured?: boolean;
  badge?: ReactNode;
  code?: string | null;
  /** Section key: shows that section's icon on the tile. */
  icon?: string;
}) {
  const c = tone(toneKey);
  const Icon = icon ? SECTION_ICONS[icon] : null;
  const body = (
    <>
      {Icon && (
        <span className={cn("mb-2.5 flex items-center justify-center rounded-xl bg-white/70 dark:bg-black/20", featured ? "h-11 w-11" : "h-9 w-9", toneKey === "deepgold" ? "text-[#3A1F05]" : c.text)}>
          <Icon className={featured ? "h-6 w-6" : "h-5 w-5"} strokeWidth={2.1} aria-hidden />
        </span>
      )}
      {code && <span className={cn("mb-2 block font-mono text-[11px] font-bold tracking-wider", c.text)}>{code}</span>}
      <Bi t={title} className={cn("block font-bold leading-snug text-foreground", featured ? "text-base" : "text-[13.5px]", toneKey === "deepgold" && "!text-[#3A1F05]")} subClassName={toneKey === "deepgold" ? "!text-[#3A1F05]/80" : undefined} />
      {meta && <span className={cn("mt-1.5 block text-[11px] font-semibold text-muted-foreground", toneKey === "deepgold" && "!text-[#3A1F05]/80")}>{meta}</span>}
      {badge && <span className="absolute right-2 top-2">{badge}</span>}
    </>
  );
  const cls = cn(
    "relative block rounded-xl border border-border p-3 text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    c.tile,
    featured && "col-span-full p-4",
  );
  return href ? <Link href={href} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>;
}

export function QuickGrid({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={cn("grid grid-cols-2 gap-2.5", wide ? "sm:grid-cols-3 lg:grid-cols-4" : "sm:grid-cols-3")}>{children}</div>;
}

/** Floating Back and Top buttons on long pages (a chef mid-recipe never scrolls back up). */
export function ScrollAids({ backHref, backLabel }: { backHref?: string; backLabel: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 600);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  if (!show) return null;
  const base = "fixed z-30 flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-extrabold shadow-lg bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6";
  return (
    <>
      {backHref ? (
        <Link href={backHref} className={cn(base, "left-4 lg:left-[calc(var(--sidebar-w,16rem)+1rem)]", BACK)}><ArrowLeft className="h-4 w-4" /> {backLabel}</Link>
      ) : null}
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className={cn(base, "right-4 bg-[#3E8B82] text-white")}>
        <ArrowUp className="h-4 w-4" />{" "}<T s={"Top"} />
      </button>
    </>
  );
}

/** Full-screen photo viewer. */
export function Lightbox({ photos, index, onClose }: { photos: string[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => Math.min(photos.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [photos.length, onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={tr("Photo")} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[i]} alt="" className="max-h-[88vh] max-w-[92vw] rounded-md object-contain" onClick={(e) => e.stopPropagation()} />
      <button type="button" aria-label={tr("Close")} className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" onClick={onClose}><X className="h-5 w-5" /></button>
      {photos.length > 1 && (
        <>
          <button type="button" aria-label={tr("Previous photo")} disabled={i === 0} className="absolute left-3 rounded-full bg-white/15 p-2 text-white disabled:opacity-30" onClick={(e) => { e.stopPropagation(); setI((x) => Math.max(0, x - 1)); }}><ChevronLeft className="h-6 w-6" /></button>
          <button type="button" aria-label={tr("Next photo")} disabled={i === photos.length - 1} className="absolute right-3 rounded-full bg-white/15 p-2 text-white disabled:opacity-30" onClick={(e) => { e.stopPropagation(); setI((x) => Math.min(photos.length - 1, x + 1)); }}><ChevronRight className="h-6 w-6" /></button>
        </>
      )}
    </div>
  );
}

/** Swipeable photo carousel with dots; tap opens the photo full screen. */
export function Carousel({ photos, empty }: { photos: string[]; empty: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return <>{empty}</>;
  return (
    <div className="relative">
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {photos.map((p, i) => (
          <button key={p + i} type="button" className="aspect-[16/10] w-full shrink-0 snap-start bg-[#15120F]" onClick={() => setOpen(i)} aria-label={`Photo ${i + 1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p} alt="" className="h-full w-full object-cover" loading={i ? "lazy" : "eager"} />
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <div className="flex justify-center gap-1.5 py-2">
          {photos.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              onClick={() => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" })}
              className={cn("h-1.5 rounded-full transition-all", i === at ? "w-4 bg-[#AD4670]" : "w-1.5 bg-border")}
            />
          ))}
        </div>
      )}
      {open !== null && <Lightbox photos={photos} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Small photo thumbnails (packaging, accompaniments); tap to enlarge. */
export function Thumbs({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {photos.map((p, i) => (
        <button key={p + i} type="button" onClick={() => setOpen(i)} aria-label={`Photo ${i + 1}`} className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p} alt="" className="h-16 w-16 rounded-lg border border-border object-cover" loading="lazy" />
        </button>
      ))}
      {open !== null && <Lightbox photos={photos} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** The veg mark (green square with a dot). */
export function VegMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex h-[1em] w-[1em] shrink-0 items-center justify-center rounded-[2px] border-[0.13em] border-[#3D8B49]", className)}>
      <span className="h-[0.46em] w-[0.46em] rounded-full bg-[#3D8B49]" />
    </span>
  );
}

export function EmptyState({ title, sub, children, icon }: { title: string; sub?: string; children?: ReactNode; icon?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-secondary/30 px-5 py-9 text-center">
      {icon ? <SectionIcon section={icon} size="lg" /> : <VegMark className="text-2xl" />}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {sub && <p className="max-w-md text-sm text-muted-foreground">{sub}</p>}
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
