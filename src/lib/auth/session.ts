import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export interface SessionUser {
  id: string;
  email: string | null;
  user_metadata: Record<string, unknown>;
}

export interface AuthContext {
  user: SessionUser | null;
  profile: Profile | null;
}

/**
 * Fetches the verified user claims (via local JWKS verification) and their profile row.
 * Memoized per-request with React cache(), avoiding duplicate auth round-trips.
 * Mutating Server Actions still verify live session state with supabase.auth.getUser().
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    return { user: null, profile: null };
  }

  const user: SessionUser = {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    user_metadata:
      claims.user_metadata && typeof claims.user_metadata === "object"
        ? (claims.user_metadata as Record<string, unknown>)
        : {},
  };

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user,
    profile: (profile as Profile | null) ?? null,
  };
});

/** Ensures a verified authenticated session exists, else redirects to /login. */
export async function requireAuthenticatedUser(): Promise<
  AuthContext & { user: SessionUser }
> {
  const { user, profile } = await getAuthContext();
  if (!user) {
    redirect("/login");
  }
  return { user, profile };
}

/** Ensures both an authenticated session and a completed profile exist. */
export async function requireOnboardedUser(): Promise<{
  user: SessionUser;
  profile: Profile;
}> {
  const { user, profile } = await requireAuthenticatedUser();
  if (!profile) {
    redirect("/onboarding");
  }
  return { user, profile };
}
