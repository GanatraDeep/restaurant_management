"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  COST_UNITS,
  dishCost,
  ingredientCost,
  parseCostQty,
  rateBasis,
  type CostUnit,
  type SopCostPatchDto,
  type SopIngredient,
  type SopLine,
} from "@nodedr-restaurant/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranch } from "@/hooks/use-branch";
import { useCostSettings, useKitchenActions } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { rupee } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

/** The costing bits of a dish the page edits in place. */
export interface CostState {
  menuPrice: number | null;
  ingredients: SopIngredient[];
  accompaniments: SopLine[];
  packaging: SopLine[];
  costExtras: { label: string; amount: number }[];
}

/**
 * Keeps a local copy of the dish's costing and saves changes a moment after
 * the owner stops typing (only what changed is sent).
 */
export function useCostEditor(sopId: string, initial: CostState) {
  const { branchId } = useBranch();
  const { patchCost } = useKitchenActions(branchId);
  const [state, setState] = useState(initial);
  const pending = useRef<Partial<SopCostPatchDto>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = () => {
    const dto = pending.current;
    pending.current = {};
    if (!Object.keys(dto).length) return;
    patchCost.mutate({ id: sopId, dto }, { onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save the cost") });
  };
  const queue = (patch: Partial<SopCostPatchDto>) => {
    const p = pending.current;
    if (patch.menuPrice !== undefined) p.menuPrice = patch.menuPrice;
    if (patch.costExtras) p.costExtras = patch.costExtras;
    for (const k of ["ingredients", "accompaniments", "packaging"] as const) {
      const add = patch[k] as { index: number }[] | undefined;
      if (!add?.length) continue;
      const cur = ((p[k] as { index: number }[] | undefined) ?? []).filter((x) => !add.some((a) => a.index === x.index));
      (p as Record<string, unknown>)[k] = [...cur, ...add];
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    flush();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    state,
    setPrice: (menuPrice: number | null) => {
      setState((s) => ({ ...s, menuPrice }));
      queue({ menuPrice });
    },
    setIngredient: (index: number, patch: Partial<Pick<SopIngredient, "costQty" | "costUnit" | "rate" | "wastePct">>) => {
      setState((s) => ({ ...s, ingredients: s.ingredients.map((x, i) => (i === index ? { ...x, ...patch } : x)) }));
      const cur = { ...state.ingredients[index], ...patch };
      queue({ ingredients: [{ index, costQty: cur.costQty ?? null, costUnit: cur.costUnit, rate: cur.rate ?? null, wastePct: cur.wastePct ?? null }] });
    },
    setLineCost: (kind: "accompaniments" | "packaging", index: number, cost: number | null) => {
      setState((s) => ({ ...s, [kind]: s[kind].map((x, i) => (i === index ? { ...x, cost } : x)) }));
      queue({ [kind]: [{ index, cost }] });
    },
    setExtras: (costExtras: { label: string; amount: number }[]) => {
      setState((s) => ({ ...s, costExtras }));
      queue({ costExtras: costExtras.filter((e) => e.label.trim()) });
    },
  };
}

const num = (v: string) => (v.trim() === "" ? null : Number(v));

/** Rate / exact amount / cost row under one ingredient (managers). */
export function IngredientCost({ ing, onChange, fromPrep }: { ing: SopIngredient; onChange: (p: Partial<SopIngredient>) => void; fromPrep?: boolean }) {
  const parsed = parseCostQty(ing.qty);
  const unit: CostUnit = ing.costUnit ?? parsed?.unit ?? "g";
  const cost = ingredientCost(ing);
  return (
    <div className="mt-2 grid grid-cols-[1fr_1fr_auto] gap-1.5 text-xs">
      <div className="flex items-center gap-1 rounded-lg border border-[#BFD7F5] bg-[#EAF1FB] px-2 dark:border-[#294a73] dark:bg-[#132233]">
        <Input
          aria-label="Exact amount used"
          inputMode="decimal"
          className="h-8 border-0 bg-transparent px-0 text-xs font-semibold shadow-none focus-visible:ring-0"
          placeholder={parsed ? String(parsed.qty) : "amount"}
          value={ing.costQty ?? ""}
          onChange={(e) => onChange({ costQty: num(e.target.value), costUnit: unit })}
        />
        <select aria-label="Unit" className="bg-transparent text-xs font-semibold text-[#2B5FA8] dark:text-[#9fc3f0]" value={unit} onChange={(e) => onChange({ costUnit: e.target.value as CostUnit, costQty: ing.costQty ?? parsed?.qty ?? null })}>
          {COST_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
      {fromPrep ? (
        // The rate of a prep line comes from the prep recipe's batch cost.
        <div className="flex items-center rounded-lg border border-[#E9D8AE] bg-[#FBF3E3] px-2 font-semibold text-[#7a5410] dark:border-[#5a4517] dark:bg-[#2b2210] dark:text-[#f2cd7a]" title="Worked out from the prep recipe's batch cost">
          {ing.rate != null ? `${rupee(ing.rate)}/${rateBasis(unit) === "pc" ? "portion" : rateBasis(unit)} · prep` : "unit ≠ batch"}
        </div>
      ) : (
      <div className="flex items-center gap-1 rounded-lg border border-[#BFD7F5] bg-[#EAF1FB] px-2 dark:border-[#294a73] dark:bg-[#132233]">
        <span className="whitespace-nowrap font-semibold text-[#2B5FA8] dark:text-[#9fc3f0]">₹/{rateBasis(unit)}</span>
        <Input
          aria-label="Rate"
          inputMode="decimal"
          className="h-8 border-0 bg-transparent px-0 text-xs font-bold text-[#2B5FA8] shadow-none focus-visible:ring-0 dark:text-[#9fc3f0]"
          placeholder="rate"
          value={ing.rate ?? ""}
          onChange={(e) => onChange({ rate: num(e.target.value), ...(ing.costUnit ? {} : { costUnit: unit, costQty: ing.costQty ?? parsed?.qty ?? null }) })}
        />
      </div>
      )}
      <span className={cn("flex min-w-20 items-center justify-center rounded-lg border px-2 font-bold", cost != null ? "border-[#BEE6C9] bg-[#EAF7EE] text-[#1E6B34] dark:border-[#24502f] dark:bg-[#112a18] dark:text-[#8fd49a]" : "border-border bg-secondary text-muted-foreground")}>
        {cost != null ? rupee(cost) : parsed || ing.costQty != null ? "add rate" : "add amount"}
      </span>
    </div>
  );
}

/** Menu price · cost to make · food cost % against the target, and margin per channel. */
export function CostSummary({ state, variant, onPrice, onExtras }: { state: CostState; variant: string; onPrice: (n: number | null) => void; onExtras: (e: CostState["costExtras"]) => void }) {
  const { data: settings } = useCostSettings(true);
  const target = settings?.foodCostTarget ?? 28;
  const c = dishCost(state, variant);
  const price = state.menuPrice;
  const pct = price && c.total != null ? (c.total / price) * 100 : null;
  const ok = pct != null && pct <= target;
  const [priceText, setPriceText] = useState(price != null ? String(price) : "");
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#E4D9C6] bg-card p-3.5 dark:border-[#4a3d26]">
      <p className="font-mono text-[11px] font-bold tracking-wider text-muted-foreground">GOLD STANDARD COST CALCULATOR · MANAGERS ONLY</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="rounded-lg border border-[#E9D8AE] bg-[#FBF3E3] px-2.5 py-2 dark:border-[#5a4517] dark:bg-[#2b2210]">
          <span className="block text-[10.5px] font-semibold text-[#8A6D1E] dark:text-[#e3c47f]">MENU PRICE</span>
          <span className="flex items-center text-base font-extrabold text-[#6B4E12] dark:text-[#f2cd7a]">
            ₹<input
              aria-label="Menu price"
              inputMode="decimal"
              className="w-full min-w-0 bg-transparent outline-none"
              placeholder="—"
              value={priceText}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d.]/g, "");
                setPriceText(v);
                onPrice(v === "" ? null : Number(v));
              }}
            />
          </span>
        </label>
        <div className="rounded-lg border border-[#F3C3C0] bg-[#FDEBEA] px-2.5 py-2 dark:border-[#5c2a28] dark:bg-[#2e1514]">
          <span className="block text-[10.5px] font-semibold text-[#A31515] dark:text-[#f2a19e]">COST TO MAKE</span>
          <span className="text-base font-extrabold text-[#7A0F0F] dark:text-[#f7c1bf]">{rupee(c.total)}</span>
        </div>
        <div className={cn("rounded-lg border px-2.5 py-2", ok ? "border-[#CBDDC0] bg-[#EEF3EA] dark:border-[#2f4a26] dark:bg-[#17241a]" : "border-[#F3C3C0] bg-[#FDEBEA] dark:border-[#5c2a28] dark:bg-[#2e1514]")}>
          <span className={cn("block text-[10.5px] font-semibold", ok ? "text-[#1E6B34] dark:text-[#8fd49a]" : "text-[#A31515] dark:text-[#f2a19e]")}>FOOD COST (≤{target}%)</span>
          <span className={cn("text-base font-extrabold", pct == null ? "text-muted-foreground" : ok ? "text-[#1E6B34] dark:text-[#8fd49a]" : "text-[#A31515] dark:text-[#f2a19e]")}>{pct != null ? `${pct.toFixed(1)}%` : "—"}</span>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Ingredients {rupee(c.ingredients)} + accompaniments {rupee(c.accompaniments)} + packaging {rupee(c.packaging)} + other {rupee(c.extras)}
        {c.missing > 0 && <> · <b className="text-[#b9643f]">{c.missing} ingredient{c.missing === 1 ? "" : "s"} still need an amount or rate</b></>}
        {price && c.total != null && <> · target ceiling {rupee(price * target / 100)}{pct != null && pct > target ? `, ${rupee(c.total - price * target / 100)} over` : ""}</>}
      </p>
      {price && c.total != null && settings?.channels.length ? (
        <div className="flex flex-wrap gap-1.5">
          {settings.channels.map((ch) => {
            const left = price * (1 - ch.commissionPct / 100) - c.total!;
            return (
              <span key={ch.name} className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", left >= 0 ? "bg-secondary text-foreground" : "bg-[#FDEBEA] text-[#A31515] dark:bg-[#2e1514] dark:text-[#f2a19e]")}>
                {ch.name}{ch.commissionPct ? ` (−${ch.commissionPct}%)` : ""}: {rupee(left)} left
              </span>
            );
          })}
        </div>
      ) : null}
      <ExtrasEditor extras={state.costExtras} onChange={onExtras} />
    </div>
  );
}

function ExtrasEditor({ extras, onChange }: { extras: CostState["costExtras"]; onChange: (e: CostState["costExtras"]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] font-semibold text-muted-foreground">OTHER COSTS PER PLATE (gas, garnish bought ready…)</p>
      <div className="flex flex-wrap gap-1.5">
        {extras.map((x, i) => (
          <div key={i} className="flex items-center gap-1 rounded-lg border border-[#E4D9C6] bg-[#F5F0E4] px-2 py-1 dark:border-[#4a3d26] dark:bg-[#26200f]">
            <input aria-label={`Cost line ${i + 1}`} className="w-28 bg-transparent text-xs font-semibold outline-none" value={x.label} placeholder="e.g. Gas" onChange={(e) => onChange(extras.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
            <span className="text-xs font-bold">₹</span>
            <input aria-label={`Cost line ${i + 1} amount`} inputMode="decimal" className="w-14 bg-transparent text-xs font-bold outline-none" value={x.amount || ""} placeholder="0" onChange={(e) => onChange(extras.map((y, j) => (j === i ? { ...y, amount: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 } : y)))} />
            <button type="button" aria-label={`Remove cost line ${i + 1}`} className="text-[#A31515]" onClick={() => onChange(extras.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1 text-xs" disabled={extras.length >= 20} onClick={() => onChange([...extras, { label: "", amount: 0 }])}>
          <Plus className="h-3.5 w-3.5" /> Add cost line
        </Button>
      </div>
    </div>
  );
}
