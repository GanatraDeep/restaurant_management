"use client";

import { T, tr } from "@/lib/i18n/context";

import { Printer } from "lucide-react";
import { useParams } from "next/navigation";
import { BackButton, EmptyState } from "@/components/kitchen/kit";
import { PayslipView } from "@/components/payroll/payslip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { usePayslip } from "@/hooks/use-payroll";

export default function PayslipPage() {
  const { lineId } = useParams<{ lineId: string }>();
  const { branchId } = useBranch();
  const { data, isLoading } = usePayslip(branchId, lineId);
  if (isLoading) return <Skeleton className="h-[600px] rounded-2xl" />;
  if (!data) return <EmptyState title={tr("Payslip not found")} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <BackButton href={`/staff/payroll/${data.run.id}`} label={data.run.name} />
        <Button onClick={() => window.print()}><Printer />{" "}<T s={"Print / save PDF"} /></Button>
      </div>
      <PayslipView p={data} />
    </div>
  );
}
