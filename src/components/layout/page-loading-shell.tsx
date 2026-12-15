import {
  ArrowLeftRight,
  LayoutDashboard,
  Settings,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_NAV = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Transactions", icon: ArrowLeftRight },
  { label: "Parties", icon: Users },
  { label: "Settings", icon: Settings },
] as const;

function SidebarUserSkeleton() {
  return (
    <div className="flex items-center gap-2.5" aria-hidden="true">
      <Skeleton className="size-8 shrink-0 rounded-full" />
      <div className="space-y-1.5">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-3 w-16 rounded-md" />
      </div>
    </div>
  );
}

/**
 * Static AppShell frame without runtime URL hooks (safe inside Suspense fallbacks
 * and dynamic route loading.tsx files under Next.js 16 Cache Components).
 */
function AppShellSkeletonFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-[#070A07] text-[#F3F5F0]">
      <aside className="hidden w-68 shrink-0 border-r border-[#1F2D1F] bg-[#0A100A] lg:flex lg:flex-col lg:justify-between">
        <div className="flex flex-col gap-8 p-6">
          <BrandLogo href="/" />
          <div className="flex flex-col gap-2">
            {SKELETON_NAV.map(({ label, icon: Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-[#93A190]"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-[#1F2D1F] p-5">
          <SidebarUserSkeleton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-24 sm:pb-28 lg:pb-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#1F2D1F] bg-[#070A07]/90 px-4 backdrop-blur-md lg:hidden">
          <BrandLogo href="/" className="shrink-0" />
          <div className="min-w-0 max-w-[54%]">
            <SidebarUserSkeleton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Full-layout skeleton matching /dashboard cards and recent transactions.
 */
export function DashboardSkeleton() {
  return (
    <AppShellSkeletonFrame>
      <div className="space-y-8" aria-busy="true" aria-label="Loading dashboard">
        {/* Hero Vault Banner + Controls */}
        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-[#263626] bg-[#0B120B] p-5 sm:p-8 lg:flex-row lg:items-end">
          <div className="space-y-3">
            <Skeleton className="h-6 w-44 max-w-full rounded-full" />
            <div className="flex flex-wrap items-center gap-3">
              <Skeleton className="h-9 w-48 max-w-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-4 w-60 max-w-full" />
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <Skeleton className="h-20 w-full rounded-2xl sm:h-10 sm:w-64 sm:rounded-full" />
            <Skeleton className="h-10 w-full rounded-full sm:w-36" />
          </div>
        </div>

        {/* 3 KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="size-4 rounded-md" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-8 w-32" />
                <Skeleton className="h-3 w-40" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 2-Column Body */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-48" />
              </div>
              <Skeleton className="h-8 w-20" />
            </CardHeader>
            <CardContent className="divide-y divide-border/70">
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-44" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader className="space-y-1.5">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-3.5 w-32" />
              </CardHeader>
              <CardContent className="space-y-4">
                {[0, 1, 2].map((bar) => (
                  <div key={bar} className="space-y-1.5">
                    <div className="flex justify-between">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="h-3 w-14" />
                    </div>
                    <Skeleton className="h-2 w-full rounded-full" />
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-32" />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShellSkeletonFrame>
  );
}

/**
 * Full-layout skeleton matching /transactions filter bar and ledger rows.
 */
export function TransactionsSkeleton() {
  return (
    <AppShellSkeletonFrame>
      <div
        className="space-y-6"
        aria-busy="true"
        aria-label="Loading transactions"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardContent className="flex items-center justify-between p-4">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-5 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Skeleton className="h-10 lg:col-span-2" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
          <div className="flex gap-3 pt-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>

        <Card>
          <CardContent className="divide-y divide-border/70 p-0">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-4">
                  <Skeleton className="h-4 w-20" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-8 w-16" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShellSkeletonFrame>
  );
}

/**
 * Full-layout skeleton matching /settings profile & security cards.
 */
export function SettingsSkeleton() {
  return (
    <AppShellSkeletonFrame>
      <div className="space-y-6" aria-busy="true" aria-label="Loading settings">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
              <Skeleton className="h-11 w-36" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-1.5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-44" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShellSkeletonFrame>
  );
}

export function PartiesSkeleton() {
  return (
    <AppShellSkeletonFrame>
      <div className="space-y-6" aria-busy="true" aria-label="Loading parties">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
              </CardHeader>
              <CardContent className="flex justify-between">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-8 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AppShellSkeletonFrame>
  );
}

export function PartyDetailSkeleton() {
  return (
    <AppShellSkeletonFrame>
      <div
        className="space-y-6"
        aria-busy="true"
        aria-label="Loading party workspace"
      >
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      </div>
    </AppShellSkeletonFrame>
  );
}

export function PageLoadingShell() {
  return <DashboardSkeleton />;
}
