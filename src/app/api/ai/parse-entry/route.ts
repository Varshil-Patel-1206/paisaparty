import { NextResponse } from "next/server";
import { z } from "zod";
import {
  parsePartyExpenseWithAi,
  parsePersonalWithAi,
} from "@/lib/ai/gemini-parser";
import { createClient } from "@/lib/supabase/server";
import { SYSTEM_CATEGORIES } from "@/lib/validators/transaction";
import type { Profile } from "@/types/database";

const requestSchema = z.discriminatedUnion("scope", [
  z.object({
    scope: z.literal("personal"),
    prompt: z.string().trim().min(3, "Describe the transaction first.").max(400),
    expenseCategories: z.array(z.string()).optional(),
    incomeCategories: z.array(z.string()).optional(),
  }),
  z.object({
    scope: z.literal("party"),
    partyId: z.string().uuid("Invalid Party ID."),
    prompt: z.string().trim().min(3, "Describe the expense first.").max(400),
  }),
]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedBody = requestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 },
    );
  }

  if (parsedBody.data.scope === "personal") {
    const expCats =
      parsedBody.data.expenseCategories?.length
        ? parsedBody.data.expenseCategories
        : [...SYSTEM_CATEGORIES.expense];
    const incCats =
      parsedBody.data.incomeCategories?.length
        ? parsedBody.data.incomeCategories
        : [...SYSTEM_CATEGORIES.income];

    const result = await parsePersonalWithAi(
      parsedBody.data.prompt,
      expCats,
      incCats,
    );

    if (!result) {
      return NextResponse.json(
        {
          error:
            "Could not extract an amount from that description. Include a rupee amount like 450.",
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ ok: true, ...result });
  }

  // Party scope: verify active membership before exposing roster or parsing
  const { partyId, prompt } = parsedBody.data;
  const { data: myMembership } = await supabase
    .from("party_members")
    .select("id")
    .eq("party_id", partyId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!myMembership) {
    return NextResponse.json(
      { error: "You are not an active member of this Party." },
      { status: 403 },
    );
  }

  const { data: memberRows } = await supabase
    .from("party_members")
    .select(
      "profile:profiles!party_members_user_id_fkey(id, username, display_name)",
    )
    .eq("party_id", partyId)
    .eq("status", "active");

  type Row = {
    profile: Pick<Profile, "id" | "username" | "display_name"> | null;
  };
  const roster = ((memberRows as unknown as Row[]) ?? [])
    .filter((r): r is { profile: NonNullable<Row["profile"]> } =>
      Boolean(r.profile),
    )
    .map((r) => ({
      id: r.profile.id,
      username: r.profile.username,
      displayName: r.profile.display_name,
    }));

  const result = await parsePartyExpenseWithAi(prompt, user.id, roster);
  if (!result) {
    return NextResponse.json(
      {
        error:
          "Could not extract an amount from that description. Include a rupee amount like 2000.",
      },
      { status: 422 },
    );
  }

  return NextResponse.json({ ok: true, ...result });
}
