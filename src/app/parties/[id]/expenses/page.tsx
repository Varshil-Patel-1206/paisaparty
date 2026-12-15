import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ReceiptIndianRupee,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { ExpenseFormDialog } from "@/components/parties/expense-form-dialog";
import { ExpenseRowActions } from "@/components/parties/expense-row-actions";
import { ExpensesFilters } from "@/components/parties/expenses-filters";
import { PartySubnav } from "@/components/parties/party-subnav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money/currency";
import { listPartyExpenses } from "@/lib/parties/expense-queries";
import { canPerformPartyAction } from "@/lib/parties/permissions";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Expenses",
};

interface SearchParamsShape {
  q?: string;
  payer?: string;
  archived?: string;
  page?: string;
}

function pageHref(
  partyId: string,
  params: SearchParamsShape,
  targetPage: number,
): string {
  const next = new URLSearchParams();
  if (params.q) next.set("q", params.q);
  if (params.payer && params.payer !== "all") next.set("payer", params.payer);
  if (params.archived === "1") next.set("archived", "1");
  if (targetPage > 1) next.set("page", String(targetPage));
  const qs = next.toString();
  return qs
    ? `/parties/${partyId}/expenses?${qs}`
    : `/parties/${partyId}/expenses`;
}

async function PartyExpensesContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParamsShape>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { user, profile } = await requireOnboardedUser();
  const workspace = await getPartyWorkspace(id, user.id);

  if (!workspace) {
    notFound();
  }

  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const includeArchived = sp.archived === "1";

  const expensesRes = await listPartyExpenses(workspace.party.id, {
    q: sp.q,
    payerId: sp.payer,
    includeArchived,
    page,
  });

  const memberById = new Map(
    workspace.members.map((m) => [m.profile.id, m.profile]),
  );
  const canAdd = canPerformPartyAction(
    workspace.party,
    workspace.myRole,
    "add_expense",
  );

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={workspace.party}
          myRole={workspace.myRole}
          activeTab="expenses"
          memberCount={workspace.members.length}
        />

        {!expensesRes.schemaReady && (
          <Card className="border-[#357D39]/40 bg-[#121D12]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5 text-[#85BB65]">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Shared Expenses Migration Needed (`0005_party_expenses.sql`)
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm text-[#C6D0C0]">
              <p>
                Run{" "}
                <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                  supabase/migrations/0005_party_expenses.sql
                </code>{" "}
                in your Supabase SQL Editor to enable shared expenses and split
                shares.
              </p>
              {expensesRes.schemaError && (
                <p className="font-mono text-xs text-[#85BB65]/80">
                  Detail: {expensesRes.schemaError}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Header Summary + Add Button */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#263626] bg-[#121B12] p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#93A190]">
              Total Party Spending
            </p>
            <MoneyAmount
              paise={expensesRes.activeTotalPaise}
              className="mt-1 text-3xl sm:text-4xl"
            />
          </div>

          {canAdd ? (
            <ExpenseFormDialog
              mode="create"
              partyId={workspace.party.id}
              currentUserId={user.id}
              members={workspace.members}
              triggerLabel="Add expense"
            />
          ) : (
            <Badge variant="secondary">
              {workspace.myRole === "viewer"
                ? "Viewer role: read-only"
                : "Adding expenses is restricted"}
            </Badge>
          )}
        </div>

        <ExpensesFilters
          partyId={workspace.party.id}
          members={workspace.members}
          current={{
            q: sp.q ?? "",
            payerId: sp.payer ?? "all",
            archived: includeArchived,
          }}
        />

        {expensesRes.expenses.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#357D39]/15 text-[#85BB65]">
                <ReceiptIndianRupee className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold text-[#F3F5F0]">
                No shared expenses yet
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#93A190]">
                Add your first group bill and preview every participant&apos;s
                exact share down to the paisa.
              </p>
              {canAdd && (
                <div className="mt-6">
                  <ExpenseFormDialog
                    mode="create"
                    partyId={workspace.party.id}
                    currentUserId={user.id}
                    members={workspace.members}
                    triggerLabel="Add first expense"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {expensesRes.expenses.map(({ expense, shares, payers }) => {
              const payer = memberById.get(expense.payer_id);
              const myShare = shares.find((s) => s.user_id === user.id);
              const isOwn = expense.created_by === user.id;
              const canEdit = isOwn
                ? canPerformPartyAction(
                    workspace.party,
                    workspace.myRole,
                    "edit_own_expense",
                  )
                : canPerformPartyAction(
                    workspace.party,
                    workspace.myRole,
                    "edit_other_expense",
                  );

              const paidSummary =
                payers.length > 1
                  ? payers
                      .map((p) => {
                        const prof = memberById.get(p.user_id);
                        return `@${prof?.username ?? "member"} (${formatPaise(p.paid_paise)})`;
                      })
                      .join(" + ")
                  : payer
                    ? `${payer.display_name} (@${payer.username})`
                    : "Former member";

              return (
                <Card
                  key={expense.id}
                  className={
                    expense.archived_at
                      ? "opacity-60"
                      : "transition-colors hover:border-[#344B34]"
                  }
                >
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">
                            {expense.title}
                          </CardTitle>
                          <Badge variant="outline">
                            {shares[0]?.split_method === "fixed"
                              ? "Fixed split"
                              : "Equal split"}
                          </Badge>
                          {payers.length > 1 && (
                            <Badge variant="secondary">
                              {payers.length} payers
                            </Badge>
                          )}
                          {expense.archived_at && (
                            <Badge variant="secondary">Archived</Badge>
                          )}
                        </div>
                        <CardDescription className="mt-1">
                          Paid by{" "}
                          <span className="font-medium text-[#F3F5F0]">
                            {paidSummary}
                          </span>{" "}
                          · {format(parseISO(expense.occurred_at), "dd MMM yyyy")}
                          {expense.notes ? ` · ${expense.notes}` : ""}
                        </CardDescription>
                      </div>

                      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                        <div className="text-left sm:text-right">
                          <MoneyAmount
                            paise={expense.total_paise}
                            className="text-lg"
                          />
                          <p className="text-xs text-[#93A190]">
                            Your share:{" "}
                            <span className="font-mono font-semibold text-[#F3F5F0]">
                              {myShare
                                ? formatPaise(myShare.share_paise)
                                : "₹0.00 (Excluded)"}
                            </span>
                          </p>
                        </div>

                        {canEdit && (
                          <ExpenseRowActions
                            partyId={workspace.party.id}
                            currentUserId={user.id}
                            members={workspace.members}
                            expense={expense}
                            shares={shares}
                            payers={payers}
                          />
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="border-t border-[#1C281C] pt-3.5">
                    <div className="flex flex-wrap gap-2">
                      {shares.map((share) => {
                        const participant = memberById.get(share.user_id);
                        return (
                          <span
                            key={share.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#263626] bg-[#0C130C] px-3 py-1 text-xs"
                          >
                            <span className="font-medium text-[#F3F5F0]">
                              @{participant?.username ?? "member"}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#85BB65]">
                              {formatPaise(share.share_paise)}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#263626] bg-[#0E150E] px-4 py-3.5 text-xs text-[#93A190] sm:px-5">
              <span>
                Page {expensesRes.page} of {expensesRes.totalPages} (
                {expensesRes.totalCount} total)
              </span>
              <div className="flex items-center gap-2">
                {expensesRes.page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={pageHref(
                        workspace.party.id,
                        sp,
                        expensesRes.page - 1,
                      )}
                    >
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

                {expensesRes.page < expensesRes.totalPages ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={pageHref(
                        workspace.party.id,
                        sp,
                        expensesRes.page + 1,
                      )}
                    >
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
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function PartyExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParamsShape>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartyExpensesContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
