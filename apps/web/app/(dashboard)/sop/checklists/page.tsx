"use client";

import { T, dual, tr } from "@/lib/i18n/context";

import { ArrowDownToLine, ArrowUpFromLine, Save, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { KitchenHeader } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { ChecklistsTab } from "@/components/sop/checklists-tab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, useKitchenLogs, type LogRow } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { BRAND } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

/** Ledger of items coming in (deliveries) and going out (to an outlet, an event, wastage). */
function DailyLog() {
  const { branchId } = useBranch();
  const can = useKitchenCan();
  const manager = can("logs.delete");
  const [days, setDays] = useState(7);
  const inLog = useKitchenLogs(branchId, "IN", days);
  const outLog = useKitchenLogs(branchId, "OUT", days);
  const { addLog, deleteLog } = useKitchenActions(branchId);
  const [kind, setKind] = useState<"IN" | "OUT">("IN");
  const [item, setItem] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");

  const byDay = useMemo(() => {
    const all = [...(inLog.data ?? []), ...(outLog.data ?? [])].sort((a, b) => b.at.localeCompare(a.at));
    const out = new Map<string, LogRow[]>();
    for (const l of all) {
      const d = new Date(l.at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
      out.set(d, [...(out.get(d) ?? []), l]);
    }
    return [...out.entries()];
  }, [inLog.data, outLog.data]);

  const add = () => {
    if (!item.trim()) return toast.error(tr("Enter the item"));
    addLog.mutate(
      { kind, item: item.trim(), qty: qty.trim() || undefined, note: note.trim() || undefined },
      { onSuccess: () => { setItem(""); setQty(""); setNote(""); toast.success(tr("Saved")); }, onError: (e) => toast.error(errMsg(e)) },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {can("logs.add") && (
      <form className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr("Direction")}>
          {(["IN", "OUT"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={cn("flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold", kind === k ? (k === "IN" ? "bg-[#3D8B49] text-white" : "bg-[#D9825F] text-white") : "bg-secondary text-muted-foreground")}>
              {k === "IN" ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />} {k === "IN" ? dual("Incoming", "आया") : dual("Outgoing", "गया")}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <Input placeholder={dual("Item, e.g. Paneer", "सामान", " / ")} aria-label={tr("Item")} value={item} onChange={(e) => setItem(e.target.value)} maxLength={120} />
          <Input placeholder={tr("Qty, e.g. 5 kg")} aria-label={tr("Quantity")} value={qty} onChange={(e) => setQty(e.target.value)} maxLength={40} />
        </div>
        <div className="flex gap-2">
          <Input placeholder={tr("Note (vendor, bill no., reason…)")} aria-label={tr("Note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          <Button type="submit" className={cn("shrink-0 gap-1.5", BRAND)} disabled={addLog.isPending}><Save className="h-4 w-4" />{" "}<T s={"Save"} /></Button>
        </div>
      </form>
      )}
      <div className="flex gap-1.5">
        {[1, 7, 30].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", days === d ? "border-[#AD4670] bg-[#AD4670] text-white" : "border-border bg-secondary text-muted-foreground")}>
            {d === 1 ? "Today" : `${d} days`}
          </button>
        ))}
      </div>
      {byDay.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground"><T s={"Nothing logged in this period."} /></p>}
      {byDay.map(([day, rows]) => (
        <section key={day} className="flex flex-col gap-1.5">
          <h3 className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{day}</h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {rows.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white", l.kind === "IN" ? "bg-[#3D8B49]" : "bg-[#D9825F]")}>
                  {l.kind === "IN" ? <ArrowDownToLine className="h-3.5 w-3.5" /> : <ArrowUpFromLine className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="font-semibold">{l.item}</b>{l.qty && <span className="font-mono text-[#AD4670]"> · {l.qty}</span>}
                  <span className="block text-xs text-muted-foreground">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {l.byName}{l.note ? ` · ${l.note}` : ""}</span>
                </span>
                {manager && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={tr("Delete entry")} onClick={() => confirm(tr("Delete this entry?")) && deleteLog.mutate(l.id)}><Trash2 className="h-4 w-4" /></Button>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-muted-foreground"><T s={"Saved entries can't be changed by staff — only a manager can remove one."} /></p>
    </div>
  );
}

function ChecklistsPageInner() {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "log" ? "log" : "today";
  const can = useKitchenCan();
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen" title={{ en: "Checklists & Logs", hi: "चेकलिस्ट और लॉग", gu: "ચેકલિસ્ટ્સ અને લોગ્સ", mr: "चेकलिस्ट आणि लॉग" }}
        sub={{ en: "Each tick is saved with who and when. Staff can't untick — they add a note.", hi: "हर टिक नाम और समय के साथ सेव होता है।", gu: "દરેક ટિક કોણ અને ક્યારે સાથે સાચવવામાં આવે છે. સ્ટાફ અનટિક કરી શકતો નથી - તેઓ એક નોંધ ઉમેરે છે.", mr: "प्रत्येक टिक कोण आणि केव्हा जतन केली जाते. कर्मचारी अनटिक करू शकत नाहीत - ते एक टीप जोडतात." }}
        icon="checklists" actions={can("tools.import") ? <ExcelButton scope="checklists" /> : undefined} />
      <div className="inline-flex w-fit rounded-lg bg-secondary p-1" role="tablist">
        {([["today", "Today's checklists"], ["log", "Daily in / out log"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => router.replace(`/sop/checklists${k === "log" ? "?tab=log" : ""}`, { scroll: false })}
            className={cn("rounded-md px-3.5 py-1.5 text-sm font-medium", tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>{l}</button>
        ))}
      </div>
      {tab === "today" ? <ChecklistsTab canManage={can("checklists.edit") || can("checklists.add")} canHistory={can("checklists.history")} /> : <DailyLog />}
    </div>
  );
}

export default function ChecklistsPage() {
  return (
    <Suspense>
      <ChecklistsPageInner />
    </Suspense>
  );
}
