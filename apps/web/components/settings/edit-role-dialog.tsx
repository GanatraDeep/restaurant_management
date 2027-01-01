"use client";

import { T } from "@/lib/i18n/context";

import { useState } from "react";
import { toast } from "sonner";
import { PermissionChecklist } from "@/components/settings/permission-checklist";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KitchenAccessGrid } from "@/components/settings/kitchen-access-grid";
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
import { useUpdateRole, type RoleWithPermissions } from "@/hooks/use-roles";
import { ApiError } from "@/lib/api";

// Mounted only while a specific role is being edited (see RolesPage), keyed
// by role.id — a fresh mount per role means `label`/`permissionKeys` can be
// lazily initialized straight from `role` with no reset effect needed even
// when the user switches which role they're editing.
export function EditRoleDialog({
  role,
  onClose,
}: {
  role: RoleWithPermissions;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(role.label);
  const [permissionKeys, setPermissionKeys] = useState<string[]>(() =>
    role.permissions.map((p) => p.permission.key),
  );
  const [kitchen, setKitchen] = useState<string[]>(() => role.kitchenKeys ?? []);
  const [kitchenTouched, setKitchenTouched] = useState(false);
  const updateRole = useUpdateRole();
  const isOwner = role.name === "OWNER";

  const togglePermission = (key: string) =>
    setPermissionKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateRole.mutate(
      {
        id: role.id,
        dto: {
          label: label.trim(),
          permissionKeys,
          ...(kitchenTouched && !isOwner ? { kitchenAccess: kitchen } : {}),
        },
      },
      {
        onSuccess: () => {
          toast.success(`${label.trim()} updated`);
          onClose();
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : "Could not update role"),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle><T s={"Edit role"} /></DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="r-edit-name"><T s={"Name"} /></Label>
            <Input id="r-edit-name" value={role.name} disabled />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="r-edit-label"><T s={"Display label"} /></Label>
            <Input
              id="r-edit-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
              autoFocus
            />
          </div>

          <Tabs defaultValue="kitchen">
            <TabsList>
              <TabsTrigger value="kitchen"><T s={"Kitchen access"} /></TabsTrigger>
              <TabsTrigger value="general"><T s={"Billing, staff & settings"} /></TabsTrigger>
            </TabsList>
            <TabsContent value="kitchen" className="pt-3">
              {isOwner ? (
                <p className="text-sm text-muted-foreground"><T s={"The Owner role always has full kitchen access."} /></p>
              ) : (
                <KitchenAccessGrid value={kitchen} onChange={(v) => { setKitchen(v); setKitchenTouched(true); }} />
              )}
            </TabsContent>
            <TabsContent value="general" className="pt-3">
              <PermissionChecklist selected={permissionKeys} onToggle={togglePermission} />
            </TabsContent>
          </Tabs>

          <DialogFooter>
            <Button type="submit" disabled={updateRole.isPending}>
              {updateRole.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
