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
  SettlementApproval,
} from "@/types/database";

export interface PartyLedgerSummaryResult {
  expensesSchemaReady: boolean;
  settlementsSchemaReady: boolean;
  approvalsSchemaReady: boolean;
  schemaError?: string;
  computation: PartyBalanceComputation;
  explanationsByUser: Record<string, MemberBalanceExplanation>;
  expenses: PartyExpense[];
  shares: ExpenseShare[];
  payers: ExpensePayer[];
  settlements: Settlement[];
  approvalsBySettlement: Record<string, SettlementApproval[]>;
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

  const settlementIds = settlements.map((s) => s.id);
  let approvalsSchemaReady = true;
  const approvalsBySettlement: Record<string, SettlementApproval[]> = {};

  if (settlementIds.length > 0) {
    const approvalsRes = await supabase
      .from("settlement_approvals")
      .select("*")
      .in("settlement_id", settlementIds)
      .returns<SettlementApproval[]>();

    if (approvalsRes.error && isSchemaIssue(approvalsRes.error.code)) {
      approvalsSchemaReady = false;
    } else if (approvalsRes.data) {
      for (const ap of approvalsRes.data) {
        const list = approvalsBySettlement[ap.settlement_id] ?? [];
        list.push(ap);
        approvalsBySettlement[ap.settlement_id] = list;
      }
    }
  }

  return {
    expensesSchemaReady,
    settlementsSchemaReady,
    approvalsSchemaReady,
    schemaError: expensesRes.error?.message ?? settlementsRes.error?.message,
    computation,
    explanationsByUser,
    expenses,
    shares,
    payers,
    settlements,
    approvalsBySettlement,
  };
}
