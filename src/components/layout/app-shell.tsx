"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  LayoutDashboard,
  Loader2,
  Settings,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/parties", label: "Parties", icon: Users },
  { href: "/notifications", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

interface AppShellProps {
  children: React.ReactNode;
  userSlot?: React.ReactNode;
}

/**
 * Dark Luxury Fintech application shell for authenticated PaisaParty routes.
 * Renders a sticky deep banknote-obsidian sidebar on desktop, bottom bar on mobile,
 * and immediate pending feedback when navigating between sections.
 */
export function AppShell({ children, userSlot }: AppShellProps) {
  const pathname = usePathname();
  const [pendingNav, setPendingNav] = useState<{
    href: string;
    fromPath: string;
  } | null>(null);

  const activePendingHref =
    pendingNav && pendingNav.fromPath === pathname ? pendingNav.href : null;

  return (
    <div className="relative flex min-h-screen overflow-x-clip bg-[#070A07] text-[#F3F5F0]">
      {/* Subtle money-green ambient corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(78,159,74,0.08),transparent_50%)]"
      />

      {activePendingHref && (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-[#357D39]/20"
        >
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#357D39]" />
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 border-r border-[#1F2D1F] bg-[#0A100A] lg:flex lg:flex-col lg:justify-between">
        <div className="flex flex-col gap-8 p-6">
          <BrandLogo href="/dashboard" />
          <nav aria-label="Primary navigation" className="flex flex-col gap-2">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                pathname === href || pathname.startsWith(`${href}/`);
              const navigatingTo = activePendingHref === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => {
                    if (!active) {
                      setPendingNav({ href, fromPath: pathname });
                    }
                  }}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]",
                    active || navigatingTo
                      ? "bg-[#EEF2E6] font-semibold text-[#111B11] shadow-[0_8px_24px_-12px_rgba(238,242,230,0.5)]"
                      : "text-[#93A190] hover:bg-[#1B281B] hover:text-[#F3F5F0]",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active || navigatingTo
                          ? "text-[#357D39]"
                          : "text-[#93A190]",
                      )}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </span>
                  {navigatingTo ? (
                    <Loader2
                      className="size-3.5 animate-spin text-[#357D39]"
                      aria-hidden="true"
                    />
                  ) : active ? (
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-[#357D39]"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>
        {userSlot && (
          <div className="border-t border-[#1F2D1F] p-5">{userSlot}</div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 sm:pb-28 lg:pb-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#1F2D1F] bg-[#070A07]/90 px-4 backdrop-blur-md lg:hidden">
          <BrandLogo href="/dashboard" className="shrink-0" />
          {userSlot && <div className="min-w-0 max-w-[54%]">{userSlot}</div>}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#202E20] bg-[#0E150E]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const navigatingTo = activePendingHref === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => {
                if (!active) {
                  setPendingNav({ href, fromPath: pathname });
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]",
                active || navigatingTo
                  ? "font-semibold text-[#85BB65]"
                  : "text-[#93A190]",
              )}
            >
              {navigatingTo ? (
                <Loader2 className="size-4 animate-spin text-[#357D39]" aria-hidden="true" />
              ) : (
                <Icon
                  className={cn(
                    "size-4",
                    active ? "text-[#357D39]" : "text-[#93A190]",
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
