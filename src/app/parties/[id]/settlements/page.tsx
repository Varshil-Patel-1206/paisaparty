import { Suspense } from "react";
import { notFound } from "next/navigation";
import { format, parseISO } from "date-fns";
import { AlertTriangle, Handshake, Info } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { PartySubnav } from "@/components/parties/party-subnav";
import { RecordSettlementDialog } from "@/components/parties/record-settlement-dialog";
import { ReverseSettlementButton } from "@/components/parties/reverse-settlement-button";
import { Badge } from "@/components/ui/badge";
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
  title: "Party Settlements",
};

async function PartySettlementsContent({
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
          activeTab="settlements"
          memberCount={workspace.members.length}
        />

        {!ledger.settlementsSchemaReady && (
          <Card className="border-[#357D39]/40 bg-[#121D12]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5 text-[#85BB65]">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Settlements Migration Needed (`0007_settlements.sql`)
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm text-[#C6D0C0]">
              <p>
                Run{" "}
                <code className="rounded-md border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                  supabase/migrations/0007_settlements.sql
                </code>{" "}
                in your Supabase SQL Editor to enable manual settlements.
              </p>
              {ledger.schemaError && (
                <p className="font-mono text-xs text-[#85BB65]/80">
                  Detail: {ledger.schemaError}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#263626] bg-[#121B12] px-4 py-3 text-xs text-[#93A190]">
            <Info
              className="mt-0.5 size-4 shrink-0 text-[#357D39]"
              aria-hidden="true"
            />
            <span>
              Settle externally via UPI, cash, or bank transfer, then log the
              repayment here. Records are marked{" "}
              <strong className="text-[#F3F5F0]">
                Manual · Self-reported
              </strong>{" "}
              and protected by idempotent submission keys.
            </span>
          </div>

          {canSettle && ledger.settlementsSchemaReady ? (
            <RecordSettlementDialog
              partyId={workspace.party.id}
              currentUserId={user.id}
              members={workspace.members}
            />
          ) : (
            <Badge variant="secondary">
              {workspace.myRole === "viewer"
                ? "Viewer role: read-only"
                : "Read-only"}
            </Badge>
          )}
        </div>

        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <CardTitle>Settlement History ({ledger.settlements.length})</CardTitle>
            <CardDescription>
              Every manual repayment and reversal recorded in this Party.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {ledger.settlements.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2C402C] bg-[#0C130C] px-6 py-12 text-center">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-[#357D39]/15 text-[#85BB65]">
                  <Handshake className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-3 font-display text-base font-semibold text-[#F3F5F0]">
                  No settlements recorded yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#93A190]">
                  Once someone pays back their share outside the app, record it
                  here to clear their balance.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {ledger.settlements.map((st) => {
                  const payer = memberById.get(st.payer_id);
                  const receiver = memberById.get(st.receiver_id);
                  const isReversed = st.status === "reversed";
                  const canReverse =
                    !isReversed &&
                    workspace.party.status === "active" &&
                    (workspace.myRole === "owner" ||
                      (workspace.myRole === "admin" &&
                        (st.created_by === user.id ||
                          workspace.party.admin_can_edit_any_expense)) ||
                      (workspace.myRole === "member" &&
                        st.created_by === user.id));

                  return (
                    <li
                      key={st.id}
                      className={`flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0 ${isReversed ? "opacity-55" : ""}`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold text-[#F3F5F0]">
                            {payer?.display_name ?? "Member"} (@
                            {payer?.username ?? "member"})
                          </span>
                          <span className="font-medium text-[#85BB65]">paid</span>
                          <span className="font-semibold text-[#F3F5F0]">
                            {receiver?.display_name ?? "Member"} (@
                            {receiver?.username ?? "member"})
                          </span>
                          {isReversed ? (
                            <Badge variant="secondary">Reversed</Badge>
                          ) : (
                            <Badge variant="pending">
                              Manual · Self-reported
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[#93A190]">
                          {format(parseISO(st.settled_at), "dd MMM yyyy")}
                          {st.note ? ` · ${st.note}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <MoneyAmount
                          paise={st.amount_paise}
                          tone={isReversed ? "neutral" : "settled"}
                          className={`text-base ${isReversed ? "line-through" : ""}`}
                        />
                        {canReverse && (
                          <ReverseSettlementButton
                            partyId={workspace.party.id}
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
    </AppShell>
  );
}

export default function PartySettlementsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartySettlementsContent params={params} />
    </Suspense>
  );
}
