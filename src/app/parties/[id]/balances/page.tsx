import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { BalanceInspector } from "@/components/parties/balance-inspector";
import { PartySubnav } from "@/components/parties/party-subnav";
import { RecordSettlementDialog } from "@/components/parties/record-settlement-dialog";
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
import { getPartyLedgerSummary } from "@/lib/parties/ledger-queries";
import { canPerformPartyAction } from "@/lib/parties/permissions";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Balances",
};

async function PartyBalancesContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user, profile } = await requireOnboardedUser();
  const workspace = await getPartyWorkspace(id, user.id);

  if (!workspace) {
    notFound();
  }

  const memberIds = workspace.members.map((m) => m.profile.id);
  const memberById = new Map(
    workspace.members.map((m) => [m.profile.id, m.profile]),
  );

  const ledger = await getPartyLedgerSummary(workspace.party.id, memberIds);
  const myBalance = ledger.computation.memberBalances.find(
    (m) => m.userId === user.id,
  );
  const myNet = myBalance?.netPositionPaise ?? 0;

  const canSettle = canPerformPartyAction(
    workspace.party,
    workspace.myRole,
    "record_settlement",
  );

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={workspace.party}
          myRole={workspace.myRole}
          activeTab="balances"
          memberCount={workspace.members.length}
        />

        {(!ledger.expensesSchemaReady || !ledger.settlementsSchemaReady) && (
          <Card className="border-[#357D39]/40 bg-[#121D12]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5 text-[#85BB65]">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Settlements / Expenses SQL Migration Needed
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm text-[#C6D0C0]">
              <p>
                Ensure{" "}
                <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                  supabase/migrations/0005_party_expenses.sql
                </code>{" "}
                and{" "}
                <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                  supabase/migrations/0007_settlements.sql
                </code>{" "}
                have been executed in Supabase SQL Editor.
              </p>
            </CardContent>
          </Card>
        )}

        {/* My Net Position + Total Spending */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card variant="cream">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#50614F]">
                  Your Net Position
                </CardDescription>
                {myNet > 0 ? (
                  <Badge variant="owed">Owed to you</Badge>
                ) : myNet < 0 ? (
                  <Badge variant="owe">You owe</Badge>
                ) : (
                  <Badge variant="settled">Settled</Badge>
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
              <p className="text-xs text-[#50614F]">
                {myNet > 0
                  ? "Other Party members owe you this net amount."
                  : myNet < 0
                    ? "You owe this net amount to the Party."
                    : "All squared up—no outstanding balance."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                Total Party Spending
              </CardDescription>
              <CardTitle className="pt-1 text-3xl sm:text-4xl">
                <MoneyAmount paise={ledger.computation.totalSpendingPaise} />
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <span className="text-xs text-[#93A190]">
                Base currency: {workspace.party.base_currency}
              </span>
              <Button variant="link" className="h-auto p-0 text-xs" asChild>
                <Link href={`/parties/${workspace.party.id}/settlements`}>
                  Settlement history
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Who Owes Whom */}
        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <div className="flex items-center gap-2">
              <Scale className="size-4 text-[#357D39]" aria-hidden="true" />
              <CardTitle>Who Owes Whom</CardTitle>
            </div>
            <CardDescription>
              Simplified suggested repayments to settle all active Party debts.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {ledger.computation.transfers.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-[#2C402C] bg-[#0C130C] p-5 text-sm text-[#C6D0C0]">
                <CheckCircle2
                  className="size-5 text-[#34D399]"
                  aria-hidden="true"
                />
                <span>
                  Everyone is <strong className="text-[#F3F5F0]">Settled</strong>
                  ! No repayments needed.
                </span>
              </div>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {ledger.computation.transfers.map((tr) => {
                  const debtor = memberById.get(tr.fromUserId);
                  const creditor = memberById.get(tr.toUserId);

                  return (
                    <li
                      key={`${tr.fromUserId}-${tr.toUserId}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-[#F3F5F0]">
                          {debtor?.display_name ?? "Member"}
                        </span>
                        <span className="font-mono text-xs text-[#93A190]">
                          @{debtor?.username ?? "member"}
                        </span>
                        <span className="font-medium text-[#85BB65]">owes</span>
                        <span className="font-semibold text-[#F3F5F0]">
                          {creditor?.display_name ?? "Member"}
                        </span>
                        <span className="font-mono text-xs text-[#93A190]">
                          @{creditor?.username ?? "member"}
                        </span>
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
                          className="text-base"
                        />

                        {canSettle && ledger.settlementsSchemaReady && (
                          <RecordSettlementDialog
                            partyId={workspace.party.id}
                            currentUserId={user.id}
                            members={workspace.members}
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

        {/* Explainable Member Balances */}
        <BalanceInspector
          currentUserId={user.id}
          members={workspace.members}
          explanationsByUser={ledger.explanationsByUser}
        />
      </div>
    </AppShell>
  );
}

export default function PartyBalancesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartyBalancesContent params={params} />
    </Suspense>
  );
}
