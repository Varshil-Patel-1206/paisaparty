import { z } from "zod";
import { parseRupeesToPaise } from "./currency";
import type { TransactionType } from "../types/database";

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "all",
  "api",
  "auth",
  "coordinator",
  "dashboard",
  "help",
  "login",
  "me",
  "null",
  "onboarding",
  "owner",
  "paisaparty",
  "parties",
  "party",
  "root",
  "settings",
  "support",
  "system",
  "transactions",
  "undefined",
]);

export const SUPPORTED_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
] as const;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(
    z
      .string()
      .min(3, "Username must be at least 3 characters.")
      .max(24, "Username must be 24 characters or fewer.")
      .regex(
        /^[a-z0-9_]+$/,
        "Use only lowercase letters, numbers, and underscores.",
      )
      .refine(
        (val) => !RESERVED_USERNAMES.has(val),
        "That username is reserved. Please pick another.",
      ),
  );

export const profileFormSchema = z.object({
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required.")
    .max(60, "Display name must be 60 characters or fewer."),
  defaultCurrency: z.literal("INR"),
  timezone: z.string().trim().min(1, "Timezone is required.").max(64),
});

export const SYSTEM_CATEGORIES: Record<TransactionType, readonly string[]> = {
  income: [
    "Salary",
    "Freelance",
    "Business",
    "Investment",
    "Refund",
    "Gift",
    "Other Income",
  ],
  expense: [
    "Food & Dining",
    "Groceries",
    "Rent & Bills",
    "Transport",
    "Shopping",
    "Health",
    "Entertainment",
    "Travel",
    "Subscriptions",
    "Other Expense",
  ],
};

export const transactionFormSchema = z.object({
  type: z.enum(["income", "expense"]),
  amountRupees: z
    .string()
    .trim()
    .min(1, "Amount is required.")
    .refine((val) => {
      try {
        return parseRupeesToPaise(val) > 0;
      } catch {
        return false;
      }
    }, "Enter a positive INR amount (e.g. 450 or 1250.50)."),
  category: z.string().trim().min(1, "Category is required.").max(32),
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date (YYYY-MM-DD)."),
  counterparty: z.string().trim().max(80).optional().or(z.literal("")),
  note: z.string().trim().max(240).optional().or(z.literal("")),
});

export const createPartySchema = z.object({
  name: z.string().trim().min(1, "Party name is required.").max(80),
  description: z.string().trim().max(240).optional().or(z.literal("")),
});

export const partyExpenseFormSchema = z.object({
  partyId: z.string().uuid("Invalid Party ID."),
  title: z.string().trim().min(1, "Expense title is required.").max(100),
  amountRupees: z
    .string()
    .trim()
    .min(1, "Amount is required.")
    .refine((val) => {
      try {
        return parseRupeesToPaise(val) > 0;
      } catch {
        return false;
      }
    }, "Enter a positive INR amount."),
  payerMode: z.enum(["single", "multiple"]).default("single"),
  payerId: z.string().uuid("Select who paid."),
  multiPayersRupees: z.record(z.string(), z.string()).optional(),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  notes: z.string().trim().max(240).optional().or(z.literal("")),
  splitMethod: z.enum(["equal", "fixed"]),
  participantIds: z.array(z.string().uuid()).min(1, "Select at least one participant."),
  fixedSharesRupees: z.record(z.string(), z.string()).optional(),
});

export const settlementFormSchema = z
  .object({
    partyId: z.string().uuid("Invalid Party ID."),
    payerId: z.string().uuid("Select who paid."),
    receiverId: z.string().uuid("Select who received the payment."),
    amountRupees: z
      .string()
      .trim()
      .min(1, "Amount is required.")
      .refine((val) => {
        try {
          return parseRupeesToPaise(val) > 0;
        } catch {
          return false;
        }
      }, "Enter a positive INR amount."),
    settledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
    note: z.string().trim().max(240).optional().or(z.literal("")),
    idempotencyKey: z.string().trim().min(8).max(100),
  })
  .refine((data) => data.payerId !== data.receiverId, {
    message: "Payer and receiver must be different members.",
    path: ["receiverId"],
  });
