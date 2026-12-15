import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, History, ReceiptIndianRupee, Users } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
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
import { getPartyLedgerSummary } from "@/lib/parties/ledger-queries";
import { ROLE_LABELS } from "@/lib/parties/permissions";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Overview",
};

function formatActivityLabel(action: string, metadata: Record<string, unknown>): string {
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
    case "party.ownership_transferred":
      return "transferred Party ownership";
    case "party.permissions_updated":
      return "updated Party role permissions";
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
    case "settlement.recorded":
      return `recorded a manual settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.reversed":
      return `reversed a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    default:
      return action;
  }
}

async function PartyOverviewContent({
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
  const ledger = await getPartyLedgerSummary(party.id, memberIds);
  const myBalance = ledger.computation.memberBalances.find(
    (m) => m.userId === user.id,
  );
  const myNet = myBalance?.netPositionPaise ?? 0;

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={party}
          myRole={myRole}
          activeTab="overview"
          memberCount={members.length}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Card variant="cream">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                  Your Party Balance
                </CardDescription>
                {myNet > 0 ? (
                  <Badge variant="owed">Owed to you</Badge>
                ) : myNet < 0 ? (
                  <Badge variant="owe">You owe</Badge>
                ) : (
                  <Badge variant="settled">Settled</Badge>
                )}
              </div>
              <CardTitle className="pt-1 text-2xl sm:text-3xl">
                <MoneyAmount
                  paise={myNet}
                  tone={myNet > 0 ? "owed" : myNet < 0 ? "owe" : "settled"}
                  showSign
                />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Link
                href={`/parties/${party.id}/balances`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#205224] hover:underline"
              >
                Inspect balances ({ledger.computation.transfers.length}{" "}
                pending{" "}
                {ledger.computation.transfers.length === 1
                  ? "repayment"
                  : "repayments"}
                )
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                Total Shared Spending
              </CardDescription>
              <CardTitle className="pt-1 text-2xl sm:text-3xl">
                {ledger.expensesSchemaReady ? (
                  <MoneyAmount paise={ledger.computation.totalSpendingPaise} />
                ) : (
                  "Run 0005 SQL"
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Button variant="link" className="h-auto p-0 text-xs" asChild>
                <Link href={`/parties/${party.id}/expenses`}>
                  Open Expenses
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                Active Members
              </CardDescription>
              <CardTitle className="pt-1 font-mono text-2xl sm:text-3xl">
                {members.length}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#93A190]">
                {pendingInvitations.length} pending{" "}
                {pendingInvitations.length === 1 ? "invitation" : "invitations"}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#1C281C] pb-4">
              <div>
                <CardTitle className="text-base">Party Roster</CardTitle>
                <CardDescription>Active authorized members</CardDescription>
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
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F3F5F0]">
                      {mProfile.display_name}
                    </p>
                    <p className="font-mono text-xs text-[#93A190]">
                      @{mProfile.username}
                    </p>
                  </div>
                  <Badge variant="outline">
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
                <CardTitle className="text-base">Party Activity Log</CardTitle>
              </div>
              <CardDescription>
                Auditable membership, permission, and expense events.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {activityLogs.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-[#93A190]">
                  <ReceiptIndianRupee className="size-4" aria-hidden="true" />
                  <span>No activity recorded yet.</span>
                </div>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {activityLogs.map(({ log, actor }) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                    >
                      <p className="text-xs text-[#C6D0C0] sm:text-sm">
                        <span className="font-semibold text-[#F3F5F0]">
                          @{actor?.username ?? "system"}
                        </span>{" "}
                        {formatActivityLabel(log.action, log.metadata)}
                      </p>
                      <span className="shrink-0 text-xs text-[#93A190]">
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
      <PartyOverviewContent params={params} />
    </Suspense>
  );
}
