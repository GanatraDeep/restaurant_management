"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface DashboardSummary {
  todayRevenue: number;
  todayOrders: number;
  channels: { online: number; offline: number };
  tables: {
    available: number;
    occupied: number;
    reserved: number;
    cleaning: number;
    outOfService: number;
  };
  kitchenQueue: {
    new: number;
    accepted: number;
    preparing: number;
    ready: number;
  };
  recentOrders: {
    id: string;
    orderNumber: string;
    type: string;
    totalAmount: string;
    billedAt: string;
  }[];
}

export function useDashboardSummary(branchId: string | null) {
  return useQuery({
    queryKey: ["dashboard", "summary", branchId],
    queryFn: () =>
      api.get<DashboardSummary>(`/dashboard/summary?branchId=${branchId}`),
    enabled: !!branchId,
    refetchInterval: 15_000,
  });
}

export interface DashboardTrends {
  revenue: { date: string; amount: number }[];
  waste: { date: string; cost: number }[];
}

export function useDashboardTrends(branchId: string | null) {
  return useQuery({
    queryKey: ["dashboard", "trends", branchId],
    queryFn: () =>
      api.get<DashboardTrends>(`/dashboard/trends?branchId=${branchId}`),
    enabled: !!branchId,
    refetchInterval: 60_000,
  });
}

export interface DashboardSales {
  from: string;
  to: string;
  totalSales: number;
  orders: number;
  avgOrder: number;
  cancelledOrders: number;
  payments: { method: string; count: number; amount: number }[];
  due: { amount: number; orders: number };
  refunds: { amount: number; count: number };
  byType: { type: string; amount: number; orders: number }[];
  granularity: "hour" | "day";
  series: { key: string; amount: number; orders: number }[];
}

export type SalesPeriod =
  | {
      preset:
        | "today"
        | "yesterday"
        | "last7"
        | "last30"
        | "thisMonth"
        | "lastMonth";
    }
  | { from: string; to: string };

/**
 * All the money for a period. Presets are worked out on the server from the
 * branch's business day, so "Today" at 1am after a late night is still the
 * evening's sales.
 */
export function useDashboardSales(
  branchId: string | null,
  period: SalesPeriod,
) {
  const qs = new URLSearchParams({ branchId: branchId ?? "" });
  if ("preset" in period) qs.set("period", period.preset);
  else {
    qs.set("from", period.from);
    qs.set("to", period.to);
  }
  return useQuery({
    queryKey: ["dashboard", "sales", branchId, qs.toString()],
    queryFn: () => api.get<DashboardSales>(`/dashboard/sales?${qs.toString()}`),
    enabled: !!branchId,
    refetchInterval: 30_000,
    placeholderData: (prev) => prev,
  });
}
