"use client";

import { ChevronDown, Store } from "lucide-react";
import { useState } from "react";
import { AppMenuDialog } from "@/components/food-apps/app-menu-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useFoodApps, type FoodApp } from "@/hooks/use-food-apps";

/** Menu page: each food app's own prices and on/off items. Hidden when the branch has no apps. */
export function FoodAppMenusButton({ branchId }: { branchId: string }) {
  const { data: apps } = useFoodApps(branchId);
  const [open, setOpen] = useState<FoodApp | null>(null);
  if (!apps?.length) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" className="gap-1.5" />}>
          <Store className="h-4 w-4" /> Food app menus <ChevronDown className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {apps.map((a) => (
            <DropdownMenuItem key={a.id} onClick={() => setOpen(a)}>
              <Store className="h-4 w-4" style={a.color ? { color: a.color } : undefined} />
              {a.name}
              {!a.isActive && <span className="text-xs text-muted-foreground">(off)</span>}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {open && <AppMenuDialog branchId={branchId} app={open} onClose={() => setOpen(null)} />}
    </>
  );
}
