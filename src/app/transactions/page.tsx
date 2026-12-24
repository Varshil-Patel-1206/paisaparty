import { Suspense } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { TransactionsSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { SchemaSetupAlert } from "@/components/personal/schema-setup-alert";
import { TransactionFormDialog } from "@/components/personal/transaction-form-dialog";
import { TransactionRowActions } from "@/components/personal/transaction-row-actions";
import { TransactionsFilters } from "@/components/personal/transactions-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getUserDashboardInsights } from "@/lib/analytics/queries";
import { requireOnboardedUser } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money/currency";
import { listPersonalTransactions } from "@/lib/personal/queries";

export const metadata = {
  title: "Personal Transactions",
};

interface SearchParamsShape {
  type?: string;
  category?: string;
  from?: string;
  to?: string;
  q?: string;
  archived?: string;
  page?: string;
  view?: string;
}

function buildPageHref(params: SearchParamsShape, targetPage: number): string {
  const next = new URLSearchParams();
  if (params.type && params.type !== "all") next.set("type", params.type);
  if (params.category && params.category !== "all") {
    next.set("category", params.category);
  }
  if (params.from) next.set("from", params.from);
  if (params.to) next.set("to", params.to);
  if (params.q) next.set("q", params.q);
  if (params.archived === "1") next.set("archived", "1");
  if (targetPage > 1) next.set("page", String(targetPage));
  const qs = next.toString();
  return qs ? `/transactions?${qs}` : "/transactions";
}

async function TransactionsContent({
  searchParams,
}: {
  searchParams: Promise<SearchParamsShape>;
}) {
  const { user, profile } = await requireOnboardedUser();
  const params = await searchParams;

  const parsedType =
    params.type === "income" || params.type === "expense" ? params.type : "all";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const includeArchived = params.archived === "1";
  const showAllInclParties = params.view !== "personal";

  const [result, partyInsights] = await Promise.all([
    listPersonalTransactions(user.id, {
      type: parsedType,
      category: params.category ?? "all",
      from: params.from,
      to: params.to,
      q: params.q,
      includeArchived,
      page,
    }),
    getUserDashboardInsights(user.id, "all_time", "parties"),
  ]);

  const myPartyShares = showAllInclParties
    ? partyInsights.analytics.topCategories
    : [];
  const partyTotalSpentPaise = showAllInclParties
    ? partyInsights.analytics.partySpentPaise
    : 0;

  const {
    transactions,
    totalCount,
    totalPages,
    customCategories,
    filteredSummary,
  } = result;

  const hasFilters =
    parsedType !== "all" ||
    Boolean(params.category && params.category !== "all") ||
    Boolean(params.from) ||
    Boolean(params.to) ||
    Boolean(params.q) ||
    includeArchived;

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#1C281C] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
              <Lock className="size-3" aria-hidden="true" />
              Only visible to @{profile.username} · Archive instead of deleting
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F3F5F0] sm:text-4xl">
              Personal Transactions
            </h1>
          </div>
          <TransactionFormDialog
            mode="create"
            customCategories={customCategories}
            triggerLabel="Add transaction"
          />
        </div>

        {!result.schemaReady && (
          <SchemaSetupAlert message={result.schemaError} />
        )}

        {/* Filtered Totals Strip */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                Income
              </span>
              <MoneyAmount
                paise={filteredSummary.incomePaise}
                tone="income"
                className="text-lg"
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                Expense
              </span>
              <MoneyAmount
                paise={filteredSummary.expensePaise}
                tone="expense"
                className="text-lg"
              />
            </CardContent>
          </Card>
          <Card className="border-[#357D39]/40">
            <CardContent className="flex items-center justify-between p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                Net Cash Flow ({filteredSummary.transactionCount})
              </span>
              <MoneyAmount
                paise={filteredSummary.netCashFlowPaise}
                tone={
                  filteredSummary.netCashFlowPaise > 0
                    ? "income"
                    : filteredSummary.netCashFlowPaise < 0
                      ? "expense"
                      : "settled"
                }
                showSign
                className="text-lg"
              />
            </CardContent>
          </Card>
        </div>

        {/* View Switcher: Personal Only vs All (incl. Party Shares) */}
        <div className="inline-flex w-fit items-center gap-1 rounded-full border border-[#243624] bg-[#0D150D] p-1">
          <Link
            href="/transactions"
            className={
              showAllInclParties
                ? "rounded-full bg-[#EEF2E6] px-4 py-1.5 text-xs font-semibold text-[#111B11]"
                : "rounded-full px-4 py-1.5 text-xs font-medium text-[#93A190] hover:text-[#F3F5F0]"
            }
          >
            All (incl. My Party Shares)
          </Link>
          <Link
            href="/transactions?view=personal"
            className={
              !showAllInclParties
                ? "rounded-full bg-[#EEF2E6] px-4 py-1.5 text-xs font-semibold text-[#111B11]"
                : "rounded-full px-4 py-1.5 text-xs font-medium text-[#93A190] hover:text-[#F3F5F0]"
            }
          >
            Personal Only
          </Link>
        </div>

        {/* My Shared Party Expenses (Combined View) */}
        {showAllInclParties && myPartyShares.length > 0 && (
          <Card className="border-[#357D39]/35 bg-[#0F170F]">
            <CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#F3F5F0]">
                    My Shared Party Expenses
                  </p>
                  <p className="text-xs text-[#93A190]">
                    Your exact share across active Parties (click any group to open).
                  </p>
                </div>
                <Badge variant="settled">
                  Total {formatPaise(partyTotalSpentPaise)}
                </Badge>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {myPartyShares.map((item) => {
                  const partyId = item.key.replace(/^party:/, "");
                  return (
                    <Link
                      key={item.key}
                      href={`/parties/${partyId}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#243424] bg-[#0B120B] px-3.5 py-2.5 transition-colors hover:border-[#456245]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F3F5F0]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[#93A190]">
                          My share ({item.percentOfTotal}%)
                        </p>
                      </div>
                      <MoneyAmount
                        paise={item.totalPaise}
                        tone="expense"
                        className="shrink-0 text-sm font-bold"
                      />
                    </Link>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <TransactionsFilters
          current={{
            type: parsedType,
            category: params.category ?? "all",
            from: params.from ?? "",
            to: params.to ?? "",
            q: params.q ?? "",
            archived: includeArchived,
          }}
          customCategories={customCategories}
        />

        {/* Ledger List */}
        {transactions.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="font-display text-lg font-semibold text-[#F3F5F0]">
                {hasFilters
                  ? "No transactions match these filters."
                  : "Nothing here yet—suspiciously disciplined spending!"}
              </p>
              <p className="mt-1.5 max-w-md text-sm text-[#93A190]">
                {hasFilters
                  ? "Try clearing your date range, category, or search term."
                  : "Record your first personal income or expense entry to see it here."}
              </p>
              <div className="mt-6 flex gap-2.5">
                {hasFilters ? (
                  <Button variant="cream" asChild>
                    <Link href="/transactions">Clear filters</Link>
                  </Button>
                ) : (
                  <TransactionFormDialog
                    mode="create"
                    customCategories={customCategories}
                    triggerLabel="Add first transaction"
                  />
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1C281C] bg-[#0E150E] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Description</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Type</th>
                    <th className="px-5 py-3.5 text-right">Amount</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C281C]">
                  {transactions.map((tx) => {
                    const isIncome = tx.type === "income";
                    const isArchived = Boolean(tx.archived_at);
                    return (
                      <tr
                        key={tx.id}
                        className={
                          isArchived
                            ? "bg-[#0E150E]/80 opacity-60"
                            : "transition-colors hover:bg-[#182518]"
                        }
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-[#93A190]">
                          {format(parseISO(tx.occurred_at), "dd MMM yyyy")}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-semibold text-[#F3F5F0]">
                            {tx.counterparty || tx.note || "—"}
                          </div>
                          {tx.counterparty && tx.note && (
                            <p className="mt-0.5 text-xs text-[#93A190]">
                              {tx.note}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-[#C6D0C0]">
                          {tx.category}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={isIncome ? "income" : "expense"}>
                              {isIncome ? "Income" : "Expense"}
                            </Badge>
                            {isArchived && (
                              <Badge variant="secondary">Archived</Badge>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <MoneyAmount
                            paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                            tone={isIncome ? "income" : "expense"}
                            showSign
                          />
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <TransactionRowActions
                            transaction={tx}
                            customCategories={customCategories}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <ul className="divide-y divide-[#1C281C] md:hidden">
              {transactions.map((tx) => {
                const isIncome = tx.type === "income";
                const isArchived = Boolean(tx.archived_at);
                return (
                  <li
                    key={tx.id}
                    className={`p-4 ${isArchived ? "bg-[#0E150E]/80 opacity-65" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={isIncome ? "income" : "expense"}>
                            {isIncome ? "Income" : "Expense"}
                          </Badge>
                          <span className="text-xs font-medium text-[#93A190]">
                            {tx.category}
                          </span>
                          {isArchived && (
                            <Badge variant="secondary">Archived</Badge>
                          )}
                        </div>
                        <p className="truncate text-sm font-semibold text-[#F3F5F0]">
                          {tx.counterparty || tx.note || tx.category}
                        </p>
                        <p className="text-xs text-[#93A190]">
                          {format(parseISO(tx.occurred_at), "dd MMM yyyy")}
                          {tx.counterparty && tx.note ? ` · ${tx.note}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <MoneyAmount
                          paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                          tone={isIncome ? "income" : "expense"}
                          showSign
                          className="text-sm"
                        />
                        <TransactionRowActions
                          transaction={tx}
                          customCategories={customCategories}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1C281C] bg-[#0E150E] px-4 py-3.5 text-xs text-[#93A190] sm:px-5">
              <span>
                Page {page} of {totalPages} ({totalCount} total)
              </span>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={buildPageHref(params, page - 1)}>
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      Prev
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Prev
                  </Button>
                )}

                {page < totalPages ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={buildPageHref(params, page + 1)}>
                      Next
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    Next
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

export default function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsShape>;
}) {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <TransactionsContent searchParams={searchParams} />
    </Suspense>
  );
}
