import { Suspense } from "react";
import Link from "next/link";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { Bell, CheckCheck } from "lucide-react";
import { markAllNotificationsReadAction } from "@/app/actions/profile";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { PartyDetailSkeleton } from "@/components/layout/page-loading-shell";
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
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/types/database";

export const metadata = {
  title: "Notifications",
};

async function NotificationsContent() {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<AppNotification[]>();

  const rows = error ? [] : (data ?? []);
  const unreadCount = rows.filter((n) => !n.read_at).length;

  async function markAllAction() {
    "use server";
    await markAllNotificationsReadAction();
  }

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1C281C] pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
              <Bell className="size-3" aria-hidden="true" />
              Real-Time Alerts
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F3F5F0]">
              Notifications
            </h1>
          </div>
          {unreadCount > 0 && (
            <form action={markAllAction}>
              <Button type="submit" variant="outline" size="sm">
                <CheckCheck className="size-4" aria-hidden="true" />
                Mark all read ({unreadCount})
              </Button>
            </form>
          )}
        </div>

        <Card>
          <CardHeader className="border-b border-[#1C281C] pb-4">
            <CardTitle className="text-base">
              Recent Updates ({rows.length})
            </CardTitle>
            <CardDescription>
              Invites, shared bills, settlement confirmations, and owner votes.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#93A190]">
                You&apos;re all caught up — no notifications yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#1C281C]">
                {rows.map((n) => {
                  const content = (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F3F5F0]">
                            {n.title}
                          </span>
                          {!n.read_at && <Badge variant="settled">New</Badge>}
                        </div>
                        <p className="text-xs text-[#C6D0C0]">{n.body}</p>
                      </div>
                      <div className="shrink-0 text-right text-[11px] text-[#93A190]">
                        <p>
                          {formatDistanceToNow(new Date(n.created_at), {
                            addSuffix: true,
                          })}
                        </p>
                        <p>{format(parseISO(n.created_at), "dd MMM, HH:mm")}</p>
                      </div>
                    </div>
                  );

                  return (
                    <li
                      key={n.id}
                      className="py-3.5 first:pt-0 last:pb-0"
                    >
                      {n.party_id ? (
                        <Link
                          href={`/parties/${n.party_id}`}
                          className="block rounded-xl p-2 -mx-2 transition-colors hover:bg-[#162216]"
                        >
                          {content}
                        </Link>
                      ) : (
                        content
                      )}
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

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PartyDetailSkeleton />}>
      <NotificationsContent />
    </Suspense>
  );
}
