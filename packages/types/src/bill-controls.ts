import { z } from "zod";

// Per-restaurant safeguards against a bill being emptied or zeroed at the
// counter. Every switch is off by default: a restaurant that never opens this
// page works exactly as before.
export const BILL_REASON_MODES = ["none", "staff", "everyone"] as const;
export type BillReasonMode = (typeof BILL_REASON_MODES)[number];

export const billControlsSchema = z.object({
  // Removing or lowering a dish already sent to the kitchen (KOT / counter
  // slip) or on a printed bill needs orders.approve, or an approver's PIN.
  protectAfterKot: z.boolean(),
  // Closing a bill with nothing collected (₹0) needs approval.
  blockZeroBill: z.boolean(),
  // A manual discount above this % of the bill needs approval. null = no limit.
  maxDiscountPercent: z.number().min(0).max(100).nullable(),
  // A reason when removing or lowering a dish: nobody, staff only (not the
  // owner / approvers), or everyone.
  reasonFor: z.enum(BILL_REASON_MODES),
  // Tell the owner and approvers (bell notification) when it happens.
  notifyOwner: z.boolean(),
});
export type BillControls = z.infer<typeof billControlsSchema>;

export const DEFAULT_BILL_CONTROLS: BillControls = {
  protectAfterKot: false,
  blockZeroBill: false,
  maxDiscountPercent: null,
  reasonFor: "none",
  notifyOwner: false,
};

export const updateBillControlsSchema = billControlsSchema.partial();
export type UpdateBillControlsDto = z.infer<typeof updateBillControlsSchema>;

// Owner / administrator: change how a paid bill was paid. Same total.
export const editPaymentsSchema = z.object({
  payments: z
    .array(
      z.object({
        method: z.enum([
          "CASH",
          "CARD",
          "UPI",
          "WALLET",
          "BANK_TRANSFER",
          "OTHER",
        ]),
        amount: z.coerce.number().positive(),
        reference: z.string().trim().max(100).optional(),
      }),
    )
    .min(1)
    .max(10),
  reason: z.string().trim().max(200).optional(),
});
export type EditPaymentsDto = z.infer<typeof editPaymentsSchema>;

export const reopenPaidSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});
export type ReopenPaidDto = z.infer<typeof reopenPaidSchema>;
