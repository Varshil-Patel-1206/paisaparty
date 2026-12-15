import { Suspense } from "react";
import { notFound } from "next/navigation";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { MembersManagement } from "@/components/parties/members-management";
import { PartySubnav } from "@/components/parties/party-subnav";
import { requireOnboardedUser } from "@/lib/auth/session";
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
  const workspace = await getPartyWorkspace(id, user.id);

  if (!workspace) {
    notFound();
  }

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={workspace.party}
          myRole={workspace.myRole}
          activeTab="members"
          memberCount={workspace.members.length}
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
