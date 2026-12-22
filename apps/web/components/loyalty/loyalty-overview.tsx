"use client";

import { Crown, Gift, Share2 } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TIER_SWATCH, useLoyaltyOverview } from "@/hooks/use-loyalty";

const RANGES = [7, 30, 90, 365] as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums text-foreground">{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Card>
  );
}

function dayLabel(d: string) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Fills missing days with zeroes so the bars sit on a real time axis. */
function fillDays(rows: { day: string; earned: number; redeemed: number }[], days: number) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out: { day: string; earned: number; redeemed: number }[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const k = d.toISOString().slice(0, 10);
    out.push(byDay.get(k) ?? { day: k, earned: 0, redeemed: 0 });
  }
  return out;
}

export function LoyaltyOverview({
  branchId,
  money,
}: {
  branchId: string | null;
  money: (n: number) => string;
}) {
  const [days, setDays] = useState<number>(30);
  const { data, isLoading } = useLoyaltyOverview(branchId, days);
  const n = (v: number) => v.toLocaleString("en-IN");

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  const cashback = data.program.mode === "CASHBACK";
  const memberShare = data.sales > 0 ? Math.round((data.memberSales / data.sales) * 100) : 0;
  const repeatShare = data.sales > 0 ? Math.round((data.repeatSales / data.sales) * 100) : 0;
  const series = fillDays(data.daily, Math.min(days, 90));
  const hasSeries = series.some((d) => d.earned || d.redeemed);
  const totalTierMembers = data.tiers.reduce((s, t) => s + t.members, 0) || 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Period</span>
        <div className="inline-flex rounded-lg bg-muted p-[3px]">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setDays(r)}
              className={`rounded-md px-3 py-1 text-sm font-medium transition ${
                days === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {r === 365 ? "1 year" : `${r} days`}
            </button>
          ))}
        </div>
        {!data.program.enabled && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            Program is paused
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Members" value={n(data.members)} hint={`${n(data.activeMembers)} visited in period`} />
        <Stat
          label="Member sales"
          value={money(data.memberSales)}
          hint={`${memberShare}% of ${money(data.sales)} · ${n(data.memberOrders)} orders`}
        />
        <Stat
          label="Repeat-guest sales"
          value={money(data.repeatSales)}
          hint={`${repeatShare}% of sales from guests with 2+ visits`}
        />
        <Stat label="Discount given" value={money(data.discountGiven)} hint={`${n(data.redemptions)} redemptions`} />
        {cashback ? (
          <>
            <Stat label="Cashback given" value={money(data.cashbackGiven)} />
            <Stat label="Wallet balance owed" value={money(data.walletOutstanding)} hint="Unspent cashback" />
          </>
        ) : (
          <>
            <Stat label="Points earned" value={n(data.earned)} hint={`+${n(data.bonuses)} bonus points`} />
            <Stat label="Points redeemed" value={n(data.redeemed)} hint={`${n(data.expired)} expired`} />
          </>
        )}
        <Stat
          label="Points outstanding"
          value={n(data.pointsOutstanding)}
          hint={`Worth ${money(data.pointsLiability)} if all redeemed`}
        />
        <Stat
          label="Wallet outstanding"
          value={money(data.walletOutstanding)}
          hint="Store credit held by guests"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-3 p-5 lg:col-span-2 [--lp-earn:#4F46E5] [--lp-redeem:#D97706] dark:[--lp-earn:#818CF8] dark:[--lp-redeem:#D97706]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-medium text-foreground">Points earned and redeemed per day</h2>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--lp-earn)]" /> Earned (incl. bonuses)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--lp-redeem)]" /> Redeemed
              </span>
            </div>
          </div>
          {hasSeries ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickFormatter={dayLabel}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    labelFormatter={(l: string) => dayLabel(l)}
                    formatter={(v: number, name: string) => [
                      `${n(v)} pts`,
                      name === "earned" ? "Earned" : "Redeemed",
                    ]}
                    contentStyle={{
                      background: "var(--card)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "var(--foreground)",
                    }}
                  />
                  <Bar dataKey="earned" fill="var(--lp-earn)" radius={[4, 4, 0, 0]} maxBarSize={14} />
                  <Bar dataKey="redeemed" fill="var(--lp-redeem)" radius={[4, 4, 0, 0]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
              No points activity in this period yet
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
              <Crown className="h-4 w-4 text-muted-foreground" /> Members by tier
            </h2>
            {data.tiers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tiers yet. Add them in the Tiers tab.</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {data.tiers.map((t) => (
                  <li key={t.id} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: TIER_SWATCH[t.color] ?? TIER_SWATCH.gray }}
                        />
                        {t.name}
                      </span>
                      <span className="tabular-nums text-muted-foreground">{n(t.members)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(t.members / totalTierMembers) * 100}%`,
                          background: TIER_SWATCH[t.color] ?? TIER_SWATCH.gray,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
              <Share2 className="h-4 w-4 text-muted-foreground" /> Top referrers
            </h2>
            {data.topReferrers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No referrals yet. Guests share their code from the online store or receipt.
              </p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {data.topReferrers.map((r) => (
                  <li key={r.id} className="flex items-center justify-between">
                    <span className="truncate text-foreground">{r.name || r.phone || "Guest"}</span>
                    <span className="flex items-center gap-1 tabular-nums text-muted-foreground">
                      <Gift className="h-3.5 w-3.5" />
                      {r.referrals}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
