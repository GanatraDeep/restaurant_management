"use client";

import { T } from "@/lib/i18n/context";

import { FileCode2, FileSpreadsheet, FileUp, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExcelDialog } from "@/components/kitchen/excel-dialog";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, type ImportResult } from "@/hooks/use-kitchen";
import { useSopActions } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

/**
 * Bring a whole kitchen in. Excel templates are the everyday way (one sheet
 * per kind of content); a RasoiOS bundle (.json — with photos) or a Kitchen
 * SOP app (.html — its dishes and menu sections) are for moving a kitchen
 * over in one go. Running either twice adds nothing twice.
 */
export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { branchId } = useBranch();
  const { importFile } = useKitchenActions(branchId);
  const ref = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [excel, setExcel] = useState(false);

  const pick = (file?: File) => {
    if (!file) return;
    setResult(null);
    importFile.mutate(file, {
      onSuccess: (r) => {
        setResult(r);
        toast.success(`Imported ${r.dishes} dishes${r.guides ? `, ${r.guides} pages` : ""}`);
      },
      onError: (e) => toast.error(errMsg(e)),
      onSettled: () => {
        if (ref.current) ref.current.value = "";
      },
    });
  };

  const rows: [string, number][] = result
    ? [
        ["Dish Library sections", result.categories],
        ["Dishes", result.dishes],
        ["Photos", result.photos],
        ["Guide pages (cleaning, storage, hygiene, party)", result.guides],
        ["Delivery playbooks", result.playbooks],
        ["Daily checklists", result.checklists],
        ["AMC & licences", result.compliance],
        ["Vendors", result.vendors],
      ]
    : [];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-[#AD4670]" />{" "}<T s={"Import your kitchen"} /></DialogTitle>
          <DialogDescription><T s={"Fill Excel templates, or move a whole kitchen over from a file."} /></DialogDescription>
        </DialogHeader>
        <button
          type="button"
          onClick={() => setExcel(true)}
          className="flex items-start gap-3 rounded-xl border-2 border-[#1D6F42]/40 bg-[#E8F3EC] p-3 text-left hover:bg-[#d8ecdf] dark:bg-[#15301f]"
        >
          <FileSpreadsheet className="mt-0.5 h-6 w-6 shrink-0 text-[#1D6F42] dark:text-[#93dbad]" />
          <span>
            <span className="block font-bold text-[#1D6F42] dark:text-[#93dbad]"><T s={"Excel templates (recommended)"} /></span>
            <span className="block text-sm text-muted-foreground">
              <T s={"Dishes, ingredients, steps, cleaning / storage / hygiene / party pages, delivery, checklists, AMC and vendors — one sheet each. Every screen also has its own Excel button."} />
            </span>
          </span>
        </button>
        <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><FileCode2 className="h-4 w-4 text-muted-foreground" />{" "}<T s={"Rasoi OS bundle (.json) or Kitchen SOP app (.html)"} /></p>
          <p className="text-xs text-muted-foreground">
            <T s={"Dishes come with their photos, Jain versions, accompaniments and packaging. Anything already here (same name) is skipped, so it is safe to run again."} />
          </p>
          <input ref={ref} type="file" accept=".json,.html,.htm,application/json,text/html" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <Button variant="outline" className="gap-2" disabled={importFile.isPending} onClick={() => ref.current?.click()}>
            <FileUp className="h-4 w-4" /> {importFile.isPending ? "Importing… (photos take a moment)" : "Choose .json or .html file"}
          </Button>
        </div>
        {result && (
          <div className="flex flex-col gap-1 rounded-lg bg-secondary/50 p-3 text-sm">
            {rows.filter(([, n]) => n > 0).map(([k, n]) => (
              <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><b>{n}</b></div>
            ))}
            {result.skipped > 0 && <p className="text-xs text-muted-foreground">{result.skipped}{" "}<T s={"dishes were already here and were skipped."} /></p>}
            {result.errors.length > 0 && (
              <ul className="mt-1 list-disc pl-4 text-xs text-destructive">
                {result.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
      {excel && <ExcelDialog scope="all" onClose={() => { setExcel(false); onClose(); }} />}
    </Dialog>
  );
}

/** One tap: starter sections, guides, delivery playbooks, checklists and AMC list. */
export function useStarterSetup() {
  const { branchId } = useBranch();
  const k = useKitchenActions(branchId);
  const s = useSopActions(branchId);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const results = await Promise.all([
        k.importCategories.mutateAsync(),
        k.importGuides.mutateAsync(undefined),
        s.importPlaybooks.mutateAsync(),
        branchId ? s.importChecklists.mutateAsync() : Promise.resolve({ added: 0 }),
        branchId ? s.importCompliance.mutateAsync() : Promise.resolve({ added: 0 }),
      ]);
      const added = results.reduce((n, r) => n + r.added, 0);
      toast.success(added ? `Added ${added} starter items — change them to match your kitchen` : "You already have the starter content");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

export function SetupCard({ onImport }: { onImport: () => void }) {
  const starter = useStarterSetup();
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#E9D8AE] bg-[#FBF3E3] p-4 dark:border-[#5a4517] dark:bg-[#2b2210]">
      <div>
        <p className="font-bold text-[#6B4E12] dark:text-[#f2cd7a]"><T s={"Set up your kitchen"} /></p>
        <p className="text-sm text-[#8A6D1E] dark:text-[#e3c47f]">
          <T s={"Start from the starter library (sections, cleaning & hygiene pages, delivery playbooks, daily checklists, AMC list), or bring in your own kitchen with the Excel templates."} />
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="gap-1.5 bg-[#AD4670] text-white hover:bg-[#C25F87]" disabled={starter.busy} onClick={() => void starter.run()}>
          <Sparkles className="h-4 w-4" /> {starter.busy ? "Adding…" : "Add the starter library"}
        </Button>
        <Button variant="outline" className="gap-1.5" onClick={onImport}><FileSpreadsheet className="h-4 w-4" />{" "}<T s={"Import (Excel or file)"} /></Button>
      </div>
    </div>
  );
}
