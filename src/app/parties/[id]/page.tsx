import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Handshake,
  MessageCircle,
  ReceiptIndianRupee,
  Scale,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { DeleteRequestButtons } from "@/components/parties/delete-request-buttons";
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
import {
  buildUpiPaymentLink,
  buildWhatsAppReminderLink,
  computePartyWrapped,
} from "@/lib/features/growth";
import { formatPaise } from "@/lib/money/currency";
import { getPendingPartyDeleteRequest } from "@/lib/parties/delete-queries";
import { computePairwiseBalancesForUser } from "@/lib/parties/ledger-math";
import { getPartyLedgerSummary } from "@/lib/parties/ledger-queries";
import { canPerformPartyAction, ROLE_LABELS } from "@/lib/parties/permissions";
import { getPartyWorkspace } from "@/lib/parties/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Party Workspace",
};

async function PartyAllInOneContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, profile } = await requireOnboardedUser();
  const { id } = await params;
  const [workspace, pendingDelete] = await Promise.all([
    getPartyWorkspace(id, user.id),
    getPendingPartyDeleteRequest(id),
  ]);

  if (!workspace) {
    notFound();
  }

  const { party, myRole, members, pendingInvitations } = workspace;
  const memberIds = members.map((m) => m.profile.id);
  const memberById = new Map(members.map((m) => [m.profile.id, m.profile]));

  const ledger = await getPartyLedgerSummary(party.id, memberIds);

  // Safely load optional UPI IDs (gracefully returns empty if migration 0012 isn't applied yet)
  const upiByUserId = new Map<string, string>();
  if (memberIds.length > 0) {
    const supabase = await createClient();
    const { data: upiRows, error: upiErr } = await supabase
      .from("profiles")
      .select("id, upi_id")
      .in("id", memberIds);
    if (!upiErr && upiRows) {
      for (const r of upiRows as Array<{ id: string; upi_id?: string | null }>) {
        if (r.upi_id) upiByUserId.set(r.id, r.upi_id);
      }
    }
  }

  const profilesByIdMap = Object.fromEntries(
    members.map((m) => [m.profile.id, m.profile]),
  );
  const wrapped = computePartyWrapped({
    expenses: ledger.expenses,
    payers: ledger.payers,
    profilesById: profilesByIdMap,
  });

  const myBalance = ledger.computation.memberBalances.find(
    (m) => m.userId === user.id,
  );
  const myNet = myBalance?.netPositionPaise ?? 0;

  // Privacy-scoped: ONLY my direct balances with each other member
  const myPairwiseBalances = computePairwiseBalancesForUser(
    user.id,
    memberIds,
    ledger.expenses,
    ledger.shares,
    ledger.settlements,
    ledger.payers,
  );

  const canAdd = canPerformPartyAction(party, myRole, "add_expense");
  const canSettle = canPerformPartyAction(party, myRole, "record_settlement");

  const pendingSettlements = ledger.settlements.filter(
    (s) => s.status === "pending",
  );
  const myDeleteApproval = pendingDelete?.approvals.find(
    (a) => a.user_id === user.id,
  );
  const canRespondDelete =
    myRole === "owner" &&
    pendingDelete &&
    myDeleteApproval?.decision !== "approved";

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={party}
          myRole={myRole}
          activeTab="overview"
          memberCount={members.length}
        />

        {pendingDelete && (
          <Card className="border-[#FB7185]/45 bg-[#2A1419]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-[#FDA4AF]">
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#FFE4E6]">
                  Party Delete Request Pending
                </CardTitle>
              </div>
              <CardDescription className="text-[#FECDD3]/80">
                Requested by @
                {memberById.get(pendingDelete.request.requested_by)?.username ??
                  "owner"}
                . All active owners must approve before this Party is deleted.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {pendingDelete.approvals.map((ap) => (
                  <span
                    key={ap.id}
                    className="rounded-full border border-[#FB7185]/35 bg-[#1C0D11] px-2.5 py-0.5 text-[11px] text-[#FFE4E6]"
                  >
                    {ap.decision === "approved"
                      ? "✓"
                      : ap.decision === "rejected"
                        ? "✕"
                        : "⏳"}{" "}
                    @{memberById.get(ap.user_id)?.username ?? "owner"}
                  </span>
                ))}
              </div>
              {canRespondDelete && (
                <DeleteRequestButtons
                  partyId={party.id}
                  requestId={pendingDelete.request.id}
                />
              )}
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

        {/* Pending Settlement Confirmations */}
        {pendingSettlements.length > 0 && (
          <Card className="border-[#85BB65]/40 bg-[#111E11]">
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-[#85BB65]" aria-hidden="true" />
                <CardTitle className="text-base">
                  Settlements Waiting for Confirmation ({pendingSettlements.length})
                </CardTitle>
              </div>
              <CardDescription>
                Balances update only after the receiver confirms they got the money.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[#1C281C] pt-4">
              {pendingSettlements.map((st) => {
                const payer = memberById.get(st.payer_id);
                const receiver = memberById.get(st.receiver_id);
                const approvals = ledger.approvalsBySettlement[st.id] ?? [];
                const myApproval = approvals.find((a) => a.user_id === user.id);
                const needsMyApproval = myApproval?.decision === "pending";
                const isReceiver = st.receiver_id === user.id;

                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F3F5F0]">
                          {isReceiver
                            ? `Did you receive payment from @${payer?.username ?? "member"}?`
                            : `@${payer?.username ?? "member"} → @${receiver?.username ?? "member"}`}
                        </span>
                        <MoneyAmount
                          paise={st.amount_paise}
                          tone="settled"
                          className="text-sm font-bold"
                        />
                        <Badge variant="pending">Pending confirmation</Badge>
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
                                  ? "✓ Confirmed"
                                  : ap.decision === "rejected"
                                    ? "✕ Declined"
                                    : "⏳ Waiting"}{" "}
                                · @{u?.username ?? "member"}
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

        {/* Privacy-Scoped: Your Individual Balance With Each Member */}
        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="size-4 text-[#85BB65]" aria-hidden="true" />
                <CardTitle>Your Balances With Members</CardTitle>
              </div>
              <Badge variant="outline">Only visible to you</Badge>
            </div>
            <CardDescription>
              See exactly how much each member owes you or how much you owe them.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {myPairwiseBalances.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#263626] bg-[#0C130C] px-4 py-3 text-sm text-[#93A190]">
                <Users className="size-4 shrink-0 text-[#85BB65]" aria-hidden="true" />
                <span>Invite friends to start tracking individual balances.</span>
              </div>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {myPairwiseBalances.map(({ otherUserId, netPaise }) => {
                  const other = memberById.get(otherUserId);
                  const owesMe = netPaise > 0;
                  const iOwe = netPaise < 0;
                  const absAmount = Math.abs(netPaise);

                  return (
                    <li
                      key={otherUserId}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F3F5F0]">
                          {other?.display_name ?? "Member"}{" "}
                          <span className="font-mono text-xs font-normal text-[#93A190]">
                            @{other?.username ?? "member"}
                          </span>
                        </p>
                        <p
                          className={
                            owesMe
                              ? "text-xs font-medium text-[#34D399]"
                              : iOwe
                                ? "text-xs font-medium text-[#FB7185]"
                                : "text-xs text-[#93A190]"
                          }
                        >
                          {owesMe
                            ? "Owes you"
                            : iOwe
                              ? "You owe"
                              : "All settled up"}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        {netPaise === 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#263626] bg-[#0C130C] px-2.5 py-1 text-xs font-medium text-[#85BB65]">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            ₹0.00
                          </span>
                        ) : (
                          <>
                            <MoneyAmount
                              paise={absAmount}
                              tone={owesMe ? "owed" : "owe"}
                              className="text-base font-bold"
                            />
                            {iOwe &&
                              buildUpiPaymentLink({
                                upiId: upiByUserId.get(otherUserId),
                                payeeName: other?.display_name ?? "Member",
                                amountPaise: absAmount,
                                note: `${party.name} settlement`,
                              }) && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  asChild
                                >
                                  <a
                                    href={
                                      buildUpiPaymentLink({
                                        upiId: upiByUserId.get(otherUserId),
                                        payeeName:
                                          other?.display_name ?? "Member",
                                        amountPaise: absAmount,
                                        note: `${party.name} settlement`,
                                      })!
                                    }
                                  >
                                    <Wallet
                                      className="size-3.5 text-[#85BB65]"
                                      aria-hidden="true"
                                    />
                                    Pay UPI
                                  </a>
                                </Button>
                              )}
                            {owesMe && (
                              <Button variant="outline" size="sm" asChild>
                                <a
                                  href={buildWhatsAppReminderLink({
                                    friendName: other?.display_name ?? "Friend",
                                    friendUsername:
                                      other?.username ?? "member",
                                    amountPaise: absAmount,
                                    partyName: party.name,
                                    upiId: profile.upi_id,
                                  })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <MessageCircle
                                    className="size-3.5 text-[#85BB65]"
                                    aria-hidden="true"
                                  />
                                  Remind
                                </a>
                              </Button>
                            )}
                            {canSettle && ledger.settlementsSchemaReady && (
                              <RecordSettlementDialog
                                partyId={party.id}
                                currentUserId={user.id}
                                members={members}
                                defaultPayerId={iOwe ? user.id : otherUserId}
                                defaultReceiverId={iOwe ? otherUserId : user.id}
                                defaultAmountPaise={absAmount}
                                triggerLabel="Settle up"
                                triggerVariant="cream"
                                triggerSize="sm"
                              />
                            )}
                          </>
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

        {/* Fun Group Insights ("Party Wrapped") */}
        {wrapped.expenseCount > 0 && (
          <Card className="border-[#357D39]/35 bg-gradient-to-br from-[#0F1B10] via-[#0B120C] to-[#111D11]">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-[#85BB65]">
                <Sparkles className="size-4" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Party Wrapped
                </CardTitle>
              </div>
              <CardDescription>
                Highlights across {wrapped.expenseCount}{" "}
                {wrapped.expenseCount === 1 ? "bill" : "bills"} and{" "}
                {wrapped.activeDays} {wrapped.activeDays === 1 ? "day" : "days"}.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#243424] bg-[#0A110A] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                  Biggest Spender
                </p>
                <p className="mt-1 truncate text-sm font-bold text-[#F3F5F0]">
                  {wrapped.biggestSpender
                    ? `@${wrapped.biggestSpender.username}`
                    : "—"}
                </p>
                {wrapped.biggestSpender && (
                  <p className="text-xs text-[#85BB65]">
                    {formatPaise(wrapped.biggestSpender.paidPaise)} paid
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-[#243424] bg-[#0A110A] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                  Most Frequent Payer
                </p>
                <p className="mt-1 truncate text-sm font-bold text-[#F3F5F0]">
                  {wrapped.mostFrequentPayer
                    ? `@${wrapped.mostFrequentPayer.username}`
                    : "—"}
                </p>
                {wrapped.mostFrequentPayer && (
                  <p className="text-xs text-[#93A190]">
                    {wrapped.mostFrequentPayer.billCount}{" "}
                    {wrapped.mostFrequentPayer.billCount === 1 ? "bill" : "bills"}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-[#243424] bg-[#0A110A] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                  Average Bill
                </p>
                <p className="mt-1 text-sm font-bold text-[#F3F5F0]">
                  {formatPaise(wrapped.averageBillPaise)}
                </p>
                <p className="text-xs text-[#93A190]">Per shared expense</p>
              </div>
              <div className="rounded-xl border border-[#243424] bg-[#0A110A] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                  Spend / Active Day
                </p>
                <p className="mt-1 text-sm font-bold text-[#F3F5F0]">
                  {formatPaise(wrapped.spendPerDayPaise)}
                </p>
                <p className="text-xs text-[#93A190]">Group daily pace</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* People Preview (Recent Activity moved to dedicated Log tab) */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#1C281C] pb-4">
            <div>
              <CardTitle className="text-base">People</CardTitle>
              <CardDescription>Co-owners, admins &amp; members</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/parties/${party.id}/log`}>View Log</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/parties/${party.id}/members`}>
                  Manage
                  <Users className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.map(({ membership, profile: mProfile }) => (
              <div
                key={membership.id}
                className="flex items-center justify-between rounded-xl border border-[#1C281C] bg-[#0C130C] px-3.5 py-2.5"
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
