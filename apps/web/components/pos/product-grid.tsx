"use client";

import { ImageIcon, Search, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { jainAvailable } from "@nodedr-restaurant/types";
import { JainBadge } from "@/components/menu/jain-badge";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories, useMenuItems, type MenuItem } from "@/hooks/use-menu";
import { useDeviceToggle } from "@/hooks/use-device-toggle";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/context";

const FAV = "fav";
const ALL = "all";

// The POS menu: categories down the left (Favourite items first), compact
// text tiles on the right with a green / red stripe for veg / non-veg —
// built for a counter touchscreen where staff pick by name, fast.
export function ProductGrid({
  branchId,
  onSelect,
  quantityOf,
  itemView,
}: {
  branchId: string | null;
  onSelect: (item: MenuItem) => void;
  /** A food app's menu: its price for each item, null = not sold there. */
  itemView?: (item: MenuItem) => MenuItem | null;
  /** Units of each item already in the cart, shown as a badge on its tile. */
  quantityOf?: (itemId: string) => number;
}) {
  const { t } = useI18n();
  const { data: categories } = useCategories(branchId);
  // All items once; switching category is then instant.
  const { data: allItems, isLoading, isError, error, refetch, isFetching } = useMenuItems(branchId);
  const items = useMemo(
    () => (itemView ? allItems?.flatMap((i) => itemView(i) ?? []) : allItems),
    [allItems, itemView],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Photo tiles instead of name tiles — per device, some counters prefer names.
  const [photos, setPhotos] = useDeviceToggle("fcartel:pos-photo-tiles", false);

  const favourites = useMemo(() => items?.filter((i) => i.isFavorite) ?? [], [items]);
  // Favourites lead when there are any; otherwise the whole menu.
  const active = picked ?? (favourites.length > 0 ? FAV : ALL);

  const shown = useMemo(() => {
    if (!items) return undefined;
    const q = search.trim().toLowerCase();
    // Searching looks through the whole menu, whatever category is open.
    if (q) return items.filter((i) => i.name.toLowerCase().includes(q));
    if (active === FAV) return favourites;
    if (active === ALL) return items;
    return items.filter((i) => i.categoryId === active);
  }, [items, favourites, active, search]);

  const nav = [
    ...(favourites.length > 0 ? [{ id: FAV, name: t("pos.favourites"), count: favourites.length }] : []),
    { id: ALL, name: t("pos.allItems"), count: items?.length },
    ...(categories ?? []).map((c) => ({ id: c.id, name: c.name, count: itemView
        ? items?.filter((i) => i.categoryId === c.id).length
        : (c._count.items as number | undefined),
    })),
  ];

  return (
    <div className="flex h-full min-h-0 gap-3">
      {/* Category column (tablet and up); phones get a picker above the tiles. */}
      <nav aria-label="Category" className="hidden w-36 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border pr-2 sm:flex lg:w-44">
        {nav.map((c) => {
          const isActive = !search && c.id === active;
          return (
            <button
              key={c.id}
              type="button"
              aria-current={isActive ? "true" : undefined}
              onClick={() => {
                setPicked(c.id);
                setSearch("");
              }}
              className={cn(
                "flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                isActive ? "bg-primary font-semibold text-primary-foreground shadow-sm" : "font-medium text-foreground hover:bg-secondary",
              )}
            >
              {c.id === FAV && <Star className={cn("h-3.5 w-3.5 shrink-0", isActive ? "fill-current" : "fill-warning text-warning")} />}
              <span className="min-w-0 flex-1 break-words leading-tight">{c.name}</span>
              {c.count !== undefined && (
                <span className={cn("shrink-0 text-[11px] tabular-nums", isActive ? "opacity-80" : "text-muted-foreground")}>{c.count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            placeholder={t("pos.searchItem")}
            aria-label="Search menu"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/40"
          />
        </div>
          <button
            type="button"
            role="switch"
            aria-checked={photos}
            onClick={() => setPhotos(!photos)}
            title={photos ? t("pos.showNames") : t("pos.showPhotos")}
            className={cn(
              "flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors",
              photos ? "border-primary bg-primary/10 text-primary" : "border-input bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <ImageIcon className="h-4 w-4" />
            <span className="hidden lg:inline">{t("pos.photos")}</span>
          </button>
        </div>

        {/* Phones: categories as a swipeable chip row, one tap each. */}
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Category">
          {nav.map((c) => {
            const isActive = !search && c.id === active;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setPicked(c.id);
                  setSearch("");
                }}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  isActive ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground",
                )}
              >
                {c.id === FAV && <Star className={cn("h-3.5 w-3.5", isActive ? "fill-current" : "fill-warning text-warning")} />}
                {c.name}
              </button>
            );
          })}
        </div>

        {isError && !items ? (
          <QueryError error={error} what="the menu" onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <div className={cn("grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto pb-4", photos ? "grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]" : "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]")}>
            {isLoading && Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
            {shown?.map((item) => {
              const asPhoto = photos && !!item.imageUrl;
              return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                disabled={!item.isActive}
                title={item.isActive ? item.name : `${item.name} — switched off on the Menu page`}
                aria-label={asPhoto ? `${item.name}, ${formatCurrency(item.price)}` : undefined}
                className={cn(
                  "relative flex rounded-lg border border-border bg-card text-left shadow-sm transition-all hover:shadow-md active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45",
                  asPhoto
                    ? "aspect-square overflow-hidden p-0"
                    : cn("min-h-16 flex-col justify-between gap-1 border-l-4 px-2.5 py-2", item.isVeg ? "border-l-success" : "border-l-destructive"),
                )}
              >
                {asPhoto ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded menu photo */}
                    <img src={item.imageUrl!} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    <span
                      className={cn("absolute left-1.5 top-1.5 h-3 w-3 rounded-sm border-2 border-white shadow", item.isVeg ? "bg-success" : "bg-destructive")}
                      aria-hidden
                    />
                    {jainAvailable(item) && <JainBadge size="xs" className="absolute left-6 top-1.5 shadow" />}
                    <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                      {formatCurrency(item.price)}
                    </span>
                  </>
                ) : (
                <>
                <span className="line-clamp-2 pr-4 text-[13px] font-medium leading-tight text-foreground">
                  {item.name}
                  {jainAvailable(item) && <JainBadge size="xs" className="ml-1 align-middle" />}
                </span>
                <span className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">{formatCurrency(item.price)}</span>
                  {item.variants?.length > 0 ? (
                    <span className="text-[10px] font-medium text-primary">{t("pos.options", { count: item.variants.length })}</span>
                  ) : item.halfPrice != null && (
                    <span className="hidden text-[10px] tabular-nums text-muted-foreground xl:inline">Half {formatCurrency(item.halfPrice)}</span>
                  )}
                </span>
                </>
                )}
                {(quantityOf?.(item.id) ?? 0) > 0 ? (
                  <span className="absolute right-1 top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-primary-foreground shadow" aria-label={`${quantityOf!(item.id)} in cart`}>
                    {quantityOf!(item.id)}
                  </span>
                ) : (
                  item.isFavorite && <Star className="absolute right-1.5 top-1.5 h-3 w-3 fill-warning text-warning" aria-label="Favourite" />
                )}
                {!item.isActive && (
                  <span className="absolute bottom-1.5 right-1.5 rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground">
                    Off
                  </span>
                )}
              </button>
              );
            })}
            {shown?.length === 0 && !isLoading && (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">
                {search ? <>No items match &quot;{search}&quot;</> : "No items in this category yet"}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
