import { z } from "zod";

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "all",
  "api",
  "auth",
  "coordinator",
  "dashboard",
  "help",
  "login",
  "me",
  "null",
  "onboarding",
  "owner",
  "paisaparty",
  "parties",
  "party",
  "root",
  "settings",
  "support",
  "system",
  "transactions",
  "undefined",
]);

export const SUPPORTED_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
] as const;

/** Normalizes user-entered handles (trims whitespace, strips leading `@`, lowercases). */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(
    z
      .string()
      .min(3, "Username must be at least 3 characters.")
      .max(24, "Username must be 24 characters or fewer.")
      .regex(
        /^[a-z0-9_]+$/,
        "Use only lowercase letters, numbers, and underscores.",
      )
      .refine(
        (val) => !RESERVED_USERNAMES.has(val),
        "That username is reserved. Please pick another.",
      ),
  );

export const profileFormSchema = z.object({
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required.")
    .max(60, "Display name must be 60 characters or fewer."),
  defaultCurrency: z.literal("INR"),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required.")
    .max(64, "Invalid timezone."),
});

export type ProfileFormInput = z.input<typeof profileFormSchema>;
export type ProfileFormValues = z.output<typeof profileFormSchema>;
