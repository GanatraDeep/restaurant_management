"use client";

import { use } from "react";
import { DishPage } from "@/components/kitchen/dish-page";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useSop } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";

export default function SopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: me } = useCurrentUser();
  // Costs, rates and selling prices on the page follow "See costs".
  const manager = hasPermission(me?.user, "kitchen.dishes.cost");
  const { data: sop, isLoading, error } = useSop(id);
  if (error) return <p className="p-6 text-sm text-muted-foreground">{error instanceof ApiError ? error.message : "Something went wrong"}</p>;
  if (isLoading || !sop) return <Skeleton className="mx-auto h-96 w-full max-w-3xl rounded-2xl" />;
  // Re-mount when the dish is saved elsewhere so the cost editor starts fresh.
  return <DishPage key={`${sop.id}:${sop.version}`} sop={sop} manager={manager} />;
}
