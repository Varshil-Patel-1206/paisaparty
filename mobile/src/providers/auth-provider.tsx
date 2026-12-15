import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../lib/supabase";
import type { Profile } from "../types/database";

WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractAuthParams(url: string): {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
} {
  try {
    const parsed = Linking.parse(url);
    const query = (parsed.queryParams ?? {}) as Record<string, string | undefined>;
    const hashPart = url.includes("#") ? url.split("#")[1] : "";
    const hashParams = new URLSearchParams(hashPart);

    return {
      code: query.code ?? hashParams.get("code") ?? undefined,
      accessToken: hashParams.get("access_token") ?? query.access_token ?? undefined,
      refreshToken: hashParams.get("refresh_token") ?? query.refresh_token ?? undefined,
      error:
        query.error_description ??
        query.error ??
        hashParams.get("error_description") ??
        hashParams.get("error") ??
        undefined,
    };
  } catch {
    return {};
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    setProfile((data as Profile | null) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user?.id);
  }, [loadProfile, session?.user?.id]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const {
        data: { session: initialSession },
      } = await supabase.auth.getSession();
      if (!active) return;
      setSession(initialSession);
      await loadProfile(initialSession?.user?.id);
      if (active) setLoading(false);
    }

    void bootstrap();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void loadProfile(nextSession?.user?.id);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });

    if (error || !data?.url) {
      return {
        ok: false,
        error: error?.message ?? "Unable to start Google sign-in.",
      };
    }

    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== "success" || !res.url) {
      return { ok: false, error: "Sign-in was cancelled." };
    }

    const params = extractAuthParams(res.url);
    if (params.error) {
      return { ok: false, error: params.error };
    }

    if (params.code) {
      const { data: exchanged, error: exchangeErr } =
        await supabase.auth.exchangeCodeForSession(params.code);
      if (exchangeErr) {
        return { ok: false, error: exchangeErr.message };
      }
      setSession(exchanged.session);
      await loadProfile(exchanged.user?.id);
      return { ok: true };
    }

    if (params.accessToken && params.refreshToken) {
      const { data: setRes, error: setErr } = await supabase.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      });
      if (setErr) {
        return { ok: false, error: setErr.message };
      }
      setSession(setRes.session);
      await loadProfile(setRes.user?.id);
      return { ok: true };
    }

    return { ok: false, error: "No authentication session returned." };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        refreshProfile,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}
