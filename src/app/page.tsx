import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Lock,
  ReceiptIndianRupee,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { MoneyAmount } from "@/components/money/money-amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const TRUST_PILLARS = [
  "Integer Paise Ledger",
  "Supabase PostgreSQL RLS",
  "Google OAuth 2.0",
  "Gemini + Voice Entry",
  "Multi-Payer Splits",
] as const;

const BENTO_FEATURES = [
  {
    icon: WalletCards,
    title: "Personal Money Ledger",
    description:
      "Private monthly income, categorized expenses, savings rate, and net cashflow separated completely from group balances.",
  },
  {
    icon: Users,
    title: "Multi-Payer Split Engine",
    description:
      "When two friends pay ₹1,500 + ₹500 on a ₹2,000 bill split 4 ways, PaisaParty reconciles every creditor and debtor cleanly.",
  },
  {
    icon: Scale,
    title: "Inspectable Math, Every Rupee",
    description:
      "Expand any member in a Party to trace Paid − Assigned Shares + Settlements with zero rounding drift down to ₹0.01.",
  },
  {
    icon: Sparkles,
    title: "Natural Language + Voice Input",
    description:
      "Speak or type a messy sentence like 'electricity bill 2000 paid 1500 by me 500 by amit' and review before saving.",
  },
] as const;

const STEPS = [
  {
    step: "01",
    variant: "cream" as const,
    title: "Track Private Cashflow",
    body: "Sign in with Google, claim your @username handle, and log personal income and daily spends inside a strictly isolated ledger.",
  },
  {
    step: "02",
    variant: "accent" as const,
    title: "Split Group Bills Fairly",
    body: "Spin up a Party for hostels, trips, or flatmates. Choose equal shares, exact fixed amounts, and single or multiple payers.",
  },
  {
    step: "03",
    variant: "dark" as const,
    title: "Settle Without Friction",
    body: "Follow minimal Who-Owes-Whom repayment steps, pay via UPI or cash, and record self-reported settlements idempotently.",
  },
] as const;

const FAQS = [
  {
    q: "Are my personal transactions ever visible to Party members?",
    a: "Never. Personal transactions and shared Party bills sit in separate tables protected by PostgreSQL Row-Level Security. Only Parties you explicitly belong to can view shared bills.",
  },
  {
    q: "How does PaisaParty handle multi-payer bills like hostel electricity?",
    a: "Switch 'Paid By' to Multiple and enter what each member contributed. Net positions use each person's exact contribution minus their assigned share—settled down to the paisa.",
  },
  {
    q: "Does PaisaParty touch my bank account or move real money?",
    a: "No. PaisaParty is a manual clarity ledger. Settle externally over UPI, cash, or bank transfer, then record the repayment inside the Party.",
  },
  {
    q: "Do voice and AI smart entry auto-save without asking?",
    a: "Never. Voice transcripts and Gemini parses always prefill the editable form preview first so you verify amounts and shares before saving.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#070A07] text-[#F3F5F0]">
      {/* Sticky Floating Navigation Pill */}
      <header className="sticky top-4 z-40 mx-auto max-w-6xl px-3 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-2 rounded-full border border-[#263626]/80 bg-[#0D130D]/85 px-3.5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:gap-4 sm:px-6">
          <BrandLogo href="/" className="shrink-0" />

          <nav
            aria-label="Primary landing navigation"
            className="hidden items-center gap-1 rounded-full border border-[#223022] bg-[#090E09]/90 p-1 text-xs font-medium md:flex"
          >
            <a
              href="#overview"
              className="rounded-full bg-gradient-to-r from-[#357D39] to-[#529B4B] px-4 py-1.5 font-semibold text-[#F7FAF4] shadow-[0_6px_18px_-4px_rgba(78,159,74,0.65)]"
            >
              Overview
            </a>
            <a
              href="#features"
              className="rounded-full px-4 py-1.5 text-[#B3BEB0] transition-colors hover:text-[#F3F5F0]"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="rounded-full px-4 py-1.5 text-[#B3BEB0] transition-colors hover:text-[#F3F5F0]"
            >
              How it works
            </a>
            <a
              href="#faq"
              className="rounded-full px-4 py-1.5 text-[#B3BEB0] transition-colors hover:text-[#F3F5F0]"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button variant="outline" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section with Swirling Money-Green Ambient Video & 3-Card Deck */}
      <section
        id="overview"
        className="relative -mt-20 overflow-hidden pt-28 pb-16 sm:pt-36 sm:pb-24"
      >
        {/* Background Video Layer */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            poster="/images/money-stacks.jpg"
            aria-hidden="true"
            className="h-full w-full scale-105 object-cover object-center opacity-75 hue-rotate-[85deg] saturate-95"
          >
            <source src="/videos/hero-ambient.mp4" type="video/mp4" />
          </video>

          {/* Atmospheric dark vignettes & soft banknote green glow */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(53,125,57,0.16),rgba(7,10,7,0.84)_62%,#070A07_92%)]" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#070A07] via-[#070A07]/85 to-transparent" />
          <div className="absolute top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#357D39]/22 blur-[120px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          {/* Floating Corner Badges (Desktop) */}
          <div className="pointer-events-none hidden lg:block">
            <div className="absolute top-6 left-4 flex items-center gap-2.5 rounded-full border border-[#2A3B2A] bg-[#0D130D]/80 px-4 py-2 text-xs text-[#C6D0C0] backdrop-blur-md">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#357D39]/25 text-[#85BB65]">
                <Scale className="size-3" aria-hidden="true" />
              </span>
              ₹0.01 Paise Math
            </div>

            <div className="absolute top-24 left-14 flex items-center gap-2.5 rounded-full border border-[#2A3B2A] bg-[#0D130D]/80 px-4 py-2 text-xs text-[#C6D0C0] backdrop-blur-md">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#357D39]/25 text-[#85BB65]">
                <Lock className="size-3" aria-hidden="true" />
              </span>
              Private RLS Ledger
            </div>

            <div className="absolute top-6 right-4 flex items-center gap-2.5 rounded-full border border-[#2A3B2A] bg-[#0D130D]/80 px-4 py-2 text-xs text-[#C6D0C0] backdrop-blur-md">
              Multi-Payer Splits
              <span className="flex size-5 items-center justify-center rounded-full bg-[#357D39]/25 text-[#85BB65]">
                <Users className="size-3" aria-hidden="true" />
              </span>
            </div>

            <div className="absolute top-24 right-14 flex items-center gap-2.5 rounded-full border border-[#2A3B2A] bg-[#0D130D]/80 px-4 py-2 text-xs text-[#C6D0C0] backdrop-blur-md">
              Gemini + Voice AI
              <span className="flex size-5 items-center justify-center rounded-full bg-[#357D39]/25 text-[#85BB65]">
                <Sparkles className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          {/* Centered Editorial Hero Copy */}
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="font-display text-4xl font-bold tracking-tight text-[#F3F5F0] sm:text-6xl sm:leading-[1.06]">
              Step Into Calm, Fair{" "}
              <span className="bg-gradient-to-r from-[#EEF2E6] via-[#85BB65] to-[#529B4B] bg-clip-text text-transparent">
                Personal &amp; Party Money
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[#B3BEB0] sm:text-base">
              Keep your private cashflow spotless while splitting shared bills,
              multi-payer expenses, and group settlements down to the exact paisa.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" className="pr-2 pl-6" asChild>
                <Link href="/login">
                  <span>Get Started</span>
                  <span className="ml-2 flex size-8 items-center justify-center rounded-full bg-[#EEF2E6] text-[#111B11]">
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href="/dashboard">Open Dashboard</Link>
              </Button>
            </div>
          </div>

          {/* 3-Card Product UI Deck */}
          <div className="mt-14 grid items-center gap-5 lg:grid-cols-12">
            {/* Left Preview Card: Personal Cashflow Categories */}
            <Card className="border-[#263626]/90 bg-[#0E150E]/90 backdrop-blur-md lg:col-span-4">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F3F5F0]">
                    Personal Ledger
                  </span>
                  <span className="text-[11px] font-medium text-[#85BB65]">
                    Private · RLS
                  </span>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      tag: "SL",
                      label: "Monthly Salary",
                      sub: "Income",
                      paise: 8500000,
                      tone: "income" as const,
                    },
                    {
                      tag: "RT",
                      label: "Hostel & Rent",
                      sub: "Housing",
                      paise: 1450000,
                      tone: "expense" as const,
                    },
                    {
                      tag: "FD",
                      label: "Groceries & Mess",
                      sub: "Daily",
                      paise: 625000,
                      tone: "expense" as const,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#1E2B1E] bg-[#090E09]/90 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#357D39]/20 font-mono text-[11px] font-bold text-[#85BB65]">
                          {item.tag}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#F3F5F0]">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-[#93A190]">
                            {item.sub}
                          </p>
                        </div>
                      </div>
                      <MoneyAmount
                        paise={item.paise}
                        tone={item.tone}
                        showSign={item.tone === "income"}
                        className="text-xs shrink-0"
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Center Elevated Featured Card: Net Cashflow + Sparkline */}
            <Card className="relative overflow-hidden border-[#357D39]/50 bg-gradient-to-b from-[#142014] to-[#0B110B] shadow-2xl shadow-black/80 lg:col-span-4 lg:-my-3">
              <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-[#357D39]/25 blur-[65px]" />
              <CardContent className="relative space-y-5 p-6">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1 rounded-full border border-[#263626] bg-[#0A100A] p-1 text-[10px] font-semibold">
                    <span className="rounded-full bg-[#EEF2E6] px-2.5 py-0.5 text-[#111B11]">
                      Overview
                    </span>
                    <span className="px-2.5 py-0.5 text-[#93A190]">Parties</span>
                    <span className="px-2.5 py-0.5 text-[#93A190]">Settled</span>
                  </div>
                  <Badge variant="settled">Live Ledger</Badge>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#93A190]">
                    Net Monthly Balance
                  </p>
                  <MoneyAmount
                    paise={6425000}
                    className="mt-1.5 text-3xl text-[#F3F5F0]"
                  />
                </div>

                {/* Glowing Spline Curve SVG */}
                <div className="rounded-2xl border border-[#203020] bg-[#080D08]/90 p-3">
                  <svg
                    viewBox="0 0 280 96"
                    className="h-24 w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient
                        id="heroCurveFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#357D39" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#357D39" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 4 76 C 36 72, 48 44, 78 52 C 108 60, 122 24, 152 34 C 182 44, 198 18, 230 28 C 250 34, 264 16, 276 14 L 276 92 L 4 92 Z"
                      fill="url(#heroCurveFill)"
                    />
                    <path
                      d="M 4 76 C 36 72, 48 44, 78 52 C 108 60, 122 24, 152 34 C 182 44, 198 18, 230 28 C 250 34, 264 16, 276 14"
                      fill="none"
                      stroke="#F3F5F0"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="152"
                      cy="34"
                      r="5"
                      fill="#357D39"
                      stroke="#EEF2E6"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#93A190]">Party Net Position</span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#85BB65]">
                    +₹1,500.00 Owed
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Right Preview Card: Hostel Multi-Payer Bill Example */}
            <Card className="border-[#263626]/90 bg-[#0E150E]/90 backdrop-blur-md lg:col-span-4">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F3F5F0]">
                    Multi-Payer Split
                  </span>
                  <Badge variant="outline">4 Members</Badge>
                </div>

                <div className="rounded-2xl border border-[#1E2B1E] bg-[#090E09]/90 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#C6D0C0]">
                      Hostel Electricity Bill
                    </span>
                    <MoneyAmount paise={200000} className="text-sm text-[#F3F5F0]" />
                  </div>
                  <p className="mt-1 text-[11px] text-[#93A190]">
                    ₹1,500 paid by @you · ₹500 paid by @amit
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-[#263626] bg-[#0A100A] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#93A190]">
                      Each Share
                    </p>
                    <MoneyAmount
                      paise={50000}
                      className="mt-1 text-sm text-[#F3F5F0]"
                    />
                  </div>
                  <div className="rounded-xl border border-[#357D39]/40 bg-[#121D12] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#85BB65]">
                      Owed to You
                    </p>
                    <MoneyAmount
                      paise={100000}
                      tone="owed"
                      showSign
                      className="mt-1 text-sm"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Trust Strip */}
      <section className="border-y border-[#1B261B] bg-[#090D09] py-7">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-center text-xs font-medium text-[#93A190]">
            Built for transparent rupee tracking across roommates, hostels, and trips
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-semibold tracking-wide text-[#C6D0C0]">
            {TRUST_PILLARS.map((pillar) => (
              <span key={pillar} className="inline-flex items-center gap-2">
                <CheckCircle2
                  className="size-3.5 text-[#529B4B]"
                  aria-hidden="true"
                />
                {pillar}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Bento Feature Grid */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
            Built For Clarity
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F3F5F0] sm:text-4xl">
            Everything Personal &amp; Shared Money Needs
          </h2>
          <p className="mt-3 text-sm text-[#B3BEB0]">
            Clean visual separation between your private monthly ledger and shared
            group bills—verified down to integer paise.
          </p>
        </div>

        {/* Wide Featured Analytics Card */}
        <Card className="mt-12 overflow-hidden border-[#263626] bg-gradient-to-br from-[#162016] via-[#101810] to-[#0B100B]">
          <CardContent className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <Badge variant="settled">Zero Rounding Drift</Badge>
              <h3 className="font-display text-2xl font-bold tracking-tight text-[#F3F5F0] sm:text-3xl">
                Tools For Fair Personal &amp; Group Tracking
              </h3>
              <p className="text-sm leading-relaxed text-[#B3BEB0]">
                Every transaction, multi-payer expense, and manual UPI repayment
                reconciles deterministically using integer paise arithmetic and
                one-click balance explanations.
              </p>
              <Button size="default" className="mt-2" asChild>
                <Link href="/login">
                  Get Started
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            <div className="rounded-3xl border border-[#243424] bg-[#0A100A]/90 p-5 lg:col-span-7">
              <div className="flex items-center justify-between text-xs text-[#93A190]">
                <span>Party Balance Trajectory</span>
                <span className="font-mono text-[#85BB65]">Reconciled · ₹0.00 diff</span>
              </div>
              <svg
                viewBox="0 0 420 150"
                className="mt-4 h-36 w-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="bentoWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#529B4B" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#529B4B" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M 8 54 C 52 54, 74 114, 118 110 C 162 106, 184 36, 232 42 C 280 48, 304 82, 344 58 C 374 40, 396 52, 412 44 L 412 142 L 8 142 Z"
                  fill="url(#bentoWave)"
                />
                <path
                  d="M 8 54 C 52 54, 74 114, 118 110 C 162 106, 184 36, 232 42 C 280 48, 304 82, 344 58 C 374 40, 396 52, 412 44"
                  fill="none"
                  stroke="#85BB65"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </CardContent>
        </Card>

        {/* 2-Column Bento Visual Cards */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Card className="border-[#263626] bg-[#101710] p-6">
            <div className="space-y-2.5">
              {[
                { name: "@you · Owner", amount: 100000, tone: "owed" as const },
                { name: "@amit · Paid ₹500", amount: 0, tone: "settled" as const },
                { name: "@rohit · Roommate", amount: -50000, tone: "owe" as const },
              ].map((member, idx) => (
                <div
                  key={member.name}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-[#223022] bg-[#0A100A] px-3.5 py-3 sm:px-4"
                  style={{ marginLeft: `${idx * 10}px` }}
                >
                  <span className="min-w-0 truncate text-xs font-semibold text-[#F3F5F0]">
                    {member.name}
                  </span>
                  <MoneyAmount
                    paise={member.amount}
                    tone={member.tone}
                    showSign={member.amount !== 0}
                    className="shrink-0 text-xs"
                  />
                </div>
              ))}
            </div>
            <h3 className="mt-6 font-display text-lg font-bold text-[#F3F5F0]">
              Who-Owes-Whom Inspection
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#93A190]">
              See minimal simplified settlement transfers plus every underlying
              expense and manual repayment behind each member&apos;s number.
            </p>
          </Card>

          <Card className="border-[#263626] bg-[#101710] p-6">
            <div className="flex h-40 flex-col items-center justify-center rounded-2xl border border-[#1E2C1E] bg-[radial-gradient(circle_at_center,rgba(53,125,57,0.25),#090E09_70%)]">
              <div className="flex size-16 items-center justify-center rounded-full border border-[#529B4B]/50 bg-[#357D39]/20 text-[#85BB65] shadow-[0_0_32px_rgba(82,155,75,0.45)]">
                <ShieldCheck className="size-8" aria-hidden="true" />
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-[#C6D0C0]">
                <Eye className="size-3.5 text-[#85BB65]" aria-hidden="true" />
                Strict User &amp; Party RLS Isolation
              </div>
            </div>
            <h3 className="mt-6 font-display text-lg font-bold text-[#F3F5F0]">
              Database-Enforced Privacy
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#93A190]">
              PostgreSQL Row-Level Security guarantees private transactions never
              leak to any Party and Party ledgers stay restricted to invited members.
            </p>
          </Card>
        </div>

        {/* 4 Core Capability Tiles */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BENTO_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="border-[#263626] bg-[#0E150E] p-5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#357D39]/20 text-[#85BB65]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-[#F3F5F0]">
                  {feat.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#93A190]">
                  {feat.description}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* How It Works (Cream, Accent Green, Dark Trio) */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
              Three Clear Steps
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F3F5F0]">
              Built For Everyday Speed &amp; Zero Drama
            </h2>
          </div>
          <Button variant="cream" asChild>
            <Link href="/login">Claim Your @username</Link>
          </Button>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((item) => (
            <Card key={item.step} variant={item.variant} className="p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] opacity-75">
                  Step {item.step}
                </span>
                <ReceiptIndianRupee className="size-4 opacity-70" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold tracking-tight">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed opacity-85">
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#85BB65]">
            Common Questions
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F3F5F0]">
            Security, Math &amp; Manual Settlements
          </h2>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {FAQS.map((item) => (
            <Card key={item.q} className="border-[#263626] bg-[#0E150E] p-5">
              <h3 className="font-display text-base font-bold text-[#F3F5F0]">
                {item.q}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#93A190]">
                {item.a}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1A241A] bg-[#050705] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#93A190] sm:flex-row sm:px-6">
          <BrandLogo href="/" />
          <p>
            Manual rupee ledger · Exact paise math · Zero real-money transfers
          </p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-[#F3F5F0]">
              Sign in
            </Link>
            <Link href="/dashboard" className="hover:text-[#F3F5F0]">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
