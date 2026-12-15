"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PartyMemberWithProfile } from "@/lib/parties/queries";

interface ExpensesFiltersProps {
  partyId: string;
  members: PartyMemberWithProfile[];
  current: {
    q: string;
    payerId: string;
    archived: boolean;
  };
}

export function ExpensesFilters({
  partyId,
  members,
  current,
}: ExpensesFiltersProps) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(current.q);
  const [isPending, startTransition] = useTransition();

  function navigateWith(overrides: Record<string, string | boolean>) {
    const next = {
      q: searchText,
      payerId: current.payerId,
      archived: current.archived,
      ...overrides,
    };

    const params = new URLSearchParams();
    if (String(next.q).trim()) params.set("q", String(next.q).trim());
    if (next.payerId && next.payerId !== "all") {
      params.set("payer", String(next.payerId));
    }
    if (next.archived) params.set("archived", "1");

    const qs = params.toString();
    startTransition(() => {
      router.push(
        qs ? `/parties/${partyId}/expenses?${qs}` : `/parties/${partyId}/expenses`,
      );
    });
  }

  const hasFilters =
    Boolean(current.q) || current.payerId !== "all" || current.archived;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        navigateWith({ q: searchText });
      }}
      className="flex flex-wrap items-center gap-3 rounded-3xl border border-[#263626] bg-[#121B12] p-4"
    >
      <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#93A190]"
          aria-hidden="true"
        />
        <Input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search expense title or notes..."
          aria-label="Search party expenses"
          className="pl-10"
        />
      </div>

      <select
        aria-label="Filter by payer"
        value={current.payerId}
        onChange={(e) => navigateWith({ payerId: e.target.value })}
        className="h-10 w-full min-w-0 max-w-full rounded-xl border border-[#263626] bg-[#0C130C] px-3 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60 sm:w-auto sm:max-w-[250px]"
      >
        <option value="all">All payers</option>
        {members.map(({ profile }) => (
          <option key={profile.id} value={profile.id}>
            Paid by {profile.display_name} (@{profile.username})
          </option>
        ))}
      </select>

      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#263626] bg-[#0C130C] px-3 py-1.5 text-xs font-medium text-[#93A190] transition-colors hover:border-[#456245] hover:text-[#F3F5F0]">
        <input
          type="checkbox"
          checked={current.archived}
          onChange={(e) => navigateWith({ archived: e.target.checked })}
          className="size-3.5 accent-[#357D39]"
        />
        Show archived
      </label>

      <Button type="submit" variant="cream" size="sm" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          "Search"
        )}
      </Button>

      {hasFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearchText("");
            startTransition(() => {
              router.push(`/parties/${partyId}/expenses`);
            });
          }}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset
        </Button>
      )}
    </form>
  );
}
