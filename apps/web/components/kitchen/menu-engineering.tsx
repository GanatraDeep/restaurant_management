"use client";

import { T, tr } from "@/lib/i18n/context";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState, useBi } from "@/components/kitchen/kit";
import { Input } from "@/components/ui/input";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, type CostOverview } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { rupee } from "@/lib/kitchen";
import { MENU_CLASS, engineerMenu, type MenuClass } from "@/lib/menu-engineering";
import { cn } from "@/lib/utils";

const CLASS_STYLE: Record<MenuClass, { box: string; chip: string }> = {
  STAR: { box: "border-[#3D8B49]/50 bg-[#E7F3E8] dark:bg-[#17301b]", chip: "bg-[#3D8B49] text-white" },
  PLOWHORSE: { box: "border-[#C4922B]/50 bg-[#FBF0DC] dark:bg-[#3a2e14]", chip: "bg-[#C4922B] text-white" },
  PUZZLE: { box: "border-[#4A7FA6]/50 bg-[#E8F0F6] dark:bg-[#17283a]", chip: "bg-[#4A7FA6] text-white" },
  DOG: { box: "border-[#C9524F]/50 bg-[#FBEAE3] dark:bg-[#3a1d18]", chip: "bg-[#C9524F] text-white" },
};

/** Plates sold a month, saved when the box loses focus (keyed by the saved value, so it resets after a save). */
function SoldInput({ id, name, value }: { id: string; name: string; value: number | null }) {
  const { branchId } = useBranch();
  const { patchCost } = useKitchenActions(branchId);
  const [text, setText] = useState(value != null ? String(value) : "");
  const save = () => {
    const next = text.trim() === "" ? null : Math.round(Number(text));
    if (next === value || (next != null && !Number.isFinite(next))) return;
    patchCost.mutate({ id, dto: { soldPerMonth: next } }, { onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save") });
  };
  return (
    <Input
      aria-label={`Plates of ${name} sold a month`}
      inputMode="numeric"
      className="h-8 w-20 text-right tabular-nums"
      value={text}
      placeholder="—"
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function MenuEngineering({ data }: { data: CostOverview }) {
  const { main } = useBi();
  const channels = data.settings.channels;
  const [channel, setChannel] = useState(0);
  const pct = channels[channel]?.commissionPct ?? 0;
  const dishes = data.dishes;
  const e = useMemo(
    () =>
      engineerMenu(
        dishes.map((d) => ({
          id: d.id,
          name: main(d.title),
          // The price on the chosen channel (Zomato can sell higher than walk-in).
          menuPrice: (d.variants.find((v) => v.variant === "") ?? d.variants[0])?.channels[channel]?.price ?? d.menuPrice,
          cost: (d.variants.find((v) => v.variant === "") ?? d.variants[0])?.total ?? null,
          soldPerMonth: d.soldPerMonth,
        })),
        pct,
      ),
    [dishes, pct, main, channel],
  );
  const byId = new Map(e.dishes.map((d) => [d.id, d]));
  const groups = (["STAR", "PLOWHORSE", "PUZZLE", "DOG"] as MenuClass[]).map((k) => [k, e.dishes.filter((d) => d.klass === k)] as const);
  const needSold = e.skipped.filter((s) => s.reason === "sold").length;

  if (!dishes.length) return <EmptyState title={tr("No dishes yet")} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground"><T s={"Margin after"} /></span>
        <select aria-label={tr("Channel")} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm" value={channel} onChange={(ev) => setChannel(Number(ev.target.value))}>
          {channels.map((c, i) => <option key={c.name} value={i}>{c.name}{c.commissionPct ? ` (−${c.commissionPct}%)` : ""}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          ["Dishes analysed", `${e.dishes.length}/${dishes.length}`],
          ["Plates a month", e.totalSold.toLocaleString("en-IN")],
          ["Average margin / plate", e.dishes.length ? rupee(e.averageMargin, 0) : "—"],
          ["Margin a month", e.dishes.length ? rupee(e.monthlyMargin, 0) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-card p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{k}</p>
            <p className="text-xl font-extrabold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      {e.dishes.some((d) => d.margin < 0) && (
        <p className="rounded-lg bg-[#FBE3E1] p-3 text-sm text-[#7a1d1d] dark:bg-[#3a1a1a] dark:text-[#f2a19e]">
          <b><T s={"Losing money on every plate:"} /></b> {e.dishes.filter((d) => d.margin < 0).map((d) => d.name).join(", ")}<T s={". Check the rates on the dish page first (a per-kg rate on a per-piece line is the usual cause), then the price."} />
        </p>
      )}

      {needSold > 0 && (
        <p className="rounded-lg bg-[#FBF0DC] p-3 text-sm text-[#6b4a0e] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">
          <T s={"Enter"} />{" "}<b><T s={"sold / month"} /></b>{" "}<T s={"below for"} />{" "}{needSold} dish{needSold === 1 ? "" : "es"}{" "}<T s={"— a rough monthly count from your Zomato / Swiggy / POS reports is enough."} />
        </p>
      )}

      {e.dishes.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {groups.map(([k, list]) => (
            <section key={k} className={cn("flex flex-col gap-2 rounded-xl border p-3", CLASS_STYLE[k].box)}>
              <header>
                <p className="flex items-center gap-2 font-bold">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs", CLASS_STYLE[k].chip)}>{list.length}</span>
                  {MENU_CLASS[k].title} <span className="text-xs font-normal text-muted-foreground">{MENU_CLASS[k].hi}</span>
                </p>
                <p className="text-xs font-semibold">{MENU_CLASS[k].what}</p>
                <p className="mt-1 text-xs text-muted-foreground">{MENU_CLASS[k].action}</p>
              </header>
              {list.length ? (
                <ul className="flex flex-col gap-1">
                  {list.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg bg-card/80 px-2.5 py-1.5 text-sm">
                      <Link href={`/sop/${d.id}`} className="min-w-0 truncate font-semibold hover:underline">{d.name}</Link>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{d.soldPerMonth}/mo · {rupee(d.margin, 0)}/plate</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground"><T s={"None"} /></p>
              )}
            </section>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-secondary/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2"><T s={"Dish"} /></th>
              <th className="px-3 py-2 text-right"><T s={"Sold / month"} /></th>
              <th className="px-3 py-2 text-right"><T s={"Margin / plate"} /></th>
              <th className="px-3 py-2 text-right"><T s={"Margin / month"} /></th>
              <th className="px-3 py-2"><T s={"Group"} /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {dishes.map((d) => {
              const r = byId.get(d.id);
              const skip = e.skipped.find((s) => s.id === d.id);
              return (
                <tr key={d.id} className="hover:bg-secondary/40">
                  <td className="px-3 py-2"><Link href={`/sop/${d.id}`} className="font-semibold hover:underline">{main(d.title)}</Link></td>
                  <td className="px-3 py-1.5"><div className="flex justify-end"><SoldInput key={`${d.id}:${d.soldPerMonth ?? ""}`} id={d.id} name={main(d.title)} value={d.soldPerMonth} /></div></td>
                  <td className={cn("px-3 py-2 text-right tabular-nums", r && r.margin < 0 && "text-[#A31515] dark:text-[#f2a19e]")}>{r ? rupee(r.margin) : "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r ? rupee(r.monthly, 0) : "—"}</td>
                  <td className="px-3 py-2">
                    {r ? (
                      <><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", CLASS_STYLE[r.klass].chip)}>{MENU_CLASS[r.klass].title.replace(/s$/, "")}</span>{r.margin < 0 && <span className="ml-1 rounded-full bg-[#A31515] px-2 py-0.5 text-[11px] font-bold text-white"><T s={"Loss"} /></span>}</>
                    ) : (
                      <span className="text-xs text-muted-foreground">{skip?.reason === "price" ? "Needs a menu price" : skip?.reason === "cost" ? "Needs rates (cost)" : "Needs sold / month"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        <T s={"Popular = at least 70% of an equal share of plates sold ("} />{e.dishes.length ? `${(e.popularShare * 100).toFixed(1)}%` : "—"}{" "}<T s={"here). High margin = at least the menu's average margin per plate, weighted by sales"} />
        {e.dishes.length ? ` (${rupee(e.averageMargin, 0)})` : ""}<T s={". Margin = menu price − commission − cost to make (Regular version)."} />
      </p>
    </div>
  );
}
