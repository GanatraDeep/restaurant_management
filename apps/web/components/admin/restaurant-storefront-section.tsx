"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminStorefrontAccessDto } from "@nodedr-restaurant/types";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { StorefrontAccess } from "@/hooks/use-storefront";
import { api, ApiError } from "@/lib/api";

/** Admin → Restaurants → Manage: give, block or extend one restaurant's online store. */
export function RestaurantStorefrontSection({ restaurantId, slug }: { restaurantId: string; slug: string | null }) {
  const qc = useQueryClient();
  const key = ["admin", "storefront", restaurantId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => api.get<StorefrontAccess>(`/admin/restaurants/${restaurantId}/storefront`),
  });
  const [until, setUntil] = useState("");
  const save = useMutation({
    mutationFn: (dto: AdminStorefrontAccessDto) => api.patch(`/admin/restaurants/${restaurantId}/storefront`, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["admin", "restaurants"] });
      toast.success("Online store access updated");
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not update"),
  });

  return (
    <section className="flex flex-col gap-2">
      <Label>Online store</Label>
      <p className="text-xs text-muted-foreground">
        {data ? (data.allowed ? `On — ${data.reason}` : `Off — ${data.reason}`) : "…"}
        {slug && ` · /s/${slug}`}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          <Switch
            checked={!!data?.granted}
            disabled={!data || save.isPending}
            onCheckedChange={(v) => save.mutate({ granted: v })}
          />
          Give free
        </label>
        <label className="flex items-center gap-2">
          <Switch
            checked={!!data?.blocked}
            disabled={!data || save.isPending}
            onCheckedChange={(v) => save.mutate({ blocked: v })}
          />
          Block
        </label>
      </div>
      {data?.mode === "MONTHLY" && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="w-40" aria-label="Paid until" />
          <Button
            variant="outline"
            disabled={!until || save.isPending}
            onClick={() => save.mutate({ paidUntil: new Date(`${until}T23:59:59`) })}
          >
            Set paid until
          </Button>
          {data.paidUntil && (
            <span className="text-xs text-muted-foreground">now {new Date(data.paidUntil).toLocaleDateString("en-IN")}</span>
          )}
        </div>
      )}
    </section>
  );
}
