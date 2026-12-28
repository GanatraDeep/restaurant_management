"use client";

import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApprovers } from "@/hooks/use-bill-controls";
import { setBillGate, type BillGateAsk } from "@/lib/api";

type Pending = { id: number; ask: BillGateAsk; resolve: (extra: Record<string, unknown> | null) => void };

const QUICK_REASONS = ["Guest changed mind", "Wrong item entered", "Item not available", "Complaint"];

/**
 * Mounted once in the dashboard. When the restaurant's bill controls hold a
 * change back, asks for the reason, or for an approver's PIN / password, and
 * the change is sent again with it (see setBillGate in lib/api.ts).
 */
export function BillApprovalGate() {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    setBillGate(
      (ask) =>
        new Promise((resolve) => {
          // One at a time: a second ask while one is open is cancelled.
          if (pendingRef.current) return resolve(null);
          seq.current += 1;
          const p = { id: seq.current, ask, resolve };
          pendingRef.current = p;
          setPending(p);
        }),
    );
    return () => setBillGate(null);
  }, []);

  const finish = (extra: Record<string, unknown> | null) => {
    const p = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    p?.resolve(extra);
  };

  return (
    <Dialog open={!!pending} onOpenChange={(o) => !o && finish(null)}>
      <DialogContent className="max-w-sm">
        {pending?.ask.code === "REASON_REQUIRED" ? (
          <ReasonStep key={pending.id} onDone={finish} />
        ) : pending ? (
          <ApprovalStep key={pending.id} ask={pending.ask} onDone={finish} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ReasonStep({ onDone }: { onDone: (extra: Record<string, unknown> | null) => void }) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) onDone({ reason: reason.trim() });
      }}
    >
      <DialogHeader>
        <DialogTitle>Why is it being removed?</DialogTitle>
        <DialogDescription>Your restaurant asks for a reason. The owner sees it in Reports.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2">
        {QUICK_REASONS.map((r) => (
          <Button key={r} type="button" size="sm" variant={reason === r ? "default" : "outline"} onClick={() => setReason(r)}>
            {r}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="gate-reason">Reason</Label>
        <Input id="gate-reason" autoFocus maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone(null)}>
          Cancel
        </Button>
        <Button type="submit" disabled={!reason.trim()}>
          Continue
        </Button>
      </DialogFooter>
    </form>
  );
}

function ApprovalStep({ ask, onDone }: { ask: BillGateAsk; onDone: (extra: Record<string, unknown> | null) => void }) {
  const { data: approvers, isLoading } = useApprovers(true);
  const [userId, setUserId] = useState("");
  const [secret, setSecret] = useState("");
  const chosen = userId || approvers?.[0]?.id || "";
  const who = approvers?.find((a) => a.id === chosen);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen && secret) onDone({ approval: { userId: chosen, secret } });
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Needs approval
        </DialogTitle>
        <DialogDescription>
          {(ask.needs?.length ? ask.needs : [ask.message]).map((n) => (
            <span key={n} className="block first-letter:uppercase">
              {n}
            </span>
          ))}
        </DialogDescription>
      </DialogHeader>
      {ask.code === "APPROVAL_FAILED" && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">Wrong PIN or password. Try again.</p>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="gate-approver">Approved by</Label>
        <select
          id="gate-approver"
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          value={chosen}
          disabled={isLoading}
          onChange={(e) => setUserId(e.target.value)}
        >
          {(approvers ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="gate-secret">{who?.hasPin ? "Their PIN or password" : "Their password"}</Label>
        <Input
          id="gate-secret"
          type="password"
          autoFocus
          autoComplete="off"
          inputMode={who?.hasPin ? "numeric" : undefined}
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone(null)}>
          Cancel
        </Button>
        <Button type="submit" disabled={!chosen || !secret}>
          Approve
        </Button>
      </DialogFooter>
    </form>
  );
}
