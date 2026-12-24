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
