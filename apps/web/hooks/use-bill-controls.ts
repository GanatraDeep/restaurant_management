"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BillControls, UpdateBillControlsDto } from "@nodedr-restaurant/types";
import { api } from "@/lib/api";

export type BillControlsView = BillControls & { canApprove: boolean };

export function useBillControls() {
  return useQuery({
    queryKey: ["bill-controls"],
    queryFn: () => api.get<BillControlsView>("/bill-controls"),
    staleTime: 60_000,
  });
}

export function useUpdateBillControls() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateBillControlsDto) => api.patch<BillControlsView>("/bill-controls", dto),
    onSuccess: (data) => qc.setQueryData(["bill-controls"], data),
  });
}

/** Owner / managers who can approve, for the PIN dialog. */
export function useApprovers(enabled: boolean) {
  return useQuery({
    queryKey: ["bill-controls", "approvers"],
    queryFn: () => api.get<{ id: string; name: string; hasPin: boolean }[]>("/bill-controls/approvers"),
    enabled,
    staleTime: 60_000,
  });
}

/** Owner / administrator: change a paid bill's payment, or reopen it. */
export function usePaidBillActions(branchId: string | null) {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: ["orders"] });
  return {
    editPayments: useMutation({
      mutationFn: (v: { orderId: string; payments: { method: string; amount: number; reference?: string }[]; reason?: string }) =>
        api.post(`/orders/${v.orderId}/payments/edit?branchId=${branchId}`, { payments: v.payments, reason: v.reason }),
      onSuccess: done,
    }),
    reopen: useMutation({
      mutationFn: (v: { orderId: string; reason?: string }) =>
        api.post(`/orders/${v.orderId}/reopen?branchId=${branchId}`, { reason: v.reason }),
      onSuccess: () => {
        done();
        void qc.invalidateQueries({ queryKey: ["tables"] });
        void qc.invalidateQueries({ queryKey: ["floors"] });
      },
    }),
  };
}
