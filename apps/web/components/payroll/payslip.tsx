"use client";

import { T } from "@/lib/i18n/context";

import type { Payslip } from "@/hooks/use-payroll";
import { maskAccount, rupeesInWords } from "@/lib/payroll";
import { fmtDate, money, n, PAY_TYPE } from "./ui";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) =>
  v ? (
    <div className="flex justify-between gap-2 py-0.5">
      <span className="text-neutral-500">{k}</span>
      <span className="text-right font-semibold">{v}</span>
    </div>
  ) : null;

/** One printable payslip (A4 / A5, black on white whatever the app theme). */
export function PayslipView({ p }: { p: Payslip }) {
  const e = p.employee;
  const a = p.attendance;
  const rows = Math.max(p.earnings.length, p.deductionItems.length);
  return (
    <article className="payslip mx-auto w-full max-w-[780px] break-after-page rounded-xl border border-neutral-300 bg-white p-6 text-[12.5px] leading-snug text-neutral-900 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3">
        <div className="flex items-center gap-3">
          {p.branch.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.branch.logoUrl} alt="" className="h-12 w-12 object-contain" />
          )}
          <div>
            <p className="text-lg font-extrabold">{p.branch.restaurantName}</p>
            <p className="text-[11px] text-neutral-600">{[p.branch.name, p.branch.address].filter(Boolean).join(" · ")}</p>
            {(p.branch.phone || p.branch.gstNumber) && (
              <p className="text-[11px] text-neutral-600">{[p.branch.phone, p.branch.gstNumber && `GSTIN ${p.branch.gstNumber}`].filter(Boolean).join(" · ")}</p>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-base font-extrabold uppercase tracking-wide"><T s={"Payslip"} /></p>
          <p className="font-semibold">{p.run.name}</p>
          <p className="text-[11px] text-neutral-600">
            {fmtDate(p.run.periodStart, true)} – {fmtDate(p.run.periodEnd, true)}
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-x-8 border-b border-neutral-300 py-3">
        <div>
          <Row k="Employee" v={e.name} />
          <Row k="Code" v={e.code} />
          <Row k="Designation" v={e.designation} />
          <Row k="Joined" v={e.joinedOn ? fmtDate(e.joinedOn, true) : null} />
          <Row k="Pay" v={`${money(p.rate)}${PAY_TYPE[p.payType].unit}`} />
        </div>
        <div>
          <Row k="PAN" v={e.pan} />
          <Row k="UAN" v={e.uan} />
          <Row k="Bank" v={[e.bankName, maskAccount(e.bankAccount)].filter(Boolean).join(" ") || null} />
          <Row k="IFSC" v={e.ifsc} />
          <Row k="UPI" v={e.upiId} />
        </div>
      </section>

      <section className="grid grid-cols-4 gap-2 border-b border-neutral-300 py-3 text-center sm:grid-cols-8">
        {[
          ["Days in period", p.periodDays],
          ["Paid days", n(p.payableDays)],
          ["Present", a.present],
          ["Paid leave", a.paidLeave],
          ["Holidays", a.holiday],
          ["Weekly off", a.weeklyOff],
          ["Unpaid / absent", a.unpaidLeave + a.absent],
          ["Hours (OT)", `${n(p.hours)}${n(p.overtimeHours) ? ` (${n(p.overtimeHours)})` : ""}`],
        ].map(([k, v]) => (
          <div key={k as string}>
            <p className="text-[10px] uppercase tracking-wide text-neutral-500">{k}</p>
            <p className="text-sm font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </section>

      <table className="mt-3 w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="bg-neutral-100">
            <th className="border border-neutral-300 px-2 py-1.5 text-left"><T s={"Earnings"} /></th>
            <th className="w-28 border border-neutral-300 px-2 py-1.5 text-right">₹</th>
            <th className="border border-neutral-300 px-2 py-1.5 text-left"><T s={"Deductions"} /></th>
            <th className="w-28 border border-neutral-300 px-2 py-1.5 text-right">₹</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => {
            const er = p.earnings[i];
            const de = p.deductionItems[i];
            return (
              <tr key={i} className="align-top">
                <td className="border border-neutral-300 px-2 py-1">
                  {er && (<>{er.label}{er.note && <span className="block text-[10.5px] text-neutral-500">{er.note}</span>}</>)}
                </td>
                <td className="border border-neutral-300 px-2 py-1 text-right tabular-nums">{er ? er.amount.toFixed(2) : ""}</td>
                <td className="border border-neutral-300 px-2 py-1">
                  {de && (<>{de.label}{de.note && <span className="block text-[10.5px] text-neutral-500">{de.note}</span>}</>)}
                </td>
                <td className="border border-neutral-300 px-2 py-1 text-right tabular-nums">{de ? de.amount.toFixed(2) : ""}</td>
              </tr>
            );
          })}
          <tr className="bg-neutral-100 font-bold">
            <td className="border border-neutral-300 px-2 py-1.5"><T s={"Gross earnings"} /></td>
            <td className="border border-neutral-300 px-2 py-1.5 text-right tabular-nums">{n(p.gross).toFixed(2)}</td>
            <td className="border border-neutral-300 px-2 py-1.5"><T s={"Total deductions"} /></td>
            <td className="border border-neutral-300 px-2 py-1.5 text-right tabular-nums">{n(p.deductions).toFixed(2)}</td>
          </tr>
        </tbody>
      </table>

      <section className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-neutral-900 px-4 py-3">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-neutral-500"><T s={"Net pay"} /></p>
          <p className="text-[11px] italic text-neutral-700">{rupeesInWords(n(p.net))}</p>
        </div>
        <p className="text-2xl font-extrabold tabular-nums">{money(p.net)}</p>
      </section>

      <section className="mt-3 grid gap-1 text-[11px] text-neutral-600 sm:grid-cols-2">
        {p.employer.length > 0 && (
          <p>
            <T s={"Paid by the restaurant on top:"} />{" "}{p.employer.map((x) => `${x.label} ${money(x.amount)}`).join(", ")}{" "}<T s={"· Cost to company"} />{" "}{money(p.employerCost)}
          </p>
        )}
        {p.advanceDueAfter > 0 && <p><T s={"Advance balance today:"} />{" "}{money(p.advanceDueAfter)}</p>}
        {p.run.paidAt && <p><T s={"Paid on"} />{" "}{fmtDate(p.run.paidAt, true)}{p.run.paidVia ? ` by ${p.run.paidVia}` : ""}</p>}
      </section>

      <footer className="mt-10 grid grid-cols-2 gap-10 text-[11px] text-neutral-600">
        <p className="border-t border-neutral-400 pt-1"><T s={"Employee signature"} /></p>
        <p className="border-t border-neutral-400 pt-1 text-right"><T s={"For"} />{" "}{p.branch.restaurantName}</p>
      </footer>
      <p className="mt-4 text-center text-[10px] text-neutral-400">
        {p.run.status === "DRAFT" ? "DRAFT — not final. " : ""}<T s={"Computer-generated payslip."} />
      </p>
    </article>
  );
}
