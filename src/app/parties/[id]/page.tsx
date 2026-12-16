import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Handshake,
  History,
  ReceiptIndianRupee,
  Scale,
  Users,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { BalanceInspector } from "@/components/parties/balance-inspector";
import { ExpenseFormDialog } from "@/components/parties/expense-form-dialog";
import { ExpenseRowActions } from "@/components/parties/expense-row-actions";
import { PartySubnav } from "@/components/parties/party-subnav";
import { RecordSettlementDialog } from "@/components/parties/record-settlement-dialog";
import { ReverseSettlementButton } from "@/components/parties/reverse-settlement-button";
import { SettlementApprovalButtons } from "@/components/parties/settlement-approval-buttons";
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
import { getPartyLedgerSummary } from "@/lib/parties/ledger-queries";
import { canPerformPartyAction, ROLE_LABELS } from "@/lib/parties/permissions";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Workspace",
};

function formatActivityLabel(
  action: string,
  metadata: Record<string, unknown>,
): string {
  switch (action) {
    case "party.created":
      return "created this Party";
    case "invitation.sent":
      return `invited @${String(metadata.invited_username ?? "user")} as ${String(metadata.role ?? "member")}`;
    case "invitation.accepted":
      return `joined the Party as ${String(metadata.role ?? "member")}`;
    case "invitation.declined":
      return "declined an invitation";
    case "invitation.cancelled":
      return "cancelled a pending invitation";
    case "member.role_updated":
      return `changed a member's role from ${String(metadata.from_role ?? "?")} to ${String(metadata.to_role ?? "?")}`;
    case "member.removed":
      return "removed a member";
    case "member.left":
      return "left the Party";
    case "party.owner_added":
      return `added @${String(metadata.username ?? "member")} as Co-Owner`;
    case "party.owner_removed":
      return `changed @${String(metadata.username ?? "member")} to Admin`;
    case "party.ownership_transferred":
      return "transferred Party ownership";
    case "party.permissions_updated":
      return "updated Party permissions";
    case "party.archived":
      return "archived this Party";
    case "expense.created":
      return `added "${String(metadata.title ?? "expense")}" (${formatPaise(Number(metadata.total_paise ?? 0))})`;
    case "expense.updated":
      return `updated "${String(metadata.title ?? "expense")}" (${formatPaise(Number(metadata.total_paise ?? 0))})`;
    case "expense.archived":
      return `archived "${String(metadata.title ?? "expense")}"`;
    case "expense.restored":
      return `restored "${String(metadata.title ?? "expense")}"`;
    case "settlement.requested":
      return `requested a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.confirmed":
      return `approved & completed settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.rejected":
      return `declined a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.recorded":
      return `recorded a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.reversed":
      return `reversed a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    default:
      return action;
  }
}

async function PartyAllInOneContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, profile } = await requireOnboardedUser();
  const { id } = await params;
  const workspace = await getPartyWorkspace(id, user.id);

  if (!workspace) {
    notFound();
  }

  const { party, myRole, members, pendingInvitations, activityLogs } =
    workspace;
  const memberIds = members.map((m) => m.profile.id);
  const memberById = new Map(members.map((m) => [m.profile.id, m.profile]));

  const ledger = await getPartyLedgerSummary(party.id, memberIds);
  const myBalance = ledger.computation.memberBalances.find(
    (m) => m.userId === user.id,
  );
  const myNet = myBalance?.netPositionPaise ?? 0;

  const canAdd = canPerformPartyAction(party, myRole, "add_expense");
  const canSettle = canPerformPartyAction(party, myRole, "record_settlement");

  const pendingSettlements = ledger.settlements.filter(
    (s) => s.status === "pending",
  );

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={party}
          myRole={myRole}
          activeTab="overview"
          memberCount={members.length}
        />

        {!ledger.approvalsSchemaReady && (
          <Card className="border-[#357D39]/40 bg-[#121D12]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5 text-[#85BB65]">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Settlement Approvals Migration Needed (`0009_settlement_approvals.sql`)
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="text-sm text-[#C6D0C0]">
              Run{" "}
              <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                supabase/migrations/0008_party_delete_multi_owner.sql
              </code>{" "}
              and{" "}
              <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                supabase/migrations/0009_settlement_approvals.sql
              </code>{" "}
              in Supabase SQL Editor for full settlement approval &amp; mobile delete support.
            </CardContent>
          </Card>
        )}

        {/* Top Summary + Ready-to-Use Actions */}
        <div className="grid gap-4 lg:grid-cols-12">
          <Card variant="cream" className="lg:col-span-5">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#50614F]">
                  Your Share in This Party
                </CardDescription>
                {myNet > 0 ? (
                  <Badge variant="owed">You get back</Badge>
                ) : myNet < 0 ? (
                  <Badge variant="owe">You owe</Badge>
                ) : (
                  <Badge variant="settled">Even</Badge>
                )}
              </div>
              <CardTitle className="pt-1 text-3xl sm:text-4xl">
                <MoneyAmount
                  paise={myNet}
                  tone={myNet > 0 ? "owed" : myNet < 0 ? "owe" : "settled"}
                  showSign
                />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs font-medium text-[#50614F]">
                {myNet > 0
                  ? "Friends owe you this net amount after approved settlements."
                  : myNet < 0
                    ? "Pay back the people listed below, then record it to settle."
                    : "All shared bills in this Party are squared up."}
              </p>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-7">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                    Total Group Spending
                  </CardDescription>
                  <CardTitle className="pt-1 text-2xl sm:text-3xl">
                    <MoneyAmount paise={ledger.computation.totalSpendingPaise} />
                  </CardTitle>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#93A190]">
                  <Users className="size-4 text-[#85BB65]" aria-hidden="true" />
                  <span>
                    {members.length} {members.length === 1 ? "person" : "people"}
                    {pendingInvitations.length > 0
                      ? ` · ${pendingInvitations.length} invited`
                      : ""}
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2.5 pt-2">
              {canAdd && (
                <ExpenseFormDialog
                  mode="create"
                  partyId={party.id}
                  currentUserId={user.id}
                  members={members}
                  triggerLabel="Add expense"
                />
              )}
              {canSettle && ledger.settlementsSchemaReady && (
                <RecordSettlementDialog
                  partyId={party.id}
                  currentUserId={user.id}
                  members={members}
                  triggerLabel="Settle up"
                  triggerVariant="cream"
                />
              )}
              <Button variant="outline" size="sm" asChild>
                <Link href={`/parties/${party.id}/members`}>
                  Invite / Co-Owners
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Pending Settlement Approvals Banner */}
        {pendingSettlements.length > 0 && (
          <Card className="border-[#85BB65]/40 bg-[#111E11]">
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-[#85BB65]" aria-hidden="true" />
                <CardTitle className="text-base">
                  Settlements Waiting for Approval ({pendingSettlements.length})
                </CardTitle>
              </div>
              <CardDescription>
                Balances update only after the other split members confirm.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[#1C281C] pt-4">
              {pendingSettlements.map((st) => {
                const payer = memberById.get(st.payer_id);
                const receiver = memberById.get(st.receiver_id);
                const approvals = ledger.approvalsBySettlement[st.id] ?? [];
                const myApproval = approvals.find((a) => a.user_id === user.id);
                const needsMyApproval = myApproval?.decision === "pending";

                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F3F5F0]">
                          @{payer?.username ?? "member"}{" "}
                          <span className="text-[#85BB65]">paid</span> @
                          {receiver?.username ?? "member"}
                        </span>
                        <MoneyAmount
                          paise={st.amount_paise}
                          tone="settled"
                          className="text-sm font-bold"
                        />
                        <Badge variant="pending">Pending approval</Badge>
                      </div>
                      <p className="text-xs text-[#93A190]">
                        {format(parseISO(st.settled_at), "dd MMM yyyy")}
                        {st.note ? ` · "${st.note}"` : ""}
                      </p>
                      {approvals.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {approvals.map((ap) => {
                            const u = memberById.get(ap.user_id);
                            return (
                              <span
                                key={ap.id}
                                className="inline-flex items-center gap-1 rounded-full border border-[#263626] bg-[#0C130C] px-2.5 py-0.5 text-[11px] text-[#C6D0C0]"
                              >
                                {ap.decision === "approved"
                                  ? "✓"
                                  : ap.decision === "rejected"
                                    ? "✕"
                                    : "⏳"}{" "}
                                @{u?.username ?? "member"}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {needsMyApproval && (
                      <SettlementApprovalButtons
                        partyId={party.id}
                        settlementId={st.id}
                      />
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Who Owes Whom (Always Visible Right Here) */}
        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="size-4 text-[#85BB65]" aria-hidden="true" />
                <CardTitle>Who Owes Whom</CardTitle>
              </div>
              <Badge variant="outline">
                {ledger.computation.transfers.length}{" "}
                {ledger.computation.transfers.length === 1
                  ? "payment"
                  : "payments"}{" "}
                needed
              </Badge>
            </div>
            <CardDescription>
              Tap &ldquo;Settle up&rdquo; beside any amount after paying via
              UPI or cash.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {ledger.computation.transfers.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#263626] bg-[#0C130C] px-4 py-3 text-sm text-[#85BB65]">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                <span>Everyone is settled up right now!</span>
              </div>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {ledger.computation.transfers.map((tr) => {
                  const debtor = memberById.get(tr.fromUserId);
                  const creditor = memberById.get(tr.toUserId);
                  const involvesMe =
                    tr.fromUserId === user.id || tr.toUserId === user.id;

                  return (
                    <li
                      key={`${tr.fromUserId}-${tr.toUserId}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F3F5F0]">
                          {debtor?.display_name ?? "Member"}
                        </span>
                        <ArrowRight
                          className="size-3.5 text-[#85BB65]"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-[#F3F5F0]">
                          {creditor?.display_name ?? "Member"}
                        </span>
                        {involvesMe && (
                          <Badge
                            variant={
                              tr.fromUserId === user.id ? "owe" : "owed"
                            }
                          >
                            {tr.fromUserId === user.id ? "You pay" : "Pays you"}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <MoneyAmount
                          paise={tr.amountPaise}
                          tone={
                            tr.fromUserId === user.id
                              ? "owe"
                              : tr.toUserId === user.id
                                ? "owed"
                                : "neutral"
                          }
                          className="text-base font-bold"
                        />
                        {canSettle && ledger.settlementsSchemaReady && (
                          <RecordSettlementDialog
                            partyId={party.id}
                            currentUserId={user.id}
                            members={members}
                            defaultPayerId={tr.fromUserId}
                            defaultReceiverId={tr.toUserId}
                            defaultAmountPaise={tr.amountPaise}
                            triggerLabel="Settle up"
                            triggerVariant="cream"
                            triggerSize="sm"
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Expenses & Settlement History Side-by-Side */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#1C281C] pb-4">
              <div>
                <CardTitle>
                  Shared Expenses ({ledger.expenses.length})
                </CardTitle>
                <CardDescription>
                  Tap Edit or Add Expense to split bills equally or unevenly.
                </CardDescription>
              </div>
              {canAdd && (
                <ExpenseFormDialog
                  mode="create"
                  partyId={party.id}
                  currentUserId={user.id}
                  members={members}
                  triggerLabel="+ Expense"
                  triggerVariant="outline"
                />
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {ledger.expenses.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2C402C] bg-[#0C130C] px-6 py-10 text-center">
                  <ReceiptIndianRupee
                    className="size-6 text-[#85BB65]"
                    aria-hidden="true"
                  />
                  <p className="mt-2.5 text-sm font-semibold text-[#F3F5F0]">
                    No shared expenses yet
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#93A190]">
                    Add your first bill (like dinner, hostel electricity, or
                    cab) and split it in seconds.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {ledger.expenses.map((exp) => {
                    const expShares = ledger.shares.filter(
                      (s) => s.expense_id === exp.id,
                    );
                    const expPayers = ledger.payers.filter(
                      (p) => p.expense_id === exp.id,
                    );
                    const myShare = expShares.find((s) => s.user_id === user.id);
                    const payerText =
                      expPayers.length > 1
                        ? expPayers
                            .map(
                              (p) =>
                                `@${memberById.get(p.user_id)?.username ?? "member"} (${formatPaise(p.paid_paise)})`,
                            )
                            .join(" + ")
                        : `@${memberById.get(exp.payer_id)?.username ?? "member"}`;
                    const canEdit =
                      party.status === "active" &&
                      (exp.created_by === user.id
                        ? canPerformPartyAction(party, myRole, "edit_own_expense")
                        : canPerformPartyAction(
                            party,
                            myRole,
                            "edit_other_expense",
                          ));

                    return (
                      <li
                        key={exp.id}
                        className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-semibold text-[#F3F5F0]">
                            {exp.title}
                          </p>
                          <p className="text-xs text-[#93A190]">
                            Paid by {payerText} ·{" "}
                            {format(parseISO(exp.occurred_at), "dd MMM yyyy")}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {expShares.map((s) => (
                              <span
                                key={s.id}
                                className="rounded-full border border-[#263626] bg-[#0C130C] px-2 py-0.5 text-[11px] text-[#C6D0C0]"
                              >
                                @{memberById.get(s.user_id)?.username ?? "member"}{" "}
                                <span className="text-[#85BB65]">
                                  {formatPaise(s.share_paise)}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <MoneyAmount
                              paise={exp.total_paise}
                              className="text-sm font-bold"
                            />
                            <p className="text-[11px] text-[#93A190]">
                              Yours:{" "}
                              {myShare
                                ? formatPaise(myShare.share_paise)
                                : "₹0"}
                            </p>
                          </div>
                          {canEdit && (
                            <ExpenseRowActions
                              partyId={party.id}
                              currentUserId={user.id}
                              members={members}
                              expense={exp}
                              shares={expShares}
                              payers={expPayers}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <div className="flex items-center gap-2">
                <Handshake
                  className="size-4 text-[#85BB65]"
                  aria-hidden="true"
                />
                <CardTitle>
                  Settlement History ({ledger.settlements.length})
                </CardTitle>
              </div>
              <CardDescription>
                Repayments need member approval before changing balances.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {ledger.settlements.length === 0 ? (
                <p className="text-sm text-[#93A190]">
                  No repayments recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {ledger.settlements.map((st) => {
                    const payer = memberById.get(st.payer_id);
                    const receiver = memberById.get(st.receiver_id);
                    const canReverse =
                      (st.status === "confirmed" ||
                        st.status === "reported" ||
                        st.status === "pending") &&
                      party.status === "active" &&
                      (myRole === "owner" ||
                        (myRole === "admin" &&
                          (st.created_by === user.id ||
                            party.admin_can_edit_any_expense)) ||
                        (myRole === "member" && st.created_by === user.id));

                    const badgeVariant =
                      st.status === "confirmed" || st.status === "reported"
                        ? "settled"
                        : st.status === "pending"
                          ? "pending"
                          : "expense";
                    const statusLabel =
                      st.status === "pending"
                        ? "Pending"
                        : st.status === "rejected"
                          ? "Declined"
                          : st.status === "reversed"
                            ? "Reversed"
                            : "Confirmed";

                    return (
                      <li
                        key={st.id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#F3F5F0]">
                              @{payer?.username ?? "member"} → @
                              {receiver?.username ?? "member"}
                            </span>
                            <Badge variant={badgeVariant}>{statusLabel}</Badge>
                          </div>
                          <p className="text-[11px] text-[#93A190]">
                            {format(parseISO(st.settled_at), "dd MMM yyyy")}
                            {st.note ? ` · ${st.note}` : ""}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <MoneyAmount
                            paise={st.amount_paise}
                            tone={
                              st.status === "confirmed" ||
                              st.status === "reported"
                                ? "settled"
                                : "neutral"
                            }
                            className="text-sm font-bold"
                          />
                          {canReverse && (
                            <ReverseSettlementButton
                              partyId={party.id}
                              settlementId={st.id}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Inspect Member Math + Activity */}
        <BalanceInspector
          currentUserId={user.id}
          members={members}
          explanationsByUser={ledger.explanationsByUser}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#1C281C] pb-4">
              <div>
                <CardTitle className="text-base">People</CardTitle>
                <CardDescription>Co-owners, admins &amp; members</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/parties/${party.id}/members`}>
                  Manage
                  <Users className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="divide-y divide-[#1C281C] pt-4">
              {members.map(({ membership, profile: mProfile }) => (
                <div
                  key={membership.id}
                  className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F3F5F0]">
                      {mProfile.display_name}
                    </p>
                    <p className="font-mono text-xs text-[#93A190]">
                      @{mProfile.username}
                    </p>
                  </div>
                  <Badge
                    variant={membership.role === "owner" ? "settled" : "outline"}
                  >
                    {ROLE_LABELS[membership.role]}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <div className="flex items-center gap-2">
                <History className="size-4 text-[#357D39]" aria-hidden="true" />
                <CardTitle className="text-base">Recent Activity</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {activityLogs.length === 0 ? (
                <p className="text-sm text-[#93A190]">No activity recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {activityLogs.map(({ log, actor }) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <p className="text-xs text-[#C6D0C0]">
                        <span className="font-semibold text-[#F3F5F0]">
                          @{actor?.username ?? "system"}
                        </span>{" "}
                        {formatActivityLabel(log.action, log.metadata)}
                      </p>
                      <span className="shrink-0 text-[11px] text-[#93A190]">
                        {formatDistanceToNow(new Date(log.created_at), {
                          addSuffix: true,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

export default function PartyOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartyAllInOneContent params={params} />
    </Suspense>
  );
}
