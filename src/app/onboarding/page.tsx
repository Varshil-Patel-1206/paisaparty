import { Suspense } from "react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand/logo";
import { ProfileForm } from "@/components/profile/profile-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/lib/auth/session";

export const metadata = {
  title: "Complete your profile",
};

async function OnboardingContent() {
  const { user, profile } = await requireAuthenticatedUser();
  if (profile) {
    redirect("/dashboard");
  }

  const googleName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";

  const suggestedHandle = (user.email?.split("@")[0] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 20);

  return (
    <Card className="w-full max-w-lg border-[#2C402C] bg-[#121B12]/95 p-1 shadow-2xl">
      <CardHeader>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#324832] bg-[#0C130C] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#93A190]">
          <span className="size-1.5 rounded-full bg-[#357D39]" />
          <span>First-time setup</span>
        </div>
        <CardTitle className="mt-2 font-display text-2xl font-bold tracking-tight">
          Claim your @username
        </CardTitle>
        <CardDescription>
          Pick a unique lowercase handle so friends can invite you to shared
          Parties. No spreadsheet trauma required.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ProfileForm
          mode="create"
          initialValues={{
            username: suggestedHandle.length >= 3 ? suggestedHandle : "",
            displayName: googleName,
            timezone: "Asia/Kolkata",
          }}
        />
      </CardContent>
    </Card>
  );
}

export default function OnboardingPage() {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#070A07] text-[#F3F5F0]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(78,159,74,0.14),transparent_55%)]"
      />

      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </form>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="relative hidden min-h-[460px] overflow-hidden rounded-[2rem] border border-[#263626] bg-[#121B12] p-10 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
          <Image
            src="/images/money-spread.jpg"
            alt="Banknotes atmospheric texture"
            fill
            sizes="480px"
            className="object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070A07] via-[#070A07]/70 to-[#357D39]/15" />

          <div className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-[#070A07]/70 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F3F5F0]">
            <span className="size-1.5 rounded-full bg-[#357D39]" />
            <span>Step 01 · Identity</span>
          </div>

          <div className="relative z-10 space-y-3">
            <h1 className="font-display text-3xl font-extrabold uppercase leading-[1.05]">
              One handle.
              <br />
              <span className="text-[#85BB65]">Zero confusion.</span>
            </h1>
            <p className="text-sm leading-relaxed text-[#B8C3B3]">
              Your email stays hidden from group rosters—friends invite you
              using your unique @username.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center lg:col-span-7">
          <Suspense
            fallback={
              <div className="h-96 w-full max-w-lg animate-pulse rounded-3xl border border-[#263626] bg-[#121B12]" />
            }
          >
            <OnboardingContent />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
