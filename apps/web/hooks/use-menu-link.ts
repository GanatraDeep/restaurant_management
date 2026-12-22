"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LText } from "@nodedr-restaurant/types";
import { api } from "@/lib/api";

/** Rasoi OS: Dish Library dishes ↔ POS menu items of one branch. */
export interface MenuLinkOverview {
  dishes: {
    id: string;
    title: LText;
    menuPrice: number | null;
    cost: number | null;
    item: { id: string; name: string; price: number; isActive: boolean } | null;
    /** An unlinked item of the same name, ready to link. */
    suggestion: { id: string; name: string } | null;
  }[];
  items: { id: string; name: string; price: number; category: string; sopId: string | null }[];
}

export type MenuLinkStep = { dishId: string; title: LText } & (
  | { kind: "link"; itemId: string; itemName: string; itemPrice: number; dishPrice: number | null }
  | { kind: "add"; price: number; isVeg: boolean; category: string }
  | { kind: "noPrice" }
  | { kind: "price"; itemId: string; from: number; to: number }
);

export interface MenuLinkSync {
  steps: MenuLinkStep[];
  tax: number;
  done?: { linked: number; added: number; prices: number };
}

const q = (branchId: string | null) => `branchId=${encodeURIComponent(branchId ?? "")}`;

export function useMenuLinks(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["sop", "menu-link", branchId],
    queryFn: () => api.get<MenuLinkOverview>(`/sop/menu-link?${q(branchId)}`),
    enabled: !!branchId && enabled,
  });
}

export function useMenuLinkActions(branchId: string | null) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["sop"] });
    void qc.invalidateQueries({ queryKey: ["menu"] });
    void qc.invalidateQueries({ queryKey: ["public-menu"] });
  };
  return {
    sync: useMutation({
      mutationFn: (body: { create: boolean; apply: boolean; veg?: Record<string, boolean> }) =>
        api.post<MenuLinkSync>(`/sop/menu-link/sync?${q(branchId)}`, body),
      onSuccess: (_d, v) => v.apply && refresh(),
    }),
    link: useMutation({
      mutationFn: ({ sopId, menuItemId }: { sopId: string; menuItemId: string | null }) =>
        api.put(`/sop/sops/${sopId}/menu-item?${q(branchId)}`, { menuItemId }),
      onSuccess: refresh,
    }),
  };
}
