"use client";

import { T } from "@/lib/i18n/context";

import { KITCHEN_KEYS } from "@nodedr-restaurant/types";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CreateRoleDialog } from "@/components/settings/create-role-dialog";
import { EditRoleDialog } from "@/components/settings/edit-role-dialog";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDeleteRole, useRoles, type RoleWithPermissions } from "@/hooks/use-roles";
import { ApiError } from "@/lib/api";

export default function RolesPage() {
  const { data: roles, isLoading } = useRoles();
  const deleteRole = useDeleteRole();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleWithPermissions | null>(null);

  const onDelete = (role: RoleWithPermissions) => {
    if (!confirm(`Delete the "${role.label}" role? This cannot be undone.`)) return;
    deleteRole.mutate(role.id, {
      onSuccess: () => toast.success(`${role.label} deleted`),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : "Could not delete role"),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground"><T s={"Settings"} /></h1>
        <p className="text-sm text-muted-foreground"><T s={"Restaurant, branch, and staff configuration"} /></p>
      </div>

      <SettingsTabs />

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-medium text-foreground"><T s={"Roles & permissions"} /></h2>
            <p className="text-sm text-muted-foreground">
              <T s={"Seeded roles cover the common staff types. Create a custom role — a display screen, a valet, a host — with exactly the permissions it needs."} />
            </p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <T s={"Create role"} />
          </Button>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : roles && roles.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead><T s={"Role"} /></TableHead>
                <TableHead><T s={"Type"} /></TableHead>
                <TableHead><T s={"Permissions"} /></TableHead>
                <TableHead className="text-right"><T s={"Actions"} /></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id}>
                  <TableCell className="font-medium text-foreground">
                    {role.label}
                    <div className="text-xs font-normal text-muted-foreground">{role.name}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={role.isSystem ? "secondary" : "outline"} className="font-normal">
                      {role.isSystem ? "Seeded" : "Custom"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {role.permissions.filter((p) => !p.permission.key.startsWith("sop.")).length} granted
                    <div className="text-xs">
                      <T s={"Kitchen:"} />{" "}{role.name === "OWNER" ? "full" : `${role.kitchenKeys.filter((k) => !k.startsWith("kitchen.dishes.cat.")).length} of ${KITCHEN_KEYS.length}`}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {role.name === "OWNER" ? (
                      <span className="text-xs text-muted-foreground"><T s={"Everything"} /></span>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setEditingRole(role)}>
                          <T s={"Edit"} />
                        </Button>
                        {!role.isSystem && <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => onDelete(role)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-sm font-medium text-foreground"><T s={"No roles yet"} /></p>
            <p className="text-sm text-muted-foreground"><T s={"Create your first custom role above."} /></p>
          </div>
        )}
      </Card>

      {createOpen ? <CreateRoleDialog onClose={() => setCreateOpen(false)} /> : null}
      {editingRole ? (
        <EditRoleDialog
          key={editingRole.id}
          role={editingRole}
          onClose={() => setEditingRole(null)}
        />
      ) : null}
    </div>
  );
}
