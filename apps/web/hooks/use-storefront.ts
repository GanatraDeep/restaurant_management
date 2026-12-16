"use client";

import type { StorefrontBranchDto, StorefrontSettingsDto } from "@nodedr-restaurant/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { payWithRazorpay } from "@/hooks/use-billing";

export interface StorefrontAccess {
  allowed: boolean;
  reason: string;
  mode: "FREE" | "ADMIN_ONLY" | "ONE_TIME" | "MONTHLY" | "TERMS";
  priceMinor: number;
  currency: string;
  /** TERMS: the lengths on sale (e.g. 6 months, 1 year). */
  terms?: { months: number; priceMinor: number; perMonthMinor: number; label: string }[];
  /** TERMS is a top-up: the POS plan must be active to buy it. */
  needsPosPlan?: boolean;
  trialDays?: number;
  trialEndsAt?: string | null;
  trialActive?: boolean;
  canClaimTrial?: boolean;
  /** "After the free trial you'll need a 6-month or 1-year plan…" */
  afterTrial?: string;
  inPlan: boolean;
  granted: boolean;
  blocked: boolean;
  paidAt: string | null;
  paidUntil: string | null;
  onlinePayments: boolean;
  canBuy: boolean;
}

export interface StorefrontRow {
  published: boolean;
  template: string;
  theme: Record<string, unknown> | null;
  tagline: string | null;
  about: string | null;
  bannerUrl: string | null;
  bannerTitle: string | null;
  bannerSubtitle: string | null;
  announcement: string | null;
  sections: unknown;
  featuredItemIds: string[];
  instagram: string | null;
  facebook: string | null;
  whatsapp: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface StorefrontBranchRow {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  storefrontListed: boolean;
  storefrontDelivery: boolean;
  storefrontTakeaway: boolean;
  storefrontPayMode: "PAY_FIRST" | "COD" | "BOTH";
  storefrontPaused: boolean;
  storefrontBookings: boolean;
  storefrontBookingNote: string | null;
  storefrontTablePicker: boolean;
  storefrontBookingWhatsApp: boolean;
  deliveryZones: number;
}

export interface StorefrontData {
  slug: string;
  restaurantName: string;
  logoUrl: string | null;
  hasUpi: boolean;
  live: boolean;
  storefront: StorefrontRow;
  access: StorefrontAccess;
  branches: StorefrontBranchRow[];
}

const KEY = ["storefront"] as const;

export function useStorefront() {
  return useQuery({ queryKey: KEY, queryFn: () => api.get<StorefrontData>("/storefront") });
}

export function useStorefrontStats() {
  return useQuery({
    queryKey: [...KEY, "stats"],
    queryFn: () =>
      api.get<{ days: number; orders: number; paidOrders: number; sales: number; customers: number }>(
        "/storefront/stats",
      ),
  });
}

export function useSaveStorefront() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: StorefrontSettingsDto) => api.put<StorefrontData>("/storefront", dto),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

export function useSaveStorefrontBranch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: StorefrontBranchDto }) =>
      api.patch<StorefrontData>(`/storefront/branches/${id}`, dto),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

export function useUploadStorefrontImage() {
  return useMutation({
    mutationFn: (file: File) => api.upload<{ url: string }>("/storefront/upload-image", file),
  });
}

export async function checkSlug(slug: string) {
  return api.get<{ available: boolean; reason?: string }>(
    `/storefront/slug-check?slug=${encodeURIComponent(slug)}`,
  );
}

export function useBuyStorefront() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (months?: number) => {
      const result = await api.post<Parameters<typeof payWithRazorpay>[0]>("/storefront/buy", { months });
      const paid = await payWithRazorpay(result, result.planName);
      return paid;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRequestStorefront() {
  return useMutation({
    mutationFn: (note?: string) => api.post<{ ok: boolean }>("/storefront/request", { note }),
  });
}

/** Start the free storefront trial (once per restaurant). */
export function useClaimStorefrontTrial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<StorefrontAccess>("/storefront/trial"),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
