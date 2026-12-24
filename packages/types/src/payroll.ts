import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const money = z.coerce.number().min(0).max(100_000_000);
const pct = z.coerce.number().min(0).max(100);

export const payComponentSchema = z.object({
  name: z.string().trim().min(1).max(40),
  kind: z.enum(["EARNING", "DEDUCTION"]),
  amount: money.optional(),
  percent: pct.optional(),
});

export const employeeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  designation: z.string().trim().max(60).optional().nullable(),
  joinedOn: date.optional().nullable(),
  leftOn: date.optional().nullable(),
  isActive: z.boolean().optional(),
  userId: z.string().optional().nullable(),
  /** 4-6 digits for the punch screen; "" clears it. */
  pin: z.string().regex(/^(\d{4,6})?$/, "PIN must be 4 to 6 digits").optional(),
  payType: z.enum(["MONTHLY", "DAILY", "HOURLY"]),
  rate: money,
  monthDays: z.coerce.number().int().min(0).max(31).default(0),
  weeklyOffs: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  deductAbsent: z.boolean().default(false),
  shiftHours: z.coerce.number().min(1).max(24).default(9),
  overtimeRate: money.default(0),
  pfEnabled: z.boolean().default(false),
  pfPercent: pct.default(12),
  pfEmployerPercent: pct.default(12),
  pfWageCap: money.default(15000),
  esiEnabled: z.boolean().default(false),
  esiPercent: pct.default(0.75),
  esiEmployerPercent: pct.default(3.25),
  tdsPercent: pct.default(0),
  professionalTax: money.default(0),
  insurance: money.default(0),
  components: z.array(payComponentSchema).max(20).default([]),
  bankName: z.string().trim().max(60).optional().nullable(),
  bankAccount: z.string().trim().max(30).optional().nullable(),
  ifsc: z.string().trim().max(15).optional().nullable(),
  upiId: z.string().trim().max(60).optional().nullable(),
  pan: z.string().trim().max(12).optional().nullable(),
  uan: z.string().trim().max(15).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type EmployeeDto = z.infer<typeof employeeSchema>;

export const punchPinSchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/, "Enter your 4 to 6 digit PIN"),
});

export const punchEditSchema = z.object({
  employeeId: z.string().min(1),
  inAt: z.string().datetime({ offset: true }),
  outAt: z.string().datetime({ offset: true }).optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});
export type PunchEditDto = z.infer<typeof punchEditSchema>;

export const empDaySchema = z.object({
  employeeId: z.string().min(1),
  date,
  /** null clears the mark. */
  kind: z.enum(["PAID_LEAVE", "UNPAID_LEAVE", "HOLIDAY", "ABSENT"]).nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});
export type EmpDayDto = z.infer<typeof empDaySchema>;

export const empLedgerSchema = z.object({
  employeeId: z.string().min(1),
  date,
  type: z.enum(["ADVANCE", "BONUS", "DUE", "FINE", "OTHER_EARNING", "OTHER_DEDUCTION"]),
  amount: z.coerce.number().positive().max(100_000_000),
  installment: z.coerce.number().positive().max(100_000_000).optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});
export type EmpLedgerDto = z.infer<typeof empLedgerSchema>;

export const payRunSchema = z
  .object({
    name: z.string().trim().max(80).optional(),
    periodStart: date,
    periodEnd: date,
    employeeIds: z.array(z.string()).optional(),
    roundNet: z.boolean().default(true),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.periodEnd >= v.periodStart, { message: "End date is before the start date", path: ["periodEnd"] })
  .refine((v) => Date.parse(v.periodEnd) - Date.parse(v.periodStart) <= 366 * 86_400_000, {
    message: "A payroll covers at most a year",
    path: ["periodEnd"],
  });
export type PayRunDto = z.infer<typeof payRunSchema>;

export const payAdjustmentsSchema = z.object({
  adjustments: z
    .array(z.object({ label: z.string().trim().min(1).max(60), kind: z.enum(["EARNING", "DEDUCTION"]), amount: z.coerce.number().positive().max(100_000_000) }))
    .max(20),
});

export const payRunPaidSchema = z.object({
  paidVia: z.string().trim().max(40).optional(),
  paidOn: date.optional(),
});
