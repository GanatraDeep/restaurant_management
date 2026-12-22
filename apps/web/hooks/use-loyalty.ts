"use client";

import type {
  LoyaltyAdjustDto,
  LoyaltyProgramDto,
  LoyaltyRewardDto,
  LoyaltyTierDto,
} from "@nodedr-restaurant/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface LoyaltyProgram extends LoyaltyProgramDto {
  configured: boolean;
  expiryDays: number | null;
}

export interface LoyaltyTier {
  id: string;
  name: string;
  minSpend: number;
  minVisits: number;
  earnMultiplier: number;
  color: string;
  perks: string | null;
  sortOrder?: number;
}

export interface LoyaltyReward {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number;
  value: string | number;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface LoyaltyOverview {
  program: LoyaltyProgram;
  days: number;
  members: number;
  activeMembers: number;
  pointsOutstanding: number;
  pointsLiability: number;
  walletOutstanding: number;
  earned: number;
  bonuses: number;
  redeemed: number;
  redemptions: number;
  expired: number;
  cashbackGiven: number;
  discountGiven: number;
  sales: number;
  orders: number;
  memberSales: number;
  memberOrders: number;
  repeatSales: number;
  repeatOrders: number;
  tiers: { id: string; name: string; color: string; members: number }[];
  topReferrers: { id: string; name: string | null; phone: string | null; referrals: number }[];
  daily: { day: string; earned: number; redeemed: number }[];
}

export interface LoyaltyMemberRow {
  id: string;
  name: string | null;
  phone: string | null;
  points: number;
  wallet: number;
  lifetimeSpend: number;
  visitCount: number;
  lastVisitAt: string | null;
  referralCode: string | null;
  referrals: number;
  birthday: string | null;
  joinedAt: string;
  tier: { id: string; name: string; color: string } | null;
}

export interface LoyaltyHistoryRow {
  id: string;
  type: string;
  points: number;
  amount: number;
  note: string | null;
  orderId: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface LoyaltyMemberDetail {
  customer: {
    id: string;
    name: string | null;
    phone: string | null;
    points: number;
    wallet: number;
    lifetimeSpend: number;
    visitCount: number;
    lastVisitAt: string | null;
    referralCode: string;
    birthday: string | null;
    anniversary: string | null;
  };
  program: {
    enabled: boolean;
    name: string;
    mode: "POINTS" | "CASHBACK";
    pointValue: number;
    earnPerCurrency: number;
    cashbackPercent: number;
    minPointsToRedeem: number;
    maxRedeemPercent: number;
    referrerBonus: number;
    refereeBonus: number;
  };
  pointsWorth: number;
  expiringSoon: number;
  tier: (LoyaltyTier & { perks?: string | null }) | null;
  next: { tier: LoyaltyTier; spendNeeded: number; visitsNeeded: number } | null;
  rewards: {
    id: string;
    name: string;
    description: string | null;
    pointsCost: number;
    value: number;
    imageUrl: string | null;
    affordable: boolean;
  }[];
  history: LoyaltyHistoryRow[];
}

export interface LoyaltyActivityRow extends LoyaltyHistoryRow {
  customer: { id: string; name: string | null; phone: string | null } | null;
}

const key = (branchId: string | null) => ["loyalty", branchId] as const;

export function useLoyaltyProgram(branchId: string | null) {
  return useQuery({
    queryKey: [...key(branchId), "program"],
    queryFn: () =>
      api.get<{ program: LoyaltyProgram; tiers: LoyaltyTier[]; rewards: LoyaltyReward[] }>(
        `/loyalty/program?branchId=${branchId}`,
      ),
    enabled: !!branchId,
  });
}

export function useLoyaltyOverview(branchId: string | null, days: number) {
  return useQuery({
    queryKey: [...key(branchId), "overview", days],
    queryFn: () => api.get<LoyaltyOverview>(`/loyalty/overview?branchId=${branchId}&days=${days}`),
    enabled: !!branchId,
  });
}

export function useLoyaltyMembers(
  branchId: string | null,
  q: { search?: string; tier?: string; sort?: string },
) {
  const params = new URLSearchParams({ branchId: branchId ?? "" });
  if (q.search) params.set("search", q.search);
  if (q.tier) params.set("tier", q.tier);
  if (q.sort) params.set("sort", q.sort);
  return useQuery({
    queryKey: [...key(branchId), "members", q],
    queryFn: () => api.get<LoyaltyMemberRow[]>(`/loyalty/members?${params.toString()}`),
    enabled: !!branchId,
  });
}

export function useLoyaltyMember(branchId: string | null, id: string | null) {
  return useQuery({
    queryKey: [...key(branchId), "member", id],
    queryFn: () => api.get<LoyaltyMemberDetail>(`/loyalty/members/${id}?branchId=${branchId}`),
    enabled: !!branchId && !!id,
  });
}

export function useLoyaltyActivity(branchId: string | null) {
  return useQuery({
    queryKey: [...key(branchId), "activity"],
    queryFn: () => api.get<LoyaltyActivityRow[]>(`/loyalty/activity?branchId=${branchId}`),
    enabled: !!branchId,
  });
}

function useInvalidate(branchId: string | null) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: key(branchId) });
    qc.invalidateQueries({ queryKey: ["customers", branchId] });
  };
}

export function useSaveLoyaltyProgram(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: (dto: LoyaltyProgramDto) =>
      api.put<LoyaltyProgram>(`/loyalty/program?branchId=${branchId}`, dto),
    onSuccess: invalidate,
  });
}

export function useSaveLoyaltyTier(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: ({ id, dto }: { id?: string; dto: LoyaltyTierDto }) =>
      id
        ? api.patch<LoyaltyTier>(`/loyalty/tiers/${id}?branchId=${branchId}`, dto)
        : api.post<LoyaltyTier>(`/loyalty/tiers?branchId=${branchId}`, dto),
    onSuccess: invalidate,
  });
}

export function useDeleteLoyaltyTier(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: (id: string) => api.delete(`/loyalty/tiers/${id}?branchId=${branchId}`),
    onSuccess: invalidate,
  });
}

export function useSaveLoyaltyReward(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: ({ id, dto }: { id?: string; dto: LoyaltyRewardDto }) =>
      id
        ? api.patch<LoyaltyReward>(`/loyalty/rewards/${id}?branchId=${branchId}`, dto)
        : api.post<LoyaltyReward>(`/loyalty/rewards?branchId=${branchId}`, dto),
    onSuccess: invalidate,
  });
}

export function useDeleteLoyaltyReward(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: (id: string) => api.delete(`/loyalty/rewards/${id}?branchId=${branchId}`),
    onSuccess: invalidate,
  });
}

export function useAdjustLoyalty(branchId: string | null) {
  const invalidate = useInvalidate(branchId);
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: LoyaltyAdjustDto }) =>
      api.post(`/loyalty/members/${id}/adjust?branchId=${branchId}`, dto),
    onSuccess: invalidate,
  });
}

/** Swatch colours for tier names (matches LOYALTY_TIER_COLORS). */
export const TIER_SWATCH: Record<string, string> = {
  bronze: "#B07142",
  silver: "#8A94A6",
  gold: "#C99A1E",
  platinum: "#5B7083",
  diamond: "#3E8ED0",
  emerald: "#1F9D6B",
  ruby: "#C2334D",
  gray: "#9CA3AF",
};

export const LEDGER_LABELS: Record<string, string> = {
  EARN: "Earned",
  REDEEM: "Redeemed",
  BONUS: "Bonus",
  REFERRAL: "Referral",
  CASHBACK: "Cashback",
  EXPIRE: "Expired",
  REVERSAL: "Reversed",
  ADJUST: "Adjusted",
};
