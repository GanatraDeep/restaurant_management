"use client";

import { Banknote, Bike, CheckCircle2, ShoppingBag, Smartphone } from "lucide-react";
import { useState } from "react";
import { formatCurrency } from "@/lib/format";
import type { StoreCartLine } from "@/lib/storefront/store";
import { Drawer, SfButton, SfInput } from "./store-ui";

/** Template previews: the real checkout steps, but nothing is sent anywhere. */
export function DemoCheckout({
  cart,
  subtotal,
  onClose,
  onDone,
}: {
  cart: StoreCartLine[];
  subtotal: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"form" | "otp" | "done">("form");
  const [type, setType] = useState<"DELIVERY" | "TAKEAWAY">("DELIVERY");
  const [pay, setPay] = useState<"UPI" | "COD">("UPI");
  const fee = type === "DELIVERY" ? 30 : 0;
  const points = Math.floor(subtotal / 10);
  return (
    <Drawer open onClose={onClose} title={step === "done" ? "Order placed (demo)" : "Checkout"} wide>
      {step === "form" && (
        <div className="flex flex-col gap-5">
          <div className="flex gap-2">
            {(["DELIVERY", "TAKEAWAY"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--sf-radius)] border-2 p-3 text-sm font-semibold ${type === t ? "border-[var(--sf-primary)]" : "border-[var(--sf-border)]"}`}
              >
                {t === "DELIVERY" ? <Bike className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                {t === "DELIVERY" ? "Delivery" : "Takeaway"}
              </button>
            ))}
          </div>
          {type === "DELIVERY" && (
            <div className="flex flex-col gap-2">
              <SfInput placeholder="Flat, building, street" defaultValue="Flat 4B, Sunrise Apartments, MG Road" />
              <SfInput placeholder="Pincode" defaultValue="400001" className="max-w-32" />
              <div className="text-xs text-green-600">We deliver here · delivery fee ₹30 · ~35 min</div>
            </div>
          )}
          <div className="flex gap-2">
            {(["UPI", "COD"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPay(p)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--sf-radius)] border-2 p-3 text-sm font-semibold ${pay === p ? "border-[var(--sf-primary)]" : "border-[var(--sf-border)]"}`}
              >
                {p === "UPI" ? <Smartphone className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
                {p === "UPI" ? "Pay now (UPI)" : "Cash on delivery"}
              </button>
            ))}
          </div>
          <div className="rounded-[var(--sf-radius)] bg-[var(--sf-soft)] p-3 text-sm">
            {cart.length} items · {formatCurrency(subtotal)}
            {fee ? ` + ${formatCurrency(fee)} delivery` : ""} = <b>{formatCurrency(subtotal + fee)}</b>
          </div>
          <SfButton className="py-3" onClick={() => setStep("otp")}>
            Place order
          </SfButton>
        </div>
      )}
      {step === "otp" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[var(--sf-muted)]">
            Customers sign in once with a WhatsApp code and stay signed in on their phone. (Demo: any 6 digits.)
          </p>
          <SfInput defaultValue="123456" className="text-center text-2xl tracking-[.5em]" />
          <SfButton className="py-3" onClick={() => setStep("done")}>
            Verify & place order
          </SfButton>
        </div>
      )}
      {step === "done" && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <CheckCircle2 className="h-14 w-14 text-green-600" />
          <div className="text-xl font-bold">This is how your customers order</div>
          <p className="text-sm text-[var(--sf-muted)]">
            On a live store the order lands on your POS for you to accept, the customer tracks it live
            {pay === "UPI" ? ", pays by UPI QR" : ""} and earns {points} reward points.
          </p>
          <SfButton onClick={onDone}>Back to the store</SfButton>
        </div>
      )}
    </Drawer>
  );
}
