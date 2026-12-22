"use client";

import { LOYALTY_EARN_KINDS, type LoyaltyProgramDto } from "@nodedr-restaurant/types";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { type LoyaltyProgram, useSaveLoyaltyProgram } from "@/hooks/use-loyalty";
import { ApiError } from "@/lib/api";

const KIND_LABELS: Record<(typeof LOYALTY_EARN_KINDS)[number], string> = {
  DINE_IN: "Dine-in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
  QR_ORDER: "QR table orders",
  KIOSK: "Kiosk",
  PHONE: "Phone orders",
  STOREFRONT: "Online store",
};

type Form = Record<keyof LoyaltyProgramDto, unknown> & {
  earnOn: string[];
  enabled: boolean;
  notifyWhatsApp: boolean;
  mode: "POINTS" | "CASHBACK";
};

function toForm(p: LoyaltyProgram): Form {
  return { ...p, expiryDays: p.expiryDays ?? "" } as Form;
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

export function LoyaltyProgramForm({
  branchId,
  program,
  canEdit,
  currencySymbol,
}: {
  branchId: string | null;
  program: LoyaltyProgram;
  canEdit: boolean;
  currencySymbol: string;
}) {
  const [f, setF] = useState<Form>(() => toForm(program));
  const save = useSaveLoyaltyProgram(branchId);
  const set = (k: keyof Form, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  const num = (k: keyof Form) => ({
    value: String(f[k] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    inputMode: "decimal" as const,
    disabled: !canEdit,
  });
  const cashback = f.mode === "CASHBACK";
  const earn = Number(f.earnPerCurrency) || 1;
  const value = Number(f.pointValue) || 0;
  const effective = cashback ? Number(f.cashbackPercent) || 0 : (value / earn) * 100;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const dto = {
      ...f,
      expiryDays: f.expiryDays === "" || f.expiryDays == null ? null : Number(f.expiryDays),
    } as unknown as LoyaltyProgramDto;
    save.mutate(dto, {
      onSuccess: () => toast.success("Loyalty program saved"),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save program"),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!program.configured && (
        <Card className="border-dashed p-4 text-sm text-muted-foreground">
          This branch is using the restaurant&apos;s basic points rule. Save this form to switch to the full
          program (tiers, bonuses, referrals and expiry) for this branch.
        </Card>
      )}

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-medium text-foreground">Program</h2>
            <p className="text-sm text-muted-foreground">
              Guests see this name on receipts, WhatsApp messages and your online store.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={f.enabled} onCheckedChange={(v) => set("enabled", v)} disabled={!canEdit} />
            {f.enabled ? "Active" : "Paused"}
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Program name">
            <Input
              value={String(f.name)}
              onChange={(e) => set("name", e.target.value)}
              disabled={!canEdit}
              maxLength={40}
            />
          </Field>
          <Field label="Reward type">
            <div className="inline-flex w-fit rounded-lg bg-muted p-[3px]">
              {(["POINTS", "CASHBACK"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => set("mode", m)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                    f.mode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                >
                  {m === "POINTS" ? "Points" : "Cashback to wallet"}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <h2 className="text-base font-medium text-foreground">Earning</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {cashback ? (
            <Field label="Cashback %" hint="Credited to the guest's wallet when the bill is paid">
              <Input {...num("cashbackPercent")} />
            </Field>
          ) : (
            <>
              <Field label={`Spend (${currencySymbol}) for 1 point`} hint={`1 point for every ${currencySymbol}${earn} spent`}>
                <Input {...num("earnPerCurrency")} />
              </Field>
              <Field label={`Value of 1 point (${currencySymbol})`}>
                <Input {...num("pointValue")} />
              </Field>
            </>
          )}
          <Field label={`Minimum bill to earn (${currencySymbol})`}>
            <Input {...num("minBillToEarn")} />
          </Field>
        </div>
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-foreground">
          Guests get back about <b>{effective.toFixed(effective < 1 ? 2 : 1)}%</b> of what they spend
          {cashback ? " as wallet credit." : " in points value."} Tier multipliers raise this for top guests.
        </p>
        <Field label="Earn on these orders">
          <div className="flex flex-wrap gap-2">
            {LOYALTY_EARN_KINDS.map((k) => {
              const on = f.earnOn.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => set("earnOn", on ? f.earnOn.filter((x) => x !== k) : [...f.earnOn, k])}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    on ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"
                  }`}
                >
                  {KIND_LABELS[k]}
                </button>
              );
            })}
          </div>
        </Field>
      </Card>

      {!cashback && (
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="text-base font-medium text-foreground">Redeeming</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Minimum points to redeem">
              <Input {...num("minPointsToRedeem")} />
            </Field>
            <Field label="Max % of a bill payable with points">
              <Input {...num("maxRedeemPercent")} />
            </Field>
            <Field label="Points expire after (days)" hint="Leave empty for no expiry">
              <Input {...num("expiryDays")} placeholder="Never" />
            </Field>
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="text-base font-medium text-foreground">Bonus points</h2>
          <p className="text-sm text-muted-foreground">Set any to 0 to switch it off.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Welcome bonus" hint="When a guest first joins">
            <Input {...num("signupBonus")} />
          </Field>
          <Field label="Birthday bonus" hint="Sent on the morning of their birthday">
            <Input {...num("birthdayBonus")} />
          </Field>
          <Field label="Anniversary bonus">
            <Input {...num("anniversaryBonus")} />
          </Field>
          <Field label="First online order" hint="First paid order from your online store">
            <Input {...num("firstOnlineBonus")} />
          </Field>
          <Field label="Referrer gets" hint="When a friend they referred pays their first bill">
            <Input {...num("referrerBonus")} />
          </Field>
          <Field label="New friend gets" hint="On joining with a referral code">
            <Input {...num("refereeBonus")} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={f.notifyWhatsApp}
            onCheckedChange={(v) => set("notifyWhatsApp", v)}
            disabled={!canEdit}
          />
          Send guests a WhatsApp message when they earn or get a bonus (uses WhatsApp wallet credit)
        </label>
      </Card>

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save program"}
          </Button>
        </div>
      )}
    </form>
  );
}
