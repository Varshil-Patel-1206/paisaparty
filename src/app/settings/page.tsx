import { Suspense } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { SettingsSkeleton } from "@/components/layout/page-loading-shell";
import { BudgetUpiCard } from "@/components/profile/budget-upi-card";
import { ProfileForm } from "@/components/profile/profile-form";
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

export const metadata = {
  title: "Settings",
};

async function SettingsContent() {
  const { user, profile } = await requireOnboardedUser();

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-8">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2C402C] bg-[#121B12] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#93A190]">
            <span className="size-1.5 rounded-full bg-[#357D39]" />
            <span>Account</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-4xl">
            Profile &amp; Settings
          </h1>
          <p className="mt-1.5 text-sm text-[#93A190]">
            Manage how you appear in Parties and your personal ledger defaults.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="font-display text-xl">
                Identity &amp; Preferences
              </CardTitle>
              <CardDescription>
                Changes to your @username update immediately across your Parties.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileForm
                mode="edit"
                initialValues={{
                  username: profile.username,
                  displayName: profile.display_name,
                  timezone: profile.timezone,
                }}
              />
            </CardContent>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <BudgetUpiCard
              initialUpiId={profile.upi_id}
              initialBudgetPaise={profile.monthly_budget_paise}
            />
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="font-display text-lg">
                    Google Account
                  </CardTitle>
                  <Badge variant="settled">Connected</Badge>
                </div>
                <CardDescription>
                  Authenticated via Google OAuth
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-2xl border border-[#263626] bg-[#0C130C] p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#93A190]">
                    Email
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold text-[#F3F5F0]">
                    {user.email ?? "Signed in with Google"}
                  </p>
                </div>

                <div className="flex items-start gap-2.5 text-xs text-[#93A190]">
                  <ShieldCheck
                    className="mt-0.5 size-4 shrink-0 text-[#85BB65]"
                    aria-hidden="true"
                  />
                  <span>
                    Your email is never shown to other users—Party invitations
                    use your @username.
                  </span>
                </div>

                <form action="/auth/signout" method="post">
                  <Button type="submit" variant="outline" className="w-full">
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
