"use client";

import { T, tr } from "@/lib/i18n/context";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBranch } from "@/hooks/use-branch";
import { useStaffRoles, useUpdateStaff, type StaffMember } from "@/hooks/use-staff";
import { ApiError } from "@/lib/api";

/**
 * Change a staff login: name, contact, role and outlets. Applies straight
 * away (permissions are read on every request), no new sign-in needed.
 * `self`: your own role can't be changed. `ownerActor`: only an owner may
 * give the Owner role.
 */
export function EditStaffDialog({
  member,
  self,
  ownerActor,
  onClose,
}: {
  member: StaffMember;
  self: boolean;
  ownerActor: boolean;
  onClose: () => void;
}) {
  const { branches } = useBranch();
  const { data: roles } = useStaffRoles();
  const update = useUpdateStaff();
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email ?? "");
  const [phone, setPhone] = useState(member.phone ?? "");
  const [roleId, setRoleId] = useState(member.roleId);
  const [branchIds, setBranchIds] = useState(member.branches.map((b) => b.branch.id));

  const choices = (roles ?? []).filter((r) => ownerActor || r.name !== "OWNER" || r.id === member.roleId);
  const roleLabel = (id: string) => roles?.find((r) => r.id === id)?.label ?? member.role.label;
  const toggleBranch = (id: string) =>
    setBranchIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (branchIds.length === 0) return toast.error(tr("Select at least one outlet"));
    const roleChanged = roleId !== member.roleId;
    update.mutate(
      {
        id: member.id,
        dto: {
          name: name.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          phone: phone.trim(),
          ...(roleChanged ? { roleId } : {}),
          branchIds,
        },
      },
      {
        onSuccess: () => {
          toast.success(roleChanged ? `${name} is now ${roleLabel(roleId)}` : `${name} updated`);
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle><T s={"Edit"} />{" "}{member.name}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="e-name"><T s={"Name"} /></Label>
            <Input id="e-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="e-email"><T s={"Email"} /></Label>
              <Input id="e-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="e-phone"><T s={"WhatsApp number"} /></Label>
              <Input id="e-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label><T s={"Role"} /></Label>
            <Select value={roleId} onValueChange={(v) => v && setRoleId(v)} disabled={self}>
              <SelectTrigger>
                <SelectValue>{roleLabel(roleId)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {choices.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {self
                ? "You can't change your own role. Another owner can."
                : "What they can see and do changes straight away. Set what each role can do in Settings → Roles."}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label><T s={"Outlets"} /></Label>
            <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
              {branches.map((b) => (
                <label key={b.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={branchIds.includes(b.id)} onCheckedChange={() => toggleBranch(b.id)} />
                  {b.name}
                </label>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button type="submit" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
