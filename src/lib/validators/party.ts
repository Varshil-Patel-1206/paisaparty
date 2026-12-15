import { z } from "zod";
import { usernameSchema } from "@/lib/validators/profile";

export const createPartySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Party name is required.")
    .max(80, "Party name must be 80 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(240, "Description must be 240 characters or fewer.")
    .optional()
    .or(z.literal("")),
});

export const inviteByUsernameSchema = z.object({
  partyId: z.string().uuid("Invalid Party ID."),
  username: usernameSchema,
  role: z.enum(["admin", "member", "viewer"]).default("member"),
});

export const updateMemberRoleSchema = z.object({
  partyId: z.string().uuid("Invalid Party ID."),
  targetUserId: z.string().uuid("Invalid member ID."),
  role: z.enum(["admin", "member", "viewer"]),
});

export const partySettingsSchema = z.object({
  partyId: z.string().uuid("Invalid Party ID."),
  adminCanInvite: z.boolean(),
  adminCanManageMembers: z.boolean(),
  adminCanEditAnyExpense: z.boolean(),
  membersCanAddExpenses: z.boolean(),
});

export type CreatePartyInput = z.input<typeof createPartySchema>;
export type CreatePartyValues = z.output<typeof createPartySchema>;
