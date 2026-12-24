"use client";

import { kitchenProgress, type PaymentMethodDto } from "@nodedr-restaurant/types";
import { ArrowLeft, CheckCircle2, ChefHat, Gift, Pencil, Printer, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StatusNote, useNoteToast } from "@/components/ui/status-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryError } from "@/components/ui/query-error";
import { PaymentMethodButtons } from "@/components/pos/payment-method-buttons";
import { FoodAppCheckout } from "@/components/pos/food-app-checkout";
import { CustomerPicker } from "@/components/pos/customer-picker";
import { SendBillWhatsApp } from "@/components/orders/send-bill-whatsapp";
import type { Customer } from "@/hooks/use-customers";
import { lookupGiftCard } from "@/hooks/use-gift-cards";
import { CancelOrderDialog, useCanCancelOrders } from "@/components/orders/cancel-order-dialog";
import { EditBillDialog } from "@/components/orders/edit-bill-dialog";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import {
  useBillPreview,
  useCheckoutOrder,
  useOrder,
  type BillPreview,
  type CheckoutResult,
  type CreatedOrder,
} from "@/hooks/use-orders";
import { useSettings } from "@/hooks/use-settings";
import { api, ApiError } from "@/lib/api";
import { discountSummary, parseMoney, paymentMethodLabel, planPayment, planSplit } from "@/lib/bill";
import { PaymentDetailsList } from "@/components/orders/payment-details";
import { usePaymentSound } from "@/hooks/use-payment-sound";
import { useBillPrint } from "@/hooks/use-kot-auto-print";
import { formatCurrency } from "@/lib/format";
import { groupOrderItems } from "@/lib/order-lines";
import { publishDisplay } from "@/lib/customer-display";
import { playPaymentReceived } from "@/lib/celebrate";
import { buildUpiUri } from "@/lib/upi";
import { QRCodeSVG } from "qrcode.react";
import { openOrderTicketsPrint } from "@/lib/print";
import { round2 } from "@/lib/pricing-preview";
import { useLoyaltyMember } from "@/hooks/use-loyalty";
import { useI18n } from "@/lib/i18n/context";

const METHODS: PaymentMethodDto[] = ["CASH", "CARD", "UPI", "OTHER"];
const PART_METHODS: PaymentMethodDto[] = ["CASH", "UPI", "CARD", "OTHER"];

const KITCHEN_LABEL: Record<string, string> = {
  NEW: "Waiting for the kitchen",
  ACCEPTED: "Kitchen accepted",
  PREPARING: "Being prepared",
  READY: "Ready to serve",
  SERVED: "Served",
};

/** Re-evaluates a value after the user has stopped changing it for `ms`. */
function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

type CheckoutPanelProps = {
  order: CreatedOrder;
  branchId: string | null;
  initialCustomer?: Customer | null;
  onDone: () => void;
  /** Back to the order (items) without paying; defaults to onDone. */
  onBack?: () => void;
};

/** Payment for an order: at the counter, or "paid via the app" for a food-app order. */
export function CheckoutPanel(props: CheckoutPanelProps) {
  if (props.order.aggregatorAccountId) {
    return <FoodAppCheckout order={props.order} branchId={props.branchId} onDone={props.onDone} onBack={props.onBack} />;
  }
  return <CounterCheckoutPanel {...props} />;
}

function CounterCheckoutPanel({
  order: orderSnapshot,
  branchId,
  initialCustomer = null,
  onDone,
  onBack,
}: {
  order: CreatedOrder;
  branchId: string | null;
  initialCustomer?: Customer | null;
  onDone: () => void;
  /** Back to the order (items) without paying; defaults to onDone. */
  onBack?: () => void;
}) {
  const { t } = useI18n();
  // The order passed in is a snapshot from when it was sent; the live copy
  // carries edits (removed lines, new totals), payments already taken, the
  // kitchen's progress, and a cancel/pay by someone else.
  const { data: live } = useOrder(branchId, orderSnapshot.id);
  const order: CreatedOrder = live
    ? {
        ...orderSnapshot,
        subtotal: live.subtotal,
        taxAmount: live.taxAmount,
        totalAmount: live.totalAmount,
        status: live.status,
      }
    : orderSnapshot;
  const [method, setMethod] = useState<PaymentMethodDto>("CASH");
  // Empty until the cashier types: until then the field shows (and pays)
  // the full amount due, following any discount or tip changes.
  const [amountText, setAmountText] = useState("");
  const [amountEdited, setAmountEdited] = useState(false);
  const [discountPercent, setDiscountPercent] = useState("0");
  // A part-paid bill: a discount in ₹ on what is still due (the only change
  // the server still takes once a payment is on the bill).
  const [balanceDiscountText, setBalanceDiscountText] = useState("");
  const [tipAmount, setTipAmount] = useState("0");
  const [pointsToRedeem, setPointsToRedeem] = useState("0");
  // A reward from the loyalty catalogue (e.g. "Free coffee") instead of plain points.
  const [rewardId, setRewardId] = useState<string | null>(null);
  const [giftCardCode, setGiftCardCode] = useState("");
  const [giftCardBalance, setGiftCardBalance] = useState<number | null>(null);
  const [checkingGiftCard, setCheckingGiftCard] = useState(false);
  const [splitCount, setSplitCount] = useState("1");
  // Several methods on one bill (e.g. ₹100 UPI + ₹50 cash), recorded together.
  const [multiPay, setMultiPay] = useState(false);
  // Short payment: keep the rest due (default) or give it as a discount and
  // close the bill (as on Petpooja).
  const [restAsDiscount, setRestAsDiscount] = useState(false);
  // Part payment: one fixed row per method, like the counter's paper slip.
  const [payLines, setPayLines] = useState<{ method: PaymentMethodDto; text: string }[]>(
    PART_METHODS.map((m) => ({ method: m, text: "" })),
  );
  const [soundOn, setSoundOn] = usePaymentSound();
  const [customer, setCustomer] = useState<Customer | null>(initialCustomer);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const checkout = useCheckoutOrder(branchId);
  const { note, clear: clearNote, toast } = useNoteToast();
  const canCancelRole = useCanCancelOrders();
  const { data: me } = useCurrentUser();
  const canEditRole = hasPermission(me?.user, "orders.edit");
  const canDiscount = hasPermission(me?.user, "discounts.apply");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [completed, setCompleted] = useState<CheckoutResult | null>(null);
  const { data: settings } = useSettings(branchId);
  const { data: member } = useLoyaltyMember(branchId, customer?.id ?? null);

  // An online-store order carries what the guest picked at checkout (points,
  // a reward, a coupon) and its customer: apply them once, the cashier can
  // still change them.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !live) return;
    prefilled.current = true;
    if (!live.fromStorefront || live.payments.length > 0) return;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time prefill from the loaded order */
    if (!customer && live.customer) setCustomer(live.customer);
    if (live.loyaltyRewardId) setRewardId(live.loyaltyRewardId);
    else if ((live.loyaltyPointsRequested ?? 0) > 0) setPointsToRedeem(String(live.loyaltyPointsRequested));
    if (live.couponCode) {
      setCouponInput(live.couponCode);
      setAppliedCoupon(live.couponCode);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [live, customer]);

  // What the guest has typed in, as numbers. Once a payment has been taken the
  // server locks the figures, so these stop mattering (and are not sent).
  const adjustments = useMemo(
    () => ({
      discountPercent: Number(discountPercent) || 0,
      tipAmount: Number(tipAmount) || 0,
      loyaltyPointsToRedeem: rewardId ? 0 : Math.max(0, Math.floor(Number(pointsToRedeem) || 0)),
      loyaltyRewardId: rewardId || undefined,
      couponCode: appliedCoupon || undefined,
    }),
    [discountPercent, tipAmount, pointsToRedeem, rewardId, appliedCoupon],
  );
  const settled = useDebounced(adjustments);
  // Once any payment is on the bill the server fixes its figures and refuses
  // further adjustments, so none are sent from then on.
  const hasPayments = (live?.payments.length ?? 0) > 0;
  const paidTotal = round2((live?.payments ?? []).reduce((n, p) => n + Number(p.amount), 0));
  // What was still due before any discount on the balance.
  const dueBeforeDiscount = live ? round2(Math.max(Number(live.totalAmount) - paidTotal, 0)) : 0;
  const balanceDiscount = hasPayments
    ? round2(Math.min(Math.max(Number(balanceDiscountText) || 0, 0), dueBeforeDiscount))
    : 0;
  const settledBalanceDiscount = useDebounced(balanceDiscount);
  const lockedAdjustments = settledBalanceDiscount > 0 ? { discountFlat: settledBalanceDiscount } : {};

  // The server prices the bill: this is the single source for the figures on
  // screen, on the printed bill, and at checkout.
  const billQuery = useBillPreview(
    branchId,
    order.id,
    hasPayments ? lockedAdjustments : settled,
    order.status === "OPEN",
  );
  const bill: BillPreview | undefined = billQuery.data;
  const locked = (bill?.locked ?? false) || hasPayments;
  const repricing = adjustments !== settled || balanceDiscount !== settledBalanceDiscount;

  // A coupon is checked when applied, so the bill above only ever sees a valid
  // code (or none) and never drops the happy-hour discount on an error.
  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return setAppliedCoupon("");
    try {
      // Validate this code on its own before adopting it.
      await api.post(`/orders/${order.id}/bill-preview?branchId=${branchId}`, { couponCode: code });
      setAppliedCoupon(code);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not apply coupon");
    }
  };

  const balance = bill?.balanceDue ?? 0;
  const giftCardApplied = giftCardBalance !== null ? round2(Math.min(giftCardBalance, balance)) : 0;
  const remainingDue = round2(balance - giftCardApplied);
  const fullAmount = remainingDue > 0 ? String(Number.isInteger(remainingDue) ? remainingDue : remainingDue.toFixed(2)) : "";
  const shownAmount = amountEdited ? amountText : fullAmount;
  const entered = parseMoney(shownAmount);
  const single = planPayment({ remaining: remainingDue, entered, method });
  const multi = planSplit({
    remaining: remainingDue,
    lines: payLines.map((l) => ({ method: l.method, entered: parseMoney(l.text) ?? 0 })),
  });
  // One shape for the button and checkout, whichever way the bill is paid.
  const plan = multiPay
    ? { valid: multi.valid, applied: multi.applied, change: multi.change, partial: multi.partial, balanceAfter: multi.balanceAfter }
    : single;
  // What a short payment leaves unpaid. Typing 0 on a part-paid bill means
  // "take nothing more": the whole balance can then go to discount.
  const restShort =
    plan.valid && plan.partial
      ? plan.balanceAfter
      : !multiPay && entered === 0 && remainingDue > 0
        ? remainingDue
        : 0;
  const canRestDiscount = canDiscount && restShort > 0;
  const restDiscount = canRestDiscount && restAsDiscount ? restShort : 0;
  // Part-paid bill, a discount on the balance and nothing paid now: save the
  // discount, the rest stays due.
  const discountOnly =
    settledBalanceDiscount > 0 && restDiscount === 0 && remainingDue > 0 && !multiPay && entered === 0;
  const payable = plan.valid || restDiscount > 0 || discountOnly;
  const payments: { method: PaymentMethodDto; amount: number; tendered?: number }[] = multiPay
    ? multi.payments.map((p) => ({ ...p, method: p.method as PaymentMethodDto }))
    : single.applied > 0
      ? [{ method, amount: single.applied, ...(single.tendered ? { tendered: single.tendered } : {}) }]
      : [];
  const qrMethod = multiPay ? payLines.some((l) => l.method === "UPI") : method === "UPI";
  const split = Math.max(1, Math.floor(Number(splitCount) || 1));

  const checkGiftCard = async () => {
    if (!giftCardCode) return;
    setCheckingGiftCard(true);
    try {
      const card = await lookupGiftCard(branchId, giftCardCode);
      if (!card) {
        toast.error("No gift card found with that code");
        setGiftCardBalance(null);
        return;
      }
      setGiftCardBalance(Number(card.balance));
    } finally {
      setCheckingGiftCard(false);
    }
  };

  // What the QR asks the guest to pay: the amount being recorded now.
  const upiAmount = multiPay
    ? round2(multi.payments.filter((p) => p.method === "UPI").reduce((n, p) => n + p.amount, 0))
    : single.valid
      ? single.applied
      : remainingDue;
  const upiVpa = settings?.restaurant.upiVpa;
  const upiName = settings?.restaurant.upiPayeeName || settings?.restaurant.name;
  const upiUri =
    !qrMethod || !upiVpa || !(upiAmount > 0)
      ? null
      : buildUpiUri({
          vpa: upiVpa,
          name: upiName,
          amount: upiAmount,
          note: `Order ${order.id.slice(-6).toUpperCase()}`,
          ref: order.id,
        });

  // Mirror the QR to the customer-facing screen while UPI is selected, and
  // clear it again if the cashier switches method.
  useEffect(() => {
    if (completed) return;
    if (upiUri) {
      publishDisplay({ kind: "upi", total: upiAmount, uri: upiUri, payee: upiName || "" });
    }
  }, [upiUri, upiAmount, upiName, completed]);

  // One id per distinct attempt: a retry after a dropped connection (same
  // payload) reuses it, so the server records the payment once.
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const requestIdFor = (payload: unknown) => {
    const key = JSON.stringify(payload);
    if (attempt.current?.key !== key) {
      attempt.current = { key, id: crypto.randomUUID() };
    }
    return attempt.current.id;
  };

  const handleCheckout = () => {
    if (!bill || repricing) return;
    const dto = {
      customerId: customer?.id,
      ...(locked ? lockedAdjustments : settled),
      giftCardCode: giftCardBalance !== null ? giftCardCode : undefined,
      payments,
      allowPartial: ((plan.partial || discountOnly) && !restDiscount) || undefined,
      restAsDiscount: restDiscount > 0 || undefined,
    };
    checkout.mutate(
      { orderId: order.id, dto: { ...dto, requestId: requestIdFor(dto) } },
      {
        onSuccess: (result) => {
          attempt.current = null;
          setAmountText("");
          setAmountEdited(false);
          setRestAsDiscount(false);
          setBalanceDiscountText("");
          setPayLines((ls) => ls.map((l) => ({ ...l, text: "" })));
          if (result.settlement.fullyPaid) {
            setCompleted(result);
            publishDisplay({ kind: "paid", total: Number(result.totalAmount), method: multiPay ? "SPLIT" : method });
            if (soundOn) playPaymentReceived(formatCurrency(result.totalAmount));
            toast.success("Payment recorded");
          } else {
            toast.success(
              `Part payment of ${formatCurrency(result.settlement.amountPaid)} recorded — ${formatCurrency(result.settlement.balanceDue)} still due`,
            );
          }
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : "Checkout failed"),
      },
    );
  };

  const sendBill = useBillPrint(branchId);
  const printBill = () => void sendBill(order.id, locked ? lockedAdjustments : settled);

  if (completed) {
    const { settlement } = completed;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <StatusNote note={note} onClear={clearNote} className="w-full text-left" />
        <CheckCircle2 className="h-10 w-10 text-success" />
        <p className="text-lg font-semibold text-foreground">
          Order #{order.orderNumber} paid
        </p>
        <p className="text-2xl font-semibold tabular-nums text-foreground">
          {formatCurrency(completed.totalAmount)}
        </p>
        {settlement.changeDue > 0 && (
          <p className="rounded-lg bg-success/10 px-4 py-2 text-lg font-semibold tabular-nums text-success">
            Change due {formatCurrency(settlement.changeDue)}
          </p>
        )}
        {Number(completed.loyaltyDiscountAmount) > 0 && (
          <p className="text-xs text-muted-foreground">
            {completed.loyaltyPointsRedeemed} points redeemed
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => void sendBill(completed.id)}
          >
            <Printer className="h-4 w-4" />
            Print receipt
          </Button>
          {branchId && (
            <SendBillWhatsApp orderId={completed.id} branchId={branchId} phone={customer?.phone} />
          )}
          <Button className="h-11" onClick={onDone}>New order</Button>
        </div>
      </div>
    );
  }

  // Someone else (another terminal) already closed this bill.
  if (order.status === "CANCELLED" || (order.status === "PAID" && !completed)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <StatusNote note={note} onClear={clearNote} className="w-full text-left" />
        <p className="text-sm font-medium text-foreground">
          Order #{order.orderNumber} was {order.status === "CANCELLED" ? "cancelled" : "already paid"}
        </p>
        <p className="text-xs text-muted-foreground">
          {order.status === "CANCELLED"
            ? "The kitchen tickets were withdrawn and the table is free again. The order stays in History."
            : "Nothing more to do here."}
        </p>
        <Button className="h-11" onClick={onDone}>Done</Button>
      </div>
    );
  }

  const kitchen = live ? kitchenProgress(live.kots.map((k) => k.status)) : null;
  const paidSoFar = live?.payments ?? [];
  const partialLabel = `Record partial payment · ${formatCurrency(plan.applied)}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      <StatusNote note={note} onClear={clearNote} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 shrink-0 text-muted-foreground"
          onClick={onBack ?? onDone}
        >
          <ArrowLeft className="h-4 w-4" />
          {t("common.back")}
        </Button>
        <div className="flex flex-wrap justify-end gap-2">
          {canEditRole && !locked && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" />
              {t("pos.editBill")}
            </Button>
          )}
          {canCancelRole && !locked && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setCancelOpen(true)}
            >
              {t("pos.cancelOrder")}
            </Button>
          )}
        </div>
        <CancelOrderDialog
          branchId={branchId}
          orderId={order.id}
          orderNumber={order.orderNumber}
          open={cancelOpen}
          onOpenChange={setCancelOpen}
        />
        <EditBillDialog branchId={branchId} orderId={order.id} open={editOpen} onOpenChange={setEditOpen} />
      </div>

      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Order #{order.orderNumber} sent to kitchen</p>
            {kitchen && (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                <ChefHat className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                {KITCHEN_LABEL[kitchen]}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => branchId && void openOrderTicketsPrint(order.id, branchId)}
          >
            <Printer className="h-4 w-4" />
            {t("pos.printKot")}
          </Button>
          </div>
        </div>
        {!locked && (
          <p className="mt-2 rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
            No need to pay right now — tap <span className="font-medium text-foreground">Back</span> to
            help another table and come bill this one later from here or the Tables page.
          </p>
        )}
      </div>

      {/* What is being charged, at a glance. */}
      {(live?.items?.length ?? 0) > 0 && (
        <details className="group rounded-xl border border-border px-3 py-2" open={(live?.items?.length ?? 0) <= 6}>
          <summary className="cursor-pointer list-none text-xs font-medium text-muted-foreground">
            {t("pos.itemsCount", { count: live!.items.filter((i) => i.status !== "CANCELLED").reduce((n, i) => n + i.quantity, 0) })}
          </summary>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm">
            {groupOrderItems(live!.items.filter((i) => i.status !== "CANCELLED")).map((g) => (
              <li key={g.key} className="flex justify-between gap-3">
                <span className="min-w-0 text-foreground">
                  {g.quantity} × {g.nameSnapshot}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{formatCurrency(g.lineTotal)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {paidSoFar.length > 0 && live && (
        <div className="rounded-xl border border-border px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">Part payment details</p>
          <PaymentDetailsList payments={paidSoFar} total={live.totalAmount} />
          <p className="mt-1 text-xs text-muted-foreground">
            After a part payment, discount % / tip / points are locked. You can still give a
            discount in ₹ on the balance below, or pay less and give the rest as discount.
          </p>
        </div>
      )}

      <CustomerPicker branchId={branchId} customer={customer} onSelect={setCustomer} />

      <div className="grid grid-cols-2 gap-4">
        {hasPayments ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="balance-discount">Discount on balance (₹)</Label>
          <div className="flex gap-1.5">
            <Input
              id="balance-discount"
              type="number"
              inputMode="decimal"
              min="0"
              max={dueBeforeDiscount}
              step="0.01"
              className="h-11"
              placeholder="0"
              value={balanceDiscountText}
              disabled={!canDiscount}
              onChange={(e) => setBalanceDiscountText(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0 px-2 text-xs"
              disabled={!canDiscount || dueBeforeDiscount <= 0}
              onClick={() => setBalanceDiscountText(String(dueBeforeDiscount))}
              title="Give the whole balance as discount"
            >
              All
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {canDiscount
              ? `Up to ${formatCurrency(dueBeforeDiscount)} (the balance).`
              : "Your role cannot apply discounts."}
          </p>
        </div>
        ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="discount">Discount %</Label>
          <Input
            id="discount"
            type="number"
            min="0"
            max="100"
            className="h-11"
            value={discountPercent}
            disabled={locked || !canDiscount}
            onChange={(e) => setDiscountPercent(e.target.value)}
          />
          {!canDiscount && (
            <p className="text-[11px] text-muted-foreground">Your role cannot apply discounts.</p>
          )}
        </div>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="tip">Tip</Label>
          <Input
            id="tip"
            type="number"
            min="0"
            className="h-11"
            value={tipAmount}
            disabled={locked}
            onChange={(e) => setTipAmount(e.target.value)}
          />
        </div>
      </div>

      {customer && member && !locked && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
          {member.tier && (
            <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs font-medium">
              {member.tier.name}
            </span>
          )}
          <span className="text-muted-foreground">
            {member.program.mode === "CASHBACK"
              ? `Wallet ${formatCurrency(member.customer.wallet)}`
              : `${member.customer.points} pts (${formatCurrency(member.pointsWorth)})`}
            {" · "}
            {member.customer.visitCount} {member.customer.visitCount === 1 ? "visit" : "visits"}
          </span>
          {member.rewards.some((r) => r.affordable) && (
            <div className="flex w-full flex-wrap gap-1.5 pt-1">
              {member.rewards
                .filter((r) => r.affordable)
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRewardId(rewardId === r.id ? null : r.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      rewardId === r.id ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    <Gift className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                    {r.name} · {r.pointsCost} pts
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {customer && customer.loyaltyPoints > 0 && !locked && !rewardId && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="points">Redeem loyalty points</Label>
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() =>
                setPointsToRedeem(String(Math.min(customer.loyaltyPoints, Math.floor(bill?.totalDue ?? 0))))
              }
            >
              Max ({customer.loyaltyPoints} available)
            </button>
          </div>
          <Input
            id="points"
            type="number"
            min="0"
            max={customer.loyaltyPoints}
            className="h-11"
            value={pointsToRedeem}
            onChange={(e) => setPointsToRedeem(e.target.value)}
          />
        </div>
      )}

      {canDiscount && !locked && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="coupon">Coupon code (optional)</Label>
          <div className="flex gap-2">
            <Input
              id="coupon"
              className="h-11"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="e.g. SAVE10"
            />
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={!couponInput.trim() && !appliedCoupon}
              onClick={applyCoupon}
            >
              Apply
            </Button>
          </div>
        </div>
      )}

      {!locked && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="gift-card">Gift card code (optional)</Label>
          <div className="flex gap-2">
            <Input
              id="gift-card"
              className="h-11"
              value={giftCardCode}
              onChange={(e) => {
                setGiftCardCode(e.target.value);
                setGiftCardBalance(null);
              }}
              placeholder="e.g. 8A7B629E8EEA"
            />
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={!giftCardCode || checkingGiftCard}
              onClick={checkGiftCard}
            >
              {checkingGiftCard ? "…" : "Check"}
            </Button>
          </div>
          {giftCardBalance !== null && (
            <p className="text-xs text-success">
              Balance {formatCurrency(giftCardBalance)} — applying {formatCurrency(giftCardApplied)}
            </p>
          )}
        </div>
      )}

      {billQuery.isError && !bill ? (
        <QueryError
          error={billQuery.error}
          what="the bill"
          onRetry={() => void billQuery.refetch()}
          retrying={billQuery.isFetching}
        />
      ) : (
        <>
          {remainingDue > 0 && (
            <div className="flex items-center justify-between gap-2">
              <Label>Payment method</Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => setMultiPay((v) => !v)}
                  aria-pressed={multiPay}
                >
                  {multiPay ? "One method" : "Part payment (UPI + cash…)"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setSoundOn(!soundOn)}
                  aria-pressed={soundOn}
                  aria-label={soundOn ? "Turn off payment received sound" : "Turn on payment received sound"}
                  title={soundOn ? "Payment received sound is on" : "Payment received sound is off"}
                >
                  {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
                </Button>
              </div>
            </div>
          )}

          {remainingDue > 0 && multiPay && (
            <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Payable amount</span>
                <span className="text-lg font-semibold tabular-nums">{formatCurrency(remainingDue)}</span>
              </div>
              {payLines.map((line, i) => {
                const own = parseMoney(line.text);
                const fill = round2(multi.rest + (own && own > 0 ? own : 0));
                return (
                  <div key={line.method} className="flex items-center gap-2">
                    <Label htmlFor={`part-${line.method}`} className="w-16 shrink-0 text-sm">
                      {paymentMethodLabel(line.method)}
                    </Label>
                    <Input
                      id={`part-${line.method}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      className="h-11 flex-1 text-base tabular-nums"
                      value={line.text}
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setPayLines((ls) => ls.map((l, k) => (k === i ? { ...l, text: e.target.value } : l)))}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-11 shrink-0 px-2 text-xs"
                      disabled={!(fill > 0)}
                      aria-label={`Put the rest on ${paymentMethodLabel(line.method)}`}
                      onClick={() => setPayLines((ls) => ls.map((l, k) => (k === i ? { ...l, text: String(fill) } : l)))}
                    >
                      Rest
                    </Button>
                  </div>
                );
              })}
              <div className="flex items-baseline justify-between border-t border-border pt-2 text-sm">
                <span className={multi.rest > 0 ? "font-medium text-warning" : "text-muted-foreground"}>Not paid (stays due)</span>
                <span className={multi.rest > 0 ? "font-medium tabular-nums text-warning" : "tabular-nums"}>
                  {formatCurrency(multi.rest)}
                </span>
              </div>
              {!multi.valid && multi.error && (
                <p className="text-xs text-destructive" role="alert">{multi.error}</p>
              )}
              {multi.valid && multi.change > 0 && (
                <p className="rounded-lg bg-success/10 px-3 py-2 text-base font-semibold tabular-nums text-success" role="status">
                  Change due {formatCurrency(multi.change)}
                </p>
              )}
              {multi.valid && multi.partial && !restDiscount && (
                <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning" role="status">
                  {formatCurrency(multi.balanceAfter)} will stay due and the order stays open.
                </p>
              )}
            </div>
          )}

          {remainingDue > 0 && !multiPay && (
            <PaymentMethodButtons methods={METHODS} value={method} onChange={setMethod} />
          )}

          {remainingDue > 0 && !multiPay && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="amount">{method === "CASH" ? "Cash received" : "Amount to pay now"}</Label>
              <Input
                id="amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                className="h-12 text-lg tabular-nums"
                value={shownAmount}
                placeholder={String(remainingDue)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setAmountEdited(true);
                  setAmountText(e.target.value);
                }}
              />
              {single.valid && single.change > 0 && (
                <p className="rounded-lg bg-success/10 px-3 py-2 text-base font-semibold tabular-nums text-success" role="status">
                  Change due {formatCurrency(single.change)}
                </p>
              )}
              {single.valid && single.partial && !restDiscount && (
                <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning" role="status">
                  Part payment — {formatCurrency(single.balanceAfter)} will stay due and the table stays open.
                </p>
              )}
              {single.clamped && (
                <p className="text-xs text-muted-foreground" role="status">
                  {method} can only pay the balance ({formatCurrency(remainingDue)}); only that will be charged.
                </p>
              )}
            </div>
          )}

          {canRestDiscount && (
            <div className="flex flex-col gap-2 rounded-xl border border-border p-3" role="group" aria-label="What to do with the unpaid rest">
              <p className="text-sm font-medium">
                {formatCurrency(restShort)} not paid. What should happen to it?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={restAsDiscount ? "outline" : "default"}
                  className="h-auto min-h-11 whitespace-normal py-2 text-xs"
                  aria-pressed={!restAsDiscount}
                  onClick={() => setRestAsDiscount(false)}
                >
                  Keep it due
                </Button>
                <Button
                  type="button"
                  variant={restAsDiscount ? "default" : "outline"}
                  className="h-auto min-h-11 whitespace-normal py-2 text-xs"
                  aria-pressed={restAsDiscount}
                  onClick={() => setRestAsDiscount(true)}
                >
                  Give as discount and close the bill
                </Button>
              </div>
              {restAsDiscount && (
                <p className="text-xs text-muted-foreground" role="status">
                  {formatCurrency(restShort)} is added to the bill&apos;s discount and the bill is settled.
                </p>
              )}
            </div>
          )}

          {qrMethod && remainingDue > 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-4">
              {upiUri ? (
                <>
                  <QRCodeSVG value={upiUri} size={176} level="M" marginSize={1} />
                  <p className="text-xs font-medium text-[#17251d]">
                    Scan with any UPI app · {formatCurrency(upiAmount)} pre-filled
                  </p>
                  <p className="text-[11px] text-neutral-500">Also shown on the customer display</p>
                </>
              ) : (
                <p className="text-center text-xs text-neutral-600">
                  No UPI id set yet. <Link href="/settings" className="font-medium underline">Add your UPI id in Settings → Restaurant</Link> to show a payment QR here.
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
            <Label htmlFor="split" className="text-xs text-muted-foreground">
              Split between
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="split"
                type="number"
                min="1"
                value={splitCount}
                onChange={(e) => setSplitCount(e.target.value)}
                className="h-8 w-16 text-center"
              />
              <span className="text-xs text-muted-foreground">guests</span>
            </div>
          </div>
          {split > 1 && bill && (
            <p className="-mt-2 text-center text-xs text-muted-foreground">
              {formatCurrency(round2(balance / split))} each — enter each guest&apos;s share as a part
              payment, or collect separately and complete payment once for the whole table.
            </p>
          )}
        </>
      )}

      <div className="mt-auto flex flex-col gap-3 border-t border-border pt-4">
        <BillSummary bill={bill} giftCardApplied={giftCardApplied} pending={repricing || billQuery.isFetching} />

        <div className="grid grid-cols-1 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={!bill}
            onClick={printBill}
            title="Prints the bill for the guest. Nothing is charged and the table stays open."
          >
            <Printer className="h-4 w-4" />
            Print bill
          </Button>
        </div>

        <Button
          className="h-12 text-base"
          disabled={checkout.isPending || !bill || repricing || !payable}
          onClick={handleCheckout}
        >
          {checkout.isPending
            ? "Processing…"
            : restDiscount > 0
              ? `Complete payment · ${formatCurrency(restDiscount)} discount`
              : discountOnly
              ? `Save discount · ${formatCurrency(remainingDue)} stays due`
              : plan.partial
              ? partialLabel
              : plan.change > 0
                ? `Complete payment · change ${formatCurrency(plan.change)}`
                : "Complete payment"}
        </Button>
      </div>
    </div>
  );
}

// The settlement summary: every figure on the printed bill, in the same order.
function BillSummary({
  bill,
  giftCardApplied,
  pending,
}: {
  bill: BillPreview | undefined;
  giftCardApplied: number;
  pending: boolean;
}) {
  if (!bill) {
    return <p className="text-sm text-muted-foreground">Pricing the bill…</p>;
  }
  const source = bill.couponCode
    ? `coupon ${bill.couponCode}`
    : bill.promotionName
      ? bill.promotionName
      : bill.discountType === "FIXED"
        ? "flat discount"
        : null;
  return (
    <div className={pending ? "opacity-70" : undefined} aria-busy={pending}>
      <dl className="flex flex-col gap-1 text-sm">
        <Row label="Subtotal" value={formatCurrency(bill.subtotal)} />
        {bill.discountAmount > 0 && (
          <Row
            label={`Discount${source ? ` (${source})` : ""}`}
            value={`− ${discountSummary(bill.discountPercent, bill.discountAmount, formatCurrency)}`}
            accent
          />
        )}
        {bill.discountAmount > 0 &&
          (bill.discountBreakdown?.length ?? 0) > 1 &&
          bill.discountBreakdown!.map((d) => (
            <Row key={d.label} label={`· ${d.label}`} value={`− ${formatCurrency(d.amount)}`} muted />
          ))}
        <Row label="Tax (included)" value={formatCurrency(bill.taxAmount)} muted />
        {bill.loyaltyDiscountAmount > 0 && (
          <Row
            label={bill.loyaltyRewardName ? `Reward: ${bill.loyaltyRewardName}` : `Loyalty (${bill.loyaltyPointsRedeemed} pts)`}
            value={`− ${formatCurrency(bill.loyaltyDiscountAmount)}`}
            accent
          />
        )}
        {bill.tipAmount > 0 && <Row label="Tip" value={formatCurrency(bill.tipAmount)} />}
        {bill.deliveryFee > 0 && <Row label="Delivery fee" value={formatCurrency(bill.deliveryFee)} />}
        {(bill.takeawayCharge ?? 0) > 0 && <Row label="Takeaway charge" value={formatCurrency(bill.takeawayCharge ?? 0)} />}
      </dl>
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <span className="text-sm font-medium text-foreground">Total due</span>
        <span className="text-lg font-semibold tabular-nums text-foreground">{formatCurrency(bill.totalDue)}</span>
      </div>
      {bill.amountPaid > 0 && (
        <dl className="mt-1 flex flex-col gap-1 text-sm">
          <Row label="Paid so far" value={formatCurrency(bill.amountPaid)} />
        </dl>
      )}
      {giftCardApplied > 0 && <Row label="Gift card" value={`− ${formatCurrency(giftCardApplied)}`} accent />}
      <div className="mt-1 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">Balance due</span>
        <span className="text-base font-semibold tabular-nums text-foreground">
          {formatCurrency(Math.max(round2(bill.balanceDue - giftCardApplied), 0))}
        </span>
      </div>
    </div>
  );
}

function Row({ label, value, accent, muted }: { label: string; value: string; accent?: boolean; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={muted ? "text-xs text-muted-foreground" : "text-muted-foreground"}>{label}</dt>
      <dd className={`tabular-nums ${accent ? "text-success" : muted ? "text-xs text-muted-foreground" : "text-foreground"}`}>
        {value}
      </dd>
    </div>
  );
}
