import { createClient } from "@/lib/supabase/server";
import {
  computePersonalSummary,
  getPeriodDateRange,
  type PersonalCashFlowSummary,
  type SummaryPeriod,
} from "@/lib/personal/summary";
import type {
  PersonalCategory,
  PersonalTransaction,
  TransactionType,
} from "@/types/database";

export const TRANSACTIONS_PAGE_SIZE = 20;

export interface TransactionFilterParams {
  type?: "all" | TransactionType;
  category?: string;
  from?: string;
  to?: string;
  q?: string;
  includeArchived?: boolean;
  page?: number;
}

export interface DashboardPersonalData {
  schemaReady: boolean;
  schemaError?: string;
  period: SummaryPeriod;
  periodLabel: string;
  summary: PersonalCashFlowSummary;
  recentTransactions: PersonalTransaction[];
  customCategories: PersonalCategory[];
}

export interface PaginatedTransactionsResult {
  schemaReady: boolean;
  schemaError?: string;
  transactions: PersonalTransaction[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  customCategories: PersonalCategory[];
  filteredSummary: PersonalCashFlowSummary;
}

function isSchemaIssue(code?: string | null): boolean {
  return code === "42P01" || code === "PGRST205" || code === "42501";
}

export async function getCustomCategories(
  userId: string,
): Promise<{ categories: PersonalCategory[]; errorCode?: string; errorMessage?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_categories")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (error) {
    return {
      categories: [],
      errorCode: error.code,
      errorMessage: error.message,
    };
  }

  return { categories: (data as PersonalCategory[]) ?? [] };
}

export async function getDashboardPersonalData(
  userId: string,
  period: SummaryPeriod = "this_month",
): Promise<DashboardPersonalData> {
  const supabase = await createClient();
  const { from, to, label } = getPeriodDateRange(period);

  let periodQuery = supabase
    .from("personal_transactions")
    .select("type, amount_paise, category, archived_at")
    .eq("user_id", userId)
    .is("archived_at", null);

  if (from) periodQuery = periodQuery.gte("occurred_at", from);
  if (to) periodQuery = periodQuery.lte("occurred_at", to);

  const [periodRes, recentRes, categoriesRes] = await Promise.all([
    periodQuery,
    supabase
      .from("personal_transactions")
      .select("*")
      .eq("user_id", userId)
      .is("archived_at", null)
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6),
    getCustomCategories(userId),
  ]);

  const firstError = periodRes.error ?? recentRes.error;
  if (firstError) {
    return {
      schemaReady: !isSchemaIssue(firstError.code),
      schemaError: firstError.message,
      period,
      periodLabel: label,
      summary: computePersonalSummary([]),
      recentTransactions: [],
      customCategories: [],
    };
  }

  const periodRows =
    (periodRes.data as Pick<
      PersonalTransaction,
      "type" | "amount_paise" | "category" | "archived_at"
    >[]) ?? [];

  return {
    schemaReady: true,
    period,
    periodLabel: label,
    summary: computePersonalSummary(periodRows),
    recentTransactions: (recentRes.data as PersonalTransaction[]) ?? [],
    customCategories: categoriesRes.categories,
  };
}

function buildTransactionQuery(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  filters: TransactionFilterParams,
  columns: string,
  withCount = false,
) {
  let q = supabase
    .from("personal_transactions")
    .select(columns, withCount ? { count: "exact" } : undefined)
    .eq("user_id", userId);

  if (!filters.includeArchived) {
    q = q.is("archived_at", null);
  }
  if (filters.type && filters.type !== "all") {
    q = q.eq("type", filters.type);
  }
  if (filters.category && filters.category !== "all") {
    q = q.eq("category", filters.category);
  }
  if (filters.from) {
    q = q.gte("occurred_at", filters.from);
  }
  if (filters.to) {
    q = q.lte("occurred_at", filters.to);
  }
  if (filters.q && filters.q.trim()) {
    const sanitized = filters.q.trim().replace(/[,%()]/g, " ");
    q = q.or(
      `category.ilike.%${sanitized}%,counterparty.ilike.%${sanitized}%,note.ilike.%${sanitized}%`,
    );
  }
  return q;
}

export async function listPersonalTransactions(
  userId: string,
  filters: TransactionFilterParams,
): Promise<PaginatedTransactionsResult> {
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const offset = (page - 1) * TRANSACTIONS_PAGE_SIZE;

  const listQuery = buildTransactionQuery(supabase, userId, filters, "*", true)
    .order("occurred_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + TRANSACTIONS_PAGE_SIZE - 1)
    .returns<PersonalTransaction[]>();

  const summaryQuery = buildTransactionQuery(
    supabase,
    userId,
    filters,
    "type, amount_paise, category, archived_at",
  ).returns<
    Pick<
      PersonalTransaction,
      "type" | "amount_paise" | "category" | "archived_at"
    >[]
  >();

  const [listRes, summaryRes, categoriesRes] = await Promise.all([
    listQuery,
    summaryQuery,
    getCustomCategories(userId),
  ]);

  const firstError = listRes.error ?? summaryRes.error;
  if (firstError) {
    return {
      schemaReady: !isSchemaIssue(firstError.code),
      schemaError: firstError.message,
      transactions: [],
      totalCount: 0,
      page,
      pageSize: TRANSACTIONS_PAGE_SIZE,
      totalPages: 1,
      customCategories: [],
      filteredSummary: computePersonalSummary([]),
    };
  }

  const totalCount = listRes.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / TRANSACTIONS_PAGE_SIZE));

  return {
    schemaReady: true,
    transactions: listRes.data ?? [],
    totalCount,
    page,
    pageSize: TRANSACTIONS_PAGE_SIZE,
    totalPages,
    customCategories: categoriesRes.categories,
    filteredSummary: computePersonalSummary(summaryRes.data ?? []),
  };
}
