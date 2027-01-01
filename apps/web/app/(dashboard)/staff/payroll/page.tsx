"use client";

import { T, tr } from "@/lib/i18n/context";

import { CalendarRange, ChevronRight, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, KitchenHeader } from "@/components/kitchen/kit";
import { errMsg, Field, fmtDate, money, Panel, RunStatus } from "@/components/payroll/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useEmployees, usePayRuns, usePayrollActions, type PayRunDetail } from "@/hooks/use-payroll";
import { presetRange, type RangePreset } from "@/lib/payroll";
import { cn } from "@/lib/utils";

const PRESETS: { key: RangePreset; label: string }[] = [
  { key: "lastMonth", label: "Last month" },
  { key: "thisMonth", label: "This month" },
  { key: "lastWeek", label: "Last week" },
  { key: "thisWeek", label: "This week" },
  { key: "yesterday", label: "Yesterday" },
  { key: "today", label: "Today" },
];

function NewRun({ branchId }: { branchId: string | null }) {
  const router = useRouter();
  const [preset, setPreset] = useState<RangePreset | "custom">("lastMonth");
  const [range, setRange] = useState(() => presetRange("lastMonth"));
  const [name, setName] = useState("");
  const [roundNet, setRoundNet] = useState(true);
  const [pick, setPick] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const { data: staff } = useEmployees(branchId);
  const { createRun } = usePayrollActions(branchId);
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;

  const choose = (p: RangePreset) => {
    setPreset(p);
    setRange(presetRange(p));
  };
  const run = () => {
    if (range.to < range.from) return toast.error(tr("End date is before the start date"));
    if (pick && !chosen.length) return toast.error(tr("Pick at least one person"));
    createRun.mutate(
      { periodStart: range.from, periodEnd: range.to, name: name.trim() || undefined, roundNet, employeeIds: pick ? chosen : undefined },
      {
        onSuccess: (r) => {
          toast.success(tr("Payroll calculated — check it, then finalize"));
          router.push(`/staff/payroll/${(r as PayRunDetail).id}`);
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <Panel title={tr("Run payroll")} sub={tr("Works out pay from punches, leave, the pay structure, advances, bonuses and fines. It stays a draft until you finalize it.")}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.key} type="button" onClick={() => choose(p.key)}
              className={cn("rounded-full border px-3 py-1.5 text-xs font-bold", preset === p.key ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-secondary")}>
              {p.label}
            </button>
          ))}
          <button type="button" onClick={() => setPreset("custom")}
            className={cn("flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold", preset === "custom" ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-secondary")}>
            <CalendarRange className="h-3.5 w-3.5" />{" "}<T s={"Custom dates"} />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr]">
          <Field label={tr("From")}><Input type="date" value={range.from} onChange={(e) => { setPreset("custom"); setRange({ ...range, from: e.target.value }); }} /></Field>
          <Field label={tr("To")}><Input type="date" value={range.to} onChange={(e) => { setPreset("custom"); setRange({ ...range, to: e.target.value }); }} /></Field>
          <Field label={tr("Name (optional)")} hint="e.g. Salary November, Daily wages 24 Dec"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Named from the dates")} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
          <label className="flex items-center gap-2"><Switch checked={roundNet} onCheckedChange={setRoundNet} />{" "}<T s={"Round net pay to the rupee"} /></label>
          <label className="flex items-center gap-2"><Switch checked={pick} onCheckedChange={setPick} />{" "}<T s={"Only some staff"} /></label>
        </div>
        {pick && (
          <div className="flex flex-wrap gap-1.5">
            {staff?.map((s) => {
              const on = chosen.includes(s.id);
              return (
                <button key={s.id} type="button" onClick={() => setChosen(on ? chosen.filter((x) => x !== s.id) : [...chosen, s.id])}
                  className={cn("rounded-full border px-3 py-1 text-xs font-semibold", on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground")}>
                  {s.name}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-sm text-muted-foreground">
            {fmtDate(range.from, true)} – {fmtDate(range.to, true)} · <b className="text-foreground">{days} day{days === 1 ? "" : "s"}</b> · {pick ? chosen.length : (staff?.length ?? 0)} staff
          </p>
          <Button onClick={run} disabled={createRun.isPending}><Play />{" "}<T s={"Calculate payroll"} /></Button>
        </div>
      </div>
    </Panel>
  );
}

export default function PayrollPage() {
  const { branchId } = useBranch();
  const { data: runs, isLoading } = usePayRuns(branchId);
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        eyebrow="Staff & Payroll"
        icon="payroll"
        title={{ en: "Payroll & Payslips", hi: "पेरोल और पे-स्लिप", gu: "પેરોલ અને પેસ્લિપ્સ", mr: "वेतन आणि पेस्लिप्स" }}
        sub={{ en: "Monthly, weekly, daily or any dates — with a full report and a payslip for everyone", hi: "महीना, हफ़्ता, दिन या कोई भी तारीख़ — पूरी रिपोर्ट और पे-स्लिप", gu: "માસિક, સાપ્તાહિક, દૈનિક અથવા કોઈપણ તારીખો — સંપૂર્ણ રિપોર્ટ અને દરેક માટે પેસ્લિપ સાથે", mr: "मासिक, साप्ताहिक, दैनिक किंवा कोणत्याही तारखा — संपूर्ण अहवाल आणि प्रत्येकासाठी पेस्लिपसह" }}
      />
      <NewRun branchId={branchId} />
      <Panel title={tr("Past payrolls")}>
        {isLoading ? (
          <Skeleton className="h-24" />
        ) : !runs?.length ? (
          <EmptyState title={tr("No payroll yet")} sub={tr("Pick dates above and calculate your first payroll.")} />
        ) : (
          <div className="divide-y divide-border">
            {runs.map((r) => (
              <Link key={r.id} href={`/staff/payroll/${r.id}`} className="flex items-center gap-3 py-3 hover:bg-secondary/40">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{r.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(r.periodStart, true)} – {fmtDate(r.periodEnd, true)} · {r._count?.lines ?? 0} staff
                    {r.paidAt ? ` · paid ${fmtDate(r.paidAt)}${r.paidVia ? ` by ${r.paidVia}` : ""}` : ""}
                  </p>
                </div>
                <RunStatus status={r.status} />
                <div className="w-32 text-right">
                  <p className="font-extrabold tabular-nums">{money(r.totalNet)}</p>
                  <p className="text-[11px] text-muted-foreground"><T s={"net pay"} /></p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
