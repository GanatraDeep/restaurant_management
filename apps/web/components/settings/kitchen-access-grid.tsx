"use client";

import { T } from "@/lib/i18n/context";

import {
  KITCHEN_CATEGORY_PREFIX,
  KITCHEN_KEYS,
  KITCHEN_READ_KEYS,
  KITCHEN_SECTIONS,
  ltext,
  type KitchenAction,
  type LText,
} from "@nodedr-restaurant/types";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { useSopCategories } from "@/hooks/use-kitchen";
import { cn } from "@/lib/utils";

const COLUMNS: { action: KitchenAction; label: string }[] = [
  { action: "view", label: "View" },
  { action: "add", label: "Add" },
  { action: "edit", label: "Edit" },
  { action: "delete", label: "Delete" },
];

/**
 * Settings → Roles → Kitchen access: section by section what a role may
 * see and do, plus finer switches (costs, quantities, ticking checklists…)
 * and an optional limit to some dish sections. Add / edit / delete need
 * view, so ticking one ticks view, and unticking view clears the row.
 */
export function KitchenAccessGrid({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { data: cats } = useSopCategories();
  const has = (k: string) => value.includes(k);
  const set = (keys: string[], on: boolean) => {
    const next = new Set(value);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    onChange([...next]);
  };

  const toggle = (section: string, action: KitchenAction) => {
    const key = `kitchen.${section}.${action}`;
    const s = KITCHEN_SECTIONS.find((x) => x.key === section)!;
    if (has(key)) {
      // Without view nothing else in the row makes sense.
      set(
        action === "view"
          ? [...s.actions.map((a) => `kitchen.${section}.${a}`), ...(s.extras ?? []).map((x) => `kitchen.${section}.${x.key}`)]
          : [key],
        false,
      );
    } else {
      set([key, ...(s.actions.includes("view") ? [`kitchen.${section}.view`] : [])], true);
    }
  };

  const catKeys = (cats ?? []).map((c) => `${KITCHEN_CATEGORY_PREFIX}${c.id}`);
  const limited = catKeys.some(has);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground"><T s={"Quick set:"} /></span>
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onChange([...KITCHEN_KEYS])}><T s={"Full access"} /></Button>
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onChange([...KITCHEN_READ_KEYS])}><T s={"Staff (read & fill)"} /></Button>
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onChange([])}><T s={"No kitchen access"} /></Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium"><T s={"Section"} /></th>
              {COLUMNS.map((c) => <th key={c.action} className="w-14 px-1 py-2 text-center font-medium">{c.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {KITCHEN_SECTIONS.map((s) => (
              <tr key={s.key} className="align-top">
                <td className="px-3 py-2">
                  <p className="font-medium text-foreground">{s.label.en}</p>
                  {s.extras?.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
                      {s.extras.map((x) => {
                        const k = `kitchen.${s.key}.${x.key}`;
                        const needsView = s.actions.includes("view");
                        const off = needsView && !has(`kitchen.${s.key}.view`);
                        return (
                          <label key={x.key} className={cn("flex items-center gap-1.5 text-xs", off ? "text-muted-foreground/60" : "text-muted-foreground")}>
                            <Checkbox checked={has(k)} disabled={off} onCheckedChange={() => set([k], !has(k))} aria-label={`${s.label.en}: ${x.label.en}`} />
                            {x.label.en}
                          </label>
                        );
                      })}
                    </div>
                  ) : null}
                </td>
                {COLUMNS.map((c) => (
                  <td key={c.action} className="px-1 py-2 text-center">
                    {s.actions.includes(c.action) ? (
                      <Checkbox
                        checked={has(`kitchen.${s.key}.${c.action}`)}
                        onCheckedChange={() => toggle(s.key, c.action)}
                        aria-label={`${s.label.en}: ${c.label}`}
                      />
                    ) : (
                      <span className="text-muted-foreground/40">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {cats && cats.length > 0 && has("kitchen.dishes.view") && (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <p className="text-sm font-medium text-foreground"><T s={"Dish sections this role sees"} /></p>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={!limited} onCheckedChange={() => set(catKeys, false)} />
            <T s={"All sections"} />
          </label>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {(cats ?? []).map((c) => {
              const k = `${KITCHEN_CATEGORY_PREFIX}${c.id}`;
              return (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={has(k)} onCheckedChange={() => set([k], !has(k))} />
                  {ltext(c.name as LText, "en")}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground"><T s={"Tick some sections to show only those dishes (e.g. the bar team sees only Beverages)."} /></p>
        </div>
      )}
    </div>
  );
}
