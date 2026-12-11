"use client";

import type { DiscountRuleInputDto } from "@nodedr-restaurant/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type RuleKind = "PERCENT" | "FLAT" | "BUY_X_GET_Y";
export type RuleScope = "BILL" | "CATEGORIES" | "ITEMS";
export type RuleAudience = "ALL" | "NEW_CUSTOMERS" | "RETURNING" | "MEMBERS" | "TIERS" | "CUSTOMERS";

export interface DiscountRule {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  trigger: "AUTOMATIC" | "CODE";
  code: string | null;
  kind: RuleKind;
  value: number;
  maxDiscount: number | null;
  buyQty: number | null;
  getQty: number | null;
  scope: RuleScope;
  categoryIds: string[];
  menuItemIds: string[];
  excludeMenuItemIds: string[];
  audience: RuleAudience;
  tierIds: string[];
  customerIds: string[];
  orderSources: string[];
  validFrom: string | null;
  validUntil: string | null;
  daysOfWeek: number[];
  startTime: string | null;
  endTime: string | null;
  minOrderAmount: number;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  stackable: boolean;
  showOnStore: boolean;
  createdAt: string;
}

export interface DiscountRuleOptions {
  categories: { id: string; name: string }[];
  items: { id: string; name: string; categoryId: string; price: number }[];
  tiers: { id: string; name: string }[];
  customers: { id: string; name: string | null; phone: string | null }[];
}

const q = (branchId: string | null) => `branchId=${branchId}`;

export function useDiscountRules(branchId: string | null) {
  return useQuery({
    queryKey: ["marketing", "discount-rules", branchId],
    queryFn: () => api.get<DiscountRule[]>(`/marketing/discount-rules?${q(branchId)}`),
    enabled: !!branchId,
  });
}

export function useDiscountRuleOptions(branchId: string | null) {
  return useQuery({
    queryKey: ["marketing", "discount-rule-options", branchId],
    queryFn: () => api.get<DiscountRuleOptions>(`/marketing/discount-rules/options?${q(branchId)}`),
    enabled: !!branchId,
  });
}

export function useDiscountRuleActions(branchId: string | null) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["marketing"] });
  return {
    save: useMutation({
      mutationFn: ({ id, dto }: { id: string | null; dto: DiscountRuleInputDto }) =>
        id
          ? api.put<DiscountRule>(`/marketing/discount-rules/${id}?${q(branchId)}`, dto)
          : api.post<DiscountRule>(`/marketing/discount-rules?${q(branchId)}`, dto),
      onSuccess: done,
    }),
    setActive: useMutation({
      mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
        api.patch(`/marketing/discount-rules/${id}/active?${q(branchId)}`, { isActive }),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.delete(`/marketing/discount-rules/${id}?${q(branchId)}`),
      onSuccess: done,
    }),
  };
}
