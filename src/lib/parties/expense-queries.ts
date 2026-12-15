import { createClient } from "@/lib/supabase/server";
import type { ExpensePayer, ExpenseShare, PartyExpense } from "@/types/database";

export const PARTY_EXPENSES_PAGE_SIZE = 20;

export interface PartyExpenseWithShares {
  expense: PartyExpense;
  shares: ExpenseShare[];
  payers: ExpensePayer[];
}

export interface PartyExpensesQueryResult {
  schemaReady: boolean;
  schemaError?: string;
  expenses: PartyExpenseWithShares[];
  totalCount: number;
  page: number;
  totalPages: number;
  activeTotalPaise: number;
}

function isSchemaIssue(code?: string | null): boolean {
  return code === "42P01" || code === "PGRST205" || code === "42501";
}

export async function listPartyExpenses(
  partyId: string,
  options: {
    q?: string;
    payerId?: string;
    includeArchived?: boolean;
    page?: number;
  } = {},
): Promise<PartyExpensesQueryResult> {
  const supabase = await createClient();
  const page = Math.max(1, options.page ?? 1);
  const offset = (page - 1) * PARTY_EXPENSES_PAGE_SIZE;

  let query = supabase
    .from("party_expenses")
    .select("*", { count: "exact" })
    .eq("party_id", partyId);

  if (!options.includeArchived) {
    query = query.is("archived_at", null);
  }
  if (options.payerId && options.payerId !== "all") {
    query = query.eq("payer_id", options.payerId);
  }
  if (options.q && options.q.trim()) {
    const sanitized = options.q.trim().replace(/[,%()]/g, " ");
    query = query.or(`title.ilike.%${sanitized}%,notes.ilike.%${sanitized}%`);
  }

  const [listRes, activeTotalsRes] = await Promise.all([
    query
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + PARTY_EXPENSES_PAGE_SIZE - 1)
      .returns<PartyExpense[]>(),
    supabase
      .from("party_expenses")
      .select("total_paise")
      .eq("party_id", partyId)
      .is("archived_at", null)
      .returns<Pick<PartyExpense, "total_paise">[]>(),
  ]);

  const err = listRes.error ?? activeTotalsRes.error;
  if (err) {
    return {
      schemaReady: !isSchemaIssue(err.code),
      schemaError: err.message,
      expenses: [],
      totalCount: 0,
      page,
      totalPages: 1,
      activeTotalPaise: 0,
    };
  }

  const rows = listRes.data ?? [];
  const expenseIds = rows.map((r) => r.id);

  const sharesByExpense = new Map<string, ExpenseShare[]>();
  const payersByExpense = new Map<string, ExpensePayer[]>();

  if (expenseIds.length > 0) {
    const [shareRes, payerRes] = await Promise.all([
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

    for (const share of shareRes.data ?? []) {
      const list = sharesByExpense.get(share.expense_id) ?? [];
      list.push(share);
      sharesByExpense.set(share.expense_id, list);
    }

    if (!payerRes.error && payerRes.data) {
      for (const payer of payerRes.data) {
        const list = payersByExpense.get(payer.expense_id) ?? [];
        list.push(payer);
        payersByExpense.set(payer.expense_id, list);
      }
    }
  }

  const activeTotalPaise = (activeTotalsRes.data ?? []).reduce(
    (sum, item) => sum + item.total_paise,
    0,
  );
  const totalCount = listRes.count ?? 0;
  const totalPages = Math.max(
    1,
    Math.ceil(totalCount / PARTY_EXPENSES_PAGE_SIZE),
  );

  return {
    schemaReady: true,
    expenses: rows.map((expense) => {
      const multiPayers = payersByExpense.get(expense.id);
      const fallbackPayer: ExpensePayer[] = [
        {
          id: `fallback-${expense.id}`,
          expense_id: expense.id,
          user_id: expense.payer_id,
          paid_paise: expense.total_paise,
        },
      ];
      return {
        expense,
        shares: sharesByExpense.get(expense.id) ?? [],
        payers:
          multiPayers && multiPayers.length > 0 ? multiPayers : fallbackPayer,
      };
    }),
    totalCount,
    page,
    totalPages,
    activeTotalPaise,
  };
}
