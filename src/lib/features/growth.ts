import { formatPaise } from "@/lib/money/currency";
import type { ExpensePayer, PartyExpense, Profile } from "@/types/database";

/**
 * Generates an Indian UPI deep link for GPay / PhonePe / Paytm / BHIM.
 * Returns null if `upiId` is blank or invalid.
 */
export function buildUpiPaymentLink(params: {
  upiId?: string | null;
  payeeName: string;
  amountPaise: number;
  note?: string;
}): string | null {
  const pa = (params.upiId ?? "").trim();
  if (!pa || !pa.includes("@") || params.amountPaise <= 0) return null;

  const am = (params.amountPaise / 100).toFixed(2);
  const qs = new URLSearchParams({
    pa,
    pn: params.payeeName.trim() || "PaisaParty",
    am,
    cu: "INR",
    tn: (params.note ?? "PaisaParty settlement").slice(0, 60),
  });
  return `upi://pay?${qs.toString()}`;
}

export function buildReminderMessage(params: {
  friendName: string;
  friendUsername: string;
  amountPaise: number;
  partyName?: string;
  upiId?: string | null;
}): string {
  const amt = formatPaise(params.amountPaise);
  const where = params.partyName ? ` for "${params.partyName}"` : " on PaisaParty";
  const upiLine =
    params.upiId && params.upiId.includes("@")
      ? `\nUPI ID: ${params.upiId.trim()}`
      : "";
  return `Hey ${params.friendName} (@${params.friendUsername}), gentle reminder that ${amt} is pending${where}.${upiLine}\nLet's settle up on PaisaParty when you're free!`;
}

export function buildWhatsAppReminderLink(params: {
  friendName: string;
  friendUsername: string;
  amountPaise: number;
  partyName?: string;
  upiId?: string | null;
}): string {
  const text = buildReminderMessage(params);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface BudgetProgressResult {
  budgetPaise: number;
  spentPaise: number;
  remainingPaise: number;
  percent: number;
  status: "ok" | "warning" | "over";
}

export function computeBudgetProgress(
  spentPaise: number,
  budgetPaise?: number | null,
): BudgetProgressResult | null {
  if (!budgetPaise || budgetPaise <= 0) return null;
  const percent = Math.round((spentPaise / budgetPaise) * 100);
  const remainingPaise = budgetPaise - spentPaise;
  const status =
    percent >= 100 ? "over" : percent >= 80 ? "warning" : "ok";

  return {
    budgetPaise,
    spentPaise,
    remainingPaise,
    percent,
    status,
  };
}

export interface PartyWrappedInsights {
  expenseCount: number;
  totalSpentPaise: number;
  averageBillPaise: number;
  activeDays: number;
  spendPerDayPaise: number;
  biggestSpender: {
    userId: string;
    displayName: string;
    username: string;
    paidPaise: number;
  } | null;
  mostFrequentPayer: {
    userId: string;
    displayName: string;
    username: string;
    billCount: number;
  } | null;
}

export function computePartyWrapped(params: {
  expenses: Pick<
    PartyExpense,
    "id" | "payer_id" | "total_paise" | "occurred_at" | "archived_at"
  >[];
  payers: Pick<ExpensePayer, "expense_id" | "user_id" | "paid_paise">[];
  profilesById: Record<
    string,
    Pick<Profile, "id" | "username" | "display_name">
  >;
}): PartyWrappedInsights {
  const active = params.expenses.filter((e) => !e.archived_at);
  if (active.length === 0) {
    return {
      expenseCount: 0,
      totalSpentPaise: 0,
      averageBillPaise: 0,
      activeDays: 0,
      spendPerDayPaise: 0,
      biggestSpender: null,
      mostFrequentPayer: null,
    };
  }

  const payersByExpense = new Map<
    string,
    Pick<ExpensePayer, "user_id" | "paid_paise">[]
  >();
  for (const p of params.payers) {
    const list = payersByExpense.get(p.expense_id) ?? [];
    list.push(p);
    payersByExpense.set(p.expense_id, list);
  }

  const totalPaidByUser = new Map<string, number>();
  const billCountByUser = new Map<string, number>();
  const dates = new Set<string>();
  let totalSpentPaise = 0;

  for (const exp of active) {
    totalSpentPaise += exp.total_paise;
    dates.add(exp.occurred_at.slice(0, 10));

    const multi = payersByExpense.get(exp.id);
    if (multi && multi.length > 0) {
      for (const m of multi) {
        totalPaidByUser.set(
          m.user_id,
          (totalPaidByUser.get(m.user_id) ?? 0) + m.paid_paise,
        );
        billCountByUser.set(
          m.user_id,
          (billCountByUser.get(m.user_id) ?? 0) + 1,
        );
      }
    } else {
      totalPaidByUser.set(
        exp.payer_id,
        (totalPaidByUser.get(exp.payer_id) ?? 0) + exp.total_paise,
      );
      billCountByUser.set(
        exp.payer_id,
        (billCountByUser.get(exp.payer_id) ?? 0) + 1,
      );
    }
  }

  const activeDays = Math.max(1, dates.size);

  let topSpenderId: string | null = null;
  let topSpenderPaise = 0;
  for (const [uid, amt] of totalPaidByUser.entries()) {
    if (amt > topSpenderPaise) {
      topSpenderId = uid;
      topSpenderPaise = amt;
    }
  }

  let topFreqId: string | null = null;
  let topFreqCount = 0;
  for (const [uid, count] of billCountByUser.entries()) {
    if (count > topFreqCount) {
      topFreqId = uid;
      topFreqCount = count;
    }
  }

  const topSpenderProf = topSpenderId
    ? params.profilesById[topSpenderId]
    : undefined;
  const topFreqProf = topFreqId ? params.profilesById[topFreqId] : undefined;

  return {
    expenseCount: active.length,
    totalSpentPaise,
    averageBillPaise: Math.round(totalSpentPaise / active.length),
    activeDays,
    spendPerDayPaise: Math.round(totalSpentPaise / activeDays),
    biggestSpender: topSpenderId
      ? {
          userId: topSpenderId,
          displayName: topSpenderProf?.display_name ?? "Member",
          username: topSpenderProf?.username ?? "member",
          paidPaise: topSpenderPaise,
        }
      : null,
    mostFrequentPayer: topFreqId
      ? {
          userId: topFreqId,
          displayName: topFreqProf?.display_name ?? "Member",
          username: topFreqProf?.username ?? "member",
          billCount: topFreqCount,
        }
      : null,
  };
}
