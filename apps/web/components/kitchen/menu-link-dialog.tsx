"use client";

import { T, tr } from "@/lib/i18n/context";

import { ArrowRight, Check, Link2, Plus, Search, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Bi, useBi } from "@/components/kitchen/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useMenuLinkActions, useMenuLinks, type MenuLinkStep, type MenuLinkSync } from "@/hooks/use-menu-link";
import { ApiError } from "@/lib/api";
import { BRAND } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");
const rs = (n: number | null | undefined) => (n == null ? "—" : `₹${Math.round(n * 100) / 100}`);
const SELECT =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <ul className="flex flex-col gap-1">{children}</ul>
    </section>
  );
}
function Row({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-sm">{children}</li>
  );
}

/** What "Link by name" will do, before anything is saved. */
function Preview({ plan, veg, setVeg }: { plan: MenuLinkSync; veg: Record<string, boolean>; setVeg: (id: string, v: boolean) => void }) {
  const by = (k: MenuLinkStep["kind"]) => plan.steps.filter((s) => s.kind === k);
  const link = by("link");
  const add = by("add");
  const price = by("price");
  const noPrice = by("noPrice");
  if (!plan.steps.length)
    return <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground"><T s={"Everything is already linked and the prices match."} /></p>;
  return (
    <div className="flex flex-col gap-4">
      {link.length > 0 && (
        <Group title={`Link · ${link.length}`} hint={tr("Same name on the POS menu. The item takes the dish's menu price.")}>
          {link.map((s) => s.kind === "link" && (
            <Row key={s.dishId}>
              <Bi t={s.title} className="min-w-0 flex-1 truncate font-medium" subClassName="hidden" />
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{s.itemName}</span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {s.dishPrice != null && Math.abs(s.dishPrice - s.itemPrice) >= 0.005 ? `${rs(s.itemPrice)} → ${rs(s.dishPrice)}` : rs(s.itemPrice)}
              </span>
            </Row>
          ))}
        </Group>
      )}
      {price.length > 0 && (
        <Group title={`New price · ${price.length}`} hint={tr("Already linked; the menu price in the Dish Library changed.")}>
          {price.map((s) => s.kind === "price" && (
            <Row key={s.dishId}>
              <Bi t={s.title} className="min-w-0 flex-1 truncate font-medium" subClassName="hidden" />
              <span className="shrink-0 font-mono text-xs">{rs(s.from)} → <b>{rs(s.to)}</b></span>
            </Row>
          ))}
        </Group>
      )}
      {add.length > 0 && (
        <Group title={`Add to the POS menu · ${add.length}`} hint={`Not on the menu yet. Added under a category named like the dish's section, with ${plan.tax}% tax. Check veg / non-veg.`}>
          {add.map((s) => s.kind === "add" && (
            <Row key={s.dishId}>
              <Bi t={s.title} className="min-w-0 flex-1 truncate font-medium" subClassName="hidden" />
              <span className="hidden shrink-0 truncate text-xs text-muted-foreground sm:inline">{s.category}</span>
              <span className="shrink-0 font-mono text-xs">{rs(s.price)}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs">
                <Switch checked={veg[s.dishId] ?? s.isVeg} onCheckedChange={(v) => setVeg(s.dishId, v)} aria-label={`Veg: ${s.title.en}`} />
                <span className={cn("w-12 font-semibold", (veg[s.dishId] ?? s.isVeg) ? "text-[#2f7139] dark:text-[#8fd49a]" : "text-[#b23f3c] dark:text-[#f2a19e]")}>
                  {(veg[s.dishId] ?? s.isVeg) ? "Veg" : "Non-veg"}
                </span>
              </span>
            </Row>
          ))}
        </Group>
      )}
      {noPrice.length > 0 && (
        <Group title={`Left out · ${noPrice.length}`} hint={tr("No menu price in the Dish Library yet. Add one on the dish's Costing, then run this again.")}>
          {noPrice.map((s) => (
            <Row key={s.dishId}>
              <Bi t={s.title} className="min-w-0 flex-1 truncate text-muted-foreground" subClassName="hidden" />
            </Row>
          ))}
        </Group>
      )}
    </div>
  );
}

/**
 * Rasoi OS: Dish Library ↔ POS menu. Each dish can be one menu item of the
 * branch; the item then takes the dish's menu price and cost to make.
 */
export function MenuLinkDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { branchId } = useBranch();
  const { main } = useBi();
  const { data, isLoading } = useMenuLinks(branchId, open);
  const { sync, link } = useMenuLinkActions(branchId);
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState<{ create: boolean; result: MenuLinkSync } | null>(null);
  const [veg, setVegMap] = useState<Record<string, boolean>>({});

  const dishes = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = data?.dishes ?? [];
    return n ? list.filter((d) => Object.values(d.title).some((v) => v?.toLowerCase().includes(n)) || d.item?.name.toLowerCase().includes(n)) : list;
  }, [data, q]);
  const linked = data?.dishes.filter((d) => d.item).length ?? 0;
  const free = data?.items.filter((i) => !i.sopId) ?? [];

  const preview = (create: boolean) =>
    sync.mutate({ create, apply: false }, { onSuccess: (result) => { setVegMap({}); setPlan({ create, result }); }, onError: (e) => toast.error(errMsg(e)) });
  const apply = () =>
    plan &&
    sync.mutate(
      { create: plan.create, apply: true, veg },
      {
        onSuccess: (r) => {
          const d = r.done;
          toast.success(d ? `Linked ${d.linked}, added ${d.added}, prices updated ${d.prices}` : "Done");
          setPlan(null);
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  const setLink = (sopId: string, menuItemId: string | null) =>
    link.mutate({ sopId, menuItemId }, { onError: (e) => toast.error(errMsg(e)) });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && (setPlan(null), onClose())}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Link2 className="h-5 w-5" />{" "}<T s={"Dishes on the POS menu"} /></DialogTitle>
          <DialogDescription>
            <T s={"A linked menu item sells that dish: it takes the dish's menu price, and its cost to make goes into the reports' margins. Change the price in the Dish Library and the POS follows."} />
          </DialogDescription>
        </DialogHeader>

        {plan ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <Preview plan={plan.result} veg={veg} setVeg={(id, v) => setVegMap((m) => ({ ...m, [id]: v }))} />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setPlan(null)}><T s={"Back"} /></Button>
              <Button className={cn("gap-1.5", BRAND)} disabled={sync.isPending || !plan.result.steps.some((s) => s.kind !== "noPrice")} onClick={apply}>
                <Check className="h-4 w-4" />{" "}<T s={"Apply"} />
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary px-3 py-1 font-mono text-xs font-semibold">
                {linked} of {data?.dishes.length ?? 0}{" "}<T s={"dishes linked"} />
              </span>
              <span className="flex-1" />
              <Button size="sm" variant="outline" className="gap-1.5" disabled={sync.isPending || !data} onClick={() => preview(false)}>
                <Wand2 className="h-4 w-4" />{" "}<T s={"Link by name"} />
              </Button>
              <Button size="sm" className={cn("gap-1.5", BRAND)} disabled={sync.isPending || !data} onClick={() => preview(true)}>
                <Plus className="h-4 w-4" />{" "}<T s={"Link and add the rest"} />
              </Button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-9 rounded-full pl-9" placeholder={tr("Search dishes or menu items")} aria-label={tr("Search")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {isLoading ? (
                <Skeleton className="h-48 rounded-xl" />
              ) : !dishes.length ? (
                <p className="p-6 text-center text-sm text-muted-foreground">{data?.dishes.length ? "Nothing matches." : "No dishes in the Dish Library yet."}</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {dishes.map((d) => (
                    <li key={d.id} className={cn("grid grid-cols-1 items-center gap-2 rounded-xl border p-2.5 sm:grid-cols-[1fr_minmax(0,15rem)]", d.item ? "border-[#cfe5d2] bg-[#F3FAF4] dark:border-[#2a4a2f] dark:bg-[#132417]" : "border-border bg-card")}>
                      <div className="min-w-0">
                        <Bi t={d.title} className="block truncate text-sm font-semibold" subClassName="text-xs" />
                        <span className="mt-0.5 flex flex-wrap gap-1.5 font-mono text-[10.5px] text-muted-foreground">
                          <span>menu {rs(d.menuPrice)}</span>
                          <span>cost {rs(d.cost)}</span>
                          {d.item && Math.abs(d.item.price - (d.menuPrice ?? d.item.price)) >= 0.005 && (
                            <span className="font-semibold text-[#b9643f]"><T s={"POS"} />{" "}{rs(d.item.price)}</span>
                          )}
                          {d.item && !d.item.isActive && <span className="font-semibold"><T s={"switched off"} /></span>}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          className={SELECT}
                          aria-label={`POS menu item for ${main(d.title)}`}
                          value={d.item?.id ?? ""}
                          disabled={link.isPending}
                          onChange={(e) => setLink(d.id, e.target.value || null)}
                        >
                          <option value="">{tr("Not on the POS menu")}</option>
                          {d.item && <option value={d.item.id}>{d.item.name} · {rs(d.item.price)}</option>}
                          {free.map((i) => (
                            <option key={i.id} value={i.id}>{i.name} · {rs(i.price)} · {i.category}</option>
                          ))}
                        </select>
                        {!d.item && d.suggestion && (
                          <Button size="sm" variant="outline" className="h-9 shrink-0 gap-1 px-2" disabled={link.isPending} onClick={() => setLink(d.id, d.suggestion!.id)} title={`Link to “${d.suggestion.name}”`}>
                            <Link2 className="h-3.5 w-3.5" />{" "}<T s={"Link"} />
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
