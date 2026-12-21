"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CommunityMemberDto,
  CommunityModeDto,
  CommunityTopicDto,
  IngredientRateDto,
  KitchenGuideDto,
  KitchenLogDto,
  LText,
  PrepCost,
  SopCategoryDto,
  SopChannelPrice,
  SopCostPatchDto,
  SopCostSettingsDto,
  VendorDto,
} from "@nodedr-restaurant/types";
import { api } from "@/lib/api";
import type { SopCategoryRow } from "@/hooks/use-sop";

const q = (branchId: string | null) => `branchId=${encodeURIComponent(branchId ?? "")}`;

export interface GuideRow extends Omit<KitchenGuideDto, "frequency" | "target"> {
  id: string;
  frequency: Partial<LText> | null;
  target: Partial<LText> | null;
  sortOrder: number;
  updatedByName: string | null;
  updatedAt: string;
}

export interface LogRow {
  id: string;
  kind: "OIL" | "IN" | "OUT";
  at: string;
  item: string | null;
  qty: string | null;
  note: string | null;
  byName: string;
}

export interface VendorRow extends VendorDto {
  id: string;
}

export interface PhotoRow {
  id: string;
  url: string;
  variant: string | null;
  note: string | null;
  byName: string;
  createdAt: string;
  sop: { id: string; title: LText };
}

export interface CostOverview {
  settings: SopCostSettingsDto;
  /** Prep recipes (misos): costed per batch / kg / L / portion, not sold. */
  preps: {
    id: string;
    title: LText;
    categoryId: string | null;
    batchQty: number | null;
    batchUnit: string | null;
    batchPortions: number | null;
    cost: PrepCost | null;
    /** Dishes / preps that use it. */
    usedIn: number;
  }[];
  dishes: {
    id: string;
    title: LText;
    categoryId: string | null;
    menuPrice: number | null;
    /** Prices of its own per channel / version. */
    channelPrices: SopChannelPrice[];
    soldPerMonth: number | null;
    variants: {
      variant: string;
      total: number | null;
      ingredients: number;
      accompaniments: number;
      packaging: number;
      extras: number;
      priced: number;
      missing: number;
      /** This version's menu price (the Jain version can have its own). */
      price: number | null;
      foodCostPct: number | null;
      /** Per channel: what it sells for there (own = a price of its own), food cost %, ₹ left. */
      channels: { name: string; price: number | null; own: boolean; foodCostPct: number | null; contribution: number | null }[];
    }[];
  }[];
}

export interface ImportResult {
  categories: number;
  dishes: number;
  skipped: number;
  photos: number;
  guides: number;
  playbooks: number;
  checklists: number;
  compliance: number;
  vendors: number;
  errors: string[];
}

export const useSopCategories = () =>
  useQuery({ queryKey: ["sop", "categories"], queryFn: () => api.get<SopCategoryRow[]>("/sop/categories") });

export const useGuides = (section?: string) =>
  useQuery({
    queryKey: ["sop", "guides", section ?? "all"],
    queryFn: () => api.get<GuideRow[]>(`/sop/guides${section ? `?section=${section}` : ""}`),
  });

export const useKitchenLogs = (branchId: string | null, kind: LogRow["kind"], days = 30) =>
  useQuery({
    queryKey: ["sop", "logs", branchId, kind, days],
    queryFn: () => api.get<LogRow[]>(`/sop/logs?${q(branchId)}&kind=${kind}&days=${days}`),
    enabled: !!branchId,
  });

export const useVendors = () => useQuery({ queryKey: ["sop", "vendors"], queryFn: () => api.get<VendorRow[]>("/sop/vendors") });

export const usePhotoLog = (enabled: boolean) =>
  useQuery({ queryKey: ["sop", "photos"], queryFn: () => api.get<PhotoRow[]>("/sop/photos"), enabled });

export const useCostOverview = (enabled: boolean) =>
  useQuery({ queryKey: ["sop", "costing"], queryFn: () => api.get<CostOverview>("/sop/costing"), enabled });

export interface RateRow {
  key: string;
  name: string;
  /** kg | L | pc */
  basis: string;
  rate: number | null;
  min: number | null;
  max: number | null;
  /** Dishes use different rates for it. */
  varies: boolean;
  dishes: { id: string; title: string }[];
  /** Dishes that cost it in another unit (per piece vs per kg) — the book leaves these alone. */
  otherUnit: { id: string; title: string }[];
  vendor: { id: string; name: string; phone: string | null } | null;
  changedAt: string | null;
  previousRate: number | null;
  changePct: number | null;
}

export interface RateChangeRow {
  id: string;
  rate: string;
  basis: string;
  vendorName: string | null;
  source: "DISH" | "EXCEL" | "RATE_BOOK" | "FIRST_SEEN";
  note: string | null;
  byName: string | null;
  at: string;
}

export const useRateBook = (enabled: boolean) =>
  useQuery({ queryKey: ["sop", "rates"], queryFn: () => api.get<RateRow[]>("/sop/rates"), enabled });

export const useRateHistory = (name: string | null) =>
  useQuery({
    queryKey: ["sop", "rates", "history", name],
    queryFn: () => api.get<RateChangeRow[]>(`/sop/rates/history?name=${encodeURIComponent(name ?? "")}`),
    enabled: !!name,
  });

export const useCostSettings = (enabled: boolean) =>
  useQuery({ queryKey: ["sop", "costing", "settings"], queryFn: () => api.get<SopCostSettingsDto>("/sop/costing/settings"), enabled });

export function useKitchenActions(branchId: string | null) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["sop"] });
  const useM = <V, R = unknown>(fn: (v: V) => Promise<R>) => useMutation({ mutationFn: fn, onSuccess: done });
  return {
    saveCategory: useM((v: { id?: string; dto: SopCategoryDto }) =>
      v.id ? api.patch(`/sop/categories/${v.id}`, v.dto) : api.post<SopCategoryRow>("/sop/categories", v.dto),
    ),
    deleteCategory: useM((id: string) => api.delete(`/sop/categories/${id}`)),
    importCategories: useM<void, { added: number }>(() => api.post<{ added: number }>("/sop/categories/import")),
    saveGuide: useM((v: { id?: string; dto: KitchenGuideDto }) =>
      v.id ? api.patch<GuideRow>(`/sop/guides/${v.id}`, v.dto) : api.post<GuideRow>("/sop/guides", v.dto),
    ),
    deleteGuide: useM((id: string) => api.delete(`/sop/guides/${id}`)),
    importGuides: useM((section?: string) =>
      api.post<{ added: number }>(`/sop/guides/import${section ? `?section=${section}` : ""}`),
    ),
    addLog: useM((dto: KitchenLogDto) => api.post<LogRow>(`/sop/logs?${q(branchId)}`, dto)),
    deleteLog: useM((id: string) => api.delete(`/sop/logs/${id}?${q(branchId)}`)),
    saveVendor: useM((v: { id?: string; dto: VendorDto }) =>
      v.id ? api.patch(`/sop/vendors/${v.id}`, v.dto) : api.post("/sop/vendors", v.dto),
    ),
    deleteVendor: useM((id: string) => api.delete(`/sop/vendors/${id}`)),
    addPhoto: useM((v: { sopId: string; url: string; variant?: string | null; note?: string }) =>
      api.post(`/sop/sops/${v.sopId}/photos?${q(branchId)}`, { url: v.url, variant: v.variant ?? null, note: v.note }),
    ),
    deletePhoto: useM((id: string) => api.delete(`/sop/photos/${id}`)),
    patchCost: useM((v: { id: string; dto: Partial<SopCostPatchDto> }) => api.patch(`/sop/sops/${v.id}/cost`, v.dto)),
    setRate: useM((dto: IngredientRateDto) => api.put<{ dishes: number }>("/sop/rates", dto)),
    saveCostSettings: useM((dto: SopCostSettingsDto) => api.put<SopCostSettingsDto>("/sop/costing/settings", dto)),
    importFile: useM((file: File) => api.upload<ImportResult>(`/sop/import?${q(branchId)}`, file)),
  };
}

// ---------------------------------------------------------------- Community (owner only)

export interface CommunityMemberRow extends Omit<CommunityMemberDto, "photoUrl"> {
  id: string;
  photoUrl: string | null;
  updatedAt: string;
}
export interface CommunityTopicRow {
  id: string;
  title: string;
  titleHi: string | null;
  notes: string | null;
  sortOrder: number;
}
export interface CommunityData {
  mode: CommunityModeDto["mode"];
  members: CommunityMemberRow[];
  topics: CommunityTopicRow[];
}

export const useCommunity = (enabled: boolean) =>
  useQuery({ queryKey: ["sop", "community"], queryFn: () => api.get<CommunityData>("/sop/community"), enabled });

export function useCommunityActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["sop", "community"] });
  const useM = <V, R = unknown>(fn: (v: V) => Promise<R>) => useMutation({ mutationFn: fn, onSuccess: done });
  return {
    setMode: useM((mode: CommunityModeDto["mode"]) => api.put<CommunityData>("/sop/community/mode", { mode })),
    saveMember: useM((v: { id?: string; dto: CommunityMemberDto }) =>
      v.id ? api.patch(`/sop/community/members/${v.id}`, v.dto) : api.post("/sop/community/members", v.dto),
    ),
    deleteMember: useM((id: string) => api.delete(`/sop/community/members/${id}`)),
    saveTopic: useM((v: { id?: string; dto: CommunityTopicDto }) =>
      v.id ? api.patch(`/sop/community/topics/${v.id}`, v.dto) : api.post("/sop/community/topics", v.dto),
    ),
    deleteTopic: useM((id: string) => api.delete(`/sop/community/topics/${id}`)),
  };
}
