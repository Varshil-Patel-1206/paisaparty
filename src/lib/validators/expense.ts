import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";

export const partyExpenseFormSchema = z.object({
  partyId: z.string().uuid("Invalid Party ID."),
  title: z
    .string()
    .trim()
    .min(1, "Expense title is required.")
    .max(100, "Title must be 100 characters or fewer."),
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
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  notes: z
    .string()
    .trim()
    .max(240, "Notes must be 240 characters or fewer.")
    .optional()
    .or(z.literal("")),
  splitMethod: z.enum(["equal", "fixed"]),
  participantIds: z
    .array(z.string().uuid())
    .min(1, "Select at least one participant."),
  fixedSharesRupees: z.record(z.string(), z.string()).optional(),
});

export type PartyExpenseFormInput = z.input<typeof partyExpenseFormSchema>;
export type PartyExpenseFormValues = z.output<typeof partyExpenseFormSchema>;
