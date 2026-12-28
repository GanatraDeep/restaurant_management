"use client";

import type { ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EmpDayKind, EmpLedgerType, EmpPayType, PayRunStatus } from "@/hooks/use-payroll";

export const n = (v: string | number | null | undefined) => Number(v ?? 0);
export const money = (v: string | number | null | undefined) => formatCurrency(n(v));
export const errMsg = (e: unknown) => (e instanceof ApiError || (e instanceof Error && e.message) ? (e as Error).message : "Something went wrong");

export const fmtDate = (s: string | null | undefined, year = false) =>
  s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : "—";
export const fmtTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
/** A YYYY-MM-DD date (stored at UTC midnight) as a local date string. */
export const dateOnly = (s: string | null | undefined) => (s ? s.slice(0, 10) : "");
export const hoursBetween = (a: string, b: string | null) => (b ? (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000 : 0);
export const fmtHours = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

export const PAY_TYPE: Record<EmpPayType, { label: string; unit: string }> = {
  MONTHLY: { label: "Fixed monthly salary", unit: "/month" },
  DAILY: { label: "Per day", unit: "/day" },
  HOURLY: { label: "Per hour", unit: "/hour" },
};

export const DAY_KIND: Record<EmpDayKind, { label: string; short: string; cls: string }> = {
  PAID_LEAVE: { label: "Paid leave", short: "PL", cls: "bg-[#E1EFF5] text-[#3a6c8a] dark:bg-[#142a35] dark:text-[#9fcbe6]" },
  UNPAID_LEAVE: { label: "Unpaid leave", short: "UL", cls: "bg-[#FBEBE3] text-[#b9643f] dark:bg-[#3a2419] dark:text-[#f5b89c]" },
  HOLIDAY: { label: "Holiday (paid)", short: "H", cls: "bg-[#EFE4F2] text-[#73518a] dark:bg-[#2f2134] dark:text-[#d2b3e0]" },
  ABSENT: { label: "Absent (unpaid)", short: "A", cls: "bg-[#F8E3E0] text-[#a9534b] dark:bg-[#3a1f1c] dark:text-[#f0aaa3]" },
};

export const LEDGER_TYPE: Record<EmpLedgerType, { label: string; hint: string; sign: 1 | -1 }> = {
  ADVANCE: { label: "Advance given", hint: "Taken back from salary, all at once or in instalments", sign: -1 },
  RECOVERY: { label: "Advance recovered", hint: "Taken back in a payroll", sign: 1 },
  BONUS: { label: "Bonus", hint: "Added to the next payroll", sign: 1 },
  DUE: { label: "Dues to pay", hint: "Money owed to the employee (old salary, expenses) — added to the next payroll", sign: 1 },
  FINE: { label: "Fine / penalty", hint: "Taken off the next payroll", sign: -1 },
  OTHER_EARNING: { label: "Other earning", hint: "Added to the next payroll", sign: 1 },
  OTHER_DEDUCTION: { label: "Other deduction", hint: "Taken off the next payroll", sign: -1 },
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function RunStatus({ status }: { status: PayRunStatus }) {
  const cls =
    status === "PAID"
      ? "bg-[#E3F3E8] text-[#2f7139] dark:bg-[#15301f] dark:text-[#93dbad]"
      : status === "FINALIZED"
        ? "bg-[#E1EFF5] text-[#3a6c8a] dark:bg-[#142a35] dark:text-[#9fcbe6]"
        : "bg-[#FBF0DC] text-[#8B6508] dark:bg-[#3a2e14] dark:text-[#f2cd7a]";
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wider", cls)}>
      {status === "DRAFT" ? "Draft" : status === "FINALIZED" ? "Finalized" : "Paid"}
    </span>
  );
}

/** A white rounded panel, as on the other Rasoi OS pages. */
export function Panel({ title, sub, actions, children, className }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-border bg-card p-4 sm:p-5", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h2 className="text-[15px] font-extrabold tracking-tight">{title}</h2>}
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-3">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-xl font-extrabold tabular-nums tracking-tight",
          tone === "good" && "text-[#2f7139] dark:text-[#8fd49a]",
          tone === "warn" && "text-[#8B6508] dark:text-[#f2cd7a]",
          tone === "bad" && "text-[#a9534b] dark:text-[#f0aaa3]",
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-[13px]", className)}>
      <span className="font-semibold text-foreground">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const selectCls = "h-9 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary";
