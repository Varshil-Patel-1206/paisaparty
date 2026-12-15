import { z } from "zod";

export const personalAiParsedSchema = z.object({
  type: z.enum(["income", "expense"]),
  amountRupees: z.string().regex(/^\d+(\.\d{1,2})?$/),
  category: z.string().trim().min(1).max(32),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  counterparty: z.string().trim().max(80).default(""),
  note: z.string().trim().max(240).default(""),
});

export type PersonalAiParsed = z.infer<typeof personalAiParsedSchema>;

export const partyExpenseAiParsedSchema = z.object({
  title: z.string().trim().min(1).max(100),
  amountRupees: z.string().regex(/^\d+(\.\d{1,2})?$/),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payerMode: z.enum(["single", "multiple"]),
  payerId: z.string().uuid(),
  multiPayersRupees: z.record(z.string(), z.string()).default({}),
  splitMethod: z.enum(["equal", "fixed"]),
  participantIds: z.array(z.string().uuid()).min(1),
  fixedSharesRupees: z.record(z.string(), z.string()).default({}),
  notes: z.string().trim().max(240).default(""),
});

export type PartyExpenseAiParsed = z.infer<typeof partyExpenseAiParsedSchema>;
