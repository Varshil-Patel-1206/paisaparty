import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { DeleteRequestButtons } from "@/components/parties/delete-request-buttons";
import { MembersManagement } from "@/components/parties/members-management";
import { PartyQrInviteCard } from "@/components/parties/party-qr-invite-card";
import { PartySubnav } from "@/components/parties/party-subnav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { getPendingPartyDeleteRequest } from "@/lib/parties/delete-queries";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Members & Roles",
};

async function PartyMembersContent({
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

  const memberById = new Map(
    workspace.members.map((m) => [m.profile.id, m.profile]),
  );
  const myDeleteApproval = pendingDelete?.approvals.find(
    (a) => a.user_id === user.id,
  );
  const canRespondDelete =
    workspace.myRole === "owner" &&
    pendingDelete &&
    myDeleteApproval?.decision !== "approved";

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={workspace.party}
          myRole={workspace.myRole}
          activeTab="members"
          memberCount={workspace.members.length}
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
                . All active owners must approve before this Party is removed.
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
                  partyId={workspace.party.id}
                  requestId={pendingDelete.request.id}
                />
              )}
            </CardContent>
          </Card>
        )}

        <PartyQrInviteCard
          partyName={workspace.party.name}
          inviteToken={workspace.party.invite_token}
        />

        <MembersManagement
          party={workspace.party}
          myRole={workspace.myRole}
          currentUserId={user.id}
          members={workspace.members}
          pendingInvitations={workspace.pendingInvitations}
        />
      </div>
    </AppShell>
  );
}

export default function PartyMembersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartyMembersContent params={params} />
    </Suspense>
  );
}
