/**
 * Validates post-authentication redirect targets to prevent open redirects.
 */
export function getSafeNextPath(
  rawNext: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}
