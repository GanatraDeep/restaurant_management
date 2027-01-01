"use client";

import { T, tr } from "@/lib/i18n/context";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { api, ApiError } from "@/lib/api";

export default function ProfilePage() {
  const { data, isLoading } = useCurrentUser();
  const user = data?.user;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [saving, setSaving] = useState(false);

  const mismatch = again.length > 0 && next !== again;
  const canSave = current.length > 0 && next.length >= 8 && next === again && !saving;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await api.post("/auth/password/change", { currentPassword: current, newPassword: next });
      toast.success(tr("Password changed. Use the new one next time you sign in."));
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not change the password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground"><T s={"My profile"} /></h1>
        <p className="text-sm text-muted-foreground"><T s={"Your own account and password"} /></p>
      </div>

      {hasPermission(user, "settings.manage") && <SettingsTabs />}

      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-[18px] font-medium text-foreground"><T s={"Account"} /></h2>
        {isLoading || !user ? (
          <Skeleton className="h-16 rounded-lg" />
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground"><T s={"Name"} /></dt>
            <dd className="font-medium">{user.name}</dd>
            <dt className="text-muted-foreground"><T s={"Role"} /></dt>
            <dd className="capitalize">{user.roleName.toLowerCase().replace(/_/g, " ")}</dd>
          </dl>
        )}
        <p className="text-xs text-muted-foreground"><T s={"To change your name, email, phone or role, ask the restaurant owner (Settings → Staff)."} /></p>
      </Card>

      <Card className="flex max-w-md flex-col gap-4 p-6">
        <div>
          <h2 className="text-[18px] font-medium text-foreground"><T s={"Change password"} /></h2>
          <p className="text-sm text-muted-foreground"><T s={"Forgot your current password? Ask the owner to reset it from Settings → Staff."} /></p>
        </div>
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="pw-current"><T s={"Current password"} /></Label>
            <PasswordInput id="pw-current" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pw-new"><T s={"New password"} /></Label>
            <PasswordInput id="pw-new" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" placeholder={tr("At least 8 characters")} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pw-again"><T s={"New password again"} /></Label>
            <PasswordInput id="pw-again" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" aria-invalid={mismatch} />
            {mismatch && <p className="text-xs text-destructive"><T s={"The two new passwords don't match"} /></p>}
          </div>
          <Button type="submit" className="self-start" disabled={!canSave}>
            <KeyRound /> {saving ? "Saving…" : "Change password"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
