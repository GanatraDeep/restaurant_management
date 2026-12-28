"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface ProductUpdate {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
}

/** "What's new" notes this person hasn't seen yet (the popup). */
export function useUnreadUpdates() {
  return useQuery({
    queryKey: ["product-updates", "unread"],
    queryFn: () => api.get<ProductUpdate[]>("/product-updates/unread"),
    staleTime: 5 * 60_000,
    refetchInterval: 30 * 60_000,
  });
}

export function useProductUpdates() {
  return useQuery({
    queryKey: ["product-updates", "all"],
    queryFn: () => api.get<ProductUpdate[]>("/product-updates"),
  });
}

export function useMarkUpdatesRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.post("/product-updates/read", { ids }),
    onSuccess: () => qc.setQueryData(["product-updates", "unread"], []),
  });
}
