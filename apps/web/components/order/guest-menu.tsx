"use client";

import { Flame, Minus, Plus, Search, Star, Utensils, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { jainAvailable } from "@nodedr-restaurant/types";
import { JainBadge } from "@/components/menu/jain-badge";
import type { PublicMenuCategory, PublicMenuItem } from "./guest-types";
import { useI18n } from "@/lib/i18n/context";

type DietFilter = "all" | "veg" | "nonveg";

// Height of the sticky search / filter bar above a category heading.
const STICKY_OFFSET = 128;

/**
 * Whether a line-clamped paragraph is actually cut off. Measured, not guessed
 * from its length: how many lines a description takes depends on the phone's
 * width, the photo beside it and the font, so a short text can still be cut.
 */
function useClamped(text: string | null | undefined) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      // Only meaningful while the clamp is on (collapsed); keep the last answer otherwise.
      if (getComputedStyle(el).webkitLineClamp === "none") return;
      setClamped(el.scrollHeight - el.clientHeight > 1);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return [ref, clamped] as const;
}

/** The Indian veg / non-veg mark: a square with a dot (green) or triangle (red). */
export function DietMark({ veg, className, decorative }: { veg: boolean; className?: string; decorative?: boolean }) {
  return (
    <span
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": veg ? "Vegetarian" : "Non-vegetarian" })}
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
        veg ? "border-[#1B8A3A]" : "border-[#B3261E]",
        className,
      )}
    >
      {veg ? (
        <span className="h-2 w-2 rounded-full bg-[#1B8A3A]" />
      ) : (
        <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-[#B3261E]" />
      )}
    </span>
  );
}

const SPICE: Record<PublicMenuItem["spiceLevel"], number> = { NONE: 0, MILD: 1, MEDIUM: 2, HOT: 3, EXTRA_HOT: 4 };

function ItemCard({
  item,
  quantity,
  onAdd,
  onRemove,
}: {
  item: PublicMenuItem;
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const spice = SPICE[item.spiceLevel] ?? 0;
  const [descRef, descClamped] = useClamped(item.description);
  // Over a photo the control must stand out from any picture: solid brand
  // colour, a white ring and a shadow. Without a photo the lighter style fits.
  const onImage = !!item.imageUrl;
  const stepper =
    quantity > 0 ? (
      <div
        className={cn(
          "flex h-9 items-center overflow-hidden rounded-lg border border-primary",
          onImage ? "bg-primary text-primary-foreground shadow-lg ring-2 ring-background" : "bg-background text-primary shadow-sm",
        )}
      >
        <button type="button" aria-label={`Remove one ${item.name}`} className={cn("flex h-full w-9 items-center justify-center", onImage ? "hover:bg-black/10" : "hover:bg-primary/10")} onClick={onRemove}>
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
        <button type="button" aria-label={`Add one more ${item.name}`} className={cn("flex h-full w-9 items-center justify-center", onImage ? "hover:bg-black/10" : "hover:bg-primary/10")} onClick={onAdd}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    ) : (
      <Button
        type="button"
        variant="outline"
        className={cn(
          "h-9 w-24 border-primary font-bold",
          onImage
            ? "bg-primary text-primary-foreground shadow-lg ring-2 ring-background hover:bg-primary/90 hover:text-primary-foreground"
            : "bg-background text-primary shadow-sm hover:bg-primary/10 hover:text-primary",
        )}
        onClick={onAdd}
      >
        <Plus className="h-4 w-4" /> {t("order.addCaps")}
      </Button>
    );

  return (
    <article className="flex gap-4 py-5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <DietMark veg={item.isVeg} />
          {jainAvailable(item) && <JainBadge />}
          {spice > 0 && (
            <span className="flex text-destructive" aria-label={`Spice level ${item.spiceLevel.toLowerCase().replace("_", " ")}`}>
              {Array.from({ length: Math.min(spice, 3) }).map((_, i) => (
                <Flame key={i} className="h-3.5 w-3.5" />
              ))}
            </span>
          )}
        </div>
        <h3 className="mt-1.5 break-words text-base font-semibold leading-snug text-foreground">{item.name}</h3>
        <p className="mt-1 text-sm font-medium tabular-nums text-foreground">
          {item.variants?.length ? (
            // Each "Name ₹price" stays together, but the list wraps between
            // them — one unbreakable line made the page wider than the phone.
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              {item.variants.map((v) => (
                <span key={v.name} className="whitespace-nowrap">
                  <span className="text-xs font-normal text-muted-foreground">{v.name}</span> {formatCurrency(v.price)}
                </span>
              ))}
            </span>
          ) : item.halfPrice ? (
            <>
              {formatCurrency(item.halfPrice)} <span className="text-xs font-normal text-muted-foreground">half</span>
              <span className="mx-1.5 text-muted-foreground">·</span>
              {formatCurrency(item.price)} <span className="text-xs font-normal text-muted-foreground">full</span>
            </>
          ) : (
            formatCurrency(item.price)
          )}
        </p>
        {item.description && (
          <p ref={descRef} className={cn("mt-1.5 break-words text-sm leading-relaxed text-muted-foreground", !expanded && "line-clamp-2")}>
            {item.description}
          </p>
        )}
        {(descClamped || expanded) && (
          <button type="button" className="mt-0.5 text-xs font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Less" : "More"}
          </button>
        )}
        {item.modifierGroups.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{t("order.customisable")}</p>}
      </div>

      {item.imageUrl ? (
        <div className="relative w-32 shrink-0 self-start pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded asset served from the backend */}
          <img src={item.imageUrl} alt={item.name} loading="lazy" className="h-28 w-32 rounded-xl bg-secondary object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex justify-center">{stepper}</div>
        </div>
      ) : (
        <div className="flex shrink-0 items-start pt-6">{stepper}</div>
      )}
    </article>
  );
}

export function GuestMenu({
  categories,
  quantityOf,
  onAdd,
  onRemove,
  raised = false,
}: {
  categories: PublicMenuCategory[];
  quantityOf: (itemId: string) => number;
  onAdd: (item: PublicMenuItem) => void;
  onRemove: (item: PublicMenuItem) => void;
  /** The cart bar is showing at the bottom: the Menu button sits above it. */
  raised?: boolean;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState<DietFilter>("all");
  const sectionRefs = useRef(new Map<string, HTMLElement>());

  const hasVeg = categories.some((c) => c.items.some((i) => i.isVeg));
  const hasNonVeg = categories.some((c) => c.items.some((i) => !i.isVeg));

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) =>
            (diet === "all" || (diet === "veg" ? i.isVeg : !i.isVeg)) &&
            (!q || i.name.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)),
        ),
      }))
      // While searching, favourites already show in their own category.
      .filter((c) => c.items.length > 0 && !(q && c.id === "favourites"));
  }, [categories, query, diet]);

  // The Menu button: a list of the categories with their item counts, the one
  // being read highlighted. Replaces the row of category chips, which on a
  // phone only showed two or three categories at a time.
  const [menuOpen, setMenuOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  const jumpTo = (id: string) => {
    setMenuOpen(false);
    const el = sectionRefs.current.get(id);
    if (!el) return;
    // Leave room for the sticky search bar.
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - STICKY_OFFSET + 8, behavior: "smooth" });
  };

  // Which category is being read: the last one whose heading has scrolled up
  // to the sticky bar.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let id: string | null = visible[0]?.id ?? null;
        for (const c of visible) {
          const el = sectionRefs.current.get(c.id);
          if (el && el.getBoundingClientRect().top <= STICKY_OFFSET + 16) id = c.id;
        }
        setCurrent(id);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [visible]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 border-b border-border bg-background/95 px-4 pb-3 pt-3 backdrop-blur supports-backdrop-filter:bg-background/80">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("order.searchDishes")}
            aria-label={t("order.searchDishes")}
            className="h-11 w-full rounded-xl border border-input bg-secondary/40 pl-9 pr-9 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/40 md:text-sm"
          />
          {query && (
            <button type="button" aria-label="Clear search" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary" onClick={() => setQuery("")}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {hasVeg && hasNonVeg && (
          <div className="mt-3 flex gap-2">
              {(["veg", "nonveg"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={diet === d}
                  onClick={() => setDiet((cur) => (cur === d ? "all" : d))}
                  className={cn(
                    "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors",
                    diet === d ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground hover:bg-secondary",
                  )}
                >
                  <DietMark veg={d === "veg"} className="h-3.5 w-3.5" decorative />
                  {d === "veg" ? t("order.veg") : t("order.nonVeg")}
                </button>
              ))}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <p className="text-sm font-medium text-foreground">{t("order.nothingMatches")}</p>
          <button
            type="button"
            className="text-sm text-primary underline-offset-2 hover:underline"
            onClick={() => {
              setQuery("");
              setDiet("all");
            }}
          >
            {t("order.clearFilters")}
          </button>
        </div>
      ) : (
        visible.map((c) => (
          <section
            key={c.id}
            ref={(el) => {
              if (el) sectionRefs.current.set(c.id, el);
              else sectionRefs.current.delete(c.id);
            }}
            className="pt-6"
          >
            <h2 className="flex items-center justify-between text-lg font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                {c.id === "favourites" && <Star className="h-4 w-4 fill-warning text-warning" aria-hidden />}
                {c.name}
              </span>
              <span
                className="min-w-7 rounded-full bg-secondary px-2.5 py-0.5 text-center text-xs font-semibold tabular-nums text-foreground"
                aria-label={`${c.items.length} items`}
              >
                {c.items.length}
              </span>
            </h2>
            <div className="divide-y divide-border">
              {c.items.map((item) => (
                <ItemCard key={item.id} item={item} quantity={quantityOf(item.id)} onAdd={() => onAdd(item)} onRemove={() => onRemove(item)} />
              ))}
            </div>
          </section>
        ))
      )}

      {visible.length > 1 && (
        <>
          {menuOpen && (
            <button
              type="button"
              aria-label={t("order.close")}
              tabIndex={-1}
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
              onClick={() => setMenuOpen(false)}
            />
          )}
          <div className={cn("pointer-events-none fixed inset-x-0 z-40", raised ? "bottom-22" : "bottom-5")}>
            <div className="mx-auto flex max-w-2xl flex-col items-end gap-3 px-4">
              {menuOpen && (
                <nav
                  id="guest-menu-categories"
                  aria-label={t("order.menu")}
                  className="pointer-events-auto max-h-[60dvh] w-full max-w-xs overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover py-2 text-popover-foreground shadow-2xl"
                >
                  {visible.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-current={current === c.id ? "true" : undefined}
                      onClick={() => jumpTo(c.id)}
                      className={cn(
                        "flex min-h-12 w-full items-center justify-between gap-4 px-5 py-2.5 text-left text-base hover:bg-secondary",
                        current === c.id ? "font-semibold text-primary" : "text-foreground",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {c.id === "favourites" && <Star className="h-4 w-4 shrink-0 fill-warning text-warning" aria-hidden />}
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{c.items.length}</span>
                    </button>
                  ))}
                </nav>
              )}
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-controls="guest-menu-categories"
                onClick={() => setMenuOpen((o) => !o)}
                className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-foreground px-5 text-base font-semibold text-background shadow-xl active:translate-y-px"
              >
                {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Utensils className="h-5 w-5" aria-hidden />}
                {menuOpen ? t("order.close") : t("order.menu")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
