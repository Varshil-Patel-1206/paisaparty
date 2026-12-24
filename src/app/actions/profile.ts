"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  profileFormSchema,
  type ProfileFormInput,
} from "@/lib/validators/profile";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function saveProfileAction(
  mode: "create" | "edit",
  input: ProfileFormInput,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "Your session has expired. Please sign in again." };
  }

  const parsed = profileFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const { username, displayName, defaultCurrency, timezone } = parsed.data;

  if (mode === "create") {
    const avatarUrl =
      typeof user.user_metadata?.avatar_url === "string"
        ? user.user_metadata.avatar_url
        : null;

    const { error } = await supabase.from("profiles").insert({
      id: user.id,
      username,
      display_name: displayName,
      avatar_url: avatarUrl,
      default_currency: defaultCurrency,
      timezone,
    });

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: `@${username} is already taken. Please pick another username.`,
        };
      }
      return { ok: false, error: error.message };
    }
  } else {
    const { error } = await supabase
      .from("profiles")
      .update({
        username,
        display_name: displayName,
        default_currency: defaultCurrency,
        timezone,
      })
      .eq("id", user.id);

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: `@${username} is already taken. Please pick another username.`,
        };
      }
      return { ok: false, error: error.message };
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/parties");
  revalidatePath("/onboarding");
  revalidatePath("/settings");
  return { ok: true };
}

export async function savePreferencesAction(input: {
  upiId: string;
  monthlyBudgetRupees: string;
}): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in again." };
  }

  const cleanUpi = input.upiId.trim();
  if (cleanUpi && (!cleanUpi.includes("@") || cleanUpi.length > 80)) {
    return {
      ok: false,
      error: "Enter a valid UPI ID (e.g. yourname@okaxis) or leave it blank.",
    };
  }

  let budgetPaise: number | null = null;
  const cleanBudget = input.monthlyBudgetRupees.trim();
  if (cleanBudget) {
    const parsedNum = Number(cleanBudget);
    if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
      return {
        ok: false,
        error: "Monthly budget must be a positive rupee amount.",
      };
    }
    budgetPaise = Math.round(parsedNum * 100);
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      upi_id: cleanUpi || null,
      monthly_budget_paise: budgetPaise,
    })
    .eq("id", user.id);

  if (error) {
    return {
      ok: false,
      error:
        error.code === "42703" || error.message.includes("column")
          ? "Run supabase/migrations/0012_growth_features.sql in Supabase SQL Editor to save UPI ID and budget goals."
          : error.message,
    };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath("/parties");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "Unauthorized" };

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/notifications");
  return { ok: true };
}

export async function joinPartyByTokenAction(
  token: string,
): Promise<{ ok: boolean; partyId?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "Please sign in first." };

  const { data, error } = await supabase.rpc("join_party_by_token", {
    p_token: token.trim(),
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? "Invalid or expired invite link.",
    };
  }

  revalidatePath("/parties");
  revalidatePath("/dashboard");
  return { ok: true, partyId: String(data) };
}
