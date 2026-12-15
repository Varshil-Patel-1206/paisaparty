import {
  buildMemberBalanceExplanation,
  computePartyBalances,
  type MemberBalanceExplanation,
  type PartyBalanceComputation,
} from "@/lib/parties/ledger-math";
import { createClient } from "@/lib/supabase/server";
import type {
  ExpensePayer,
  ExpenseShare,
  PartyExpense,
  Settlement,
} from "@/types/database";

export interface PartyLedgerSummaryResult {
  expensesSchemaReady: boolean;
  settlementsSchemaReady: boolean;
  schemaError?: string;
  computation: PartyBalanceComputation;
  explanationsByUser: Record<string, MemberBalanceExplanation>;
  settlements: Settlement[];
}

function isSchemaIssue(code?: string | null): boolean {
  return code === "42P01" || code === "PGRST205" || code === "42501";
}

/**
 * Loads all active expenses, shares, multi-payers, and settlements for a Party
 * and computes authoritative balances + per-member line-by-line explanations.
 */
export async function getPartyLedgerSummary(
  partyId: string,
  memberIds: string[],
): Promise<PartyLedgerSummaryResult> {
  const supabase = await createClient();

  const [expensesRes, settlementsRes] = await Promise.all([
    supabase
      .from("party_expenses")
      .select("*")
      .eq("party_id", partyId)
      .is("archived_at", null)
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<PartyExpense[]>(),
    supabase
      .from("settlements")
      .select("*")
      .eq("party_id", partyId)
      .order("settled_at", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<Settlement[]>(),
  ]);

  const expensesSchemaReady = !(
    expensesRes.error && isSchemaIssue(expensesRes.error.code)
  );
  const settlementsSchemaReady = !(
    settlementsRes.error && isSchemaIssue(settlementsRes.error.code)
  );

  const expenses = expensesRes.error ? [] : (expensesRes.data ?? []);
  const settlements = settlementsRes.error ? [] : (settlementsRes.data ?? []);
  const expenseIds = expenses.map((e) => e.id);

  let shares: ExpenseShare[] = [];
  let payers: ExpensePayer[] = [];

  if (expenseIds.length > 0) {
    const [sharesRes, payersRes] = await Promise.all([
      supabase
        .from("expense_shares")
        .select("*")
        .in("expense_id", expenseIds)
        .returns<ExpenseShare[]>(),
      supabase
        .from("expense_payers")
        .select("*")
        .in("expense_id", expenseIds)
        .returns<ExpensePayer[]>(),
    ]);

    shares = sharesRes.data ?? [];
    if (!payersRes.error && payersRes.data) {
      payers = payersRes.data;
    }
  }

  const computation = computePartyBalances(
    memberIds,
    expenses,
    shares,
    settlements,
    payers,
  );

  const explanationsByUser: Record<string, MemberBalanceExplanation> = {};
  for (const uid of new Set([
    ...memberIds,
    ...computation.memberBalances.map((m) => m.userId),
  ])) {
    explanationsByUser[uid] = buildMemberBalanceExplanation(
      uid,
      expenses,
      shares,
      payers,
      settlements,
    );
  }

  return {
    expensesSchemaReady,
    settlementsSchemaReady,
    schemaError: expensesRes.error?.message ?? settlementsRes.error?.message,
    computation,
    explanationsByUser,
    settlements,
  };
}
