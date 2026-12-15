"use client";

import { useState } from "react";
import { AlertCircle, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

interface LoginCardProps {
  initialError?: string | null;
  nextPath?: string;
}

export function LoginCard({
  initialError,
  nextPath = "/dashboard",
}: LoginCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialError ?? null,
  );

  async function handleGoogleSignIn() {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath && nextPath !== "/dashboard") {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setIsLoading(false);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to start Google sign-in right now.",
      );
      setIsLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-[#2C402C] bg-[#121B12]/95 p-2 shadow-2xl">
      <CardHeader className="space-y-2 pb-4">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#324832] bg-[#0C130C] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#93A190]">
          <span className="size-1.5 rounded-full bg-[#357D39]" />
          <span>Secure OAuth</span>
        </div>
        <CardTitle className="font-display text-2xl font-bold tracking-tight text-[#F3F5F0]">
          Welcome to PaisaParty
        </CardTitle>
        <CardDescription>
          Sign in with Google to enter your private ledger and shared Parties.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/12 p-3.5 text-sm text-rose-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Button
          type="button"
          size="lg"
          variant="cream"
          className="h-12 w-full justify-center gap-3 text-sm font-bold"
          onClick={handleGoogleSignIn}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2
              className="size-5 animate-spin text-[#357D39]"
              aria-hidden="true"
            />
          ) : (
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
          )}
          <span>
            {isLoading ? "Redirecting to Google..." : "Continue with Google"}
          </span>
        </Button>

        <div className="space-y-2.5 rounded-2xl border border-[#253525] bg-[#0C130C] p-4 text-xs text-[#93A190]">
          <div className="flex items-center gap-2.5">
            <Lock
              className="size-3.5 shrink-0 text-[#357D39]"
              aria-hidden="true"
            />
            <span>Personal income &amp; expenses stay strictly private to you.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className="size-3.5 shrink-0 text-[#357D39]"
              aria-hidden="true"
            />
            <span>No bank credentials, UPI PINs, or wallet custody required.</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
