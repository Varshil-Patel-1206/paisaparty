import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usernameSchema } from "@/lib/validators/profile";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawUsername = searchParams.get("username") ?? "";
  const parsed = usernameSchema.safeParse(rawUsername);

  if (!parsed.success) {
    return NextResponse.json({
      available: false,
      normalized: rawUsername.trim().replace(/^@+/, "").toLowerCase(),
      reason: parsed.error.issues[0]?.message ?? "Invalid username.",
    });
  }

  const normalized = parsed.data;
  const { data: existing, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", normalized)
    .neq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("[username-check] Supabase error:", error);
    const missingTable = error.code === "42P01" || error.code === "PGRST205";

    return NextResponse.json(
      {
        available: false,
        normalized,
        reason: missingTable
          ? "Database table 'profiles' not found. Run migrations 0001 and 0002 in Supabase SQL Editor."
          : `Could not verify username (${error.code ? `${error.code}: ` : ""}${error.message}).`,
      },
      { status: 500 },
    );
  }

  if (existing) {
    return NextResponse.json({
      available: false,
      normalized,
      reason: `@${normalized} is already taken.`,
    });
  }

  return NextResponse.json({
    available: true,
    normalized,
  });
}
