"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money/currency";
import { createClient } from "@/lib/supabase/server";
import {
  customCategorySchema,
  transactionFormSchema,
  type TransactionFormInput,
} from "@/lib/validators/transaction";

export interface TxActionResult {
  ok: boolean;
  error?: string;
}

const uuidSchema = z.string().uuid("Invalid transaction identifier.");

export async function createPersonalTransactionAction(
  input: TransactionFormInput,
): Promise<TxActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to record a transaction." };
  }

  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const amountPaise = parseRupeesToPaise(parsed.data.amountRupees);
  if (amountPaise <= 0) {
    return { ok: false, error: "Amount must be greater than ₹0." };
  }

  const { error } = await supabase.from("personal_transactions").insert({
    user_id: user.id,
    type: parsed.data.type,
    amount_paise: amountPaise,
    currency: "INR",
    category: parsed.data.category.trim(),
    occurred_at: parsed.data.occurredAt,
    counterparty: parsed.data.counterparty?.trim() || null,
    note: parsed.data.note?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  return { ok: true };
}

export async function updatePersonalTransactionAction(
  id: string,
  input: TransactionFormInput,
): Promise<TxActionResult> {
  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    return { ok: false, error: "Invalid transaction ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to edit transactions." };
  }

  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const amountPaise = parseRupeesToPaise(parsed.data.amountRupees);
  if (amountPaise <= 0) {
    return { ok: false, error: "Amount must be greater than ₹0." };
  }

  const { data, error } = await supabase
    .from("personal_transactions")
    .update({
      type: parsed.data.type,
      amount_paise: amountPaise,
      category: parsed.data.category.trim(),
      occurred_at: parsed.data.occurredAt,
      counterparty: parsed.data.counterparty?.trim() || null,
      note: parsed.data.note?.trim() || null,
    })
    .eq("id", idCheck.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data) {
    return {
      ok: false,
      error: "Transaction not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  return { ok: true };
}

export async function toggleArchivePersonalTransactionAction(
  id: string,
  archive: boolean,
): Promise<TxActionResult> {
  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    return { ok: false, error: "Invalid transaction ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to archive transactions." };
  }

  const { data, error } = await supabase
    .from("personal_transactions")
    .update({
      archived_at: archive ? new Date().toISOString() : null,
    })
    .eq("id", idCheck.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data) {
    return {
      ok: false,
      error: "Transaction not found or you do not have permission to modify it.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  return { ok: true };
}

export async function createPersonalCategoryAction(input: {
  type: "income" | "expense";
  name: string;
}): Promise<TxActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to add a category." };
  }

  const parsed = customCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid category name.",
    };
  }

  const { error } = await supabase.from("personal_categories").insert({
    user_id: user.id,
    type: parsed.data.type,
    name: parsed.data.name.trim(),
  });

  if (error && error.code !== "23505") {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  return { ok: true };
}
