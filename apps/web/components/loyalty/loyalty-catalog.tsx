"use client";

import { LOYALTY_TIER_COLORS } from "@nodedr-restaurant/types";
import { Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  LEDGER_LABELS,
  TIER_SWATCH,
  type LoyaltyReward,
  type LoyaltyTier,
  useDeleteLoyaltyReward,
  useDeleteLoyaltyTier,
  useLoyaltyActivity,
  useSaveLoyaltyReward,
  useSaveLoyaltyTier,
} from "@/hooks/use-loyalty";
import { ApiError } from "@/lib/api";

const errMsg = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

// ---------------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------------

export function LoyaltyTiers({
  branchId,
  tiers,
  canEdit,
  money,
}: {
  branchId: string | null;
  tiers: LoyaltyTier[];
  canEdit: boolean;
  money: (n: number) => string;
}) {
  const [editing, setEditing] = useState<LoyaltyTier | "new" | null>(null);
  const del = useDeleteLoyaltyTier(branchId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-muted-foreground">
          Guests move up automatically by lifetime spend or visit count, whichever they reach first. Higher
          tiers earn faster with a points multiplier.
        </p>
        {canEdit && (
          <Button onClick={() => setEditing("new")} className="gap-1.5">
            <Plus className="h-4 w-4" /> Add tier
          </Button>
        )}
      </div>
      {tiers.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No tiers yet. A common setup is Silver (₹5,000 or 5 visits, 1.25×) and Gold (₹15,000 or 15 visits, 1.5×).
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tiers.map((t) => {
            const c = TIER_SWATCH[t.color] ?? TIER_SWATCH.gray;
            return (
              <Card key={t.id} className="flex flex-col gap-2 overflow-hidden p-0">
                <div className="h-1.5" style={{ background: c }} />
                <div className="flex flex-col gap-2 p-4 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold text-foreground">{t.name}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      {t.earnMultiplier}× points
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {money(t.minSpend)} spend
                    {t.minVisits > 0 ? ` or ${t.minVisits} visits` : ""}
                  </p>
                  {t.perks && <p className="text-sm text-foreground">{t.perks}</p>}
                  {canEdit && (
                    <div className="mt-1 flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(t)} className="gap-1">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1 text-destructive"
                        onClick={() =>
                          confirm(`Delete tier ${t.name}?`) &&
                          del.mutate(t.id, {
                            onSuccess: () => toast.success("Tier deleted"),
                            onError: (e) => toast.error(errMsg(e, "Could not delete tier")),
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {editing && (
        <TierDialog
          branchId={branchId}
          tier={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function TierDialog({
  branchId,
  tier,
  onClose,
}: {
  branchId: string | null;
  tier: LoyaltyTier | null;
  onClose: () => void;
}) {
  const save = useSaveLoyaltyTier(branchId);
  const [name, setName] = useState(tier?.name ?? "");
  const [minSpend, setMinSpend] = useState(String(tier?.minSpend ?? ""));
  const [minVisits, setMinVisits] = useState(String(tier?.minVisits ?? 0));
  const [mult, setMult] = useState(String(tier?.earnMultiplier ?? 1));
  const [color, setColor] = useState(tier?.color ?? "silver");
  const [perks, setPerks] = useState(tier?.perks ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: tier?.id,
        dto: {
          name: name.trim(),
          minSpend: Number(minSpend) || 0,
          minVisits: Number(minVisits) || 0,
          earnMultiplier: Number(mult) || 1,
          color,
          perks: perks.trim() || null,
        },
      },
      {
        onSuccess: () => {
          toast.success("Tier saved");
          onClose();
        },
        onError: (err) => toast.error(errMsg(err, "Could not save tier")),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tier ? "Edit tier" : "New tier"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={30} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Lifetime spend</Label>
              <Input inputMode="decimal" value={minSpend} onChange={(e) => setMinSpend(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>or visits</Label>
              <Input inputMode="numeric" value={minVisits} onChange={(e) => setMinVisits(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Multiplier</Label>
              <Input inputMode="decimal" value={mult} onChange={(e) => setMult(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Colour</Label>
            <div className="flex flex-wrap gap-2">
              {LOYALTY_TIER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs capitalize ${
                    color === c ? "border-foreground" : "border-border text-muted-foreground"
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: TIER_SWATCH[c] }} />
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Perks shown to guests (optional)</Label>
            <Input
              value={perks}
              onChange={(e) => setPerks(e.target.value)}
              maxLength={200}
              placeholder="e.g. Free dessert on birthdays, priority seating"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Rewards catalogue
// ---------------------------------------------------------------------------

export function LoyaltyRewards({
  branchId,
  rewards,
  canEdit,
  money,
  pointValue,
}: {
  branchId: string | null;
  rewards: LoyaltyReward[];
  canEdit: boolean;
  money: (n: number) => string;
  pointValue: number;
}) {
  const [editing, setEditing] = useState<LoyaltyReward | "new" | null>(null);
  const del = useDeleteLoyaltyReward(branchId);
  const toggle = useSaveLoyaltyReward(branchId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-muted-foreground">
          Rewards guests can claim with points at the counter or on your online store, like a free coffee or
          ₹100 off. Plain points discounts work without any rewards set up.
        </p>
        {canEdit && (
          <Button onClick={() => setEditing("new")} className="gap-1.5">
            <Plus className="h-4 w-4" /> Add reward
          </Button>
        )}
      </div>
      {rewards.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">No rewards yet.</Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rewards.map((r) => {
            const value = Number(r.value);
            const fair = r.pointsCost * pointValue;
            return (
              <Card key={r.id} className={`flex flex-col gap-2 p-4 ${r.isActive ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  {r.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted">
                      <Gift className="h-5 w-5 text-muted-foreground" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-foreground">{r.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {r.pointsCost.toLocaleString("en-IN")} pts · worth {money(value)}
                    </div>
                  </div>
                  {canEdit && (
                    <Switch
                      size="sm"
                      checked={r.isActive}
                      onCheckedChange={(v) =>
                        toggle.mutate({
                          id: r.id,
                          dto: {
                            name: r.name,
                            description: r.description,
                            pointsCost: r.pointsCost,
                            value,
                            imageUrl: r.imageUrl,
                            isActive: v,
                          },
                        })
                      }
                    />
                  )}
                </div>
                {r.description && <p className="text-sm text-foreground">{r.description}</p>}
                {pointValue > 0 && value > fair * 1.5 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Generous: those points are normally worth {money(fair)}.
                  </p>
                )}
                {canEdit && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(r)} className="gap-1">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1 text-destructive"
                      onClick={() =>
                        confirm(`Delete reward ${r.name}?`) &&
                        del.mutate(r.id, {
                          onSuccess: () => toast.success("Reward deleted"),
                          onError: (e) => toast.error(errMsg(e, "Could not delete reward")),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {editing && (
        <RewardDialog
          branchId={branchId}
          reward={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function RewardDialog({
  branchId,
  reward,
  onClose,
}: {
  branchId: string | null;
  reward: LoyaltyReward | null;
  onClose: () => void;
}) {
  const save = useSaveLoyaltyReward(branchId);
  const [name, setName] = useState(reward?.name ?? "");
  const [description, setDescription] = useState(reward?.description ?? "");
  const [cost, setCost] = useState(String(reward?.pointsCost ?? ""));
  const [value, setValue] = useState(String(reward ? Number(reward.value) : ""));
  const [imageUrl, setImageUrl] = useState(reward?.imageUrl ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: reward?.id,
        dto: {
          name: name.trim(),
          description: description.trim() || null,
          pointsCost: Number(cost),
          value: Number(value) || 0,
          imageUrl: imageUrl.trim() || null,
          isActive: reward?.isActive ?? true,
        },
      },
      {
        onSuccess: () => {
          toast.success("Reward saved");
          onClose();
        },
        onError: (err) => toast.error(errMsg(err, "Could not save reward")),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{reward ? "Edit reward" : "New reward"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              placeholder="e.g. Free cold coffee"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Points needed</Label>
              <Input inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Discount on the bill</Label>
              <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Description (optional)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Image URL (optional)</Label>
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

export function LoyaltyActivity({
  branchId,
  money,
}: {
  branchId: string | null;
  money: (n: number) => string;
}) {
  const { data, isLoading } = useLoyaltyActivity(branchId);
  if (isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (!data?.length)
    return (
      <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">No activity yet.</Card>
    );
  return (
    <Card className="divide-y divide-border p-0">
      {data.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <div className="min-w-0">
            <div className="truncate text-foreground">
              <span className="font-medium">{r.customer?.name || r.customer?.phone || "Guest"}</span>
              <span className="text-muted-foreground">
                {" "}
                · {LEDGER_LABELS[r.type] ?? r.type}
                {r.note ? ` · ${r.note}` : ""}
              </span>
            </div>
            <div className="text-xs text-muted-foreground">
              {new Date(r.createdAt).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </div>
          </div>
          <span
            className={`shrink-0 font-medium tabular-nums ${
              r.type === "CASHBACK"
                ? "text-foreground"
                : r.points >= 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-red-700 dark:text-red-400"
            }`}
          >
            {r.type === "CASHBACK" ? `+${money(r.amount)}` : `${r.points > 0 ? "+" : ""}${r.points} pts`}
          </span>
        </div>
      ))}
    </Card>
  );
}
