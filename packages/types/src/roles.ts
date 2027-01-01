import { z } from "zod";

export const createRoleSchema = z.object({
  name: z.string().min(1),
  label: z.string().min(1),
  permissionKeys: z.array(z.string().min(1)).default([]),
  /** Kitchen access grid (kitchen.<section>.<action>); omit to derive from sop.view / sop.manage. */
  kitchenAccess: z.array(z.string().min(1).max(120)).max(400).nullable().optional(),
});
export type CreateRoleDto = z.infer<typeof createRoleSchema>;

// `name` is deliberately absent — a role's name is immutable once created
// (system or custom); only its display label and permission grants can
// change via PATCH.
export const updateRoleSchema = z.object({
  label: z.string().min(1).optional(),
  permissionKeys: z.array(z.string().min(1)).optional(),
  /** Kitchen access grid; null = back to "derive from sop.view / sop.manage". */
  kitchenAccess: z.array(z.string().min(1).max(120)).max(400).nullable().optional(),
});
export type UpdateRoleDto = z.infer<typeof updateRoleSchema>;
