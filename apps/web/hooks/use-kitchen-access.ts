"use client";

import { hasPermission, useCurrentUser } from "@/hooks/use-auth";

/**
 * Kitchen access from the role's grid (Settings → Roles): can("dishes.edit"),
 * can("dishes.cost"), can("checklists.fill")… The server checks the same keys.
 */
export function useKitchenCan() {
  const { data: me } = useCurrentUser();
  return (key: string) => hasPermission(me?.user, `kitchen.${key}`);
}
