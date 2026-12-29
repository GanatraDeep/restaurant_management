import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  // Authenticator code or recovery code, once two-factor auth is on.
  totp: z.string().trim().min(6).max(20).optional(),
  // Stay signed in on this device for 30 days instead of 12 hours.
  rememberMe: z.boolean().optional(),
});
export type LoginDto = z.infer<typeof loginSchema>;

// Indian mobile, as typed: spaces, +91 or a leading 0 are fine.
const ownerPhoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit WhatsApp number");

export const registerSchema = z.object({
  restaurantName: z.string().min(1),
  branchName: z.string().min(1).default("Main Branch"),
  ownerName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  // The owner's WhatsApp number, verified with a one-time code
  // (POST /auth/register/otp) when WhatsApp is set up on the server.
  phone: ownerPhoneSchema,
  otpCode: z.string().regex(/^\d{6}$/, "Enter the 6-digit code").optional(),
});

export const registerOtpSchema = z.object({
  phone: ownerPhoneSchema,
  ownerName: z.string().trim().max(60).optional(),
});
export type RegisterOtpDto = z.infer<typeof registerOtpSchema>;
export type RegisterDto = z.infer<typeof registerSchema>;

export const pinLoginSchema = z.object({
  userId: z.string(),
  pin: z.string().min(4).max(8),
});
export type PinLoginDto = z.infer<typeof pinLoginSchema>;

export const sessionUserSchema = z.object({
  id: z.string(),
  restaurantId: z.string(),
  name: z.string(),
  roleId: z.string(),
  roleName: z.string(),
  permissions: z.array(z.string()),
  // Platform operator (Rasoi OS super admin) — see /admin.
  isSuperAdmin: z.boolean().optional(),
  // A super admin from the server's SUPER_ADMIN_EMAILS: can add / remove admins.
  isRootAdmin: z.boolean().optional(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const twoFactorCodeSchema = z.object({ code: z.string().trim().min(6).max(20) });
export const twoFactorDisableSchema = z.object({
  password: z.string().min(1),
  code: z.string().trim().min(6).max(20),
});

// WhatsApp OTP sign-in.
export const loginOtpRequestSchema = z.object({
  phone: z.string().trim().min(10, "Enter your mobile number").max(20),
});
export const loginOtpVerifySchema = loginOtpRequestSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  totp: z.string().trim().max(20).optional(),
  rememberMe: z.boolean().optional(),
});
export type LoginOtpVerifyDto = z.infer<typeof loginOtpVerifySchema>;

// Forgot password: a 6-digit code to the account's WhatsApp (or email).
export const forgotPasswordSchema = z.object({
  login: z.string().trim().min(3, "Enter your email or mobile number").max(200),
});
export const resetPasswordSchema = forgotPasswordSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  password: z.string().min(8, "Use at least 8 characters").max(200),
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

// A signed-in user changes their own password.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: z.string().min(8, "Use at least 8 characters").max(200),
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    path: ["newPassword"],
    message: "The new password must be different from the current one",
  });
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
