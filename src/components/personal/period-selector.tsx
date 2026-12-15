"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SummaryPeriod } from "@/lib/personal/summary";

const PERIOD_OPTIONS: Array<{ value: SummaryPeriod; label: string }> = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_90_days", label: "90 days" },
  { value: "all_time", label: "All time" },
];

export function PeriodSelector({ current }: { current: SummaryPeriod }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingTarget, setPendingTarget] = useState<SummaryPeriod | null>(null);

  const displayedPeriod = isPending && pendingTarget ? pendingTarget : current;

  function handleSelect(value: SummaryPeriod) {
    setPendingTarget(value);
    startTransition(() => {
      router.push(
        value === "this_month" ? "/dashboard" : `/dashboard?period=${value}`,
      );
    });
  }

  return (
    <div
      role="group"
      aria-label="Summary period"
      className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-[#2A3C2A] bg-[#0F170F] p-1 sm:inline-flex sm:w-auto sm:flex-nowrap sm:items-center sm:rounded-full"
    >
      {PERIOD_OPTIONS.map(({ value, label }) => {
        const active = value === displayedPeriod;
        const showSpinner = isPending && pendingTarget === value;
        return (
          <button
            key={value}
            type="button"
            disabled={isPending}
            onClick={() => handleSelect(value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-wait sm:rounded-full sm:px-3.5 sm:py-1.5",
              active
                ? "bg-[#EEF2E6] text-[#111B11] shadow-xs"
                : "text-[#93A190] hover:bg-[#1B281B] hover:text-[#F3F5F0]",
            )}
          >
            {showSpinner && (
              <Loader2 className="size-3 animate-spin text-[#357D39]" aria-hidden="true" />
            )}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
