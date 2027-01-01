"use client";

import { T, tr } from "@/lib/i18n/context";

import { Plus, Save, Settings2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import type { CostUnit, SopCostSettingsDto } from "@nodedr-restaurant/types";
import { EmptyState, KitchenHeader, useBi } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { MenuEngineering } from "@/components/kitchen/menu-engineering";
import { batchLabel } from "@/components/kitchen/prep-parts";
import { RateBook } from "@/components/kitchen/rate-book";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useCostOverview, useKitchenActions, useSopCategories } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { rupee } from "@/lib/kitchen";
import { variantLabel } from "@/lib/sop";
import { cn } from "@/lib/utils";

function SettingsDialog({ initial, onClose }: { initial: SopCostSettingsDto; onClose: () => void }) {
  const { branchId } = useBranch();
  const { saveCostSettings } = useKitchenActions(branchId);
  const [target, setTarget] = useState(String(initial.foodCostTarget));
  const [channels, setChannels] = useState(initial.channels.map((c) => ({ name: c.name, pct: String(c.commissionPct) })));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle><T s={"Costing settings"} /></DialogTitle>
          <DialogDescription><T s={"Your food cost target, and each sales channel with its commission — to see what a dish really leaves you after Zomato / Swiggy take their share."} /></DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fc-target"><T s={"Food cost target (% of menu price)"} /></Label>
            <Input id="fc-target" inputMode="numeric" className="w-28" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
          <Label><T s={"Channels"} /></Label>
          {channels.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input aria-label={`Channel ${i + 1}`} value={c.name} onChange={(e) => setChannels((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <Input aria-label={`Commission ${i + 1}`} inputMode="decimal" className="w-20" value={c.pct} onChange={(e) => setChannels((l) => l.map((x, j) => (j === i ? { ...x, pct: e.target.value.replace(/[^\d.]/g, "") } : x)))} />
              <span className="text-sm text-muted-foreground">%</span>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remove channel ${i + 1}`} onClick={() => setChannels((l) => l.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="w-fit gap-1" disabled={channels.length >= 8} onClick={() => setChannels((l) => [...l, { name: "", pct: "0" }])}><Plus className="h-4 w-4" />{" "}<T s={"Add channel"} /></Button>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button
              className="gap-1.5"
              disabled={saveCostSettings.isPending}
              onClick={() =>
                saveCostSettings.mutate(
                  { foodCostTarget: Math.min(100, Math.max(1, Number(target) || 28)), channels: channels.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), commissionPct: Math.min(80, Number(c.pct) || 0) })) },
                  { onSuccess: () => { toast.success(tr("Saved")); onClose(); }, onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save") },
                )
              }
            >
              <Save className="h-4 w-4" />{" "}<T s={"Save"} />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CostingView() {
  const { data: me } = useCurrentUser();
  const manager = hasPermission(me?.user, "kitchen.costing.view");
  const { data, isLoading } = useCostOverview(manager);
  const { data: cats } = useSopCategories();
  const { main } = useBi();
  const [cat, setCat] = useState("");
  const [variant, setVariant] = useState("");
  const [sort, setSort] = useState<"pct" | "name" | "missing">("pct");
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Tabs: the dish list, the rate book (rates, suppliers, history), menu engineering.
  const router = useRouter();
  const params = useSearchParams();
  const tab = (["rates", "engineering"].includes(params.get("tab") ?? "") ? params.get("tab") : "dishes") as "dishes" | "rates" | "engineering";
  const setTab = (t: string) => router.replace(t === "dishes" ? "/sop/costing" : `/sop/costing?tab=${t}`, { scroll: false });
  const target = data?.settings.foodCostTarget ?? 28;

  const rows = useMemo(() => {
    const list = (data?.dishes ?? [])
      .filter((d) => !cat || d.categoryId === cat)
      .map((d) => ({ d, v: d.variants.find((x) => x.variant === variant) ?? d.variants[0] }));
    return list.sort((a, b) =>
      sort === "name"
        ? main(a.d.title).localeCompare(main(b.d.title))
        : sort === "missing"
          ? b.v.missing - a.v.missing
          : (b.v.foodCostPct ?? -1) - (a.v.foodCostPct ?? -1),
    );
  }, [data, cat, variant, sort, main]);

  if (me && !manager) return <EmptyState title={tr("Not allowed for your role")} sub={tr("Ask your owner to turn on Food Costing for your role.")} />;
  const priced = rows.filter((r) => r.v.foodCostPct != null);
  const over = priced.filter((r) => (r.v.foodCostPct ?? 0) > target).length;
  const avg = priced.length ? priced.reduce((n, r) => n + (r.v.foodCostPct ?? 0), 0) / priced.length : null;
  const variants = [...new Set((data?.dishes ?? []).flatMap((d) => d.variants.map((v) => v.variant)))];

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen · managers" title={{ en: "Food Costing", hi: "फूड कॉस्टिंग", gu: "ફૂડ કોસ્ટિંગ", mr: "अन्न खर्च" }}
        sub={{ en: "Cost to make vs menu price. Enter rates on each dish page, or for the whole menu at once in Excel (₹ per kg / litre / piece).", hi: "बनाने की लागत बनाम मेन्यू कीमत", gu: "બનાવવાની કિંમત વિ મેનુ કિંમત. દરેક વાનગીના પેજ પર અથવા એક્સેલમાં એકસાથે આખા મેનૂ માટે દરો દાખલ કરો (₹ પ્રતિ કિગ્રા/લિટર/ટુકડો).", mr: "मेन्यूची किंमत विरुद्ध बनवण्याची किंमत. प्रत्येक डिश पृष्ठावर दर प्रविष्ट करा, किंवा Excel मध्ये एकाच वेळी संपूर्ण मेनूसाठी (₹ प्रति किलो / लिटर / तुकडा)." }}
        icon="costing"
        actions={<><ExcelButton scope="costing" label={tr("Rates in Excel")} /><Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSettingsOpen(true)}><Settings2 className="h-4 w-4" />{" "}<T s={"Target & channels"} /></Button></>} />

      <div role="tablist" aria-label={tr("Costing views")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {(
          [
            ["dishes", "Dishes"],
            ["rates", "Rate book"],
            ["engineering", "Menu engineering"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold", tab === k ? "border-[#AD4670] bg-[#AD4670] text-white" : "border-border bg-secondary text-muted-foreground")}>
            {label}
          </button>
        ))}
      </div>

      {tab === "rates" ? (
        <RateBook />
      ) : tab === "engineering" ? (
        isLoading || !data ? <Skeleton className="h-60 rounded-xl" /> : <MenuEngineering data={data} />
      ) : (
      <>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Dishes costed", `${priced.length}/${rows.length}`],
          ["Average food cost", avg != null ? `${avg.toFixed(1)}%` : "—"],
          [`Over ${target}%`, String(over)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-card p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{k}</p>
            <p className={cn("text-xl font-extrabold", k.startsWith("Over") && over > 0 && "text-[#A31515] dark:text-[#f2a19e]")}>{v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <select aria-label={tr("Section")} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{tr("All sections")}</option>
          {(cats ?? []).map((c) => <option key={c.id} value={c.id}>{main(c.name)}</option>)}
        </select>
        {variants.length > 1 && (
          <select aria-label={tr("Version")} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm" value={variant} onChange={(e) => setVariant(e.target.value)}>
            {variants.map((v) => <option key={v} value={v}>{v ? variantLabel(v) : "Regular"}</option>)}
          </select>
        )}
        <select aria-label={tr("Sort")} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="pct">{tr("Highest food cost first")}</option>
          <option value="missing">{tr("Most rates missing first")}</option>
          <option value="name">A–Z</option>
        </select>
      </div>

      {isLoading ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : !rows.length ? (
        <EmptyState title={tr("No dishes yet")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-secondary/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2"><T s={"Dish"} /></th>
                <th className="px-3 py-2 text-right"><T s={"Menu"} /></th>
                <th className="px-3 py-2 text-right"><T s={"Cost"} /></th>
                <th className="px-3 py-2 text-right"><T s={"Food cost"} /></th>
                {data?.settings.channels.map((c) => <th key={c.name} className="px-3 py-2 text-right">{c.name}{c.commissionPct ? ` −${c.commissionPct}%` : ""}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ d, v }) => (
                <tr key={d.id} className="hover:bg-secondary/40">
                  <td className="px-3 py-2">
                    <Link href={`/sop/${d.id}`} className="font-semibold hover:underline">{main(d.title)}</Link>
                    {v.missing > 0 && <span className="block text-[11px] text-[#b9643f]">{v.missing} ingredient{v.missing === 1 ? "" : "s"}{" "}<T s={"without amount/rate"} /></span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.price != null ? rupee(v.price, 0) : "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupee(v.total)}</td>
                  <td className={cn("px-3 py-2 text-right font-bold tabular-nums", v.foodCostPct == null ? "text-muted-foreground" : v.foodCostPct > target ? "text-[#A31515] dark:text-[#f2a19e]" : "text-[#1E6B34] dark:text-[#8fd49a]")}>
                    {v.foodCostPct != null ? `${v.foodCostPct}%` : "—"}
                  </td>
                  {v.channels.map((c) => (
                    <td key={c.name} className={cn("px-3 py-2 text-right tabular-nums", c.contribution != null && c.contribution < 0 && "text-[#A31515] dark:text-[#f2a19e]")}>
                      {rupee(c.contribution)}
                      {/* A price of its own on this channel: show it under the ₹ left. */}
                      {c.own && c.price != null && <span className="block text-[10.5px] font-semibold text-[#8A6D1E] dark:text-[#e3c47f]" title={`Sells for ${rupee(c.price, 0)} on ${c.name}`}>@ {rupee(c.price, 0)}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        <T s={"Food cost % counts ingredients, accompaniments, packaging and other per-plate costs — not labour, rent or gas bills. The channel columns show the price on that channel (its own price, marked @, or the menu price) minus commission minus cost to make. Set channel prices on each dish page or with the Channel Prices sheet in Excel."} />
      </p>
      {data && data.preps.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold"><T s={"Prep recipes (misos)"} />{" "}<span className="text-sm font-normal text-muted-foreground"><T s={"— made in a batch, used inside dishes"} /></span></h2>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-secondary/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2"><T s={"Prep recipe"} /></th>
                  <th className="px-3 py-2"><T s={"One batch makes"} /></th>
                  <th className="px-3 py-2 text-right"><T s={"Batch cost"} /></th>
                  <th className="px-3 py-2 text-right"><T s={"Per kg / L"} /></th>
                  <th className="px-3 py-2 text-right"><T s={"Per portion"} /></th>
                  <th className="px-3 py-2 text-right"><T s={"Used in"} /></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.preps.map((p) => (
                  <tr key={p.id} className="hover:bg-secondary/40">
                    <td className="px-3 py-2">
                      <Link href={`/sop/${p.id}`} className="font-semibold hover:underline">{main(p.title)}</Link>
                      {p.cost && p.cost.missing > 0 && <span className="block text-[11px] text-[#b9643f]">{p.cost.missing}{" "}<T s={"need a rate"} /></span>}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{batchLabel({ batchQty: p.batchQty, batchUnit: (p.batchUnit as CostUnit | null), batchPortions: p.batchPortions }) || <span className="text-[#b9643f]"><T s={"not set"} /></span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupee(p.cost?.batch)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.cost?.perUnit != null ? `${rupee(p.cost.perUnit)}/${p.cost.unitBasis}` : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupee(p.cost?.perPortion)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.usedIn} dish{p.usedIn === 1 ? "" : "es"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      </>
      )}
      {settingsOpen && data && <SettingsDialog initial={data.settings} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

// The tab lives in the URL (?tab=rates), which needs a Suspense boundary.
export default function CostingPage() {
  return (
    <Suspense>
      <CostingView />
    </Suspense>
  );
}
