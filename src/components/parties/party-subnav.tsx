import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS } from "@/lib/parties/permissions";
import { cn } from "@/lib/utils";
import type { Party, PartyRole } from "@/types/database";

interface PartySubnavProps {
  party: Party;
  myRole: PartyRole;
  activeTab: "overview" | "expenses" | "balances" | "settlements" | "members";
  memberCount: number;
}

export function PartySubnav({
  party,
  myRole,
  activeTab,
  memberCount,
}: PartySubnavProps) {
  const tabs: Array<{
    key: PartySubnavProps["activeTab"];
    label: string;
    href: string;
    badge?: string;
  }> = [
    { key: "overview", label: "Overview", href: `/parties/${party.id}` },
    {
      key: "expenses",
      label: "Expenses",
      href: `/parties/${party.id}/expenses`,
    },
    {
      key: "balances",
      label: "Balances",
      href: `/parties/${party.id}/balances`,
    },
    {
      key: "settlements",
      label: "Settlements",
      href: `/parties/${party.id}/settlements`,
    },
    {
      key: "members",
      label: `Members (${memberCount})`,
      href: `/parties/${party.id}/members`,
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/parties"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#93A190] transition-colors hover:text-[#85BB65]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All Parties
        </Link>

        <div className="mt-2.5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F3F5F0] sm:text-4xl">
                {party.name}
              </h1>
              <Badge variant="settled">{ROLE_LABELS[myRole]}</Badge>
              <Badge variant="outline">{party.base_currency}</Badge>
              {party.status === "archived" && (
                <Badge variant="secondary">Archived</Badge>
              )}
            </div>
            {party.description && (
              <p className="mt-1.5 text-sm text-[#93A190]">
                {party.description}
              </p>
            )}
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#263626] bg-[#121B12] px-3.5 py-1.5 text-xs font-medium text-[#93A190]">
            <Users className="size-3.5 text-[#357D39]" aria-hidden="true" />
            <span>
              {memberCount} active {memberCount === 1 ? "member" : "members"}
            </span>
          </div>
        </div>
      </div>

      <nav
        aria-label="Party sections"
        className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[#1C281C] bg-[#0E150E] p-1"
      >
        {tabs.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all sm:text-sm",
                active
                  ? "bg-[#EEF2E6] font-semibold text-[#111B11] shadow-xs"
                  : "text-[#93A190] hover:text-[#F3F5F0]",
              )}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="rounded-full bg-[#357D39]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#85BB65]">
                  {tab.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
