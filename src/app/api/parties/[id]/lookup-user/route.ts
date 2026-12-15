import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformPartyAction } from "@/lib/parties/permissions";
import { createClient } from "@/lib/supabase/server";
import { usernameSchema } from "@/lib/validators/profile";
import type { Party, PartyRole } from "@/types/database";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: partyId } = await context.params;
  if (!uuidSchema.safeParse(partyId).success) {
    return NextResponse.json({ error: "Invalid Party ID." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [partyRes, memberRes] = await Promise.all([
    supabase.from("parties").select("*").eq("id", partyId).maybeSingle(),
    supabase
      .from("party_members")
      .select("role")
      .eq("party_id", partyId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  const party = partyRes.data as Party | null;
  const role = (memberRes.data?.role as PartyRole | undefined) ?? null;

  if (!party || !role || !canPerformPartyAction(party, role, "invite_members")) {
    return NextResponse.json(
      { error: "You do not have permission to invite members." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawUsername = searchParams.get("username") ?? "";
  const parsed = usernameSchema.safeParse(rawUsername);

  if (!parsed.success) {
    return NextResponse.json({
      found: false,
      reason: parsed.error.issues[0]?.message ?? "Invalid username.",
    });
  }

  const targetUsername = parsed.data;
  const { data: targetProfile, error } = await supabase
    .from("profiles")
    .select("id, username, display_name")
    .eq("username", targetUsername)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { found: false, reason: "Unable to look up username right now." },
      { status: 500 },
    );
  }

  if (!targetProfile) {
    return NextResponse.json({
      found: false,
      reason: `No registered PaisaParty user found with @${targetUsername}.`,
    });
  }

  const [existingMemberRes, existingInviteRes] = await Promise.all([
    supabase
      .from("party_members")
      .select("id")
      .eq("party_id", partyId)
      .eq("user_id", targetProfile.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("invitations")
      .select("id")
      .eq("party_id", partyId)
      .eq("invited_user_id", targetProfile.id)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  return NextResponse.json({
    found: true,
    user: {
      id: targetProfile.id,
      username: targetProfile.username,
      displayName: targetProfile.display_name,
    },
    alreadyMember: Boolean(existingMemberRes.data),
    alreadyInvited: Boolean(existingInviteRes.data),
  });
}
