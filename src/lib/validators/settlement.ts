import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";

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
    settledAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
    note: z
      .string()
      .trim()
      .max(240, "Note must be 240 characters or fewer.")
      .optional()
      .or(z.literal("")),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Missing submission key.")
      .max(100),
  })
  .refine((data) => data.payerId !== data.receiverId, {
    message: "Payer and receiver must be different members.",
    path: ["receiverId"],
  });

export type SettlementFormInput = z.input<typeof settlementFormSchema>;
export type SettlementFormValues = z.output<typeof settlementFormSchema>;
