import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";
import type { TransactionType } from "@/types/database";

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
  category: z
    .string()
    .trim()
    .min(1, "Please select or enter a category.")
    .max(32, "Category must be 32 characters or fewer."),
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date (YYYY-MM-DD)."),
  counterparty: z
    .string()
    .trim()
    .max(80, "Paid to / Received from must be 80 characters or fewer.")
    .optional()
    .or(z.literal("")),
  note: z
    .string()
    .trim()
    .max(240, "Note must be 240 characters or fewer.")
    .optional()
    .or(z.literal("")),
});

export type TransactionFormInput = z.input<typeof transactionFormSchema>;
export type TransactionFormValues = z.output<typeof transactionFormSchema>;

export const customCategorySchema = z.object({
  type: z.enum(["income", "expense"]),
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(32, "Category name must be 32 characters or fewer."),
});
