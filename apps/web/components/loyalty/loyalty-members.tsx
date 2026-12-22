"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LEDGER_LABELS,
  TIER_SWATCH,
  useAdjustLoyalty,
  useLoyaltyMember,
  useLoyaltyMembers,
  useLoyaltyProgram,
} from "@/hooks/use-loyalty";
import { ApiError } from "@/lib/api";

const SORTS = [
  { value: "points", label: "Most points" },
  { value: "spend", label: "Highest spend" },
  { value: "visits", label: "Most visits" },
  { value: "recent", label: "Recently visited" },
];

function TierPill({ tier }: { tier: { name: string; color: string } | null }) {
  if (!tier) return <span className="text-xs text-muted-foreground">—</span>;
  const c = TIER_SWATCH[tier.color] ?? TIER_SWATCH.gray;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium text-foreground"
      style={{ borderColor: c }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: c }} />
      {tier.name}
    </span>
  );
}

function fmtDate(d: string | null) {
  return d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

export function LoyaltyMembers({
  branchId,
  money,
  canAdjust,
}: {
  branchId: string | null;
  money: (n: number) => string;
  canAdjust: boolean;
}) {
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("all");
  const [sort, setSort] = useState("points");
  const [open, setOpen] = useState<string | null>(null);
  const { data: program } = useLoyaltyProgram(branchId);
  const { data: members, isLoading } = useLoyaltyMembers(branchId, {
    search: search.trim() || undefined,
    tier: tier === "all" ? undefined : tier,
    sort,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Name, phone or referral code"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={tier} onValueChange={(v) => setTier(v ?? "all")}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tiers</SelectItem>
            {program?.tiers.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v ?? "points")}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {members && (
          <span className="text-sm text-muted-foreground">{members.length.toLocaleString("en-IN")} members</span>
        )}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Guest</th>
              <th className="px-4 py-2.5 font-medium">Tier</th>
              <th className="px-4 py-2.5 text-right font-medium">Points</th>
              <th className="px-4 py-2.5 text-right font-medium">Wallet</th>
              <th className="px-4 py-2.5 text-right font-medium">Lifetime spend</th>
              <th className="px-4 py-2.5 text-right font-medium">Visits</th>
              <th className="px-4 py-2.5 font-medium">Last visit</th>
              <th className="px-4 py-2.5 text-right font-medium">Referrals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-4 py-2">
                      <Skeleton className="h-8" />
                    </td>
                  </tr>
                ))
              : members?.map((m) => (
                  <tr
                    key={m.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setOpen(m.id)}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-foreground">{m.name || "Guest"}</div>
                      <div className="text-xs text-muted-foreground">{m.phone ?? "No phone"}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <TierPill tier={m.tier} />
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.points.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.wallet ? money(m.wallet) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{money(m.lifetimeSpend)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.visitCount}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{fmtDate(m.lastVisitAt)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.referrals || "—"}</td>
                  </tr>
                ))}
            {!isLoading && members?.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  No members match. Guests join when they order with a phone number.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <MemberDialog
        branchId={branchId}
        id={open}
        onClose={() => setOpen(null)}
        money={money}
        canAdjust={canAdjust}
      />
    </div>
  );
}

function MemberDialog({
  branchId,
  id,
  onClose,
  money,
  canAdjust,
}: {
  branchId: string | null;
  id: string | null;
  onClose: () => void;
  money: (n: number) => string;
  canAdjust: boolean;
}) {
  const { data, isLoading } = useLoyaltyMember(branchId, id);
  const adjust = useAdjustLoyalty(branchId);
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    const p = Number(points);
    if (!Number.isInteger(p) || p === 0) return toast.error("Enter a whole number of points, e.g. 50 or -20");
    if (!note.trim()) return toast.error("Add a reason");
    adjust.mutate(
      { id, dto: { points: p, note: note.trim() } },
      {
        onSuccess: () => {
          toast.success(p > 0 ? `Added ${p} points` : `Removed ${-p} points`);
          setPoints("");
          setNote("");
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not adjust points"),
      },
    );
  };

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{data?.customer.name || data?.customer.phone || "Member"}</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <span>{data.customer.phone ?? "No phone"}</span>
              <span>·</span>
              <span>
                Code <span className="font-mono font-medium text-foreground">{data.customer.referralCode}</span>
              </span>
              {data.tier && <TierPill tier={data.tier} />}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Points", data.customer.points.toLocaleString("en-IN")],
                ["Worth", money(data.pointsWorth)],
                ["Wallet", money(data.customer.wallet)],
                ["Spend", money(data.customer.lifetimeSpend)],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-muted/60 p-2.5">
                  <div className="text-xs text-muted-foreground">{l}</div>
                  <div className="font-semibold tabular-nums text-foreground">{v}</div>
                </div>
              ))}
            </div>
            <div className="text-muted-foreground">
              {data.customer.visitCount} {data.customer.visitCount === 1 ? "visit" : "visits"} · last {fmtDate(data.customer.lastVisitAt)}
              {data.expiringSoon > 0 && (
                <span className="text-amber-700 dark:text-amber-300">
                  {" "}
                  · {data.expiringSoon} points expire in 30 days
                </span>
              )}
              {data.next && (
                <div className="mt-1">
                  Next tier <b className="text-foreground">{data.next.tier.name}</b>:{" "}
                  {[
                    data.next.spendNeeded > 0 ? `${money(data.next.spendNeeded)} more spend` : null,
                    data.next.visitsNeeded > 0 ? `${data.next.visitsNeeded} more visits` : null,
                  ]
                    .filter(Boolean)
                    .join(" or ") || "on next visit"}
                </div>
              )}
            </div>

            {canAdjust && (
              <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <Label className="text-xs">Adjust points (use minus to remove)</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    inputMode="numeric"
                    placeholder="e.g. 50 or -20"
                    value={points}
                    onChange={(e) => setPoints(e.target.value)}
                    className="w-32"
                  />
                  <Input
                    placeholder="Reason (e.g. complaint goodwill)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" disabled={adjust.isPending}>
                    Save
                  </Button>
                </div>
              </form>
            )}

            <div>
              <h3 className="mb-2 font-medium text-foreground">History</h3>
              {data.history.length === 0 ? (
                <p className="text-muted-foreground">No points activity yet.</p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {data.history.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-foreground">
                          {LEDGER_LABELS[h.type] ?? h.type}
                          {h.note && <span className="text-muted-foreground"> · {h.note}</span>}
                        </div>
                        <div className="text-xs text-muted-foreground">{fmtDate(h.createdAt)}</div>
                      </div>
                      <span
                        className={`shrink-0 font-medium tabular-nums ${
                          h.type === "CASHBACK"
                            ? "text-foreground"
                            : h.points >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-700 dark:text-red-400"
                        }`}
                      >
                        {h.type === "CASHBACK" ? `+${money(h.amount)}` : `${h.points > 0 ? "+" : ""}${h.points}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
