import { BarChart3, Flame } from "lucide-react";
import { MoneyAmount } from "@/components/money/money-amount";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SpendingAnalyticsResult } from "@/lib/analytics/insights";
import { formatPaise } from "@/lib/money/currency";

function compactRupees(paise: number): string {
  const rupees = Math.round(paise / 100);
  if (rupees === 0) return "₹0";
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(rupees >= 10000 ? 0 : 1)}k`;
  return `₹${rupees}`;
}

export function MonthlySpendChartCard({
  analytics,
}: {
  analytics: SpendingAnalyticsResult;
}) {
  const maxMonthTotal = Math.max(
    1,
    ...analytics.monthlySeries.map((m) => m.totalPaise),
  );

  const scopeTitle =
    analytics.scope === "personal"
      ? "Personal Monthly Spend"
      : analytics.scope === "parties"
        ? "Party Share Monthly Spend"
        : "Combined Monthly Spend";

  return (
    <Card className="overflow-hidden border-[#2A3D2A]">
      <CardHeader className="border-b border-[#1C281C] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-[#85BB65]" aria-hidden="true" />
            <CardTitle className="text-lg">{scopeTitle}</CardTitle>
          </div>
          {analytics.avgMonthlySpentPaise > 0 && (
            <Badge variant="outline">
              Avg {formatPaise(analytics.avgMonthlySpentPaise)} / mo
            </Badge>
          )}
        </div>
        <CardDescription>
          Last 6 months spending trend
          {analytics.scope === "combined"
            ? " (Personal + your share of Parties)"
            : analytics.scope === "parties"
              ? " (your exact share of shared bills)"
              : ""}
        </CardDescription>

        {/* Legend + Max Category Highlight */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#B3BEB0]">
            {(analytics.scope === "combined" ||
              analytics.scope === "personal") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#38A169]" />
                Personal
              </span>
            )}
            {(analytics.scope === "combined" ||
              analytics.scope === "parties") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#EEF2E6]" />
                Party Share
              </span>
            )}
          </div>

          {analytics.maxCategory && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#357D39]/40 bg-[#122014] px-3 py-1 text-[11px] font-medium text-[#D8E5D3]">
              <Flame className="size-3.5 text-[#85BB65]" aria-hidden="true" />
              <span>
                Max:{" "}
                <strong className="text-[#F3F5F0]">
                  {analytics.maxCategory.label}
                </strong>{" "}
                ({formatPaise(analytics.maxCategory.totalPaise)} ·{" "}
                {analytics.maxCategory.percentOfTotal}%)
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <div className="grid grid-cols-6 items-end gap-2 sm:gap-4">
          {analytics.monthlySeries.map((pt) => {
            const totalPct =
              pt.totalPaise > 0
                ? Math.max(8, Math.round((pt.totalPaise / maxMonthTotal) * 100))
                : 0;
            const partySharePct =
              pt.totalPaise > 0
                ? Math.round((pt.partyPaise / pt.totalPaise) * 100)
                : 0;
            const personalSharePct = 100 - partySharePct;
            const isPeak = analytics.peakMonth?.monthKey === pt.monthKey;

            return (
              <div
                key={pt.monthKey}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className={
                    isPeak
                      ? "text-[11px] font-bold text-[#85BB65]"
                      : "text-[10px] font-medium text-[#93A190]"
                  }
                >
                  {compactRupees(pt.totalPaise)}
                </span>

                <div className="flex h-36 w-full max-w-[44px] flex-col justify-end rounded-xl bg-[#0C130C] p-1">
                  {totalPct > 0 && (
                    <div
                      className="flex w-full flex-col overflow-hidden rounded-lg transition-all"
                      style={{ height: `${totalPct}%` }}
                      title={`${pt.label}: Personal ${formatPaise(pt.personalPaise)} · Party Share ${formatPaise(pt.partyPaise)}`}
                    >
                      {pt.partyPaise > 0 && (
                        <div
                          className="w-full bg-[#EEF2E6]"
                          style={{ height: `${partySharePct}%` }}
                        />
                      )}
                      {pt.personalPaise > 0 && (
                        <div
                          className="w-full bg-gradient-to-t from-[#2F855A] to-[#4ADE80]"
                          style={{ height: `${personalSharePct}%` }}
                        />
                      )}
                    </div>
                  )}
                </div>

                <span
                  className={
                    isPeak
                      ? "text-xs font-bold text-[#F3F5F0]"
                      : "text-xs font-medium text-[#93A190]"
                  }
                >
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Period total summary footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1E2C1E] bg-[#0B110B] px-4 py-3 text-xs">
          <span className="text-[#93A190]">
            {analytics.periodLabel} total spending:
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {analytics.scope === "combined" && (
              <span className="text-[#93A190]">
                Personal {formatPaise(analytics.personalSpentPaise)} · Parties{" "}
                {formatPaise(analytics.partySpentPaise)}
              </span>
            )}
            <MoneyAmount
              paise={analytics.totalSpentPaise}
              className="text-sm font-bold"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
