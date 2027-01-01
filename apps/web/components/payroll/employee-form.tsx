"use client";

import { T, tr } from "@/lib/i18n/context";

import type { EmployeeDto } from "@nodedr-restaurant/types";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useLinkableUsers, usePayrollActions, type Employee, type PayComponent } from "@/hooks/use-payroll";
import { cn } from "@/lib/utils";
import { dateOnly, errMsg, Field, n, PAY_TYPE, selectCls, WEEKDAYS } from "./ui";

type Form = Omit<EmployeeDto, "components"> & { components: PayComponent[] };

function toForm(e?: Employee): Form {
  return {
    name: e?.name ?? "",
    code: e?.code ?? "",
    phone: e?.phone ?? "",
    designation: e?.designation ?? "",
    joinedOn: dateOnly(e?.joinedOn) || null,
    leftOn: dateOnly(e?.leftOn) || null,
    isActive: e?.isActive ?? true,
    userId: e?.userId ?? null,
    pin: undefined,
    payType: e?.payType ?? "MONTHLY",
    rate: n(e?.rate),
    monthDays: e?.monthDays ?? 0,
    weeklyOffs: e?.weeklyOffs ?? [],
    deductAbsent: e?.deductAbsent ?? false,
    shiftHours: e ? n(e.shiftHours) : 9,
    overtimeRate: n(e?.overtimeRate),
    pfEnabled: e?.pfEnabled ?? false,
    pfPercent: e ? n(e.pfPercent) : 12,
    pfEmployerPercent: e ? n(e.pfEmployerPercent) : 12,
    pfWageCap: e ? n(e.pfWageCap) : 15000,
    esiEnabled: e?.esiEnabled ?? false,
    esiPercent: e ? n(e.esiPercent) : 0.75,
    esiEmployerPercent: e ? n(e.esiEmployerPercent) : 3.25,
    tdsPercent: n(e?.tdsPercent),
    professionalTax: n(e?.professionalTax),
    insurance: n(e?.insurance),
    components: e?.components ?? [],
    bankName: e?.bankName ?? "",
    bankAccount: e?.bankAccount ?? "",
    ifsc: e?.ifsc ?? "",
    upiId: e?.upiId ?? "",
    pan: e?.pan ?? "",
    uan: e?.uan ?? "",
    notes: e?.notes ?? "",
  };
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="flex flex-col gap-3 rounded-xl border border-border p-3.5">
    <legend className="px-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{title}</legend>
    {children}
  </fieldset>
);

const num = (v: string) => (v === "" ? 0 : Number(v));

export function EmployeeDialog({ employee, onClose, onSaved }: { employee?: Employee; onClose: () => void; onSaved?: (id: string) => void }) {
  const { branchId } = useBranch();
  const [f, setF] = useState<Form>(() => toForm(employee));
  const [pinText, setPinText] = useState("");
  const { saveEmployee } = usePayrollActions(branchId);
  const { data: linkable } = useLinkableUsers(branchId, true);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const users = [...(employee?.user ? [employee.user] : []), ...(linkable ?? [])];

  const save = () => {
    if (!f.name.trim()) return toast.error(tr("Enter a name"));
    if (pinText && !/^\d{4,6}$/.test(pinText)) return toast.error(tr("PIN must be 4 to 6 digits"));
    const dto: EmployeeDto = {
      ...f,
      code: f.code || null,
      phone: f.phone || null,
      designation: f.designation || null,
      joinedOn: f.joinedOn || null,
      leftOn: f.leftOn || null,
      components: f.components.filter((c) => c.name.trim() && ((c.amount ?? 0) > 0 || (c.percent ?? 0) > 0)),
      ...(pinText ? { pin: pinText } : {}),
    };
    saveEmployee.mutate(
      { id: employee?.id, dto },
      {
        onSuccess: (r) => {
          toast.success(employee ? "Saved" : `${f.name} added`);
          onSaved?.((r as { id: string }).id);
          onClose();
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  const rateLabel = f.payType === "MONTHLY" ? "Monthly salary (₹)" : f.payType === "DAILY" ? "Pay per day (₹)" : "Pay per hour (₹)";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{employee ? `Edit ${employee.name}` : "Add staff member"}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Section title={tr("Who")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr("Name *")}><Input value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus /></Field>
              <Field label={tr("Designation")}><Input value={f.designation ?? ""} onChange={(e) => set("designation", e.target.value)} placeholder={tr("Head cook, waiter…")} /></Field>
              <Field label={tr("Phone")}><Input value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} inputMode="tel" /></Field>
              <Field label={tr("Employee code")}><Input value={f.code ?? ""} onChange={(e) => set("code", e.target.value)} placeholder={tr("Optional")} /></Field>
              <Field label={tr("Joined on")}><Input type="date" value={f.joinedOn ?? ""} onChange={(e) => set("joinedOn", e.target.value || null)} /></Field>
              <Field label={tr("Left on")} hint={tr("Pay stops after this date")}><Input type="date" value={f.leftOn ?? ""} onChange={(e) => set("leftOn", e.target.value || null)} /></Field>
            </div>
          </Section>

          <Section title={tr("Punching")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr("Their login (punch from own phone)")} hint={tr("Only logins of this branch not linked to anyone else")}>
                <select className={selectCls} value={f.userId ?? ""} onChange={(e) => set("userId", e.target.value || null)}>
                  <option value="">{tr("No login")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} · {u.email}</option>
                  ))}
                </select>
              </Field>
              <Field label={employee?.hasPin ? "PIN (set — type to change)" : "PIN for the punch station"} hint="4 to 6 digits, different for each person">
                <div className="flex gap-2">
                  <Input value={pinText} onChange={(e) => setPinText(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder={employee?.hasPin ? "••••" : "e.g. 4821"} />
                  {employee?.hasPin && (
                    <Button type="button" variant="outline" onClick={() => { setPinText(""); set("pin", ""); toast.info(tr("PIN will be removed when you save")); }}><T s={"Remove"} /></Button>
                  )}
                </div>
              </Field>
            </div>
          </Section>

          <Section title={tr("Pay")}>
            <div className="grid grid-cols-3 gap-2">
              {(["MONTHLY", "DAILY", "HOURLY"] as const).map((t) => (
                <button key={t} type="button" onClick={() => set("payType", t)}
                  className={cn("rounded-xl border px-2 py-2.5 text-[13px] font-bold", f.payType === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground")}>
                  {PAY_TYPE[t].label}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={rateLabel}><Input type="number" min={0} value={f.rate || ""} onChange={(e) => set("rate", num(e.target.value))} /></Field>
              <Field label={tr("Shift hours a day")} hint={tr("Hours beyond this are overtime")}><Input type="number" min={1} max={24} step={0.5} value={f.shiftHours} onChange={(e) => set("shiftHours", num(e.target.value))} /></Field>
              <Field label={tr("Overtime (₹ per hour)")} hint="0 = no overtime pay"><Input type="number" min={0} value={f.overtimeRate || ""} onChange={(e) => set("overtimeRate", num(e.target.value))} /></Field>
            </div>
            <div role="group" aria-labelledby="wo-label" className="flex flex-col gap-1 text-[13px]">
              <span id="wo-label" className="font-semibold"><T s={"Weekly off"} /></span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => {
                  const on = f.weeklyOffs.includes(i);
                  return (
                    <button key={d} type="button" onClick={() => set("weeklyOffs", on ? f.weeklyOffs.filter((x) => x !== i) : [...f.weeklyOffs, i].sort())}
                      className={cn("rounded-full border px-3 py-1 text-xs font-bold", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
                      {d}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-muted-foreground"><T s={"Not counted as absent"} /></span>
            </div>
            {f.payType === "MONTHLY" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tr("A day's pay is salary ÷")} hint="0 = the month's calendar days (28–31)">
                  <Input type="number" min={0} max={31} value={f.monthDays} onChange={(e) => set("monthDays", num(e.target.value))} />
                </Field>
                <label className="flex items-start gap-2.5 pt-6 text-[13px]">
                  <Switch checked={f.deductAbsent} onCheckedChange={(v) => set("deductAbsent", v)} />
                  <span><b><T s={"Cut pay for days with no punch"} /></b><br /><span className="text-[11px] text-muted-foreground"><T s={"Working days (not weekly off, leave or holiday) with no punch are unpaid"} /></span></span>
                </label>
              </div>
            )}
          </Section>

          <Section title={tr("Deductions by law")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 p-3">
                <label className="flex items-center gap-2 text-[13px] font-bold"><Switch checked={f.pfEnabled} onCheckedChange={(v) => set("pfEnabled", v)} />{" "}<T s={"Provident Fund (PF)"} /></label>
                {f.pfEnabled && (
                  <div className="grid grid-cols-3 gap-2">
                    <Field label={tr("Staff %")}><Input type="number" step={0.01} value={f.pfPercent} onChange={(e) => set("pfPercent", num(e.target.value))} /></Field>
                    <Field label={tr("Employer %")}><Input type="number" step={0.01} value={f.pfEmployerPercent} onChange={(e) => set("pfEmployerPercent", num(e.target.value))} /></Field>
                    <Field label={tr("Wage cap ₹")}><Input type="number" value={f.pfWageCap} onChange={(e) => set("pfWageCap", num(e.target.value))} /></Field>
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground"><T s={"On basic pay, capped a month (0 = no cap)"} /></p>
              </div>
              <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 p-3">
                <label className="flex items-center gap-2 text-[13px] font-bold"><Switch checked={f.esiEnabled} onCheckedChange={(v) => set("esiEnabled", v)} />{" "}<T s={"ESI"} /></label>
                {f.esiEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={tr("Staff %")}><Input type="number" step={0.01} value={f.esiPercent} onChange={(e) => set("esiPercent", num(e.target.value))} /></Field>
                    <Field label={tr("Employer %")}><Input type="number" step={0.01} value={f.esiEmployerPercent} onChange={(e) => set("esiEmployerPercent", num(e.target.value))} /></Field>
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground"><T s={"On wages (pay before bonuses)"} /></p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tr("TDS %")} hint={tr("Of gross pay")}><Input type="number" min={0} max={100} step={0.01} value={f.tdsPercent || ""} onChange={(e) => set("tdsPercent", num(e.target.value))} /></Field>
              <Field label={tr("Professional tax ₹/month")}><Input type="number" min={0} value={f.professionalTax || ""} onChange={(e) => set("professionalTax", num(e.target.value))} /></Field>
              <Field label={tr("Insurance ₹/month")}><Input type="number" min={0} value={f.insurance || ""} onChange={(e) => set("insurance", num(e.target.value))} /></Field>
            </div>
            <p className="text-[11px] text-muted-foreground"><T s={"Monthly amounts are shared out for shorter payrolls (a week pays about a quarter)."} /></p>
          </Section>

          <Section title={tr("Your own allowances & deductions")}>
            {f.components.length === 0 && <p className="text-xs text-muted-foreground"><T s={"HRA, food, travel, uniform, mess, loan EMI… every payroll, as ₹ a month or % of basic."} /></p>}
            {f.components.map((c, i) => {
              const upd = (p: Partial<PayComponent>) => set("components", f.components.map((x, j) => (j === i ? { ...x, ...p } : x)));
              const isPct = c.percent !== undefined;
              return (
                <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                  <Input value={c.name} placeholder={tr("Name, e.g. HRA")} onChange={(e) => upd({ name: e.target.value })} />
                  <select className={cn(selectCls, "sm:order-none")} value={c.kind} onChange={(e) => upd({ kind: e.target.value as PayComponent["kind"] })}>
                    <option value="EARNING">{tr("Add (allowance)")}</option>
                    <option value="DEDUCTION">{tr("Take off (deduction)")}</option>
                  </select>
                  <div className="flex gap-1">
                    <Input type="number" min={0} value={(isPct ? c.percent : c.amount) || ""} onChange={(e) => upd(isPct ? { percent: num(e.target.value) } : { amount: num(e.target.value) })} />
                    <select className={selectCls} value={isPct ? "pct" : "amt"} aria-label={tr("Unit")}
                      onChange={(e) => upd(e.target.value === "pct" ? { percent: c.amount ?? 0, amount: undefined } : { amount: c.percent ?? 0, percent: undefined })}>
                      <option value="amt">{tr("₹/month")}</option>
                      <option value="pct">{tr("% basic")}</option>
                    </select>
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label={tr("Remove")} onClick={() => set("components", f.components.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              );
            })}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => set("components", [...f.components, { name: "", kind: "EARNING", amount: 0 }])}><Plus />{" "}<T s={"Add a line"} /></Button>
            </div>
          </Section>

          <Section title={tr("Bank & ID (for the payslip)")}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tr("Bank")}><Input value={f.bankName ?? ""} onChange={(e) => set("bankName", e.target.value)} /></Field>
              <Field label={tr("Account number")}><Input value={f.bankAccount ?? ""} onChange={(e) => set("bankAccount", e.target.value)} /></Field>
              <Field label={tr("IFSC")}><Input value={f.ifsc ?? ""} onChange={(e) => set("ifsc", e.target.value.toUpperCase())} /></Field>
              <Field label={tr("UPI ID")}><Input value={f.upiId ?? ""} onChange={(e) => set("upiId", e.target.value)} /></Field>
              <Field label={tr("PAN")}><Input value={f.pan ?? ""} onChange={(e) => set("pan", e.target.value.toUpperCase())} /></Field>
              <Field label={tr("UAN (PF)")}><Input value={f.uan ?? ""} onChange={(e) => set("uan", e.target.value)} /></Field>
            </div>
            <Field label={tr("Notes")}><Input value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
          </Section>
        </div>
        <div className="sticky bottom-0 -mx-4 -mb-4 flex justify-end gap-2 border-t border-border bg-background px-4 py-3">
          <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
          <Button onClick={save} disabled={saveEmployee.isPending}>{employee ? "Save" : "Add staff member"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
