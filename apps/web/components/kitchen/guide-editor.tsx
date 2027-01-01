"use client";

import { T, tr } from "@/lib/i18n/context";

import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { GUIDE_KINDS, type KitchenGuideDto, type LText } from "@nodedr-restaurant/types";
import { LTextField, NATIVE_SELECT, toLText, type LDraft } from "@/components/sop/ltext-field";
import { PhotoList } from "@/components/sop/sop-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, type GuideRow } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { TONES, type Tone } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<(typeof GUIDE_KINDS)[number], string> = {
  STEPS: "Numbered steps",
  POINTS: "Bullet points (with optional headings)",
  TABLE: "Table: item + note (storage)",
  CHECKLIST: "Tick list with quantities (party list)",
  LOG: "Dated log (oil change)",
};

function LList({ label, items, onChange, multiline }: { label: string; items: LDraft[]; onChange: (v: LDraft[]) => void; multiline?: boolean }) {
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const n = [...items];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1" onClick={() => onChange([...items, {}])}><Plus className="h-3.5 w-3.5" />{" "}<T s={"Add"} /></Button>
      </div>
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <span className="mt-2 w-5 shrink-0 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
          <div className="flex-1"><LTextField label={`${label} ${i + 1}`} value={it} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} lang2="hi" multiline={multiline} /></div>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Move up")} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Move down")} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
    </div>
  );
}

type GroupDraft = { name: LDraft; items: LDraft[] };

/** Add / edit one guide page (cleaning topic, storage table, hygiene tab, party list). */
export function GuideEditor({ section, guide, onClose }: { section: KitchenGuideDto["section"]; guide?: GuideRow; onClose: () => void }) {
  const { branchId } = useBranch();
  const { saveGuide } = useKitchenActions(branchId);
  const defaultKind: KitchenGuideDto["kind"] = section === "STORAGE" ? "TABLE" : section === "PARTY" ? "CHECKLIST" : section === "CLEANING" ? "STEPS" : "POINTS";
  const [kind, setKind] = useState<KitchenGuideDto["kind"]>(guide?.kind ?? defaultKind);
  const [title, setTitle] = useState<LDraft>(guide?.title ?? {});
  const [color, setColor] = useState<string>(guide?.color ?? "sage");
  const [frequency, setFrequency] = useState<LDraft>(guide?.frequency ?? {});
  const [target, setTarget] = useState<LDraft>(guide?.target ?? {});
  const [featured, setFeatured] = useState(!!guide?.featured);
  const [points, setPoints] = useState<LDraft[]>(guide?.points ?? [{}]);
  const [groups, setGroups] = useState<GroupDraft[]>(guide?.groups ?? []);
  const [rows, setRows] = useState<{ item: LDraft; notes: LDraft }[]>(guide?.rows.map((r) => ({ item: r.item, notes: r.notes ?? {} })) ?? []);
  const [doList, setDoList] = useState<LDraft[]>(guide?.doList ?? []);
  const [dontList, setDontList] = useState<LDraft[]>(guide?.dontList ?? []);
  const [photos, setPhotos] = useState<string[]>(guide?.photos ?? []);
  const lts = (l: LDraft[]) => l.map(toLText).filter((x): x is LText => !!x);

  const save = () => {
    const tl = toLText(title);
    if (!tl) return toast.error(tr("Give the page a title"));
    const dto: KitchenGuideDto = {
      section,
      kind,
      title: tl,
      color,
      frequency: toLText(frequency) ?? undefined,
      target: toLText(target) ?? undefined,
      featured,
      points: lts(points),
      groups: groups.flatMap((g) => {
        const name = toLText(g.name);
        return name ? [{ name, items: lts(g.items) }] : [];
      }),
      rows: rows.flatMap((r) => {
        const item = toLText(r.item);
        return item ? [{ item, notes: toLText(r.notes) ?? undefined }] : [];
      }),
      doList: lts(doList),
      dontList: lts(dontList),
      logKind: kind === "LOG" ? guide?.logKind ?? "OIL" : undefined,
      photos,
    };
    saveGuide.mutate(
      { id: guide?.id, dto },
      { onSuccess: () => { toast.success(tr("Page saved")); onClose(); }, onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save") },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{guide ? "Edit page" : "New page"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label><T s={"Title"} /></Label>
            <LTextField label={tr("Title")} value={title} onChange={setTitle} lang2="hi" placeholder={tr("Leafy Greens & Herbs")} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <T s={"Page type"} />
              <select className={NATIVE_SELECT} value={kind} onChange={(e) => setKind(e.target.value as KitchenGuideDto["kind"])}>
                {GUIDE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
            </label>
            <div className="flex flex-col gap-1.5 text-sm">
              <T s={"Colour"} />
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr("Colour")}>
                {(Object.keys(TONES) as Tone[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={color === k} aria-label={k} onClick={() => setColor(k)}
                    className={cn("h-6 w-6 rounded-full border-2", TONES[k].tile, color === k ? "border-foreground" : "border-border")} />
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label><T s={"How often to check (optional)"} /></Label>
            <LTextField label={tr("Frequency")} value={frequency} onChange={setFrequency} lang2="hi" placeholder={tr("Check daily — end of day")} />
          </div>
          {kind === "TABLE" && (
            <div className="flex flex-col gap-1.5">
              <Label><T s={"Target (optional)"} /></Label>
              <LTextField label={tr("Target")} value={target} onChange={setTarget} lang2="hi" placeholder={tr("Target 1–4°C")} />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={featured} onCheckedChange={setFeatured} />{" "}<T s={"Show as a big tile at the top"} />
          </label>

          {(kind === "STEPS" || kind === "POINTS") && <LList label={kind === "STEPS" ? "Step" : "Point"} items={points} onChange={setPoints} multiline />}
          {(kind === "POINTS" || kind === "CHECKLIST") && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <Label>{kind === "CHECKLIST" ? "Groups of items" : "Sections with a heading"}</Label>
                <Button type="button" size="sm" variant="outline" className="h-8 gap-1" onClick={() => setGroups((g) => [...g, { name: {}, items: [{}] }])}><Plus className="h-3.5 w-3.5" />{" "}<T s={"Add group"} /></Button>
              </div>
              {groups.map((g, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1"><LTextField label={`Group ${i + 1} name`} value={g.name} onChange={(name) => setGroups((l) => l.map((x, j) => (j === i ? { ...x, name } : x)))} lang2="hi" placeholder={tr("Equipment")} /></div>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label={`Remove group ${i + 1}`} onClick={() => setGroups((l) => l.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <LList label={tr("Item")} items={g.items} onChange={(items) => setGroups((l) => l.map((x, j) => (j === i ? { ...x, items } : x)))} />
                </div>
              ))}
            </div>
          )}
          {kind === "TABLE" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label><T s={"Rows"} /></Label>
                <Button type="button" size="sm" variant="outline" className="h-8 gap-1" onClick={() => setRows((r) => [...r, { item: {}, notes: {} }])}><Plus className="h-3.5 w-3.5" />{" "}<T s={"Add row"} /></Button>
              </div>
              {rows.map((r, i) => (
                <div key={i} className="flex flex-col gap-1.5 rounded-lg border border-border p-2.5">
                  <LTextField label={`Row ${i + 1} item`} value={r.item} onChange={(item) => setRows((l) => l.map((x, j) => (j === i ? { ...x, item } : x)))} lang2="hi" placeholder={tr("Cut vegetables")} />
                  <div className="flex items-start gap-2">
                    <div className="flex-1"><LTextField label={`Row ${i + 1} note`} value={r.notes} onChange={(notes) => setRows((l) => l.map((x, j) => (j === i ? { ...x, notes } : x)))} lang2="hi" placeholder={tr("Labelled box, FIFO")} /></div>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label={`Remove row ${i + 1}`} onClick={() => setRows((l) => l.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {kind === "CHECKLIST" && (
            <>
              <LList label={tr("Do")} items={doList} onChange={setDoList} />
              <LList label={tr("Don't")} items={dontList} onChange={setDontList} />
            </>
          )}
          {kind === "LOG" && <p className="rounded-lg bg-secondary/50 p-3 text-sm text-muted-foreground"><T s={"Staff add dated entries on the page (oil changes); the last ones are kept with who logged them."} /></p>}
          <PhotoList label={tr("Photos")} photos={photos} onChange={setPhotos} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button className="gap-1.5" onClick={save} disabled={saveGuide.isPending}><Save className="h-4 w-4" /> {saveGuide.isPending ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
