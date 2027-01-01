"use client";

import { T, tr } from "@/lib/i18n/context";

import { ArrowDownRight, ArrowUpRight, History, Link2, Pencil, Phone, Save, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/kitchen/kit";
import { NATIVE_SELECT } from "@/components/sop/ltext-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, useRateBook, useRateHistory, useVendors, type RateRow } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { BRAND, rupee } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const SOURCE: Record<string, string> = {
  DISH: "Dish page",
  EXCEL: "Excel upload",
  RATE_BOOK: "Rate book",
  FIRST_SEEN: "First rate",
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function UpdateDialog({ row, onClose }: { row: RateRow; onClose: () => void }) {
  const { branchId } = useBranch();
  const { setRate } = useKitchenActions(branchId);
  const { data: vendors } = useVendors();
  const [rate, setRateText] = useState(row.rate != null ? String(row.rate) : "");
  const [vendorId, setVendorId] = useState(row.vendor?.id ?? "");
  const [note, setNote] = useState("");
  const rateNum = rate.trim() === "" ? null : Number(rate);
  const rateChanged = rateNum !== row.rate || row.varies;
  const vendorChanged = (row.vendor?.id ?? "") !== vendorId;
  const save = () =>
    setRate.mutate(
      {
        name: row.name,
        ...(rateChanged && rateNum != null ? { rate: rateNum } : {}),
        ...(vendorChanged ? { vendorId: vendorId || null } : {}),
        note: note.trim() || (vendorChanged && !rateChanged ? `Supplier: ${vendors?.find((v) => v.id === vendorId)?.name ?? "none"}` : undefined),
      },
      {
        onSuccess: (r) => {
          toast.success(rateChanged && rateNum != null ? `${row.name}: rate updated in ${r.dishes} dish${r.dishes === 1 ? "" : "es"}` : "Saved");
          onClose();
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save"),
      },
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{row.name}</DialogTitle>
          <DialogDescription>
            <T s={"The rate (₹ per"} />{" "}{row.basis}<T s={") is set in the"} />{" "}{row.dishes.length - row.otherUnit.length} dish{row.dishes.length - row.otherUnit.length === 1 ? " that costs" : "es that cost"}{" "}<T s={"it per"} />{" "}{row.basis}<T s={", and the change goes into its history."} />
            {row.otherUnit.length > 0 && <span className="mt-1 block text-[#9a6f14] dark:text-[#f2cd7a]"><T s={"Not changed:"} />{" "}{row.otherUnit.map((d) => d.title).join(", ")} — {row.otherUnit.length === 1 ? "it counts" : "they count"}{" "}<T s={"it in another unit. Set"} />{" "}{row.otherUnit.length === 1 ? "that rate" : "those rates"}{" "}<T s={"on the dish page."} /></span>}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {row.varies && (
            <p className="rounded-lg bg-[#FBF0DC] p-2.5 text-sm text-[#6b4a0e] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">
              <T s={"Dishes use different rates now ("} />{rupee(row.min)}–{rupee(row.max)}<T s={"). Saving puts one rate in all of them."} />
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rb-rate"><T s={"Rate (₹ per"} />{" "}{row.basis})</Label>
            <Input id="rb-rate" inputMode="decimal" className="w-36" value={rate} onChange={(e) => setRateText(e.target.value.replace(/[^\d.]/g, ""))} placeholder="80" />
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <T s={"Supplier (from the Directory)"} />
            <select className={NATIVE_SELECT} value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">{tr("Not linked")}</option>
              {(vendors ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}{v.contactPerson ? ` — ${v.contactPerson}` : ""}</option>)}
            </select>
            {!vendors?.length && <span className="text-xs text-muted-foreground"><T s={"Add your vendors in"} />{" "}<Link href="/sop/directory" className="underline"><T s={"Directory"} /></Link>{" "}<T s={"to link them here."} /></span>}
          </label>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rb-note"><T s={"Note (optional)"} /></Label>
            <Input id="rb-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("Monsoon price, new supplier, bulk deal…")} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button className={cn("gap-1.5", BRAND)} disabled={setRate.isPending || (!rateChanged && !vendorChanged) || (rateChanged && rateNum == null && !vendorChanged)} onClick={save}>
              <Save className="h-4 w-4" />{" "}<T s={"Save"} />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ row, onClose }: { row: RateRow; onClose: () => void }) {
  const { data, isLoading } = useRateHistory(row.key);
  // Oldest first is how a price moves; newest first is easier to read — show newest first with the change vs the one before.
  const list = data ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row.name}{" "}<T s={"— rate history"} /></DialogTitle>
          <DialogDescription><T s={"₹ per"} />{" "}{row.basis}<T s={". Every change is kept with its date, so cost creep shows and re-pricing has evidence."} /></DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <Skeleton className="h-32" />
        ) : !list.length ? (
          <p className="text-sm text-muted-foreground"><T s={"No rate recorded yet."} /></p>
        ) : (
          <ol className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {list.map((c, i) => {
              const prev = list[i + 1];
              const pct = prev && Number(prev.rate) > 0 ? ((Number(c.rate) - Number(prev.rate)) / Number(prev.rate)) * 100 : null;
              return (
                <li key={c.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold tabular-nums">
                      {rupee(Number(c.rate))} <span className="font-normal text-muted-foreground">/ {c.basis}</span>
                      {pct != null && Math.abs(pct) >= 0.05 && (
                        <span className={cn("ml-2 text-xs font-bold", pct > 0 ? "text-[#A31515] dark:text-[#f2a19e]" : "text-[#1E6B34] dark:text-[#8fd49a]")}>
                          {pct > 0 ? "+" : ""}{pct.toFixed(1)}%
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[SOURCE[c.source] ?? c.source, c.byName, c.vendorName && `from ${c.vendorName}`].filter(Boolean).join(" · ")}
                    </p>
                    {c.note && <p className="mt-0.5 text-xs">{c.note}</p>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{day(c.at)}</span>
                </li>
              );
            })}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Filter = "all" | "nosupplier" | "varies" | "up" | "norate";

export function RateBook() {
  const { data, isLoading } = useRateBook(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<RateRow | null>(null);
  const [history, setHistory] = useState<RateRow | null>(null);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data ?? []).filter(
      (r) =>
        (!t || r.name.toLowerCase().includes(t) || r.vendor?.name.toLowerCase().includes(t)) &&
        (filter === "all" ||
          (filter === "nosupplier" && !r.vendor) ||
          (filter === "varies" && r.varies) ||
          (filter === "up" && (r.changePct ?? 0) > 0) ||
          (filter === "norate" && r.rate == null)),
    );
  }, [data, q, filter]);
  const count = (f: Filter) =>
    (data ?? []).filter((r) => (f === "nosupplier" ? !r.vendor : f === "varies" ? r.varies : f === "up" ? (r.changePct ?? 0) > 0 : r.rate == null)).length;

  if (isLoading) return <Skeleton className="h-60 rounded-xl" />;
  if (!data?.length) return <EmptyState title={tr("No ingredients yet")} sub={tr("Ingredients appear here once dishes have them.")} />;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label={tr("Search ingredients")} className="h-9 pl-9" placeholder={tr("Search ingredient or supplier…")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {(
          [
            ["all", `All ${data.length}`],
            ["up", `Went up ${count("up")}`],
            ["varies", `Rate differs ${count("varies")}`],
            ["nosupplier", `No supplier ${count("nosupplier")}`],
            ["norate", `No rate ${count("norate")}`],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs font-semibold", filter === f ? "border-[#AD4670] bg-[#AD4670] text-white" : "border-border bg-secondary text-muted-foreground")}>
            {label}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="bg-secondary/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2"><T s={"Ingredient"} /></th>
              <th className="px-3 py-2 text-right"><T s={"Rate"} /></th>
              <th className="px-3 py-2 text-right"><T s={"Last change"} /></th>
              <th className="px-3 py-2"><T s={"Supplier"} /></th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.key} className="hover:bg-secondary/40">
                <td className="px-3 py-2">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-[11px] text-muted-foreground" title={r.dishes.map((d) => d.title).join(", ")}>
                    {r.dishes.length} dish{r.dishes.length === 1 ? "" : "es"}
                    {r.otherUnit.length > 0 && <span className="text-[#9a6f14] dark:text-[#f2cd7a]" title={r.otherUnit.map((d) => d.title).join(", ")}> · {r.otherUnit.length}{" "}<T s={"in another unit"} /></span>}
                  </p>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {r.rate != null ? <span className="font-semibold">{rupee(r.rate)}<span className="font-normal text-muted-foreground"> /{r.basis}</span></span> : <span className="text-[#b9643f]"><T s={"no rate"} /></span>}
                  {r.varies && <span className="block text-[11px] text-[#9a6f14] dark:text-[#f2cd7a]"><T s={"differs:"} />{" "}{rupee(r.min, 0)}–{rupee(r.max, 0)}</span>}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.changePct != null && Math.abs(r.changePct) >= 0.05 ? (
                    <span className={cn("inline-flex items-center gap-0.5 font-bold tabular-nums", r.changePct > 0 ? "text-[#A31515] dark:text-[#f2a19e]" : "text-[#1E6B34] dark:text-[#8fd49a]")}>
                      {r.changePct > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                      {r.changePct > 0 ? "+" : ""}{r.changePct}%
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                  {r.changedAt && <span className="block text-[11px] text-muted-foreground">{day(r.changedAt)}</span>}
                </td>
                <td className="px-3 py-2">
                  {r.vendor ? (
                    <span className="flex items-center gap-1.5">
                      <span className="truncate">{r.vendor.name}</span>
                      {r.vendor.phone && <a href={`tel:${r.vendor.phone}`} aria-label={`Call ${r.vendor.name}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3D8B49] text-white"><Phone className="h-3.5 w-3.5" /></a>}
                    </span>
                  ) : (
                    <button type="button" onClick={() => setEditing(r)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#3b6a8f] hover:underline dark:text-[#a5c8e6]"><Link2 className="h-3.5 w-3.5" />{" "}<T s={"Link supplier"} /></button>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Rate history of ${r.name}`} onClick={() => setHistory(r)}><History className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Update ${r.name}`} onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-4 text-center text-sm text-muted-foreground"><T s={"Nothing matches."} /></p>}
      </div>
      <p className="text-xs text-muted-foreground">
        <T s={"One row per ingredient across all dishes (matched by English name). Rates changed on a dish page or in Excel are logged here too."} />
      </p>
      {editing && <UpdateDialog row={editing} onClose={() => setEditing(null)} />}
      {history && <HistoryDialog row={history} onClose={() => setHistory(null)} />}
    </div>
  );
}
