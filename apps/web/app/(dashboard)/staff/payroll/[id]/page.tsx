"use client";

import { T, tr } from "@/lib/i18n/context";

import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileText, Lock, Plus, Printer, RefreshCw, Trash2, Unlock, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { BackButton, EmptyState } from "@/components/kitchen/kit";
import { errMsg, fmtDate, money, n, Panel, PAY_TYPE, RunStatus, selectCls, Stat } from "@/components/payroll/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { usePayRun, usePayrollActions, type PayAdjustment, type PayLine, type PayRunDetail } from "@/hooks/use-payroll";
import { columnTotals, payrollCsv, reportColumns, ymd, type ReportLine } from "@/lib/payroll";
import { cn } from "@/lib/utils";

const toReport = (l: PayLine): ReportLine => ({
  name: l.employee.name,
  code: l.employee.code,
  designation: l.employee.designation,
  payType: PAY_TYPE[l.payType].label,
  rate: n(l.rate),
  payableDays: n(l.payableDays),
  presentDays: l.presentDays,
  hours: n(l.hours),
  overtimeHours: n(l.overtimeHours),
  earnings: l.earnings,
  deductionItems: l.deductionItems,
  employer: l.employer,
  gross: n(l.gross),
  deductions: n(l.deductions),
  net: n(l.net),
  employerCost: n(l.employerCost),
  bankAccount: l.employee.bankAccount,
  ifsc: l.employee.ifsc,
  upiId: l.employee.upiId,
});

function Adjustments({ run, line }: { run: PayRunDetail; line: PayLine }) {
  const { branchId } = useBranch();
  const { setAdjustments } = usePayrollActions(branchId);
  const [rows, setRows] = useState<PayAdjustment[]>(line.adjustments);
  const save = (next: PayAdjustment[]) =>
    setAdjustments.mutate(
      { runId: run.id, lineId: line.id, adjustments: next.filter((r) => r.label.trim() && r.amount > 0) },
      { onSuccess: () => toast.success(tr("Recalculated")), onError: (e) => toast.error(errMsg(e)) },
    );
  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground"><T s={"One-off changes for this payroll"} /></p>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <Input value={r.label} placeholder={tr("Reason, e.g. Festival gift")} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <select className={selectCls} value={r.kind} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, kind: e.target.value as PayAdjustment["kind"] } : x)))}>
            <option value="EARNING">{tr("Add")}</option>
            <option value="DEDUCTION">{tr("Take off")}</option>
          </select>
          <Input type="number" min={0} className="w-28" value={r.amount || ""} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))} />
          <Button variant="ghost" size="icon" aria-label={tr("Remove")} onClick={() => setRows(rows.filter((_, j) => j !== i))}><X /></Button>
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => setRows([...rows, { label: "", kind: "EARNING", amount: 0 }])}><Plus />{" "}<T s={"Add"} /></Button>
        {JSON.stringify(rows) !== JSON.stringify(line.adjustments) && (
          <Button size="sm" onClick={() => save(rows)} disabled={setAdjustments.isPending}><T s={"Save & recalculate"} /></Button>
        )}
      </div>
    </div>
  );
}

function LineDetail({ run, line }: { run: PayRunDetail; line: PayLine }) {
  const { branchId } = useBranch();
  const { removeLine } = usePayrollActions(branchId);
  const a = line.attendance;
  const list = (title: string, items: PayLine["earnings"], total?: number) => (
    <div>
      <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{title}</p>
      {items.length === 0 && <p className="text-xs text-muted-foreground"><T s={"None"} /></p>}
      {items.map((i, k) => (
        <div key={k} className="flex justify-between gap-2 py-0.5 text-[13px]">
          <span>{i.label}{i.note && <span className="block text-[11px] text-muted-foreground">{i.note}</span>}</span>
          <span className="tabular-nums">{money(i.amount)}</span>
        </div>
      ))}
      {total !== undefined && <div className="mt-1 flex justify-between border-t border-border pt-1 text-[13px] font-bold"><span><T s={"Total"} /></span><span className="tabular-nums">{money(total)}</span></div>}
    </div>
  );
  return (
    <div className="flex flex-col gap-4 bg-secondary/30 px-4 py-4">
      <p className="text-xs text-muted-foreground">
        {a.present}{" "}<T s={"present ·"} />{" "}{a.paidLeave}{" "}<T s={"paid leave ·"} />{" "}{a.holiday}{" "}<T s={"holiday ·"} />{" "}{a.weeklyOff}{" "}<T s={"weekly off ·"} />{" "}{a.unpaidLeave}{" "}<T s={"unpaid leave ·"} />{" "}{a.absent} absent
        {a.noPunch ? ` · ${a.noPunch} with no punch` : ""}
        {a.notEmployed ? ` · ${a.notEmployed} not employed yet / left` : ""}
      </p>
      <div className="grid gap-5 md:grid-cols-3">
        {list("Earnings", line.earnings, n(line.gross))}
        {list("Deductions", line.deductionItems, n(line.deductions))}
        {list("Restaurant also pays", line.employer)}
      </div>
      {run.status === "DRAFT" && <Adjustments run={run} line={line} />}
      <div className="flex flex-wrap gap-2 print:hidden">
        <Link href={`/staff/payslip/${line.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><FileText />{" "}<T s={"Payslip"} /></Link>
        <Link href={`/staff/people/${line.employeeId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}><T s={"Staff profile"} /></Link>
        {run.status === "DRAFT" && run.lines.length > 1 && (
          <Button variant="ghost" size="sm" onClick={() => confirm(`Take ${line.employee.name} out of this payroll?`) && removeLine.mutate({ runId: run.id, lineId: line.id }, { onError: (e) => toast.error(errMsg(e)) })}>
            <Trash2 />{" "}<T s={"Leave out of this payroll"} />
          </Button>
        )}
      </div>
    </div>
  );
}

function PaidDialog({ run, onClose }: { run: PayRunDetail; onClose: () => void }) {
  const { branchId } = useBranch();
  const { markPaid } = usePayrollActions(branchId);
  const [via, setVia] = useState("Bank transfer");
  const [on, setOn] = useState(ymd(new Date()));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle><T s={"Mark"} />{" "}{money(run.totalNet)}{" "}<T s={"as paid"} /></DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3 text-sm">
          <select className={selectCls} value={via} onChange={(e) => setVia(e.target.value)}>
            {["Bank transfer", "UPI", "Cash", "Cheque", "Mixed"].map((v) => <option key={v}>{v}</option>)}
          </select>
          <Input type="date" value={on} onChange={(e) => setOn(e.target.value)} />
          <Button onClick={() => markPaid.mutate({ id: run.id, paidVia: via, paidOn: on }, { onSuccess: () => { toast.success(tr("Marked as paid")); onClose(); }, onError: (e) => toast.error(errMsg(e)) })} disabled={markPaid.isPending}>
            <CheckCircle2 />{" "}<T s={"Mark paid"} />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function PayRunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { branchId } = useBranch();
  const { data: run, isLoading } = usePayRun(branchId, id);
  const act = usePayrollActions(branchId);
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  if (isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  if (!run) return <EmptyState title={tr("Payroll not found")} />;

  const lines = run.lines.map(toReport);
  const cols = reportColumns(lines);
  const tot = { e: columnTotals(lines, "earnings"), d: columnTotals(lines, "deductionItems"), r: columnTotals(lines, "employer") };
  const warnings = run.lines.flatMap((l) => l.warnings.map((w) => ({ who: l.employee.name, w })));
  const draft = run.status === "DRAFT";
  const ok = (msg: string) => ({ onSuccess: () => toast.success(msg), onError: (e: unknown) => toast.error(errMsg(e)) });

  const csv = () => {
    const blob = new Blob(["\ufeff" + payrollCsv(lines)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${run.name.replace(/[^\w-]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="print:hidden"><BackButton href="/staff/payroll" label={tr("All payrolls")} /></div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground"><T s={"Payroll report"} /></p>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight">{run.name} <RunStatus status={run.status} /></h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {fmtDate(run.periodStart, true)} – {fmtDate(run.periodEnd, true)}
            {run.finalizedAt ? ` · finalized ${fmtDate(run.finalizedAt)}` : ""}
            {run.paidAt ? ` · paid ${fmtDate(run.paidAt)}${run.paidVia ? ` by ${run.paidVia}` : ""}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {draft && <Button variant="outline" onClick={() => act.recalculate.mutate(run.id, ok("Recalculated from the latest punches and pay"))} disabled={act.recalculate.isPending}><RefreshCw />{" "}<T s={"Recalculate"} /></Button>}
          {draft && (
            <Button onClick={() => confirm(tr("Finalize? Advances, bonuses and fines in it are marked as settled. You can reopen it later.")) && act.finalize.mutate(run.id, ok("Finalized"))} disabled={act.finalize.isPending}>
              <Lock />{" "}<T s={"Finalize"} />
            </Button>
          )}
          {run.status === "FINALIZED" && <Button onClick={() => setPaying(true)}><Wallet />{" "}<T s={"Mark paid"} /></Button>}
          {!draft && <Button variant="outline" onClick={() => confirm(tr("Reopen as a draft? Settled advances, bonuses and fines go back to open.")) && act.reopen.mutate(run.id, ok("Reopened as a draft"))}><Unlock />{" "}<T s={"Reopen"} /></Button>}
          <Button variant="outline" onClick={csv}><Download />{" "}<T s={"CSV"} /></Button>
          <Button variant="outline" onClick={() => window.print()}><Printer />{" "}<T s={"Print report"} /></Button>
          <Link href={`/staff/payroll/${run.id}/payslips`} className={buttonVariants({ variant: "outline" })}><FileText />{" "}<T s={"All payslips"} /></Link>
          {draft && (
            <Button variant="ghost" aria-label={tr("Delete payroll")} onClick={() => confirm(tr("Delete this draft payroll?")) && act.deleteRun.mutate(run.id, { onSuccess: () => router.push("/staff/payroll"), onError: (e) => toast.error(errMsg(e)) })}>
              <Trash2 />
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <Stat label={tr("Staff")} value={run.lines.length} />
        <Stat label={tr("Gross pay")} value={money(run.totalGross)} />
        <Stat label={tr("Deductions")} value={money(run.totalDeductions)} />
        <Stat label={tr("Net to pay")} value={money(run.totalNet)} tone="good" />
        <Stat label={tr("Cost to restaurant")} value={money(run.totalEmployerCost)} sub="gross + employer PF / ESI" />
      </div>

      {warnings.length > 0 && (
        <div className="rounded-2xl border border-[#e7c66a] bg-[#FBF0DC] p-4 text-sm text-[#5e4405] dark:border-[#6b5414] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">
          <p className="mb-1 flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4" /> {draft ? "Check before finalizing" : "Notes from the calculation"}</p>
          <ul className="list-disc pl-5">
            {warnings.map((w, i) => <li key={i}><b>{w.who}:</b> {w.w}</li>)}
          </ul>
          {draft && <p className="mt-1 text-xs"><T s={"Fix punches in"} />{" "}<Link href="/staff/attendance" className="font-semibold underline"><T s={"Attendance"} /></Link><T s={", then Recalculate."} /></p>}
        </div>
      )}

      <Panel title={tr("Everyone")} sub={tr("Tap a row for the full breakdown")} className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead className="bg-secondary/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5"><T s={"Staff"} /></th>
              <th className="px-2 py-2.5"><T s={"Pay"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Paid days"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Hours (OT)"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Gross"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Deductions"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Net pay"} /></th>
              <th className="px-2 py-2.5 text-right"><T s={"Cost"} /></th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {run.lines.map((l) => (
              <FragmentRow key={l.id} line={l} run={run} open={open === l.id} toggle={() => setOpen(open === l.id ? null : l.id)} />
            ))}
          </tbody>
          <tfoot className="border-t-2 border-border font-extrabold">
            <tr>
              <td className="px-4 py-2.5" colSpan={2}><T s={"Total"} /></td>
              <td className="px-2 text-right tabular-nums">{lines.reduce((s, l) => s + l.payableDays, 0)}</td>
              <td className="px-2 text-right tabular-nums">{Math.round(lines.reduce((s, l) => s + l.hours, 0) * 100) / 100}</td>
              <td className="px-2 text-right tabular-nums">{money(run.totalGross)}</td>
              <td className="px-2 text-right tabular-nums">{money(run.totalDeductions)}</td>
              <td className="px-2 text-right tabular-nums">{money(run.totalNet)}</td>
              <td className="px-2 text-right tabular-nums">{money(run.totalEmployerCost)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </Panel>

      <div className="grid gap-5 md:grid-cols-3">
        {([
          ["Earnings", cols.earnings, tot.e],
          ["Deductions", cols.deductions, tot.d],
          ["Restaurant also pays", cols.employer, tot.r],
        ] as const).map(([title, cs, t]) => (
          <Panel key={title} title={title} sub={tr("Totals for everyone")}>
            {cs.length === 0 && <p className="text-sm text-muted-foreground"><T s={"None"} /></p>}
            {cs.map((c) => (
              <div key={c.code} className="flex justify-between py-1 text-sm">
                <span>{c.label}</span>
                <span className="font-semibold tabular-nums">{money(t.get(c.code) ?? 0)}</span>
              </div>
            ))}
          </Panel>
        ))}
      </div>
      {paying && <PaidDialog run={run} onClose={() => setPaying(false)} />}
    </div>
  );
}

function FragmentRow({ line: l, run, open, toggle }: { line: PayLine; run: PayRunDetail; open: boolean; toggle: () => void }) {
  return (
    <>
      <tr onClick={toggle} className={cn("cursor-pointer border-t border-border hover:bg-secondary/40", open && "bg-secondary/40")}>
        <td className="px-4 py-2.5">
          <p className="flex items-center gap-1.5 font-bold">
            {l.employee.name}
            {l.warnings.length > 0 && <AlertTriangle className="h-3.5 w-3.5 text-[#b8860b]" aria-label={tr("Has warnings")} />}
          </p>
          <p className="text-[11px] text-muted-foreground">{l.employee.designation ?? ""}</p>
        </td>
        <td className="px-2 text-xs text-muted-foreground">{money(l.rate)}{PAY_TYPE[l.payType].unit}</td>
        <td className="px-2 text-right tabular-nums">{n(l.payableDays)}<span className="text-muted-foreground">/{l.periodDays}</span></td>
        <td className="px-2 text-right tabular-nums">{n(l.hours)}{n(l.overtimeHours) ? <span className="text-muted-foreground"> ({n(l.overtimeHours)})</span> : ""}</td>
        <td className="px-2 text-right tabular-nums">{money(l.gross)}</td>
        <td className="px-2 text-right tabular-nums text-[#a9534b] dark:text-[#f0aaa3]">{n(l.deductions) ? `−${money(l.deductions)}` : "—"}</td>
        <td className="px-2 text-right font-extrabold tabular-nums">{money(l.net)}</td>
        <td className="px-2 text-right tabular-nums text-muted-foreground">{money(l.employerCost)}</td>
        <td className="pr-3"><ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} /></td>
      </tr>
      {open && (
        <tr>
          <td colSpan={9} className="p-0"><LineDetail run={run} line={l} /></td>
        </tr>
      )}
    </>
  );
}
