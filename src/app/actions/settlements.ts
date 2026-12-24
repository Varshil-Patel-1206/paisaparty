"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";
import { canPerformPartyAction } from "@/lib/parties/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  settlementFormSchema,
  type SettlementFormInput,
} from "@/lib/validators/settlement";
import type { Party, PartyRole } from "@/types/database";

export interface SettlementActionResult {
  ok: boolean;
  error?: string;
}

const uuidSchema = z.string().uuid("Invalid identifier.");

export async function recordSettlementAction(
  input: SettlementFormInput,
): Promise<SettlementActionResult> {
  const parsed = settlementFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to record a settlement." };
  }

  const [partyRes, memberRes] = await Promise.all([
    supabase
      .from("parties")
      .select("*")
      .eq("id", parsed.data.partyId)
      .maybeSingle(),
    supabase
      .from("party_members")
      .select("role")
      .eq("party_id", parsed.data.partyId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  const party = partyRes.data as Party | null;
  const role = (memberRes.data?.role as PartyRole | undefined) ?? null;

  if (
    !party ||
    !role ||
    !canPerformPartyAction(party, role, "record_settlement")
  ) {
    return {
      ok: false,
      error: "You do not have permission to record settlements in this Party.",
    };
  }

  let amountPaise: number;
  try {
    amountPaise = parseRupeesToPaise(parsed.data.amountRupees);
    if (amountPaise <= 0) {
      return { ok: false, error: "Settlement amount must be positive." };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid amount.",
    };
  }

  const { data: settlementId, error } = await supabase.rpc(
    "record_party_settlement",
    {
      p_party_id: parsed.data.partyId,
      p_payer_id: parsed.data.payerId,
      p_receiver_id: parsed.data.receiverId,
      p_amount_paise: amountPaise,
      p_settled_at: parsed.data.settledAt,
      p_note: parsed.data.note?.trim() || null,
      p_idempotency_key: parsed.data.idempotencyKey,
    },
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  // Fallback for instant receiver confirmation before migration 0011 is applied:
  // If the signed-in user IS the receiver confirming they received the money,
  // auto-confirm immediately without asking the payer.
  if (settlementId && user.id === parsed.data.receiverId) {
    try {
      const admin = createAdminClient();
      const { data: stRow } = await admin
        .from("settlements")
        .select("id, status")
        .eq("id", String(settlementId))
        .maybeSingle();

      if (stRow?.status === "pending") {
        await admin
          .from("settlements")
          .update({ status: "confirmed" })
          .eq("id", stRow.id);
        await admin
          .from("settlement_approvals")
          .delete()
          .eq("settlement_id", stRow.id);
      }
    } catch {
      // If admin client is unavailable, DB RPC 0011 handles this directly.
    }
  }

  revalidatePath(`/parties/${parsed.data.partyId}`);
  revalidatePath(`/parties/${parsed.data.partyId}/balances`);
  revalidatePath(`/parties/${parsed.data.partyId}/settlements`);
  revalidatePath("/parties");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function respondToSettlementAction(
  partyId: string,
  settlementId: string,
  approve: boolean,
): Promise<SettlementActionResult> {
  if (
    !uuidSchema.safeParse(partyId).success ||
    !uuidSchema.safeParse(settlementId).success
  ) {
    return { ok: false, error: "Invalid identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to respond to a settlement." };
  }

  const { error } = await supabase.rpc("respond_to_settlement", {
    p_settlement_id: settlementId,
    p_approve: approve,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/parties/${partyId}`);
  revalidatePath(`/parties/${partyId}/balances`);
  revalidatePath(`/parties/${partyId}/settlements`);
  return { ok: true };
}

export async function reverseSettlementAction(
  partyId: string,
  settlementId: string,
): Promise<SettlementActionResult> {
  if (
    !uuidSchema.safeParse(partyId).success ||
    !uuidSchema.safeParse(settlementId).success
  ) {
    return { ok: false, error: "Invalid identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to reverse a settlement." };
  }

  const { error } = await supabase.rpc("reverse_party_settlement", {
    p_settlement_id: settlementId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/parties/${partyId}`);
  revalidatePath(`/parties/${partyId}/balances`);
  revalidatePath(`/parties/${partyId}/settlements`);
  return { ok: true };
}
