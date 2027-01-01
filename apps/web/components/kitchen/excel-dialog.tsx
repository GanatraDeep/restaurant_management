"use client";

import { T } from "@/lib/i18n/context";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileDown,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBranch } from "@/hooks/use-branch";
import { api, ApiError } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { cn } from "@/lib/utils";

/** Which screen the Excel button is on — decides the sheets in the file. */
export type ExcelScope =
  | "all"
  | "dishes"
  | "costing"
  | "cleaning"
  | "storage"
  | "hygiene"
  | "party"
  | "delivery"
  | "checklists"
  | "amc"
  | "directory";

const SCOPE_TEXT: Record<ExcelScope, { title: string; sheets: string }> = {
  all: {
    title: "Your whole kitchen",
    sheets:
      "Sections, Dishes, Ingredients, Steps, Do & Don't, Sides & Packing, Ingredient Rates, Kitchen Pages, Delivery, Delivery Vehicles, Checklists, AMC & Licences and Vendors",
  },
  dishes: { title: "Dish Library", sheets: "Sections, Dishes, Ingredients, Steps, Do & Don't and Sides & Packing" },
  costing: { title: "Food costing", sheets: "Dishes (menu price), Ingredients, Ingredient Rates and Sides & Packing (costs)" },
  cleaning: { title: "Cleaning & Washing", sheets: "Kitchen Pages (Cleaning)" },
  storage: { title: "Storage", sheets: "Kitchen Pages (Storage)" },
  hygiene: { title: "Hygiene Tips", sheets: "Kitchen Pages (Hygiene)" },
  party: { title: "Party List", sheets: "Kitchen Pages (Party)" },
  delivery: { title: "Delivery & Online", sheets: "Delivery and Delivery Vehicles" },
  checklists: { title: "Checklists", sheets: "Checklists (for this outlet)" },
  amc: { title: "AMC & Licences", sheets: "AMC & Licences (for this outlet)" },
  directory: { title: "Directory", sheets: "Vendors" },
};

interface SheetSummary {
  key: string;
  label: string;
  added: number;
  updated: number;
  unchanged: number;
  addedNames: string[];
  updatedNames: string[];
}
interface ImportResult {
  applied: boolean;
  summary: SheetSummary[];
  errors: { sheet: string; row: number; message: string }[];
  errorCount: number;
  ignoredSheets: string[];
  skippedExamples: number;
}

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

/** The "Excel" button for a kitchen screen: template, current data, and upload with a preview. */
export function ExcelButton({ scope, label = "Excel", className }: { scope: ExcelScope; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1D6F42]/30 bg-[#E8F3EC] px-3.5 text-[13px] font-bold text-[#1D6F42] hover:bg-[#d8ecdf] dark:border-[#7fd1a0]/30 dark:bg-[#15301f] dark:text-[#93dbad]",
          className,
        )}
      >
        <FileSpreadsheet className="h-4 w-4" /> {label}
      </button>
      {open && <ExcelDialog scope={scope} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ExcelDialog({ scope, onClose }: { scope: ExcelScope; onClose: () => void }) {
  const { branchId } = useBranch();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<"template" | "export" | "check" | "save" | null>(null);
  const text = SCOPE_TEXT[scope];
  const qs = `scope=${scope}${branchId ? `&branchId=${branchId}` : ""}`;

  const download = async (kind: "template" | "export") => {
    setBusy(kind);
    try {
      await downloadFile(`/sop/sheets/${kind}?${qs}`, `rasoi-os-${scope}.xlsx`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const send = async (f: File, apply: boolean) => {
    setBusy(apply ? "save" : "check");
    try {
      const r = await api.upload<ImportResult>(`/sop/sheets/import?${qs}${apply ? "&apply=true" : ""}`, f);
      if (apply) {
        const added = r.summary.reduce((n, s) => n + s.added, 0);
        const updated = r.summary.reduce((n, s) => n + s.updated, 0);
        toast.success(`Saved — ${added} added, ${updated} updated`);
        await qc.invalidateQueries({ queryKey: ["sop"] });
        onClose();
      } else setPreview(r);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const pick = (f?: File) => {
    if (!f) return;
    setFile(f);
    setPreview(null);
    void send(f, false);
    if (input.current) input.current.value = "";
  };

  const changes = preview ? preview.summary.reduce((n, s) => n + s.added + s.updated, 0) : 0;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#1D6F42] dark:text-[#93dbad]" />{" "}<T s={"Excel —"} />{" "}{text.title}
          </DialogTitle>
          <DialogDescription><T s={"Sheets:"} />{" "}{text.sheets}.</DialogDescription>
        </DialogHeader>

        <ol className="flex flex-col gap-4">
          <li className="flex flex-col gap-2">
            <p className="text-sm font-semibold"><span className="mr-1.5 text-muted-foreground">1.</span><T s={"Get the file"} /></p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" className="h-auto justify-start gap-2.5 py-2.5 text-left" disabled={!!busy} onClick={() => void download("template")}>
                {busy === "template" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <FileDown className="h-4 w-4 shrink-0 text-[#1D6F42]" />}
                <span className="flex flex-col">
                  <span className="text-sm font-semibold"><T s={"Blank template"} /></span>
                  <span className="text-xs font-normal text-muted-foreground"><T s={"With example rows and help"} /></span>
                </span>
              </Button>
              <Button variant="outline" className="h-auto justify-start gap-2.5 py-2.5 text-left" disabled={!!busy} onClick={() => void download("export")}>
                {busy === "export" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0 text-[#1D6F42]" />}
                <span className="flex flex-col">
                  <span className="text-sm font-semibold"><T s={"Download my data"} /></span>
                  <span className="text-xs font-normal text-muted-foreground"><T s={"What is in Rasoi OS now, to edit"} /></span>
                </span>
              </Button>
            </div>
          </li>

          <li className="flex flex-col gap-2">
            <p className="text-sm font-semibold"><span className="mr-1.5 text-muted-foreground">2.</span><T s={"Fill it in Excel or Google Sheets, then upload"} /></p>
            <input ref={input} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            <Button className="h-11 gap-2 bg-[#1D6F42] text-white hover:bg-[#258a53]" disabled={!!busy} onClick={() => input.current?.click()}>
              {busy === "check" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy === "check" ? "Checking the file…" : file ? "Choose another file" : "Upload filled file (.xlsx)"}
            </Button>
            <p className="text-xs text-muted-foreground">
              <T s={"Matched by English name: existing ones are updated, new ones added, nothing is deleted. You see what will change before anything is saved."} />
            </p>
          </li>
        </ol>

        {preview && (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/40 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-muted-foreground" /> {file?.name}
            </p>
            <div className="flex flex-col gap-1.5">
              {preview.summary.map((s) => (
                <SummaryRow key={s.key} s={s} />
              ))}
            </div>
            {preview.skippedExamples > 0 && (
              <p className="text-xs text-muted-foreground">{preview.skippedExamples}{" "}<T s={"example row"} />{preview.skippedExamples === 1 ? "" : "s"}{" "}<T s={"from the template were skipped."} /></p>
            )}
            {preview.ignoredSheets.length > 0 && (
              <p className="text-xs text-muted-foreground"><T s={"Not imported here:"} />{" "}{preview.ignoredSheets.join(", ")}{" "}<T s={"(use the Excel button on that screen)."} /></p>
            )}
            {preview.errorCount > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-2.5">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-destructive">
                  <AlertTriangle className="h-4 w-4" /> {preview.errorCount} row{preview.errorCount === 1 ? "" : "s"}{" "}<T s={"will be skipped"} />
                </p>
                <ul className="flex max-h-44 flex-col gap-0.5 overflow-y-auto text-xs">
                  {preview.errors.map((e, i) => (
                    <li key={i}>
                      <b>{e.sheet}</b><T s={", row"} />{" "}{e.row}: {e.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button className="gap-1.5 bg-[#AD4670] text-white hover:bg-[#C25F87]" disabled={!changes || !!busy} onClick={() => file && void send(file, true)}>
                {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {changes ? `Save ${changes} change${changes === 1 ? "" : "s"}` : "Nothing to change"}
              </Button>
              <Button variant="ghost" className="gap-1.5" disabled={!!busy} onClick={() => file && void send(file, false)}>
                <RotateCcw className="h-4 w-4" />{" "}<T s={"Check again"} />
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SummaryRow({ s }: { s: SheetSummary }) {
  const [open, setOpen] = useState(false);
  const names = [...s.addedNames.map((n) => ({ n, added: true })), ...s.updatedNames.map((n) => ({ n, added: false }))];
  return (
    <div className="rounded-lg bg-background px-2.5 py-2 text-sm">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen((o) => !o)} disabled={!names.length}>
        <span className="font-medium">{s.label}</span>
        <span className="flex shrink-0 gap-1.5 text-xs font-semibold">
          {s.added > 0 && <span className="rounded-full bg-[#E7F3E8] px-2 py-0.5 text-[#2f7139] dark:bg-[#17301b] dark:text-[#8fd49a]">+{s.added} new</span>}
          {s.updated > 0 && <span className="rounded-full bg-[#FBF0DC] px-2 py-0.5 text-[#9a6f14] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">{s.updated} updated</span>}
          {s.unchanged > 0 && <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">{s.unchanged} same</span>}
          {!s.added && !s.updated && !s.unchanged && <span className="text-muted-foreground">none</span>}
        </span>
      </button>
      {open && names.length > 0 && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {names.map((x, i) => (
            <span key={i}>
              {i > 0 && ", "}
              <span className={x.added ? "text-[#2f7139] dark:text-[#8fd49a]" : "text-[#9a6f14] dark:text-[#f2cd7a]"}>{x.n}</span>
            </span>
          ))}
          {s.added + s.updated > names.length && ` and ${s.added + s.updated - names.length} more`}
        </p>
      )}
    </div>
  );
}
