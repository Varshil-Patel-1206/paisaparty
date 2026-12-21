import {
  computeCrossPartyBalances,
  computeSpendingAnalytics,
  type CrossPartyNetSummary,
  type CrossPartyPartyInput,
  type DashboardScope,
  type PartyUserShareExpense,
  type SpendingAnalyticsResult,
} from "@/lib/analytics/insights";
import type { SummaryPeriod } from "@/lib/personal/summary";
import { createClient } from "@/lib/supabase/server";
import type {
  ExpensePayer,
  ExpenseShare,
  Party,
  PartyExpense,
  PersonalTransaction,
  Profile,
  Settlement,
} from "@/types/database";

export interface UserInsightsBundle {
  crossParty: CrossPartyNetSummary;
  analytics: SpendingAnalyticsResult;
}

export async function getUserCrossPartyBalances(
  userId: string,
): Promise<CrossPartyNetSummary> {
  const bundle = await loadPartyLedgerBundleForUser(userId);
  return computeCrossPartyBalances(userId, bundle.partyInputs);
}

export async function getUserDashboardInsights(
  userId: string,
  period: SummaryPeriod,
  scope: DashboardScope,
): Promise<UserInsightsBundle> {
  const supabase = await createClient();

  const [bundle, personalRes] = await Promise.all([
    loadPartyLedgerBundleForUser(userId),
    supabase
      .from("personal_transactions")
      .select("type, amount_paise, category, occurred_at, archived_at")
      .eq("user_id", userId)
      .is("archived_at", null)
      .eq("type", "expense")
      .returns<
        Pick<
          PersonalTransaction,
          "type" | "amount_paise" | "category" | "occurred_at" | "archived_at"
        >[]
      >(),
  ]);

  const personalTransactions = personalRes.error
    ? []
    : (personalRes.data ?? []);

  const crossParty = computeCrossPartyBalances(userId, bundle.partyInputs);
  const analytics = computeSpendingAnalytics({
    scope,
    period,
    personalTransactions,
    partyShareExpenses: bundle.myPartyShareExpenses,
  });

  return { crossParty, analytics };
}

async function loadPartyLedgerBundleForUser(userId: string): Promise<{
  partyInputs: CrossPartyPartyInput[];
  myPartyShareExpenses: PartyUserShareExpense[];
}> {
  const supabase = await createClient();

  const memRes = await supabase
    .from("party_members")
    .select("party:parties(id, name, status)")
    .eq("user_id", userId)
    .eq("status", "active");

  type MemPartyRow = { party: Pick<Party, "id" | "name" | "status"> | null };
  const parties = ((memRes.data as unknown as MemPartyRow[]) ?? [])
    .map((r) => r.party)
    .filter((p): p is Pick<Party, "id" | "name" | "status"> => Boolean(p));

  if (parties.length === 0) {
    return { partyInputs: [], myPartyShareExpenses: [] };
  }

  const partyIds = parties.map((p) => p.id);
  const partyById = new Map(parties.map((p) => [p.id, p]));

  const [allMembersRes, expensesRes, settlementsRes] = await Promise.all([
    supabase
      .from("party_members")
      .select(
        "party_id, user_id, profile:profiles(id, username, display_name)",
      )
      .in("party_id", partyIds)
      .eq("status", "active"),
    supabase
      .from("party_expenses")
      .select("id, party_id, payer_id, total_paise, occurred_at, archived_at")
      .in("party_id", partyIds)
      .is("archived_at", null)
      .returns<
        Pick<
          PartyExpense,
          | "id"
          | "party_id"
          | "payer_id"
          | "total_paise"
          | "occurred_at"
          | "archived_at"
        >[]
      >(),
    supabase
      .from("settlements")
      .select("party_id, payer_id, receiver_id, amount_paise, status")
      .in("party_id", partyIds)
      .returns<
        Pick<
          Settlement,
          "party_id" | "payer_id" | "receiver_id" | "amount_paise" | "status"
        >[]
      >(),
  ]);

  const expenses = expensesRes.error ? [] : (expensesRes.data ?? []);
  const settlements = settlementsRes.error ? [] : (settlementsRes.data ?? []);
  const expenseIds = expenses.map((e) => e.id);

  let shares: Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[] =
    [];
  let payers: Pick<ExpensePayer, "expense_id" | "user_id" | "paid_paise">[] =
    [];

  if (expenseIds.length > 0) {
    const [sharesRes, payersRes] = await Promise.all([
      supabase
        .from("expense_shares")
        .select("expense_id, user_id, share_paise")
        .in("expense_id", expenseIds)
        .returns<
          Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[]
        >(),
      supabase
        .from("expense_payers")
        .select("expense_id, user_id, paid_paise")
        .in("expense_id", expenseIds)
        .returns<
          Pick<ExpensePayer, "expense_id" | "user_id" | "paid_paise">[]
        >(),
    ]);
    shares = sharesRes.error ? [] : (sharesRes.data ?? []);
    payers = payersRes.error ? [] : (payersRes.data ?? []);
  }

  // Group rows by partyId
  type RosterRow = {
    party_id: string;
    user_id: string;
    profile: Pick<Profile, "id" | "username" | "display_name"> | null;
  };
  const rosterByParty = new Map<string, RosterRow[]>();
  for (const row of (allMembersRes.data as unknown as RosterRow[]) ?? []) {
    const list = rosterByParty.get(row.party_id) ?? [];
    list.push(row);
    rosterByParty.set(row.party_id, list);
  }

  const expensesByParty = new Map<string, typeof expenses>();
  const expenseById = new Map<string, (typeof expenses)[number]>();
  for (const e of expenses) {
    expenseById.set(e.id, e);
    const list = expensesByParty.get(e.party_id) ?? [];
    list.push(e);
    expensesByParty.set(e.party_id, list);
  }

  const sharesByParty = new Map<string, typeof shares>();
  const myPartyShareExpenses: PartyUserShareExpense[] = [];
  for (const s of shares) {
    const exp = expenseById.get(s.expense_id);
    if (!exp) continue;
    const list = sharesByParty.get(exp.party_id) ?? [];
    list.push(s);
    sharesByParty.set(exp.party_id, list);

    if (s.user_id === userId && s.share_paise > 0) {
      myPartyShareExpenses.push({
        partyId: exp.party_id,
        partyName: partyById.get(exp.party_id)?.name ?? "Party",
        occurredAt: exp.occurred_at,
        mySharePaise: s.share_paise,
      });
    }
  }

  const payersByParty = new Map<string, typeof payers>();
  for (const p of payers) {
    const exp = expenseById.get(p.expense_id);
    if (!exp) continue;
    const list = payersByParty.get(exp.party_id) ?? [];
    list.push(p);
    payersByParty.set(exp.party_id, list);
  }

  const settlementsByParty = new Map<string, typeof settlements>();
  for (const st of settlements) {
    const list = settlementsByParty.get(st.party_id) ?? [];
    list.push(st);
    settlementsByParty.set(st.party_id, list);
  }

  const partyInputs: CrossPartyPartyInput[] = parties.map((party) => {
    const roster = rosterByParty.get(party.id) ?? [];
    const profilesById: Record<
      string,
      Pick<Profile, "id" | "username" | "display_name">
    > = {};
    for (const r of roster) {
      if (r.profile) profilesById[r.user_id] = r.profile;
    }

    return {
      party: { id: party.id, name: party.name },
      memberIds: roster.map((r) => r.user_id),
      profilesById,
      expenses: expensesByParty.get(party.id) ?? [],
      shares: sharesByParty.get(party.id) ?? [],
      payers: payersByParty.get(party.id) ?? [],
      settlements: settlementsByParty.get(party.id) ?? [],
    };
  });

  return { partyInputs, myPartyShareExpenses };
}
