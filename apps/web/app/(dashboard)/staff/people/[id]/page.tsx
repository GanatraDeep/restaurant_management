"use client";

import { T, tr } from "@/lib/i18n/context";

import { FileText, KeyRound, Pencil, Plus, Trash2, UserX } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, KitchenHeader } from "@/components/kitchen/kit";
import { EmployeeDialog } from "@/components/payroll/employee-form";
import { ResetPasswordDialog } from "@/components/settings/reset-password-dialog";
import { errMsg, Field, fmtDate, LEDGER_TYPE, money, n, Panel, PAY_TYPE, RunStatus, selectCls, Stat, WEEKDAYS } from "@/components/payroll/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useEmployee, usePayrollActions, type EmpLedgerType } from "@/hooks/use-payroll";
import { ymd } from "@/lib/payroll";
import { cn } from "@/lib/utils";

type NewType = Exclude<EmpLedgerType, "RECOVERY">;

function LedgerForm({ employeeId, branchId }: { employeeId: string; branchId: string | null }) {
  const { addLedger } = usePayrollActions(branchId);
  const [f, setF] = useState({ type: "ADVANCE" as NewType, amount: "", installment: "", date: ymd(new Date()), note: "" });
  const submit = () => {
    const amount = Number(f.amount);
    if (!(amount > 0)) return toast.error(tr("Enter an amount"));
    addLedger.mutate(
      { employeeId, type: f.type, amount, date: f.date, note: f.note || null, installment: f.type === "ADVANCE" && f.installment ? Number(f.installment) : null },
      {
        onSuccess: () => {
          toast.success(`${LEDGER_TYPE[f.type].label} of ${money(amount)} saved`);
          setF({ ...f, amount: "", installment: "", note: "" });
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-secondary/50 p-3">
      <div className="grid gap-2 sm:grid-cols-[1.3fr_0.8fr_0.9fr_1fr]">
        <Field label={tr("What")}>
          <select className={selectCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as NewType })}>
            {(["ADVANCE", "BONUS", "DUE", "FINE", "OTHER_EARNING", "OTHER_DEDUCTION"] as const).map((t) => (
              <option key={t} value={t}>{LEDGER_TYPE[t].label}</option>
            ))}
          </select>
        </Field>
        <Field label={tr("Amount ₹")}><Input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={tr("Date")}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        {f.type === "ADVANCE" ? (
          <Field label={tr("Take back per payroll ₹")} hint={tr("Blank = all at the next payroll")}>
            <Input type="number" min={1} value={f.installment} onChange={(e) => setF({ ...f, installment: e.target.value })} placeholder={tr("All")} />
          </Field>
        ) : (
          <div />
        )}
      </div>
      <div className="flex gap-2">
        <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={tr("Note (shows on the payslip)")} />
        <Button onClick={submit} disabled={addLedger.isPending}><Plus />{" "}<T s={"Add"} /></Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{LEDGER_TYPE[f.type].hint}</p>
    </div>
  );
}

export default function EmployeePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { branchId } = useBranch();
  const { data: e, isLoading } = useEmployee(branchId, id);
  const { deleteLedger, deleteEmployee } = usePayrollActions(branchId);
  const [editing, setEditing] = useState(false);
  const [resetPw, setResetPw] = useState(false);
  const { data: me } = useCurrentUser();
  const canManageLogins = hasPermission(me?.user, "users.manage");

  if (isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  if (!e) return <EmptyState title={tr("Not found")} sub={tr("This staff member may have been removed.")} />;

  const remove = () => {
    if (!confirm(`Remove ${e.name}? People with payslips are kept but marked as left.`)) return;
    deleteEmployee.mutate(e.id, {
      onSuccess: (r) => {
        toast.success((r as { deactivated: boolean }).deactivated ? `${e.name} marked as left (payslips kept)` : `${e.name} removed`);
        router.push("/staff/people");
      },
      onError: (err) => toast.error(errMsg(err)),
    });
  };

  const comps = e.components;
  const open = e.ledger.items.filter((i) => !i.runId && i.type !== "RECOVERY" && i.type !== "ADVANCE");

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        back={{ href: "/staff/people", label: "All staff" }}
        eyebrow={[e.designation, e.code].filter(Boolean).join(" · ") || "Staff & Pay"}
        icon="people"
        title={{ en: e.name }}
        sub={{ en: `${PAY_TYPE[e.payType].label} · ${money(e.rate)}${PAY_TYPE[e.payType].unit}${e.joinedOn ? ` · joined ${fmtDate(e.joinedOn, true)}` : ""}${!e.isActive ? " · LEFT" : ""}` }}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil />{" "}<T s={"Edit pay & details"} /></Button>
            {e.user && canManageLogins && e.user.id !== me?.user.id && (
              <Button variant="outline" onClick={() => setResetPw(true)}><KeyRound />{" "}<T s={"Reset password"} /></Button>
            )}
            <Button variant="ghost" onClick={remove} aria-label={tr("Remove")}><UserX /></Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label={tr("Advance to recover")} value={money(e.advanceDue)} tone={e.advanceDue ? "warn" : undefined} />
        <Stat label={tr("Waiting for next payroll")} value={money(open.reduce((s, i) => s + LEDGER_TYPE[i.type].sign * i.amount, 0))} sub={`${open.length} bonus / due / fine entries`} />
        <Stat label={tr("Last net pay")} value={e.payslips[0] ? money(e.payslips[0].net) : "—"} sub={e.payslips[0]?.run.name} />
        <Stat label={tr("Shift")} value={`${n(e.shiftHours)} h`} sub={e.weeklyOffs.length ? `Off: ${e.weeklyOffs.map((d) => WEEKDAYS[d]).join(", ")}` : "No weekly off"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Panel title={tr("Pay structure")} sub={tr("Used by every payroll — change it with Edit")}>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">{PAY_TYPE[e.payType].label}</dt><dd className="text-right font-bold tabular-nums">{money(e.rate)}</dd>
            {n(e.overtimeRate) > 0 && (<><dt className="text-muted-foreground"><T s={"Overtime after"} />{" "}{n(e.shiftHours)} h</dt><dd className="text-right tabular-nums">{money(e.overtimeRate)}/h</dd></>)}
            {e.payType === "MONTHLY" && (<><dt className="text-muted-foreground"><T s={"Day's pay"} /></dt><dd className="text-right tabular-nums"><T s={"salary ÷"} />{" "}{e.monthDays || "days in month"}</dd></>)}
            {e.payType === "MONTHLY" && (<><dt className="text-muted-foreground"><T s={"No punch on a working day"} /></dt><dd className="text-right">{e.deductAbsent ? "Unpaid" : "Paid"}</dd></>)}
            {comps.map((c, i) => (
              <div key={i} className="contents">
                <dt className="text-muted-foreground">{c.kind === "EARNING" ? "+" : "−"} {c.name}</dt>
                <dd className="text-right tabular-nums">{c.percent ? `${c.percent}% of basic` : `${money(c.amount ?? 0)}/month`}</dd>
              </div>
            ))}
            {e.pfEnabled && (<><dt className="text-muted-foreground"><T s={"− PF"} /></dt><dd className="text-right tabular-nums">{n(e.pfPercent)}% (+{n(e.pfEmployerPercent)}<T s={"% employer)"} /></dd></>)}
            {e.esiEnabled && (<><dt className="text-muted-foreground"><T s={"− ESI"} /></dt><dd className="text-right tabular-nums">{n(e.esiPercent)}% (+{n(e.esiEmployerPercent)}<T s={"% employer)"} /></dd></>)}
            {n(e.tdsPercent) > 0 && (<><dt className="text-muted-foreground"><T s={"− TDS"} /></dt><dd className="text-right tabular-nums">{n(e.tdsPercent)}%</dd></>)}
            {n(e.professionalTax) > 0 && (<><dt className="text-muted-foreground"><T s={"− Professional tax"} /></dt><dd className="text-right tabular-nums">{money(e.professionalTax)}/month</dd></>)}
            {n(e.insurance) > 0 && (<><dt className="text-muted-foreground"><T s={"− Insurance"} /></dt><dd className="text-right tabular-nums">{money(e.insurance)}/month</dd></>)}
          </dl>
          {(e.bankAccount || e.upiId || e.pan) && (
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
              {[e.bankName, e.bankAccount, e.ifsc].filter(Boolean).join(" · ")}
              {e.upiId ? ` · UPI ${e.upiId}` : ""}
              {e.pan ? ` · PAN ${e.pan}` : ""}
            </p>
          )}
        </Panel>

        <Panel title={tr("Advances, bonuses, fines & dues")} sub={tr("Settled automatically in the next payroll that covers the date")}>
          <LedgerForm employeeId={e.id} branchId={branchId} />
          <div className="mt-3 divide-y divide-border">
            {e.ledger.items.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground"><T s={"Nothing yet"} /></p>}
            {e.ledger.items.map((i) => {
              const t = LEDGER_TYPE[i.type];
              return (
                <div key={i.id} className="flex items-center gap-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {t.label}
                      {i.type === "ADVANCE" && i.installment ? <span className="font-normal text-muted-foreground"> · {money(i.installment)}/payroll</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fmtDate(i.date, true)}
                      {i.note ? ` · ${i.note}` : ""}
                      {i.run ? ` · ${i.type === "RECOVERY" ? "" : "settled in "}${i.run.name}` : i.type !== "ADVANCE" ? " · next payroll" : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={cn("font-bold tabular-nums", t.sign > 0 ? "text-[#2f7139] dark:text-[#8fd49a]" : "text-[#a9534b] dark:text-[#f0aaa3]")}>{money(i.amount)}</p>
                    {i.type === "ADVANCE" && <p className="text-[11px] text-muted-foreground">{i.outstanding ? `${money(i.outstanding)} left` : "Recovered"}</p>}
                  </div>
                  {!i.runId && i.type !== "RECOVERY" && (i.type !== "ADVANCE" || i.outstanding === i.amount) ? (
                    <Button variant="ghost" size="icon-sm" aria-label={tr("Delete")}
                      onClick={() => confirm(`Delete this ${t.label.toLowerCase()}?`) && deleteLedger.mutate(i.id, { onError: (err) => toast.error(errMsg(err)) })}>
                      <Trash2 />
                    </Button>
                  ) : (
                    <span className="w-7" />
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel title={tr("Payslips")}>
        {e.payslips.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground"><T s={"No payroll yet. Run one in"} />{" "}<Link href="/staff/payroll" className="font-semibold text-primary"><T s={"Payroll & Payslips"} /></Link>.</p>
        ) : (
          <div className="divide-y divide-border">
            {e.payslips.map((p) => (
              <Link key={p.lineId} href={`/staff/payslip/${p.lineId}`} className="flex items-center gap-3 py-2.5 text-sm hover:bg-secondary/40">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.run.name}</span>
                <RunStatus status={p.run.status} />
                <span className="w-28 text-right font-bold tabular-nums">{money(p.net)}</span>
              </Link>
            ))}
          </div>
        )}
      </Panel>
      {editing && <EmployeeDialog employee={e} onClose={() => setEditing(false)} />}
      {resetPw && e.user && <ResetPasswordDialog user={e.user} onClose={() => setResetPw(false)} />}
    </div>
  );
}
