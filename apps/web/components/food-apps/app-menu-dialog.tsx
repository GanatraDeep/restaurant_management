"use client";

import { Percent, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useSaveFoodAppPrices, type FoodApp } from "@/hooks/use-food-apps";
import { useCategories, useMenuItems } from "@/hooks/use-menu";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

type Row = { price: string; isAvailable: boolean };

const round = (n: number) => Math.round(n);

/**
 * A food app's menu: each item's price on the app (blank = the menu price)
 * and whether it is sold there at all. "Mark up all" fills every price as
 * the menu price plus a percentage, as most restaurants price apps higher.
 */
export function AppMenuDialog({
  branchId,
  app,
  onClose,
}: {
  branchId: string | null;
  app: FoodApp;
  onClose: () => void;
}) {
  const { data: items } = useMenuItems(branchId);
  const { data: categories } = useCategories(branchId);
  const save = useSaveFoodAppPrices(branchId);
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      app.prices.map((p) => [p.menuItemId, { price: p.price == null ? "" : String(p.price), isAvailable: p.isAvailable }]),
    ),
  );
  const [search, setSearch] = useState("");
  const [markup, setMarkup] = useState("");

  const rowOf = (id: string): Row => rows[id] ?? { price: "", isAvailable: true };
  const setRow = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...rowOf(id), ...patch } }));

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = (items ?? []).filter((i) => !q || i.name.toLowerCase().includes(q));
    return (categories ?? [])
      .map((c) => ({ id: c.id, name: c.name, items: shown.filter((i) => i.categoryId === c.id) }))
      .filter((g) => g.items.length > 0);
  }, [items, categories, search]);

  const applyMarkup = () => {
    const pct = Number(markup);
    if (!Number.isFinite(pct) || pct < 0 || pct > 300) {
      toast.error("Enter a markup between 0 and 300%");
      return;
    }
    setRows((r) => {
      const next = { ...r };
      for (const i of items ?? []) {
        const base = Number(i.price);
        next[i.id] = { ...(next[i.id] ?? { isAvailable: true }), price: pct === 0 ? "" : String(round(base * (1 + pct / 100))) };
      }
      return next;
    });
  };

  const submit = () => {
    const out: { menuItemId: string; price: number | null; isAvailable: boolean }[] = [];
    for (const i of items ?? []) {
      const r = rowOf(i.id);
      const text = r.price.trim();
      const price = text === "" ? null : Number(text);
      if (price !== null && (!Number.isFinite(price) || price < 0)) {
        toast.error(`Check the price of ${i.name}`);
        return;
      }
      const before = app.prices.find((p) => p.menuItemId === i.id);
      const changed = before
        ? before.price !== price || before.isAvailable !== r.isAvailable
        : price !== null || !r.isAvailable;
      if (changed) out.push({ menuItemId: i.id, price, isAvailable: r.isAvailable });
    }
    if (out.length === 0) {
      onClose();
      return;
    }
    save.mutate(
      { id: app.id, dto: { items: out } },
      {
        onSuccess: () => {
          toast.success(`${app.name} menu saved`);
          onClose();
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save"),
      },
    );
  };

  const offCount = (items ?? []).filter((i) => !rowOf(i.id).isAvailable).length;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{app.name} menu</DialogTitle>
          <DialogDescription>
            Price on {app.name} (blank = menu price) and which items are sold there. Half portions and variants follow
            the same change.{offCount > 0 && ` ${offCount} item${offCount === 1 ? "" : "s"} switched off.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search items" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="relative w-24">
              <Input
                inputMode="decimal"
                placeholder="Markup"
                aria-label="Markup percent"
                value={markup}
                onChange={(e) => setMarkup(e.target.value)}
                className="pr-7"
              />
              <Percent className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>
            <Button type="button" variant="outline" onClick={applyMarkup} disabled={!markup.trim()}>
              Mark up all
            </Button>
          </div>
        </div>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {groups.map((g) => (
            <section key={g.id} className="mb-3">
              <h3 className="sticky top-0 z-10 bg-popover py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {g.name}
              </h3>
              <ul className="divide-y divide-border">
                {g.items.map((i) => {
                  const r = rowOf(i.id);
                  return (
                    <li key={i.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className={r.isAvailable ? "truncate text-sm font-medium" : "truncate text-sm text-muted-foreground line-through"}>
                          {i.name}
                        </p>
                        <p className="text-xs text-muted-foreground">Menu {formatCurrency(Number(i.price))}</p>
                      </div>
                      <Input
                        className="h-9 w-28 text-right tabular-nums"
                        inputMode="decimal"
                        placeholder={String(Number(i.price))}
                        aria-label={`${i.name} price on ${app.name}`}
                        value={r.price}
                        disabled={!r.isAvailable}
                        onChange={(e) => setRow(i.id, { price: e.target.value })}
                      />
                      <Switch
                        checked={r.isAvailable}
                        onCheckedChange={(v) => setRow(i.id, { isAvailable: v })}
                        aria-label={`Sell ${i.name} on ${app.name}`}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {items && groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No items found.</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending || !items}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
