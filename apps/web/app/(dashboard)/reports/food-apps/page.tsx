"use client";

import { AGGREGATOR_ADJUSTMENT_LABEL, AGGREGATOR_ADJUSTMENT_REASONS } from "@nodedr-restaurant/types";
import { ArrowLeft, Download, Plus, Store, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import {
  useAddFoodAppAdjustment,
  useAddFoodAppPayout,
  useFoodAppOrders,
  useFoodAppSummary,
  useRemoveFoodAppAdjustment,
  useRemoveFoodAppPayout,
  type FoodAppOrder,
  type FoodAppSummaryRow,
} from "@/hooks/use-food-apps";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

type Reason = (typeof AGGREGATOR_ADJUSTMENT_REASONS)[number];
const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");
const iso = (d: Date) => d.toLocaleDateString("en-CA");
/** Reasons that mean less money from the app: the amount is entered as positive and saved negative. */
const LESS: Reason[] = ["CUSTOMER_COMPLAINT", "NOT_PAID", "PARTIAL_REFUND", "PENALTY", "EXTRA_CHARGE"];

const PRESETS = [
  { id: "7d", label: "Last 7 days", range: () => ({ from: iso(new Date(Date.now() - 6 * 86_400_000)), to: iso(new Date()) }) },
  {
    id: "month",
    label: "This month",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) };
    },
  },
  {
    id: "lastMonth",
    label: "Last month",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), to: iso(new Date(n.getFullYear(), n.getMonth(), 0)) };
    },
  },
];

const money = (n: number) => formatCurrency(n);
const signed = (n: number) => (n > 0 ? `+${money(n)}` : n < 0 ? `−${money(-n)}` : money(0));

export default function FoodAppPayoutsPage() {
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  const canManage = hasPermission(me?.user, "settings.manage");
  const [range, setRange] = useState(() => PRESETS[1].range());
  const [appId, setAppId] = useState<string | null>(null);
  const summary = useFoodAppSummary(branchId, range.from, range.to);
  const orders = useFoodAppOrders(branchId, range.from, range.to, appId);
  const [adjustFor, setAdjustFor] = useState<{ app: FoodAppSummaryRow; order: FoodAppOrder | null } | null>(null);
  const [payoutFor, setPayoutFor] = useState<FoodAppSummaryRow | null>(null);
  const removeAdj = useRemoveFoodAppAdjustment(branchId);
  const removePayout = useRemoveFoodAppPayout(branchId);

  const apps = summary.data?.apps ?? [];
  const shownApps = apps.filter((a) => a.orders > 0 || a.received > 0 || a.isActive);
  const selected = apps.find((a) => a.id === appId) ?? null;
  const appById = new Map(apps.map((a) => [a.id, a]));
  const total = shownApps.reduce(
        (t, a) => ({
          orders: t.orders + a.orders,
          invoice: t.invoice + a.invoice,
          kept: t.kept + a.taxRetained + a.commission + a.commissionTax + a.fees,
          netExpected: t.netExpected + a.netExpected,
          received: t.received + a.received,
          pending: t.pending + a.pending,
        }),
        { orders: 0, invoice: 0, kept: 0, netExpected: 0, received: 0, pending: 0 },
      );

  const exportCsv = () => {
    const rows = [
      ["Date", "Order", "App", "App order ID", "Invoice", "GST paid by app", "Commission", "GST on commission", "Fee", "Expected payout", "Adjustments", "Net payout", "Notes"],
      ...(orders.data ?? []).map((o) => [
        o.date,
        o.orderNumber,
        appById.get(o.aggregatorAccountId)?.name ?? "",
        o.aggregatorRef ?? "",
        o.invoice,
        o.taxRetained,
        o.commission,
        o.commissionTax,
        o.fee,
        o.expectedPayout,
        o.adjustmentTotal,
        o.netPayout,
        o.adjustments.map((a) => `${AGGREGATOR_ADJUSTMENT_LABEL[a.reason as Reason] ?? a.reason}: ${a.amount}${a.note ? ` (${a.note})` : ""}`).join("; "),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `food-app-orders-${range.from}-to-${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/reports" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Reports
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px]">Food app payouts</h1>
          <p className="text-sm text-muted-foreground">
            What each app kept, what it should pay you, what it paid, and the difference.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => {
            const r = p.range();
            const on = r.from === range.from && r.to === range.to;
            return (
              <Button key={p.id} size="sm" variant={on ? "default" : "outline"} onClick={() => setRange(r)}>
                {p.label}
              </Button>
            );
          })}
          <Input type="date" className="h-8 w-36" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} aria-label="From" />
          <Input type="date" className="h-8 w-36" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} aria-label="To" />
        </div>
      </div>

      {summary.isError ? (
        <QueryError error={summary.error} what="the payout summary" onRetry={() => void summary.refetch()} />
      ) : summary.isLoading ? (
        <Skeleton className="h-40" />
      ) : shownApps.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          No food apps yet.{" "}
          <Link href="/settings/food-apps" className="font-medium text-primary hover:underline">
            Add one in Settings → Food apps
          </Link>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">App</th>
                <th className="px-3 py-2.5 text-right font-medium">Orders</th>
                <th className="px-3 py-2.5 text-right font-medium">Invoice value</th>
                <th className="px-3 py-2.5 text-right font-medium" title="GST paid by the app + commission + GST on it + fees">
                  App kept
                </th>
                <th className="px-3 py-2.5 text-right font-medium">Adjustments</th>
                <th className="px-3 py-2.5 text-right font-medium">You should get</th>
                <th className="px-3 py-2.5 text-right font-medium">Received</th>
                <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {shownApps.map((a) => (
                <tr
                  key={a.id}
                  className={cn("cursor-pointer border-b border-border last:border-0 hover:bg-secondary/50", appId === a.id && "bg-secondary/60")}
                  onClick={() => setAppId(appId === a.id ? null : a.id)}
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-medium">
                      <Store className="h-4 w-4" style={a.color ? { color: a.color } : undefined} />
                      {a.name}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{a.orders}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{money(a.invoice)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                    {money(a.taxRetained + a.commission + a.commissionTax + a.fees)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{a.adjustments ? signed(a.adjustments) : "—"}</td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">{money(a.netExpected)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{money(a.received)}</td>
                  <td
                    className={cn(
                      "px-3 py-3 text-right font-semibold tabular-nums",
                      Math.abs(a.pending) < 0.01 ? "text-success" : a.pending > 0 ? "text-warning" : "text-foreground",
                    )}
                    title={a.pending > 0 ? "Still owed by the app" : a.pending < 0 ? "Paid more than expected" : "Settled"}
                  >
                    {Math.abs(a.pending) < 0.01 ? "Settled" : signed(a.pending)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {canManage && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPayoutFor(a);
                        }}
                      >
                        <Wallet className="h-3.5 w-3.5" /> Payout
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {shownApps.length > 1 && (
              <tfoot>
                <tr className="border-t border-border font-semibold">
                  <td className="px-4 py-2.5">Total</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{total.orders}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(total.invoice)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(total.kept)}</td>
                  <td />
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(total.netExpected)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(total.received)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{signed(total.pending)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
          <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
            Payouts count in the period their dates end in. Difference = what you should get − what you received; positive
            means the app still owes you. Click an app to see only its orders.
          </p>
        </Card>
      )}

      {selected && (selected.payouts.length > 0 || selected.otherAdjustments.length > 0) && (
        <Card className="flex flex-col gap-3 p-4">
          <h2 className="font-semibold">{selected.name}: payouts and other adjustments</h2>
          <ul className="divide-y divide-border text-sm">
            {selected.payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">Payout {money(p.amount)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · received {p.receivedOn} · for {p.fromDate} to {p.toDate}
                    {p.reference ? ` · ref ${p.reference}` : ""}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                </span>
                {canManage && (
                  <DeleteButton
                    label="Delete payout"
                    onClick={() =>
                      removePayout.mutate(p.id, { onSuccess: () => toast.success("Payout deleted"), onError: (e) => toast.error(errMsg(e)) })
                    }
                  />
                )}
              </li>
            ))}
            {selected.otherAdjustments.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{signed(x.amount)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {AGGREGATOR_ADJUSTMENT_LABEL[x.reason as Reason] ?? x.reason} · {x.date}
                    {x.note ? ` · ${x.note}` : ""}
                  </span>
                </span>
                {canManage && (
                  <DeleteButton
                    label="Delete adjustment"
                    onClick={() =>
                      removeAdj.mutate(x.id, { onSuccess: () => toast.success("Adjustment deleted"), onError: (e) => toast.error(errMsg(e)) })
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{selected ? `${selected.name} orders` : "All food-app orders"}</h2>
          <div className="flex gap-2">
            {canManage && selected && (
              <Button size="sm" variant="outline" className="gap-1" onClick={() => setAdjustFor({ app: selected, order: null })}>
                <Plus className="h-3.5 w-3.5" /> Other adjustment
              </Button>
            )}
            <Button size="sm" variant="outline" className="gap-1" onClick={exportCsv} disabled={!orders.data?.length}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
          </div>
        </div>
        {orders.isError ? (
          <QueryError error={orders.error} what="orders" onRetry={() => void orders.refetch()} />
        ) : orders.isLoading ? (
          <Skeleton className="h-32" />
        ) : !orders.data?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No paid food-app orders in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Order</th>
                  <th className="px-3 py-2 text-right font-medium">Invoice</th>
                  <th className="px-3 py-2 text-right font-medium">App kept</th>
                  <th className="px-3 py-2 text-right font-medium">Expected</th>
                  <th className="px-3 py-2 font-medium">Adjustments</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {orders.data.map((o) => {
                  const app = appById.get(o.aggregatorAccountId);
                  return (
                    <tr key={o.id} className="border-b border-border align-top last:border-0">
                      <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">{o.date}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-medium">#{o.orderNumber.split("-").pop()}</span>
                        <span className="block text-xs text-muted-foreground">
                          {app?.name}
                          {o.aggregatorRef ? ` #${o.aggregatorRef}` : ""}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{money(o.invoice)}</td>
                      <td
                        className="px-3 py-2.5 text-right tabular-nums text-muted-foreground"
                        title={`GST ${money(o.taxRetained)} · commission ${money(o.commission)} · GST on it ${money(o.commissionTax)} · fee ${money(o.fee)}`}
                      >
                        {money(o.taxRetained + o.commission + o.commissionTax + o.fee)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{money(o.expectedPayout)}</td>
                      <td className="px-3 py-2.5">
                        <ul className="flex flex-col gap-1">
                          {o.adjustments.map((a) => (
                            <li key={a.id} className="flex items-center gap-1 text-xs">
                              <span className={a.amount < 0 ? "font-medium text-destructive" : "font-medium text-success"}>{signed(a.amount)}</span>
                              <span className="text-muted-foreground">
                                {AGGREGATOR_ADJUSTMENT_LABEL[a.reason as Reason] ?? a.reason}
                                {a.note ? ` · ${a.note}` : ""}
                              </span>
                              {canManage && (
                                <DeleteButton
                                  small
                                  label="Delete adjustment"
                                  onClick={() =>
                                    removeAdj.mutate(a.id, { onSuccess: () => toast.success("Adjustment deleted"), onError: (e) => toast.error(errMsg(e)) })
                                  }
                                />
                              )}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums">{money(o.netPayout)}</td>
                      <td className="py-2.5 text-right">
                        {canManage && app && (
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setAdjustFor({ app, order: o })}>
                            Adjust
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adjustFor && <AdjustDialog branchId={branchId} {...adjustFor} onClose={() => setAdjustFor(null)} />}
      {payoutFor && <PayoutDialog branchId={branchId} app={payoutFor} range={range} onClose={() => setPayoutFor(null)} />}
    </div>
  );
}

function DeleteButton({ label, onClick, small = false }: { label: string; onClick: () => void; small?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => window.confirm(`${label}?`) && onClick()}
      className={cn("rounded text-muted-foreground hover:text-destructive", small ? "p-0.5" : "p-1.5")}
    >
      <Trash2 className={small ? "h-3 w-3" : "h-4 w-4"} />
    </button>
  );
}

/**
 * A difference on the payout: a customer complaint the app took back, an
 * order it never paid, a penalty, or money it paid extra.
 */
function AdjustDialog({
  branchId,
  app,
  order,
  onClose,
}: {
  branchId: string | null;
  app: FoodAppSummaryRow;
  order: FoodAppOrder | null;
  onClose: () => void;
}) {
  const add = useAddFoodAppAdjustment(branchId);
  const [reason, setReason] = useState<Reason>(order ? "CUSTOMER_COMPLAINT" : "PENALTY");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(iso(new Date()));
  const less = LESS.includes(reason);

  const pick = (r: Reason) => {
    setReason(r);
    // "Not paid": the whole expected payout is missing.
    if (r === "NOT_PAID" && order) setAmount(String(order.netPayout));
  };

  const submit = () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return toast.error("Enter the amount");
    if (reason === "OTHER" && !note.trim()) return toast.error("Add a note for Other");
    add.mutate(
      {
        aggregatorAccountId: app.id,
        ...(order ? { orderId: order.id } : { date }),
        amount: less ? -n : n,
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast.success("Adjustment saved");
          onClose();
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{order ? `Adjust order #${order.orderNumber.split("-").pop()}` : `${app.name}: other adjustment`}</DialogTitle>
          <DialogDescription>
            {order
              ? `Expected payout ${money(order.expectedPayout)}${order.adjustmentTotal ? `, ${signed(order.adjustmentTotal)} already adjusted` : ""}.`
              : "A difference not tied to one order, such as a penalty or a monthly charge."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {AGGREGATOR_ADJUSTMENT_REASONS.filter((r) => order || r !== "NOT_PAID").map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={reason === r}
                onClick={() => pick(r)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium",
                  reason === r ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary",
                )}
              >
                {AGGREGATOR_ADJUSTMENT_LABEL[r]}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adj-amount">{less ? "Amount deducted / not paid" : "Extra amount paid"}</Label>
            <Input id="adj-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {less ? "Lowers what the app owes you." : "Raises what the app owes you."}
            </p>
          </div>
          {!order && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adj-date">Date</Label>
              <Input id="adj-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adj-note">Note</Label>
            <Input id="adj-note" maxLength={300} placeholder="e.g. cold food complaint, refunded by the app" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={add.isPending}>
            {add.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Money the app actually paid into the bank, for a settlement period. */
function PayoutDialog({
  branchId,
  app,
  range,
  onClose,
}: {
  branchId: string | null;
  app: FoodAppSummaryRow;
  range: { from: string; to: string };
  onClose: () => void;
}) {
  const add = useAddFoodAppPayout(branchId);
  const [fromDate, setFrom] = useState(range.from);
  const [toDate, setTo] = useState(range.to);
  const [receivedOn, setReceivedOn] = useState(iso(new Date()));
  const [amount, setAmount] = useState(app.pending > 0 ? String(app.pending) : "");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const submit = () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return toast.error("Enter the amount received");
    if (toDate < fromDate) return toast.error("The period ends before it starts");
    add.mutate(
      {
        aggregatorAccountId: app.id,
        fromDate,
        toDate,
        receivedOn,
        amount: n,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast.success("Payout recorded");
          onClose();
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Payout from {app.name}</DialogTitle>
          <DialogDescription>
            The amount {app.name} paid into your bank for a period. You should get {money(app.netExpected)} for the dates
            shown; {money(app.received)} is recorded so far.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="po-from">Orders from</Label>
            <Input id="po-from" type="date" value={fromDate} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="po-to">to</Label>
            <Input id="po-to" type="date" value={toDate} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="po-amount">Amount received</Label>
            <Input id="po-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="po-on">Received on</Label>
            <Input id="po-on" type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <Label htmlFor="po-ref">Reference (UTR / settlement ID)</Label>
            <Input id="po-ref" maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <Label htmlFor="po-note">Note</Label>
            <Input id="po-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={add.isPending}>
            {add.isPending ? "Saving…" : "Save payout"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
