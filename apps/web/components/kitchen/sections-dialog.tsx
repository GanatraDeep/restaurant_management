"use client";

import { T, tr } from "@/lib/i18n/context";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, useSopCategories } from "@/hooks/use-kitchen";
import type { SopCategoryRow } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";
import { tone, TONE_CYCLE, TONES } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

function Row({ c, onMove, first, last }: { c: SopCategoryRow; onMove: (by: number) => void; first: boolean; last: boolean }) {
  const { branchId } = useBranch();
  const { saveCategory, deleteCategory } = useKitchenActions(branchId);
  const [en, setEn] = useState(c.name.en);
  const [hi, setHi] = useState(c.name.hi ?? "");
  const [code, setCode] = useState(c.code ?? "");
  const save = (patch: Partial<{ color: string; staffVisible: boolean }> = {}) =>
    saveCategory.mutate(
      {
        id: c.id,
        dto: {
          name: { en: en.trim() || c.name.en, ...(hi.trim() ? { hi: hi.trim() } : {}) },
          code: code.trim() || undefined,
          color: patch.color ?? c.color ?? undefined,
          staffVisible: patch.staffVisible ?? c.staffVisible,
        },
      },
      { onError: (e) => toast.error(errMsg(e)) },
    );
  return (
    <li className={cn("flex flex-col gap-2 rounded-xl border border-border p-2.5", tone(c.color).tile)}>
      <div className="flex items-center gap-2">
        <Input aria-label={tr("Code")} className="h-9 w-16 font-mono uppercase" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} onBlur={() => save()} />
        <Input aria-label={tr("Section name")} className="h-9 flex-1" value={en} onChange={(e) => setEn(e.target.value)} onBlur={() => save()} />
        <Input aria-label={tr("Section name (Hindi)")} lang="hi" placeholder="हिन्दी" className="h-9 flex-1" value={hi} onChange={(e) => setHi(e.target.value)} onBlur={() => save()} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="radiogroup" aria-label={tr("Colour")}>
          {TONE_CYCLE.concat(["maroon", "mint", "coral", "plum"]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={c.color === k} aria-label={k} onClick={() => save({ color: k })}
              className={cn("h-5 w-5 rounded-full border-2", TONES[k].solid.split(" ")[0], c.color === k ? "border-foreground" : "border-transparent")} />
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <Switch checked={c.staffVisible} onCheckedChange={(v) => save({ staffVisible: v })} aria-label={`Staff can see ${c.name.en}`} />
          {c.staffVisible ? "Staff can see" : "Managers only"}
        </label>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Move up")} disabled={first} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Move down")} disabled={last} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></Button>
        <Button
          type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={`Delete ${c.name.en}`}
          onClick={() => confirm(`Delete the section "${c.name.en}"? Its ${c.dishCount ?? 0} dishes stay, under "Other".`) && deleteCategory.mutate(c.id, { onError: (e) => toast.error(errMsg(e)) })}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

/** Dish Library sections: name in two languages, code, colour, order, staff visibility. */
export function SectionsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { branchId } = useBranch();
  const { data: cats } = useSopCategories();
  const { saveCategory } = useKitchenActions(branchId);
  const [name, setName] = useState("");
  const list = cats ?? [];
  const move = (i: number, by: number) => {
    const a = list[i];
    const b = list[i + by];
    if (!a || !b) return;
    for (const [c, order] of [[a, i + by], [b, i]] as const)
      saveCategory.mutate({ id: c.id, dto: { name: c.name, code: c.code ?? undefined, color: c.color ?? undefined, staffVisible: c.staffVisible, sortOrder: order } });
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle><T s={"Dish Library sections"} /></DialogTitle>
          <DialogDescription><T s={"Sizzlers, Bowls, Wraps… A section switched to “Managers only” is hidden from staff (e.g. recipes not ready yet)."} /></DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            saveCategory.mutate(
              { dto: { name: { en: name.trim() }, color: TONE_CYCLE[list.length % TONE_CYCLE.length], code: name.trim().slice(0, 3).toUpperCase() } },
              { onSuccess: () => setName(""), onError: (e2) => toast.error(errMsg(e2)) },
            );
          }}
        >
          <Input placeholder={tr("New section, e.g. Sizzlers")} aria-label={tr("New section name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <Button type="submit" className="gap-1" disabled={!name.trim()}><Plus className="h-4 w-4" />{" "}<T s={"Add"} /></Button>
        </form>
        <ul className="flex flex-col gap-2">
          {list.map((c, i) => <Row key={c.id + c.sortOrder} c={c} first={i === 0} last={i === list.length - 1} onMove={(by) => move(i, by)} />)}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
