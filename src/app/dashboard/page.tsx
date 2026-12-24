import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  ArrowRight,
  ArrowUpRight,
  Lock,
  PiggyBank,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { UserSidebarCard } from "@/components/auth/user-sidebar-card";
import { AppShell } from "@/components/layout/app-shell";
import { DashboardSkeleton } from "@/components/layout/page-loading-shell";
import { MoneyAmount } from "@/components/money/money-amount";
import { DashboardScopeSelector } from "@/components/dashboard/dashboard-scope-selector";
import { MonthlySpendChartCard } from "@/components/dashboard/monthly-spend-chart";
import { CrossPartyBalancesCard } from "@/components/parties/cross-party-balances-card";
import { PeriodSelector } from "@/components/personal/period-selector";
import { SchemaSetupAlert } from "@/components/personal/schema-setup-alert";
import { TransactionFormDialog } from "@/components/personal/transaction-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DashboardScope } from "@/lib/analytics/insights";
import { getUserDashboardInsights } from "@/lib/analytics/queries";
import { requireOnboardedUser } from "@/lib/auth/session";
import { computeBudgetProgress } from "@/lib/features/growth";
import { formatPaise } from "@/lib/money/currency";
import { getDashboardPersonalData } from "@/lib/personal/queries";
import type { SummaryPeriod } from "@/lib/personal/summary";

export const metadata = {
  title: "Dashboard",
};

const VALID_PERIODS = new Set<SummaryPeriod>([
  "this_month",
  "last_month",
  "last_90_days",
  "all_time",
]);

const VALID_SCOPES = new Set<DashboardScope>([
  "combined",
  "personal",
  "parties",
]);

function parsePeriod(raw?: string): SummaryPeriod {
  if (raw && VALID_PERIODS.has(raw as SummaryPeriod)) {
    return raw as SummaryPeriod;
  }
  return "this_month";
}

function parseScope(raw?: string): DashboardScope {
  if (raw && VALID_SCOPES.has(raw as DashboardScope)) {
    return raw as DashboardScope;
  }
  return "combined";
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; scope?: string }>;
}) {
  const { user, profile } = await requireOnboardedUser();
  const params = await searchParams;
  const period = parsePeriod(params.period);
  const scope = parseScope(params.scope);
  const [data, insights] = await Promise.all([
    getDashboardPersonalData(user.id, period),
    getUserDashboardInsights(user.id, period, scope),
  ]);

  const { summary, recentTransactions, customCategories } = data;
  const { analytics, crossParty } = insights;
  const budgetProgress = computeBudgetProgress(
    analytics.totalSpentPaise,
    profile.monthly_budget_paise,
  );
  const netTone =
    summary.netCashFlowPaise > 0
      ? "income"
      : summary.netCashFlowPaise < 0
        ? "expense"
        : "settled";

  return (
    <AppShell userSlot={<UserSidebarCard profile={profile} />}>
      <div className="space-y-8">
        {/* Cinematic 3D Video Hero Vault Header */}
        <section className="relative overflow-hidden rounded-3xl border border-[#2C402C] bg-[#0B120B] p-5 shadow-2xl shadow-black/60 sm:p-8">
          {/* 3D Architectural Geometric Cube Tunnel Video */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <video
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              poster="/images/vault-emerald.jpg"
              aria-hidden="true"
              className="h-full w-full scale-105 object-cover object-center opacity-50 hue-rotate-[95deg] saturate-95"
            >
              <source src="/videos/cubes-3d.mp4" type="video/mp4" />
            </video>
            <div className="absolute inset-0 bg-gradient-to-r from-[#070A07]/95 via-[#070A07]/82 to-[#091209]/55" />
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#070A07]/90 to-transparent" />
            <div className="absolute -top-16 right-12 h-56 w-56 rounded-full bg-[#357D39]/25 blur-[95px]" />
          </div>

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-[#357D39]/40 bg-[#0D160D]/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65] backdrop-blur-md">
                <Lock className="size-3" aria-hidden="true" />
                Your Personal Money · {data.periodLabel}
              </p>

              <div className="mt-3.5 flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#F3F5F0] sm:text-4xl">
                  Hey, {profile.display_name}
                </h1>
                <Badge variant="settled">@{profile.username}</Badge>
              </div>

              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#C6D0C0] sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="size-4 text-[#85BB65]"
                    aria-hidden="true"
                  />
                  Track your daily income & spending
                </span>
                <span className="text-[#52665A]">·</span>
                <span className="font-mono text-xs text-[#93A190]">
                  {summary.transactionCount} active{" "}
                  {summary.transactionCount === 1 ? "entry" : "entries"} in{" "}
                  {profile.default_currency}
                </span>
              </p>
            </div>

            <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <PeriodSelector current={period} />
              <TransactionFormDialog
                mode="create"
                customCategories={customCategories}
                triggerLabel="Add transaction"
              />
            </div>
          </div>
        </section>

        {!data.schemaReady && <SchemaSetupAlert message={data.schemaError} />}

        {/* Asymmetrical Summary KPI Bento with Studio Money Photography */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <Card className="relative overflow-hidden border-[#357D39]/45 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#529B4B]/65 lg:col-span-5">
            <div className="pointer-events-none absolute inset-0">
              <Image
                src="/images/money-spread.jpg"
                alt=""
                fill
                sizes="(max-width: 1024px) 100vw, 480px"
                className="object-cover object-center opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#090F09]/95 via-[#090F09]/84 to-[#0F1B0F]/60" />
            </div>

            <CardHeader className="relative z-10 flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6D0C0]">
                Your Balance
              </CardDescription>
              <span className="flex size-8 items-center justify-center rounded-full bg-[#15281F] text-[#85BB65]">
                <PiggyBank className="size-4" aria-hidden="true" />
              </span>
            </CardHeader>
            <CardContent className="relative z-10">
              <MoneyAmount
                paise={summary.netCashFlowPaise}
                tone={netTone}
                showSign
                className="text-3xl sm:text-4xl"
              />
              <p className="mt-2 text-xs text-[#B3BEB0]">
                Across {summary.transactionCount} active{" "}
                {summary.transactionCount === 1 ? "entry" : "entries"}
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden border-[#2A3D2A] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#456245] lg:col-span-3">
            <div className="pointer-events-none absolute inset-0">
              <Image
                src="/images/ledger-cards.jpg"
                alt=""
                fill
                sizes="(max-width: 1024px) 100vw, 320px"
                className="object-cover object-center opacity-40"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090F09] via-[#090F09]/82 to-[#0E160E]/65" />
            </div>

            <CardHeader className="relative z-10 flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6D0C0]">
                Earned
              </CardDescription>
              <span className="flex size-8 items-center justify-center rounded-full bg-[#15281F] text-[#34D399]">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
            </CardHeader>
            <CardContent className="relative z-10">
              <MoneyAmount
                paise={summary.incomePaise}
                tone="income"
                className="text-2xl sm:text-3xl"
              />
              <p className="mt-2 text-xs text-[#B3BEB0]">
                {data.periodLabel} personal income
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden border-[#2A3D2A] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#456245] lg:col-span-4">
            <div className="pointer-events-none absolute inset-0">
              <Image
                src="/images/vault-emerald.jpg"
                alt=""
                fill
                sizes="(max-width: 1024px) 100vw, 420px"
                className="object-cover object-right opacity-45"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#090F09]/95 via-[#090F09]/80 to-[#0E160E]/45" />
            </div>

            <CardHeader className="relative z-10 flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6D0C0]">
                Spent
              </CardDescription>
              <span className="flex size-8 items-center justify-center rounded-full bg-[#2C171B] text-[#FB7185]">
                <TrendingDown className="size-4" aria-hidden="true" />
              </span>
            </CardHeader>
            <CardContent className="relative z-10">
              <MoneyAmount
                paise={summary.expensePaise}
                tone="expense"
                className="text-2xl sm:text-3xl"
              />
              <p className="mt-2 text-xs text-[#B3BEB0]">
                Personal expenses (Parties are separate)
              </p>
            </CardContent>
          </Card>
        </div>

        {summary.transactionCount === 0 && (
          <Card className="border-[#357D39]/40 bg-[#111A11]/90">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#85BB65]">
                Quick Start Guide
              </CardDescription>
              <CardTitle className="text-base text-[#F3F5F0]">
                New to PaisaParty? Here&apos;s how it works in 3 simple steps
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm text-[#D6DFD2] sm:grid-cols-3">
              <div className="rounded-xl border border-[#243424] bg-[#0D140D] p-3">
                <p className="font-semibold text-[#F3F5F0]">1. Log personal entries</p>
                <p className="mt-1 text-xs text-[#9AA897]">
                  Click Add transaction above to record money you earn or spend.
                </p>
              </div>
              <div className="rounded-xl border border-[#243424] bg-[#0D140D] p-3">
                <p className="font-semibold text-[#F3F5F0]">2. Split group bills</p>
                <p className="mt-1 text-xs text-[#9AA897]">
                  Open Parties to split hostel, rent, or trip expenses with friends.
                </p>
              </div>
              <div className="rounded-xl border border-[#243424] bg-[#0D140D] p-3">
                <p className="font-semibold text-[#F3F5F0]">3. Approve settlements</p>
                <p className="mt-1 text-xs text-[#9AA897]">
                  Settlements stay pending until split members approve so nothing updates by mistake.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Combined Personal + Party Analytics Section */}
        <section className="space-y-4">
          {budgetProgress && (
            <Card
              className={
                budgetProgress.status === "over"
                  ? "border-[#FB7185]/45 bg-[#241216]"
                  : budgetProgress.status === "warning"
                    ? "border-amber-400/40 bg-[#1B1910]"
                    : "border-[#357D39]/40 bg-[#111A11]"
              }
            >
              <CardContent className="space-y-2.5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F3F5F0]">
                    Monthly Budget ({analytics.periodLabel})
                  </span>
                  <span
                    className={
                      budgetProgress.status === "over"
                        ? "font-bold text-[#FB7185]"
                        : budgetProgress.status === "warning"
                          ? "font-bold text-amber-300"
                          : "font-semibold text-[#85BB65]"
                    }
                  >
                    {formatPaise(budgetProgress.spentPaise)} /{" "}
                    {formatPaise(budgetProgress.budgetPaise)} (
                    {budgetProgress.percent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0A100A]">
                  <div
                    className={
                      budgetProgress.status === "over"
                        ? "h-full rounded-full bg-[#FB7185]"
                        : budgetProgress.status === "warning"
                          ? "h-full rounded-full bg-amber-400"
                          : "h-full rounded-full bg-gradient-to-r from-[#357D39] to-[#85BB65]"
                    }
                    style={{
                      width: `${Math.min(100, Math.max(3, budgetProgress.percent))}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#B3BEB0]">
                  {budgetProgress.status === "over"
                    ? `Over budget by ${formatPaise(Math.abs(budgetProgress.remainingPaise))}.`
                    : budgetProgress.status === "warning"
                      ? `Careful — ${formatPaise(budgetProgress.remainingPaise)} remaining before hitting your limit.`
                      : `${formatPaise(budgetProgress.remainingPaise)} remaining in your budget.`}
                </p>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#F3F5F0]">
                Spending &amp; Friends Overview
              </h2>
              <p className="text-xs text-[#93A190]">
                Monthly spend trends, top categories, and net balances across all Parties.
              </p>
            </div>
            <DashboardScopeSelector currentScope={scope} currentPeriod={period} />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <MonthlySpendChartCard analytics={analytics} />
            </div>
            <div className="lg:col-span-5">
              <CrossPartyBalancesCard summary={crossParty} compact />
            </div>
          </div>
        </section>

        {/* Main 2-Column Section */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Recent Transactions */}
          <Card className="overflow-hidden lg:col-span-7">
            <CardHeader className="relative flex flex-row items-center justify-between gap-2 overflow-hidden border-b border-[#1C281C] pb-4">
              <div className="pointer-events-none absolute inset-0">
                <Image
                  src="/images/money-stacks.jpg"
                  alt=""
                  fill
                  sizes="(max-width: 1024px) 100vw, 680px"
                  className="object-cover object-center opacity-15"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#121B12] via-[#121B12]/90 to-[#121B12]/75" />
              </div>

              <div className="relative z-10">
                <CardTitle>Recent transactions</CardTitle>
                <CardDescription>
                  Latest private income and expenses
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="relative z-10" asChild>
                <Link href="/transactions">
                  View all
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-5">
              {recentTransactions.length === 0 ? (
                <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#2C402C] bg-[#0C130C] px-6 py-14 text-center">
                  <div className="pointer-events-none absolute inset-0">
                    <Image
                      src="/images/ledger-cards.jpg"
                      alt=""
                      fill
                      sizes="(max-width: 1024px) 100vw, 600px"
                      className="object-cover object-center opacity-20"
                    />
                    <div className="absolute inset-0 bg-[#070A07]/75" />
                  </div>
                  <p className="relative z-10 font-display text-base font-semibold text-[#F3F5F0]">
                    Your wallet is suspiciously peaceful.
                  </p>
                  <p className="relative z-10 mt-1.5 max-w-sm text-xs text-[#B3BEB0]">
                    Log your first salary, chai, or rent entry to start tracking
                    real monthly cash flow.
                  </p>
                  <div className="relative z-10 mt-5">
                    <TransactionFormDialog
                      mode="create"
                      customCategories={customCategories}
                      triggerLabel="Log first transaction"
                      triggerVariant="cream"
                      triggerSize="sm"
                    />
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {recentTransactions.map((tx) => {
                    const isIncome = tx.type === "income";
                    return (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[#F3F5F0]">
                              {tx.counterparty || tx.note || tx.category}
                            </span>
                            <Badge variant={isIncome ? "income" : "expense"}>
                              {isIncome ? "Income" : "Expense"}
                            </Badge>
                          </div>
                          <p className="mt-1 truncate text-xs text-[#93A190]">
                            {tx.category} ·{" "}
                            {format(parseISO(tx.occurred_at), "dd MMM yyyy")}
                            {tx.note && tx.counterparty ? ` · ${tx.note}` : ""}
                          </p>
                        </div>

                        <MoneyAmount
                          paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                          tone={isIncome ? "income" : "expense"}
                          showSign
                          className="shrink-0 text-sm"
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Right Column: 3D Video Cashflow Categories + 3D Banknotes Party Shortcut */}
          <div className="space-y-6 lg:col-span-5">
            <Card className="overflow-hidden border-[#2A3D2A]">
              {/* Rotating Currency 3D Video Header Banner */}
              <div className="relative h-28 overflow-hidden border-b border-[#1C281C]">
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  poster="/images/money-stacks.jpg"
                  aria-hidden="true"
                  className="h-full w-full scale-105 object-cover object-center opacity-55"
                >
                  <source src="/videos/cash-rotate-3d.mp4" type="video/mp4" />
                </video>
                <div className="absolute inset-0 bg-gradient-to-t from-[#121B12] via-[#121B12]/70 to-[#070A07]/45" />
                <div className="relative z-10 flex h-full flex-col justify-end p-5">
                  <CardTitle className="text-lg">
                    {scope === "parties"
                      ? "Top Parties (My Share)"
                      : scope === "combined"
                        ? "Top Categories & Parties"
                        : "Top expense categories"}
                  </CardTitle>
                  <CardDescription className="text-[#C6D0C0]">
                    {data.periodLabel} spending breakdown
                  </CardDescription>
                </div>
              </div>

              <CardContent className="pt-5">
                {analytics.topCategories.length === 0 ? (
                  <p className="text-sm text-[#93A190]">
                    No spending recorded in this period for the selected ledger.
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {analytics.topCategories.slice(0, 6).map((item, idx) => (
                      <li key={item.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#F3F5F0]">
                            <span className="truncate">{item.label}</span>
                            {idx === 0 && (
                              <Badge variant="settled" className="px-1.5 py-0 text-[10px]">
                                Max
                              </Badge>
                            )}
                            {scope === "combined" && (
                              <span className="shrink-0 text-[10px] text-[#85BB65]">
                                {item.source === "party" ? "Party" : "Personal"}
                              </span>
                            )}
                            <span className="shrink-0 text-[#93A190]">
                              ({item.percentOfTotal}%)
                            </span>
                          </span>
                          <MoneyAmount
                            paise={item.totalPaise}
                            className="shrink-0 text-xs"
                          />
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C281C]">
                          <div
                            className={
                              item.source === "party"
                                ? "h-full rounded-full bg-[#EEF2E6] transition-all"
                                : "h-full rounded-full bg-gradient-to-r from-[#357D39] to-[#85BB65] transition-all"
                            }
                            style={{
                              width: `${Math.max(4, item.percentOfTotal)}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* 3D Slow-Motion Banknotes Shared Parties Vault Card */}
            <Card className="relative overflow-hidden border-[#344B34] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#529B4B]/60">
              <div className="pointer-events-none absolute inset-0">
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  poster="/images/money-spread.jpg"
                  aria-hidden="true"
                  className="h-full w-full scale-105 object-cover object-center opacity-50"
                >
                  <source src="/videos/banknotes-3d.mp4" type="video/mp4" />
                </video>
                <div className="absolute inset-0 bg-gradient-to-t from-[#070A07] via-[#070A07]/82 to-[#0E170E]/50" />
              </div>

              <CardHeader className="relative z-10 pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#85BB65]">
                    <Users className="size-4" aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em]">
                      Shared Ledgers
                    </span>
                  </div>
                  <Badge variant="settled">Active</Badge>
                </div>
                <CardTitle className="pt-2 text-lg">Shared Parties</CardTitle>
                <CardDescription className="text-[#C6D0C0]">
                  Split trips, flat rent, and group dinners without mixing them
                  into your personal ledger.
                </CardDescription>
              </CardHeader>
              <CardContent className="relative z-10 flex flex-wrap gap-2.5 pt-2">
                <Button variant="cream" size="sm" asChild>
                  <Link href="/parties">
                    Open Parties
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/transactions">
                    Full ledger
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; scope?: string }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
