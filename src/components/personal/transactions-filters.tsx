"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SYSTEM_CATEGORIES } from "@/lib/validators/transaction";
import type { PersonalCategory } from "@/types/database";

interface TransactionsFiltersProps {
  current: {
    type: string;
    category: string;
    from: string;
    to: string;
    q: string;
    archived: boolean;
  };
  customCategories: PersonalCategory[];
}

export function TransactionsFilters({
  current,
  customCategories,
}: TransactionsFiltersProps) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(current.q);
  const [isPending, startTransition] = useTransition();

  const allCategories = Array.from(
    new Set([
      ...SYSTEM_CATEGORIES.expense,
      ...SYSTEM_CATEGORIES.income,
      ...customCategories.map((c) => c.name),
    ]),
  ).sort((a, b) => a.localeCompare(b));

  function navigateWith(overrides: Record<string, string | boolean>) {
    const next = {
      type: current.type,
      category: current.category,
      from: current.from,
      to: current.to,
      q: searchText,
      archived: current.archived,
      ...overrides,
    };

    const params = new URLSearchParams();
    if (next.type && next.type !== "all") params.set("type", String(next.type));
    if (next.category && next.category !== "all") {
      params.set("category", String(next.category));
    }
    if (next.from) params.set("from", String(next.from));
    if (next.to) params.set("to", String(next.to));
    if (String(next.q).trim()) params.set("q", String(next.q).trim());
    if (next.archived) params.set("archived", "1");

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/transactions?${qs}` : "/transactions");
    });
  }

  const hasActiveFilters =
    current.type !== "all" ||
    current.category !== "all" ||
    Boolean(current.from) ||
    Boolean(current.to) ||
    Boolean(current.q) ||
    current.archived;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        navigateWith({ q: searchText });
      }}
      className="rounded-3xl border border-[#263626] bg-[#121B12] p-4 sm:p-5"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#93A190]"
            aria-hidden="true"
          />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search category, payee, or note..."
            aria-label="Search transactions"
            className="pl-10"
          />
        </div>

        <select
          aria-label="Filter by type"
          value={current.type}
          onChange={(e) => navigateWith({ type: e.target.value })}
          className="flex h-10 w-full rounded-xl border border-[#2A3C2A] bg-[#0C130C] px-3.5 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:border-[#357D39] focus-visible:ring-2 focus-visible:ring-[#357D39]/30"
        >
          <option value="all">All types</option>
          <option value="income">Income only</option>
          <option value="expense">Expense only</option>
        </select>

        <select
          aria-label="Filter by category"
          value={current.category}
          onChange={(e) => navigateWith({ category: e.target.value })}
          className="flex h-10 w-full rounded-xl border border-[#2A3C2A] bg-[#0C130C] px-3.5 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:border-[#357D39] focus-visible:ring-2 focus-visible:ring-[#357D39]/30"
        >
          <option value="all">All categories</option>
          {allCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <Button
          type="submit"
          variant="cream"
          className="w-full"
          disabled={isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin text-[#357D39]" aria-hidden="true" />
              Loading...
            </>
          ) : (
            "Apply search"
          )}
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#223122] pt-3">
        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <label className="flex min-w-0 flex-col gap-1 text-xs text-[#93A190] sm:flex-row sm:items-center sm:gap-2">
            <span className="font-medium uppercase tracking-wider text-[10px]">From</span>
            <Input
              type="date"
              value={current.from}
              onChange={(e) => navigateWith({ from: e.target.value })}
              className="h-9 w-full min-w-0 text-xs [color-scheme:dark] sm:h-8 sm:w-auto"
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs text-[#93A190] sm:flex-row sm:items-center sm:gap-2">
            <span className="font-medium uppercase tracking-wider text-[10px]">To</span>
            <Input
              type="date"
              value={current.to}
              onChange={(e) => navigateWith({ to: e.target.value })}
              className="h-9 w-full min-w-0 text-xs [color-scheme:dark] sm:h-8 sm:w-auto"
            />
          </label>
          <label className="col-span-2 inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-[#263626] bg-[#0C130C] px-3 py-1.5 text-xs font-medium text-[#93A190] transition-colors hover:border-[#456245] hover:text-[#F3F5F0] sm:col-auto">
            <input
              type="checkbox"
              checked={current.archived}
              onChange={(e) => navigateWith({ archived: e.target.checked })}
              className="size-3.5 rounded border-[#344B34] accent-[#357D39]"
            />
            Show archived
          </label>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchText("");
              router.push("/transactions");
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset filters
          </Button>
        )}
      </div>
    </form>
  );
}
