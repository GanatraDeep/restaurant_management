"use client";

import { T } from "@/lib/i18n/context";

import { ChevronRight, CookingPot } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ingredientUnit, parseCostQty, prepCosts, rateBasis, type CostUnit, type SopIngredient } from "@nodedr-restaurant/types";
import { useBi } from "@/components/kitchen/kit";
import type { CostState } from "@/components/kitchen/dish-cost";
import type { LinkedPrep, SopFull } from "@/hooks/use-sop";
import { rupee } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const inBase = (q: number, u: CostUnit) => (u === "g" || u === "ml" ? q / 1000 : q);

/** How much of one batch a dish line uses (0.044 = 4.4%), or null when the units don't meet. */
export function batchShare(line: SopIngredient, prep: Pick<LinkedPrep, "batchQty" | "batchUnit" | "batchPortions">): number | null {
  const unit = ingredientUnit(line);
  const qty = line.costQty ?? parseCostQty(line.qty)?.qty;
  if (qty == null || !unit) return null;
  if (unit === "pc") {
    const portions = prep.batchPortions || (prep.batchUnit === "pc" ? prep.batchQty : null);
    return portions ? qty / portions : null;
  }
  if (!prep.batchUnit || !prep.batchQty || prep.batchUnit === "pc" || rateBasis(unit) !== rateBasis(prep.batchUnit)) return null;
  return inBase(qty, unit) / inBase(prep.batchQty, prep.batchUnit);
}

const fmtQty = (q: number, u: CostUnit) => {
  // 1800 g reads better as 1.8 kg.
  if ((u === "g" || u === "ml") && q >= 1000) return fmtQty(q / 1000, u === "g" ? "kg" : "l");
  const n = u === "kg" || u === "l" || q < 1 ? Math.round(q * 100) / 100 : q < 10 ? Math.round(q * 10) / 10 : Math.round(q);
  return n ? `${n} ${u === "l" ? "L" : u}` : "a pinch";
};

export const batchLabel = (p: Pick<LinkedPrep, "batchQty" | "batchUnit" | "batchPortions">) =>
  [p.batchQty && p.batchUnit ? fmtQty(p.batchQty, p.batchUnit) : null, p.batchPortions ? `${p.batchPortions} portions` : null].filter(Boolean).join(" · ");

/** Under a dish line made from a prep recipe: what goes into it, scaled to this dish. */
export function PrepLineDetail({ line, prep }: { line: SopIngredient; prep: LinkedPrep | undefined }) {
  const { main } = useBi();
  const [open, setOpen] = useState(false);
  if (!prep) return <p className="mt-1 text-[11px] text-muted-foreground"><T s={"Prep recipe removed — relink it in Edit SOP."} /></p>;
  const share = batchShare(line, prep);
  return (
    <div className="mt-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 rounded-full bg-[#F4E8D3] px-2.5 py-1 text-[11px] font-bold text-[#7a5410] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">
        <CookingPot className="h-3.5 w-3.5" />{" "}<T s={"Prep recipe ·"} />{" "}{prep.ingredients.length} ingredient{prep.ingredients.length === 1 ? "" : "s"}
        <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="mt-2 rounded-lg border border-[#E9D8AE] bg-[#FBF6EC] p-2.5 dark:border-[#5a4517] dark:bg-[#221b0d]">
          <p className="mb-1.5 text-[11px] text-muted-foreground">
            {share != null ? <><T s={"For the"} />{" "}{line.qty ?? "amount"}{" "}<T s={"used here"} />{batchLabel(prep) && <>{" "}<T s={"(one batch makes"} />{" "}{batchLabel(prep)})</>}:</> : <><T s={"One batch"} />{batchLabel(prep) && <> makes {batchLabel(prep)}</>}:</>}
          </p>
          <ul className="flex flex-col gap-1">
            {prep.ingredients.map((i, k) => {
              const p = parseCostQty(i.qty);
              const q = share != null && p ? fmtQty(p.qty * share, p.unit) : i.qty;
              return (
                <li key={k} className="flex justify-between gap-3 font-mono text-[12px]">
                  <span className="font-sans">{main(i.name)}{i.prepId && <span className="ml-1 text-[10px] font-bold text-[#7a5410] dark:text-[#f2cd7a]"><T s={"PREP"} /></span>}</span>
                  {q && <span className="whitespace-nowrap font-semibold text-[#AD4670]">{q}</span>}
                </li>
              );
            })}
          </ul>
          <Link href={`/sop/${prep.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#3b6a8f] hover:underline dark:text-[#a5c8e6]">
            <T s={"Open the full recipe (method, photos)"} />{" "}<ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}

/** On a prep recipe's own page: what a batch makes, what it costs, and where it is used. */
export function PrepPanel({ sop, state, manager }: { sop: SopFull; state: CostState; manager: boolean }) {
  const { main } = useBi();
  // Live while rates are typed on this page; nested preps already carry their rates.
  const c = prepCosts([{ ...sop, ...state, isPrep: true }]).get(sop.id);
  const batch = batchLabel({ batchQty: sop.batchQty ?? null, batchUnit: sop.batchUnit ?? null, batchPortions: sop.batchPortions ?? null });
  const per = c?.unitBasis === "L" ? "litre" : "kg";
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#E9D8AE] bg-[#FBF6EC] p-3.5 dark:border-[#5a4517] dark:bg-[#221b0d]">
      <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#7a5410] dark:text-[#f2cd7a]"><CookingPot className="h-4 w-4" />{" "}<T s={"PREP RECIPE (MISO) · MADE IN A BATCH"} /></p>
      <p className="text-sm">{batch ? <><T s={"One batch makes"} />{" "}<b>{batch}</b>.</> : <span className="text-[#b9643f]"><T s={"Add what one batch makes (Edit SOP) so dishes using it can be costed."} /></span>}</p>
      {manager && (
        <div className="grid grid-cols-3 gap-2">
          {[
            ["BATCH COST", rupee(c?.batch)],
            [`PER ${per.toUpperCase()}`, rupee(c?.perUnit)],
            ["PER PORTION", rupee(c?.perPortion)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-[#E9D8AE] bg-card px-2.5 py-2 dark:border-[#5a4517]">
              <span className="block text-[10.5px] font-semibold text-[#8A6D1E] dark:text-[#e3c47f]">{k}</span>
              <span className="text-base font-extrabold">{v}</span>
            </div>
          ))}
        </div>
      )}
      {manager && c && c.missing > 0 && <p className="text-[11px] font-semibold text-[#b9643f]">{c.missing} ingredient{c.missing === 1 ? "" : "s"}{" "}<T s={"still need an amount or rate."} /></p>}
      <div className="text-xs">
        <span className="font-semibold text-muted-foreground"><T s={"Used in:"} />{" "}</span>
        {sop.usedIn?.length ? (
          sop.usedIn.map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              <Link href={`/sop/${d.id}`} className="font-semibold text-[#3b6a8f] hover:underline dark:text-[#a5c8e6]">{main(d.title)}</Link>
            </span>
          ))
        ) : (
          <span className="text-muted-foreground"><T s={"no dish yet — in a dish, pick it under “Made from prep” (Edit SOP)."} /></span>
        )}
      </div>
    </div>
  );
}
