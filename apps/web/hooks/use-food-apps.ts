"use client";

import type {
  AggregatorAccountDto,
  AggregatorAdjustmentDto,
  AggregatorPayoutDto,
  AggregatorPricesDto,
} from "@nodedr-restaurant/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { MenuItem } from "@/hooks/use-menu";

/** A food app (Zomato, Swiggy...) whose orders are entered by hand. */
export interface FoodApp {
  id: string;
  name: string;
  commissionPct: number;
  gstOnCommission: boolean;
  fixedFee: number;
  gstByAggregator: boolean;
  hideBillPrices: boolean;
  color: string | null;
  isActive: boolean;
  sortOrder: number;
  orderCount: number;
  /** Only items that differ from the menu: a price of its own or switched off. */
  prices: { menuItemId: string; price: number | null; isAvailable: boolean }[];
}

/** Shown wherever food-app orders are taken. */
export const FOOD_APP_DISCLAIMER =
  "Manual entry: punch the order exactly as received on the app. Automatic integration is coming later.";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * The menu item as sold on the app: its app price, half and variants scaled
 * by the same ratio (the server prices it the same way), or null when the
 * item is switched off on that app.
 */
export function appMenuItem(item: MenuItem, app: FoodApp | null | undefined): MenuItem | null {
  if (!app) return item;
  const row = app.prices.find((p) => p.menuItemId === item.id);
  if (!row) return item;
  if (!row.isAvailable) return null;
  if (row.price == null) return item;
  const base = Number(item.price);
  const ratio = base > 0 ? row.price / base : 1;
  const scale = (v: number) => round2(v * ratio);
  return {
    ...item,
    price: String(row.price),
    halfPrice: item.halfPrice == null ? null : String(scale(Number(item.halfPrice))),
    variants: (item.variants ?? []).map((v) => ({ ...v, price: scale(Number(v.price)) })),
  };
}

const key = (branchId: string | null) => ["food-apps", branchId] as const;

export function useFoodApps(branchId: string | null) {
  return useQuery({
    queryKey: key(branchId),
    queryFn: () => api.get<FoodApp[]>(`/food-apps?branchId=${branchId}`),
    enabled: !!branchId,
  });
}

export function useSaveFoodApp(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id?: string; dto: AggregatorAccountDto }) =>
      id
        ? api.patch<FoodApp>(`/food-apps/${id}?branchId=${branchId}`, dto)
        : api.post<FoodApp>(`/food-apps?branchId=${branchId}`, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

export function useDeleteFoodApp(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete<{ deleted: boolean; switchedOff: boolean }>(`/food-apps/${id}?branchId=${branchId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

export function useSaveFoodAppPrices(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: AggregatorPricesDto }) =>
      api.put<{ saved: number }>(`/food-apps/${id}/prices?branchId=${branchId}`, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

// ------------------------------------------------------------ Payouts

export interface FoodAppOrder {
  id: string;
  orderNumber: string;
  date: string;
  billedAt: string;
  aggregatorAccountId: string;
  aggregatorRef: string | null;
  invoice: number;
  taxRetained: number;
  commission: number;
  commissionTax: number;
  fee: number;
  expectedPayout: number;
  adjustments: { id: string; amount: number; reason: string; note: string | null; createdByName: string | null; createdAt: string }[];
  adjustmentTotal: number;
  netPayout: number;
}

export interface FoodAppSummaryRow {
  id: string;
  name: string;
  color: string | null;
  isActive: boolean;
  orders: number;
  invoice: number;
  taxRetained: number;
  commission: number;
  commissionTax: number;
  fees: number;
  expectedPayout: number;
  adjustments: number;
  netExpected: number;
  received: number;
  pending: number;
  otherAdjustments: { id: string; amount: number; reason: string; note: string | null; date: string; createdByName: string | null }[];
  payouts: {
    id: string;
    fromDate: string;
    toDate: string;
    receivedOn: string;
    amount: number;
    reference: string | null;
    note: string | null;
    createdByName: string | null;
  }[];
}

export function useFoodAppSummary(branchId: string | null, from: string, to: string) {
  return useQuery({
    queryKey: ["food-apps", "summary", branchId, from, to],
    queryFn: () =>
      api.get<{ from: string; to: string; apps: FoodAppSummaryRow[] }>(
        `/food-apps/payouts/summary?branchId=${branchId}&from=${from}&to=${to}`,
      ),
    enabled: !!branchId && !!from && !!to,
  });
}

export function useFoodAppOrders(branchId: string | null, from: string, to: string, appId: string | null) {
  return useQuery({
    queryKey: ["food-apps", "orders", branchId, from, to, appId],
    queryFn: () =>
      api.get<FoodAppOrder[]>(
        `/food-apps/payouts/orders?branchId=${branchId}&from=${from}&to=${to}${appId ? `&appId=${appId}` : ""}`,
      ),
    enabled: !!branchId && !!from && !!to,
  });
}

export function useAddFoodAppAdjustment(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: AggregatorAdjustmentDto) => api.post(`/food-apps/adjustments?branchId=${branchId}`, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

export function useRemoveFoodAppAdjustment(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/food-apps/adjustments/${id}?branchId=${branchId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

export function useAddFoodAppPayout(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: AggregatorPayoutDto) => api.post(`/food-apps/payouts?branchId=${branchId}`, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}

export function useRemoveFoodAppPayout(branchId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/food-apps/payouts/${id}?branchId=${branchId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-apps"] }),
  });
}
