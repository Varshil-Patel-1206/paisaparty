import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LoginCard } from "@/components/auth/login-card";
import { BrandLogo } from "@/components/brand/logo";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { getAuthContext } from "@/lib/auth/session";

export const metadata = {
  title: "Sign in",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { user, profile } = await getAuthContext();
  if (user) {
    redirect(profile ? "/dashboard" : "/onboarding");
  }

  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next, "/dashboard");

  return <LoginCard initialError={params.error ?? null} nextPath={nextPath} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#070A07] text-[#F3F5F0]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(78,159,74,0.14),transparent_55%)]"
      />

      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#263626] bg-[#121B12] px-4 py-1.5 text-xs font-semibold text-[#B8C3B3] transition-colors hover:border-[#357D39]/50 hover:text-[#F3F5F0]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back home
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Atmospheric Photography Left Panel */}
        <div className="relative hidden min-h-[480px] overflow-hidden rounded-[2rem] border border-[#263626] bg-[#121B12] p-10 lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
          <Image
            src="/images/money-stacks.jpg"
            alt="Stacked currency bundles in dark chiaroscuro lighting"
            fill
            sizes="600px"
            className="object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070A07] via-[#070A07]/65 to-[#357D39]/15" />

          <div className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-[#070A07]/70 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F3F5F0] backdrop-blur-sm">
            <span className="size-1.5 rounded-full bg-[#357D39]" />
            <span>PaisaParty Ledger</span>
          </div>

          <div className="relative z-10 space-y-3">
            <h1 className="font-display text-4xl font-extrabold uppercase leading-[1.02] tracking-tight text-[#F3F5F0]">
              Private ledger.
              <br />
              <span className="text-[#357D39]">Fair Parties.</span>
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-[#B8C3B3]">
              Track every rupee privately, split hostel or trip bills down to
              the exact paisa, and settle up with full transparency.
            </p>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="flex flex-col items-center justify-center lg:col-span-6">
          <Suspense
            fallback={
              <div className="h-80 w-full max-w-md animate-pulse rounded-3xl border border-[#263626] bg-[#121B12]" />
            }
          >
            <LoginContent searchParams={searchParams} />
          </Suspense>

          <p className="mt-6 max-w-sm text-center text-xs text-[#93A190]">
            PaisaParty is a manual tracking ledger and does not process bank
            transfers or provide financial advice.
          </p>
        </div>
      </main>
    </div>
  );
}
