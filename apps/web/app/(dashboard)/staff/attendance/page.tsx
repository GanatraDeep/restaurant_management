"use client";

import { T, tr } from "@/lib/i18n/context";

import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, KitchenHeader } from "@/components/kitchen/kit";
import { DAY_KIND, errMsg, fmtHours, fmtTime, hoursBetween, n, Panel } from "@/components/payroll/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { useAttendance, usePayrollActions, type AttendanceData, type EmpDayKind, type Punch } from "@/hooks/use-payroll";
import { ymd } from "@/lib/payroll";
import { cn } from "@/lib/utils";

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
/** A local date + time as an ISO instant; a time before `afterTime` rolls to the next day (night shifts). */
const at = (date: string, time: string, afterTime?: string) => {
  const d = new Date(`${date}T${time}`);
  if (afterTime && time <= afterTime) d.setDate(d.getDate() + 1);
  return d.toISOString();
};

function PunchRow({ p, date, branchId }: { p: Punch; date: string; branchId: string | null }) {
  const { editPunch, deletePunch } = usePayrollActions(branchId);
  const [inT, setIn] = useState(hhmm(p.inAt));
  const [outT, setOut] = useState(p.outAt ? hhmm(p.outAt) : "");
  const changed = inT !== hhmm(p.inAt) || outT !== (p.outAt ? hhmm(p.outAt) : "");
  const save = () =>
    editPunch.mutate(
      { id: p.id, employeeId: p.employeeId, inAt: at(date, inT), outAt: outT ? at(date, outT, inT) : null, note: p.note },
      { onSuccess: () => toast.success(tr("Punch saved")), onError: (e) => toast.error(errMsg(e)) },
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="time" value={inT} onChange={(e) => setIn(e.target.value)} className="w-28" aria-label={tr("In")} />
      <span className="text-muted-foreground">→</span>
      <Input type="time" value={outT} onChange={(e) => setOut(e.target.value)} className="w-28" aria-label={tr("Out")} />
      <span className="w-16 text-xs tabular-nums text-muted-foreground">{p.outAt ? fmtHours(hoursBetween(p.inAt, p.outAt)) : "open"}</span>
      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px]">{p.source}</span>
      {changed && <Button size="sm" onClick={save} disabled={editPunch.isPending}><T s={"Save"} /></Button>}
      <Button variant="ghost" size="icon-sm" aria-label={tr("Delete punch")}
        onClick={() => confirm(tr("Delete this punch?")) && deletePunch.mutate(p.id, { onError: (e) => toast.error(errMsg(e)) })}>
        <Trash2 />
      </Button>
    </div>
  );
}

function DayDialog({ data, employeeId, date, onClose, branchId }: { data: AttendanceData; employeeId: string; date: string; onClose: () => void; branchId: string | null }) {
  const emp = data.employees.find((e) => e.id === employeeId)!;
  const punches = data.punches.filter((p) => p.employeeId === employeeId && p.date === date);
  const mark = data.days.find((d) => d.employeeId === employeeId && d.date === date);
  const { addPunch, setDay } = usePayrollActions(branchId);
  const [nin, setNin] = useState("10:00");
  const [nout, setNout] = useState("19:00");
  const add = () =>
    addPunch.mutate(
      { employeeId, inAt: at(date, nin), outAt: nout ? at(date, nout, nin) : null, note: "Added by owner" },
      { onSuccess: () => toast.success(tr("Punch added")), onError: (e) => toast.error(errMsg(e)) },
    );
  const setMark = (kind: EmpDayKind | null) =>
    setDay.mutate({ employeeId, date, kind }, { onSuccess: () => toast.success(kind ? DAY_KIND[kind].label : "Mark cleared"), onError: (e) => toast.error(errMsg(e)) });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {emp.name} · {new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground"><T s={"Punches"} /></p>
            {punches.length === 0 && <p className="text-muted-foreground"><T s={"No punch this day."} /></p>}
            {punches.map((p) => <PunchRow key={p.id} p={p} date={date} branchId={branchId} />)}
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary/50 p-2">
              <Input type="time" value={nin} onChange={(e) => setNin(e.target.value)} className="w-28" aria-label={tr("New in")} />
              <span className="text-muted-foreground">→</span>
              <Input type="time" value={nout} onChange={(e) => setNout(e.target.value)} className="w-28" aria-label={tr("New out")} />
              <Button size="sm" onClick={add} disabled={addPunch.isPending}><Plus />{" "}<T s={"Add punch"} /></Button>
            </div>
            <p className="text-[11px] text-muted-foreground"><T s={"An out time earlier than the in time counts as the next morning (night shift)."} /></p>
          </div>
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground"><T s={"Mark the day"} /></p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(DAY_KIND) as EmpDayKind[]).map((k) => (
                <button key={k} type="button" onClick={() => setMark(mark?.kind === k ? null : k)}
                  className={cn("rounded-full border px-3 py-1 text-xs font-bold", mark?.kind === k ? cn("border-transparent", DAY_KIND[k].cls) : "border-border text-muted-foreground")}>
                  {DAY_KIND[k].label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground"><T s={"Paid leave and holidays are paid without a punch; unpaid leave and absent days are cut from monthly salaries."} /></p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AttendancePage() {
  const { branchId } = useBranch();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const from = ymd(month);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const to = ymd(last);
  const { data, isLoading } = useAttendance(branchId, from, to);
  const [cell, setCell] = useState<{ employeeId: string; date: string } | null>(null);
  const today = ymd(new Date());
  const days = Array.from({ length: last.getDate() }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
  const shift = (k: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + k, 1));

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        eyebrow="Staff & Payroll"
        icon="attendance"
        title={{ en: "Attendance", hi: "हाज़िरी", gu: "હાજરી", mr: "हजेरी" }}
        sub={{ en: "Every punch, by day. Tap a day to fix a punch or mark leave and holidays.", hi: "हर दिन के पंच — दिन पर टैप करके सुधारें", gu: "દરેક પંચ, દિવસે. પંચ અથવા ચિહ્નિત રજા અને રજાઓ ઠીક કરવા માટે એક દિવસ ટેપ કરો.", mr: "प्रत्येक ठोसा, दिवसा. एक पंच किंवा चिन्हांकित रजा आणि सुट्टी निश्चित करण्यासाठी एक दिवस टॅप करा." }}
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label={tr("Previous month")}><ChevronLeft /></Button>
            <span className="w-36 text-center text-sm font-bold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
            <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label={tr("Next month")}><ChevronRight /></Button>
          </div>
        }
      />
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="rounded bg-[#E3F3E8] px-1.5 font-bold text-[#2f7139]">9.0</span>{" "}<T s={"hours worked"} /></span>
        <span className="flex items-center gap-1"><span className="rounded bg-[#FBF0DC] px-1.5 font-bold text-[#8B6508]"><T s={"IN"} /></span>{" "}<T s={"no punch out"} /></span>
        {(Object.keys(DAY_KIND) as EmpDayKind[]).map((k) => (
          <span key={k} className="flex items-center gap-1"><span className={cn("rounded px-1.5 font-bold", DAY_KIND[k].cls)}>{DAY_KIND[k].short}</span> {DAY_KIND[k].label}</span>
        ))}
        <span className="flex items-center gap-1"><span className="rounded bg-secondary px-1.5 font-bold"><T s={"WO"} /></span>{" "}<T s={"weekly off"} /></span>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : !data?.employees.length ? (
        <EmptyState title={tr("No staff yet")} sub={tr("Add staff in Staff & Pay first.")} />
      ) : (
        <Panel className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-36 border-b border-border bg-card px-3 py-2 text-left"><T s={"Staff"} /></th>
                {days.map((d) => (
                  <th key={d.getDate()} className={cn("min-w-[42px] border-b border-border px-0.5 py-1.5 text-center font-semibold", ymd(d) === today && "text-primary")}>
                    <span className="block text-[9.5px] font-normal text-muted-foreground">{d.toLocaleDateString("en-IN", { weekday: "narrow" })}</span>
                    {d.getDate()}
                  </th>
                ))}
                <th className="border-b border-border px-2 py-2 text-right"><T s={"Days"} /></th>
                <th className="border-b border-border px-3 py-2 text-right"><T s={"Hours"} /></th>
              </tr>
            </thead>
            <tbody>
              {data.employees.map((e) => {
                let present = 0;
                let total = 0;
                return (
                  <tr key={e.id}>
                    <td className="sticky left-0 z-10 border-b border-border bg-card px-3 py-1.5">
                      <p className="font-bold">{e.name}</p>
                      <p className="text-[10.5px] text-muted-foreground">{e.designation ?? ""}</p>
                    </td>
                    {days.map((d) => {
                      const date = ymd(d);
                      const ps = data.punches.filter((p) => p.employeeId === e.id && p.date === date);
                      const h = ps.reduce((s, p) => s + hoursBetween(p.inAt, p.outAt), 0);
                      const openP = ps.some((p) => !p.outAt);
                      const mark = data.days.find((x) => x.employeeId === e.id && x.date === date);
                      if (ps.length) present++;
                      total += h;
                      const off = e.weeklyOffs.includes(d.getDay());
                      const long = h > n(e.shiftHours) + 0.01;
                      return (
                        <td key={date} className="border-b border-border p-0.5 text-center">
                          <button
                            type="button"
                            onClick={() => setCell({ employeeId: e.id, date })}
                            title={ps.map((p) => `${fmtTime(p.inAt)}–${p.outAt ? fmtTime(p.outAt) : "?"}`).join(", ") || mark?.note || undefined}
                            className={cn(
                              "h-9 w-full rounded-md font-bold tabular-nums hover:ring-2 hover:ring-primary/40",
                              ps.length
                                ? openP
                                  ? "bg-[#FBF0DC] text-[#8B6508] dark:bg-[#3a2e14] dark:text-[#f2cd7a]"
                                  : "bg-[#E3F3E8] text-[#2f7139] dark:bg-[#15301f] dark:text-[#93dbad]"
                                : mark
                                  ? DAY_KIND[mark.kind].cls
                                  : off
                                    ? "bg-secondary text-muted-foreground"
                                    : date < today
                                      ? "text-muted-foreground/40"
                                      : "",
                              long && !openP && "underline decoration-2 underline-offset-2",
                            )}
                          >
                            {ps.length ? (openP && h === 0 ? "IN" : h.toFixed(1)) : mark ? DAY_KIND[mark.kind].short : off ? "WO" : date < today ? "·" : ""}
                          </button>
                        </td>
                      );
                    })}
                    <td className="border-b border-border px-2 text-right font-bold tabular-nums">{present}</td>
                    <td className="border-b border-border px-3 text-right tabular-nums">{fmtHours(total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-3 py-2 text-[11px] text-muted-foreground"><T s={"Underlined hours go past the shift — overtime if the person has an overtime rate."} /></p>
        </Panel>
      )}
      {cell && data && <DayDialog data={data} {...cell} onClose={() => setCell(null)} branchId={branchId} />}
    </div>
  );
}
