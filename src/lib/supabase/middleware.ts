import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv, isSupabaseConfigured } from "./env";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/parties",
  "/onboarding",
  "/settings",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));
}

/**
 * Refreshes the Supabase auth session cookie and guards private routes.
 * Uses local JWKS verification via getClaims() to avoid an extra HTTPS
 * round-trip to Supabase Auth on every navigation and Link prefetch.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured()) {
    return response;
  }

  const { pathname, search } = request.nextUrl;
  const protectedRoute = isProtectedPath(pathname);

  // Skip Supabase work on public static/marketing routes and health checks.
  if (!protectedRoute && pathname !== "/login") {
    return response;
  }

  // Fast-path: no auth cookie present means unauthenticated in 0ms.
  if (!hasSupabaseAuthCookie(request)) {
    if (protectedRoute) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const { url, anonKey } = getSupabasePublicEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const hasValidClaims = Boolean(data?.claims?.sub);

  if (!hasValidClaims && protectedRoute) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (hasValidClaims && pathname === "/login") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}
