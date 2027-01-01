"use client";

import { T, tr } from "@/lib/i18n/context";

import { useState } from "react";
import { toast } from "sonner";
import { PermissionChecklist } from "@/components/settings/permission-checklist";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KitchenAccessGrid } from "@/components/settings/kitchen-access-grid";
import { KITCHEN_READ_KEYS } from "@nodedr-restaurant/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateRole } from "@/hooks/use-roles";
import { ApiError } from "@/lib/api";

// Mounted only while the "Create role" dialog is open (see RolesPage) —
// conditional mount, not an open-prop + reset-effect, so every open starts
// with clean state for free.
export function CreateRoleDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [permissionKeys, setPermissionKeys] = useState<string[]>([]);
  // New roles start as kitchen staff: read, fill checklists, add logs.
  const [kitchen, setKitchen] = useState<string[]>(() => [...KITCHEN_READ_KEYS]);
  const createRole = useCreateRole();

  const togglePermission = (key: string) =>
    setPermissionKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createRole.mutate(
      { name: name.trim(), label: label.trim(), permissionKeys, kitchenAccess: kitchen },
      {
        onSuccess: () => {
          toast.success(`${label.trim()} role created`);
          onClose();
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : "Could not create role"),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle><T s={"Create custom role"} /></DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-name"><T s={"Name"} /></Label>
              <Input
                id="r-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr("DISPLAY")}
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-label"><T s={"Display label"} /></Label>
              <Input
                id="r-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={tr("Display")}
                required
              />
            </div>
          </div>

          <Tabs defaultValue="kitchen">
            <TabsList>
              <TabsTrigger value="kitchen"><T s={"Kitchen access"} /></TabsTrigger>
              <TabsTrigger value="general"><T s={"Billing, staff & settings"} /></TabsTrigger>
            </TabsList>
            <TabsContent value="kitchen" className="pt-3">
              <KitchenAccessGrid value={kitchen} onChange={setKitchen} />
            </TabsContent>
            <TabsContent value="general" className="pt-3">
              <PermissionChecklist selected={permissionKeys} onToggle={togglePermission} />
            </TabsContent>
          </Tabs>

          <DialogFooter>
            <Button type="submit" disabled={createRole.isPending}>
              {createRole.isPending ? "Creating…" : "Create role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
