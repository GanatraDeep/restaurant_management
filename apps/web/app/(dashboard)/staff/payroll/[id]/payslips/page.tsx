"use client";

import { T, tr } from "@/lib/i18n/context";

import { useQueries } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useParams } from "next/navigation";
import { BackButton, EmptyState } from "@/components/kitchen/kit";
import { PayslipView } from "@/components/payroll/payslip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { usePayRun, type Payslip } from "@/hooks/use-payroll";
import { api } from "@/lib/api";

/** Every payslip of one payroll, one per printed page. */
export default function AllPayslipsPage() {
  const { id } = useParams<{ id: string }>();
  const { branchId } = useBranch();
  const { data: run, isLoading } = usePayRun(branchId, id);
  const slips = useQueries({
    queries: (run?.lines ?? []).map((l) => ({
      queryKey: ["payroll", "payslip", branchId, l.id],
      queryFn: () => api.get<Payslip>(`/payroll/payslips/${l.id}?branchId=${branchId}`),
      enabled: !!branchId,
    })),
  });
  if (isLoading) return <Skeleton className="h-96" />;
  if (!run) return <EmptyState title={tr("Payroll not found")} />;
  const ready = slips.every((s) => s.data);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <BackButton href={`/staff/payroll/${run.id}`} label={run.name} />
        <Button onClick={() => window.print()} disabled={!ready}><Printer />{" "}<T s={"Print all"} />{" "}{run.lines.length}</Button>
      </div>
      {slips.map((s, i) => (s.data ? <PayslipView key={run.lines[i].id} p={s.data} /> : <Skeleton key={i} className="h-[600px]" />))}
    </div>
  );
}
