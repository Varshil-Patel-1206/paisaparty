"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { DashboardScope } from "@/lib/analytics/insights";
import type { SummaryPeriod } from "@/lib/personal/summary";
import { cn } from "@/lib/utils";

const SCOPE_OPTIONS: Array<{ value: DashboardScope; label: string }> = [
  { value: "combined", label: "All Combined" },
  { value: "personal", label: "Personal" },
  { value: "parties", label: "Parties (My Share)" },
];

export function DashboardScopeSelector({
  currentScope,
  currentPeriod,
}: {
  currentScope: DashboardScope;
  currentPeriod: SummaryPeriod;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingScope, setPendingScope] = useState<DashboardScope | null>(null);

  const displayed = isPending && pendingScope ? pendingScope : currentScope;

  function selectScope(next: DashboardScope) {
    setPendingScope(next);
    startTransition(() => {
      const sp = new URLSearchParams();
      if (currentPeriod !== "this_month") sp.set("period", currentPeriod);
      if (next !== "combined") sp.set("scope", next);
      const qs = sp.toString();
      router.push(qs ? `/dashboard?${qs}` : "/dashboard");
    });
  }

  return (
    <div
      role="group"
      aria-label="Ledger analytics scope"
      className="inline-flex w-full items-center gap-1 rounded-2xl border border-[#243624] bg-[#0D150D] p-1 sm:w-auto sm:rounded-full"
    >
      {SCOPE_OPTIONS.map(({ value, label }) => {
        const active = value === displayed;
        return (
          <button
            key={value}
            type="button"
            disabled={isPending}
            onClick={() => selectScope(value)}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-wait sm:flex-none sm:rounded-full sm:px-4 sm:py-1.5",
              active
                ? "bg-[#EEF2E6] text-[#111B11] shadow-xs"
                : "text-[#93A190] hover:bg-[#192619] hover:text-[#F3F5F0]",
            )}
          >
            {isPending && pendingScope === value && (
              <Loader2 className="size-3 animate-spin text-[#357D39]" aria-hidden="true" />
            )}
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
