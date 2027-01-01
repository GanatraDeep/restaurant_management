"use client";

import { T, tr } from "@/lib/i18n/context";

import { Fingerprint, KeyRound, Plus, Smartphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, KitchenHeader } from "@/components/kitchen/kit";
import { EmployeeDialog } from "@/components/payroll/employee-form";
import { fmtTime, money, n, PAY_TYPE, Stat } from "@/components/payroll/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { useEmployees } from "@/hooks/use-payroll";
import { cn } from "@/lib/utils";

export default function StaffPage() {
  const { branchId } = useBranch();
  const [all, setAll] = useState(false);
  const { data, isLoading } = useEmployees(branchId, all);
  const [adding, setAdding] = useState(false);
  const active = data?.filter((e) => e.isActive) ?? [];
  const inNow = active.filter((e) => e.openPunch).length;
  const monthly = active.filter((e) => e.payType === "MONTHLY").reduce((s, e) => s + n(e.rate), 0);
  const advances = active.reduce((s, e) => s + e.advanceDue, 0);

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        eyebrow="Staff & Payroll"
        icon="people"
        title={{ en: "Staff & Pay", hi: "स्टाफ और वेतन", gu: "સ્ટાફ અને પે", mr: "कर्मचारी आणि वेतन" }}
        sub={{ en: "Everyone on your payroll: how they are paid, deductions, advances and PINs", hi: "वेतन, कटौती, एडवांस और PIN", gu: "તમારા પગારપત્રક પર દરેક વ્યક્તિ: તેમને કેવી રીતે ચૂકવણી કરવામાં આવે છે, કપાત, એડવાન્સ અને PIN", mr: "तुमच्या वेतनावरील प्रत्येकजण: त्यांना कसे पैसे दिले जातात, वजावट, ॲडव्हान्स आणि पिन" }}
        actions={<Button onClick={() => setAdding(true)}><Plus />{" "}<T s={"Add staff"} /></Button>}
      />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label={tr("Active staff")} value={active.length} />
        <Stat label={tr("Punched in now")} value={inNow} tone={inNow ? "good" : undefined} />
        <Stat label={tr("Fixed salaries / month")} value={money(monthly)} />
        <Stat label={tr("Advances to recover")} value={money(advances)} tone={advances ? "warn" : undefined} />
      </div>
      <div className="flex justify-end">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />{" "}<T s={"Show people who left"} />
        </label>
      </div>
      {isLoading ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : !data?.length ? (
        <EmptyState title={tr("No staff yet")} sub={tr("Add your team with how each person is paid — then they can punch in and you can run payroll.")}>
          <Button onClick={() => setAdding(true)}><Plus />{" "}<T s={"Add the first person"} /></Button>
        </EmptyState>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((e) => (
            <Link key={e.id} href={`/staff/people/${e.id}`}
              className={cn("flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-md", !e.isActive && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-extrabold">{e.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{[e.designation, e.code].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                {!e.isActive ? (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-bold text-muted-foreground"><T s={"Left"} /></span>
                ) : e.openPunch ? (
                  <span className="flex items-center gap-1 rounded-full bg-[#E3F3E8] px-2 py-0.5 text-[10.5px] font-bold text-[#2f7139] dark:bg-[#15301f] dark:text-[#93dbad]">
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />{" "}<T s={"In since"} />{" "}{fmtTime(e.openPunch.inAt)}
                  </span>
                ) : (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-bold text-muted-foreground"><T s={"Out"} /></span>
                )}
              </div>
              <p className="text-sm">
                <b className="tabular-nums">{money(e.rate)}</b>
                <span className="text-muted-foreground">{PAY_TYPE[e.payType].unit}</span>
                {n(e.overtimeRate) > 0 && <span className="text-xs text-muted-foreground">{" "}<T s={"· OT"} />{" "}{money(e.overtimeRate)}/h</span>}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
                {e.pfEnabled && <span className="rounded bg-secondary px-1.5 py-0.5"><T s={"PF"} /></span>}
                {e.esiEnabled && <span className="rounded bg-secondary px-1.5 py-0.5"><T s={"ESI"} /></span>}
                {n(e.tdsPercent) > 0 && <span className="rounded bg-secondary px-1.5 py-0.5"><T s={"TDS"} />{" "}{n(e.tdsPercent)}%</span>}
                {n(e.professionalTax) > 0 && <span className="rounded bg-secondary px-1.5 py-0.5"><T s={"PT"} /></span>}
                {n(e.insurance) > 0 && <span className="rounded bg-secondary px-1.5 py-0.5"><T s={"Insurance"} /></span>}
                {e.components.length > 0 && <span className="rounded bg-secondary px-1.5 py-0.5">+{e.components.length} more</span>}
                {e.advanceDue > 0 && <span className="rounded bg-[#FBF0DC] px-1.5 py-0.5 text-[#8B6508] dark:bg-[#3a2e14] dark:text-[#f2cd7a]"><T s={"Advance"} />{" "}{money(e.advanceDue)}</span>}
              </div>
              <div className="mt-auto flex gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">{e.hasPin ? <KeyRound className="h-3.5 w-3.5" /> : <Fingerprint className="h-3.5 w-3.5 opacity-40" />}{e.hasPin ? "PIN set" : "No PIN"}</span>
                <span className="flex items-center gap-1"><Smartphone className={cn("h-3.5 w-3.5", !e.user && "opacity-40")} />{e.user ? "Own phone" : "No login"}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {adding && <EmployeeDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
