"use client";

import { T, tr } from "@/lib/i18n/context";

import { Check, Copy, KeyRound, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useUpdateStaff } from "@/hooks/use-staff";
import { ApiError } from "@/lib/api";

// Easy to read out or type on a phone: no 0/O, 1/l/I.
const CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
function makePassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => CHARS[b % CHARS.length]).join("");
}

/** An owner / manager sets a new password for a staff login. */
export function ResetPasswordDialog({ user, onClose }: { user: { id: string; name: string }; onClose: () => void }) {
  const update = useUpdateStaff();
  const [password, setPassword] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return toast.error(tr("Use at least 8 characters"));
    update.mutate(
      { id: user.id, dto: { password } },
      {
        onSuccess: () => setDone(password),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not reset the password"),
      },
    );
  };

  const copy = async () => {
    if (!done) return;
    await navigator.clipboard?.writeText(done).catch(() => undefined);
    setCopied(true);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {done ? (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle><T s={"New password set"} /></DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              <T s={"Give this to"} />{" "}<b className="text-foreground">{user.name}</b><T s={". They can change it later from"} />{" "}<b className="text-foreground"><T s={"My profile"} /></b><T s={". It won't be shown again."} />
            </p>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/50 px-3 py-2">
              <code className="flex-1 select-all font-mono text-lg tracking-wide">{done}</code>
              <Button type="button" variant="outline" size="sm" onClick={copy}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={onClose}><T s={"Done"} /></Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={save} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle><T s={"Reset password for"} />{" "}{user.name}</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              <T s={"Use this when they forgot their password. Their old password stops working straight away."} />
            </p>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rp-new"><T s={"New password"} /></Label>
              <PasswordInput id="rp-new" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete="new-password" placeholder={tr("At least 8 characters")} autoFocus />
              <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPassword(makePassword())}>
                <Sparkles />{" "}<T s={"Make one for me"} />
              </Button>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
              <Button type="submit" disabled={update.isPending || password.length < 8}>
                <KeyRound /> {update.isPending ? "Saving…" : "Set new password"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
