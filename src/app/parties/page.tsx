import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Mail,
  Users,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartiesSkeleton } from "@/components/layout/page-loading-shell";
import { CreatePartyDialog } from "@/components/parties/create-party-dialog";
import { CrossPartyBalancesCard } from "@/components/parties/cross-party-balances-card";
import { InvitationResponseButtons } from "@/components/parties/invitation-response-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getUserCrossPartyBalances } from "@/lib/analytics/queries";
import { requireOnboardedUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/parties/permissions";
import { listUserPartiesAndInvitations } from "@/lib/parties/queries";

export const metadata = {
  title: "Parties",
};

async function PartiesContent() {
  const { user, profile } = await requireOnboardedUser();
  const [data, crossParty] = await Promise.all([
    listUserPartiesAndInvitations(user.id),
    getUserCrossPartyBalances(user.id),
  ]);

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        {/* Cinematic Money Photography Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-[#2C402C] bg-[#121B12] p-6 sm:p-8">
          <div className="pointer-events-none absolute inset-0">
            <Image
              src="/images/money-stacks.jpg"
              alt=""
              fill
              sizes="(max-width: 1280px) 100vw, 1100px"
              className="object-cover object-center opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#070A07] via-[#070A07]/85 to-[#070A07]/60" />
            <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#357D39]/20 blur-3xl" />
          </div>

          <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
                <Lock className="size-3" aria-hidden="true" />
                Invite-only shared ledgers · Separate from personal spending
              </p>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F3F5F0] sm:text-4xl">
                Parties
              </h1>
            </div>
            <CreatePartyDialog triggerVariant="cream" />
          </div>
        </div>

        {!data.schemaReady && (
          <Card className="border-[#357D39]/40 bg-[#121D12]">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5 text-[#85BB65]">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <CardTitle className="text-base text-[#F3F5F0]">
                  Parties Migration Needed (`0004_parties.sql`)
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm text-[#C6D0C0]">
              <p>
                Run{" "}
                <code className="rounded-lg border border-[#2C402C] bg-[#0C130C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
                  supabase/migrations/0004_parties.sql
                </code>{" "}
                in your Supabase SQL Editor to enable Parties, username
                invitations, and role permissions.
              </p>
              {data.schemaError && (
                <p className="font-mono text-xs text-[#93A190]">
                  Detail: {data.schemaError}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Pending Invitations — High-Contrast Cream Card */}
        {data.incomingInvitations.length > 0 && (
          <Card variant="cream">
            <CardHeader className="border-b border-[#111B11]/10 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-[#111B11] text-[#357D39]">
                  <Mail className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <CardTitle className="text-base">
                    Pending Invitations ({data.incomingInvitations.length})
                  </CardTitle>
                  <CardDescription>
                    Accept an invitation to join the Party and view shared costs.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-[#111B11]/10 pt-4">
              {data.incomingInvitations.map(({ invitation, party, inviter }) => (
                <div
                  key={invitation.id}
                  className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#111B11]">
                        {party.name}
                      </span>
                      <Badge variant="pending">Pending</Badge>
                      <Badge variant="outline">
                        Role: {ROLE_LABELS[invitation.role]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#50614F]">
                      Invited by{" "}
                      {inviter
                        ? `${inviter.display_name} (@${inviter.username})`
                        : "a Party member"}
                      {party.description ? ` · ${party.description}` : ""}
                    </p>
                  </div>

                  <InvitationResponseButtons invitationId={invitation.id} />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Cross-Party Net Balances With Friends */}
        {data.parties.length > 0 && crossParty.friends.length > 0 && (
          <CrossPartyBalancesCard summary={crossParty} />
        )}

        {/* Active Parties Grid */}
        {data.parties.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#357D39]/15 text-[#85BB65]">
                <Users className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold text-[#F3F5F0]">
                No Parties yet—your group tab is squeaky clean!
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#93A190]">
                Create a Party for a weekend trip, flatmates, or dinner crew and
                invite friends by their @username.
              </p>
              <div className="mt-6">
                <CreatePartyDialog triggerLabel="Create your first Party" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.parties.map(({ party, myRole, memberCount }) => (
              <Card
                key={party.id}
                className="group flex flex-col justify-between transition-all hover:border-[#357D39]/45 hover:bg-[#162216]"
              >
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-lg leading-snug">
                      {party.name}
                    </CardTitle>
                    <Badge
                      variant={
                        party.status === "archived" ? "secondary" : "settled"
                      }
                    >
                      {ROLE_LABELS[myRole]}
                    </Badge>
                  </div>
                  <CardDescription className="line-clamp-2 pt-1">
                    {party.description ||
                      "Shared expenses and transparent settlements."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex items-center justify-between border-t border-[#1C281C] pt-4">
                  <div className="flex items-center gap-2 text-xs text-[#93A190]">
                    <Users className="size-3.5 text-[#357D39]" aria-hidden="true" />
                    <span>
                      {memberCount}{" "}
                      {memberCount === 1 ? "member" : "members"}
                    </span>
                    <span>· {party.base_currency}</span>
                  </div>
                  <Button variant="cream" size="sm" asChild>
                    <Link href={`/parties/${party.id}`}>
                      Open
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function PartiesPage() {
  return (
    <Suspense fallback={<PartiesSkeleton />}>
      <PartiesContent />
    </Suspense>
  );
}
