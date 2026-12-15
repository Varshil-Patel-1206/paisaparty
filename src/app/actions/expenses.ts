"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";
import {
  computeEqualShares,
  validateFixedShares,
  validateMultiPayers,
  type PayerContribution,
  type ShareAllocation,
} from "@/lib/parties/ledger-math";
import { canPerformPartyAction } from "@/lib/parties/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  partyExpenseFormSchema,
  type PartyExpenseFormInput,
} from "@/lib/validators/expense";
import type { Party, PartyRole } from "@/types/database";

export interface ExpenseActionResult {
  ok: boolean;
  error?: string;
}

const uuidSchema = z.string().uuid("Invalid identifier.");

function resolveValidatedShares(
  totalPaise: number,
  input: z.output<typeof partyExpenseFormSchema>,
): ShareAllocation[] {
  if (input.splitMethod === "equal") {
    return computeEqualShares(totalPaise, input.participantIds);
  }

  const fixedRows = input.participantIds.map((userId) => {
    const raw = input.fixedSharesRupees?.[userId] ?? "0";
    const sharePaise = raw.trim() === "" ? 0 : parseRupeesToPaise(raw);
    return { userId, sharePaise };
  });

  return validateFixedShares(totalPaise, fixedRows);
}

function resolveValidatedPayers(
  totalPaise: number,
  input: z.output<typeof partyExpenseFormSchema>,
): { primaryPayerId: string; payersPayload?: PayerContribution[] } {
  if (input.payerMode === "single") {
    return { primaryPayerId: input.payerId };
  }

  const entries: PayerContribution[] = Object.entries(
    input.multiPayersRupees ?? {},
  ).map(([userId, raw]) => ({
    userId,
    paidPaise: raw.trim() === "" ? 0 : parseRupeesToPaise(raw),
  }));

  const validated = validateMultiPayers(totalPaise, entries);
  return {
    primaryPayerId: validated[0].userId,
    payersPayload: validated,
  };
}

export async function createPartyExpenseAction(
  input: PartyExpenseFormInput,
): Promise<ExpenseActionResult> {
  const parsed = partyExpenseFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to add an expense." };
  }

  const [partyRes, memberRes] = await Promise.all([
    supabase
      .from("parties")
      .select("*")
      .eq("id", parsed.data.partyId)
      .maybeSingle(),
    supabase
      .from("party_members")
      .select("role")
      .eq("party_id", parsed.data.partyId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  const party = partyRes.data as Party | null;
  const role = (memberRes.data?.role as PartyRole | undefined) ?? null;

  if (!party || !role || !canPerformPartyAction(party, role, "add_expense")) {
    return {
      ok: false,
      error: "You do not have permission to add expenses to this Party.",
    };
  }

  let totalPaise: number;
  let allocations: ShareAllocation[];
  let payersResolved: {
    primaryPayerId: string;
    payersPayload?: PayerContribution[];
  };
  try {
    totalPaise = parseRupeesToPaise(parsed.data.amountRupees);
    allocations = resolveValidatedShares(totalPaise, parsed.data);
    payersResolved = resolveValidatedPayers(totalPaise, parsed.data);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid split calculation.",
    };
  }

  const rpcArgs: Record<string, unknown> = {
    p_party_id: parsed.data.partyId,
    p_title: parsed.data.title,
    p_total_paise: totalPaise,
    p_payer_id: payersResolved.primaryPayerId,
    p_occurred_at: parsed.data.occurredAt,
    p_notes: parsed.data.notes?.trim() || null,
    p_shares: allocations,
  };

  if (payersResolved.payersPayload) {
    rpcArgs.p_payers = payersResolved.payersPayload;
  }

  const { error } = await supabase.rpc(
    "create_party_expense_with_shares",
    rpcArgs,
  );

  if (error) {
    if (error.message?.includes("Could not find the function")) {
      return {
        ok: false,
        error:
          "Run supabase/migrations/0006_multi_payer_expenses.sql in Supabase SQL Editor to enable Multiple Payers.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath(`/parties/${parsed.data.partyId}`);
  revalidatePath(`/parties/${parsed.data.partyId}/expenses`);
  revalidatePath(`/parties/${parsed.data.partyId}/balances`);
  return { ok: true };
}

export async function updatePartyExpenseAction(
  expenseId: string,
  input: PartyExpenseFormInput,
): Promise<ExpenseActionResult> {
  if (!uuidSchema.safeParse(expenseId).success) {
    return { ok: false, error: "Invalid expense ID." };
  }

  const parsed = partyExpenseFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to edit expenses." };
  }

  const [partyRes, memberRes, existingRes] = await Promise.all([
    supabase
      .from("parties")
      .select("*")
      .eq("id", parsed.data.partyId)
      .maybeSingle(),
    supabase
      .from("party_members")
      .select("role")
      .eq("party_id", parsed.data.partyId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("party_expenses")
      .select("created_by")
      .eq("id", expenseId)
      .eq("party_id", parsed.data.partyId)
      .maybeSingle(),
  ]);

  const party = partyRes.data as Party | null;
  const role = (memberRes.data?.role as PartyRole | undefined) ?? null;
  const existing = existingRes.data as { created_by: string } | null;

  if (!party || !role || !existing) {
    return { ok: false, error: "Expense not found or access denied." };
  }

  const isOwn = existing.created_by === user.id;
  const allowed = isOwn
    ? canPerformPartyAction(party, role, "edit_own_expense")
    : canPerformPartyAction(party, role, "edit_other_expense");

  if (!allowed) {
    return {
      ok: false,
      error: "You do not have permission to edit this expense.",
    };
  }

  let totalPaise: number;
  let allocations: ShareAllocation[];
  let payersResolved: {
    primaryPayerId: string;
    payersPayload?: PayerContribution[];
  };
  try {
    totalPaise = parseRupeesToPaise(parsed.data.amountRupees);
    allocations = resolveValidatedShares(totalPaise, parsed.data);
    payersResolved = resolveValidatedPayers(totalPaise, parsed.data);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid split calculation.",
    };
  }

  const rpcArgs: Record<string, unknown> = {
    p_expense_id: expenseId,
    p_title: parsed.data.title,
    p_total_paise: totalPaise,
    p_payer_id: payersResolved.primaryPayerId,
    p_occurred_at: parsed.data.occurredAt,
    p_notes: parsed.data.notes?.trim() || null,
    p_shares: allocations,
  };

  if (payersResolved.payersPayload) {
    rpcArgs.p_payers = payersResolved.payersPayload;
  }

  const { error } = await supabase.rpc(
    "update_party_expense_with_shares",
    rpcArgs,
  );

  if (error) {
    if (error.message?.includes("Could not find the function")) {
      return {
        ok: false,
        error:
          "Run supabase/migrations/0006_multi_payer_expenses.sql in Supabase SQL Editor to enable Multiple Payers.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath(`/parties/${parsed.data.partyId}`);
  revalidatePath(`/parties/${parsed.data.partyId}/expenses`);
  revalidatePath(`/parties/${parsed.data.partyId}/balances`);
  return { ok: true };
}

export async function archivePartyExpenseAction(
  partyId: string,
  expenseId: string,
  archive: boolean,
): Promise<ExpenseActionResult> {
  if (
    !uuidSchema.safeParse(partyId).success ||
    !uuidSchema.safeParse(expenseId).success
  ) {
    return { ok: false, error: "Invalid identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to modify expenses." };
  }

  const { error } = await supabase.rpc("archive_party_expense", {
    p_expense_id: expenseId,
    p_archive: archive,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/parties/${partyId}`);
  revalidatePath(`/parties/${partyId}/expenses`);
  revalidatePath(`/parties/${partyId}/balances`);
  return { ok: true };
}
