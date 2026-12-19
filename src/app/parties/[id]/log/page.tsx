import { Suspense } from "react";
import { notFound } from "next/navigation";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { History } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
import { PartySubnav } from "@/components/parties/party-subnav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { formatPartyActivityLabel } from "@/lib/parties/activity-label";
import { getPartyWorkspace } from "@/lib/parties/queries";

export const metadata = {
  title: "Party Activity Log",
};

async function PartyLogContent({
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

  const { party, myRole, members, activityLogs } = workspace;

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <PartySubnav
          party={party}
          myRole={myRole}
          activeTab="log"
          memberCount={members.length}
        />

        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <div className="flex items-center gap-2">
              <History className="size-4 text-[#85BB65]" aria-hidden="true" />
              <CardTitle>Activity Log ({activityLogs.length})</CardTitle>
            </div>
            <CardDescription>
              Full timeline of expenses, settlements, approvals, and member changes.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {activityLogs.length === 0 ? (
              <p className="text-sm text-[#93A190]">No activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {activityLogs.map(({ log, actor }) => (
                  <li
                    key={log.id}
                    className="flex flex-col justify-between gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3"
                  >
                    <p className="text-sm text-[#C6D0C0]">
                      <span className="font-semibold text-[#F3F5F0]">
                        @{actor?.username ?? "system"}
                      </span>{" "}
                      {formatPartyActivityLabel(log.action, log.metadata)}
                    </p>
                    <div className="flex shrink-0 items-center gap-2 text-[11px] text-[#93A190]">
                      <span>
                        {formatDistanceToNow(new Date(log.created_at), {
                          addSuffix: true,
                        })}
                      </span>
                      <span className="text-[#455745]">·</span>
                      <span>
                        {format(parseISO(log.created_at), "dd MMM, HH:mm")}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function PartyLogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <PartyLogContent params={params} />
    </Suspense>
  );
}
