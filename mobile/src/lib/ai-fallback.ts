import { format, subDays } from "date-fns";
import { SYSTEM_CATEGORIES } from "./validators";

export interface PersonalAiParsed {
  type: "income" | "expense";
  amountRupees: string;
  category: string;
  occurredAt: string;
  counterparty: string;
  note: string;
}

export interface PartyExpenseAiParsed {
  title: string;
  amountRupees: string;
  occurredAt: string;
  payerMode: "single" | "multiple";
  payerId: string;
  multiPayersRupees?: Record<string, string>;
  splitMethod: "equal" | "fixed";
  participantIds: string[];
  fixedSharesRupees?: Record<string, string>;
  notes: string;
}

function resolveRelativeDate(text: string, referenceDate: Date): string {
  if (text.toLowerCase().includes("yesterday")) {
    return format(subDays(referenceDate, 1), "yyyy-MM-dd");
  }
  return format(referenceDate, "yyyy-MM-dd");
}

function extractFirstAmount(text: string): string | null {
  const match = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  if (!match?.[1]) return null;
  const cleaned = match[1].replaceAll(",", "");
  return /^\d+(\.\d{1,2})?$/.test(cleaned) && Number(cleaned) > 0
    ? cleaned
    : null;
}

export function fallbackParsePersonalEntry(
  prompt: string,
  availableExpenseCategories: string[] = [...SYSTEM_CATEGORIES.expense],
  availableIncomeCategories: string[] = [...SYSTEM_CATEGORIES.income],
  referenceDate: Date = new Date(),
): PersonalAiParsed | null {
  const amount = extractFirstAmount(prompt);
  if (!amount) return null;

  const lower = prompt.toLowerCase();
  const isIncome =
    /\b(received|salary|credited|earned|freelance|refund|bonus|income|got paid)\b/.test(
      lower,
    );
  const type: "income" | "expense" = isIncome ? "income" : "expense";
  const categories = isIncome
    ? availableIncomeCategories
    : availableExpenseCategories;

  let category = categories[categories.length - 1] ?? "Other";
  if (isIncome) {
    if (lower.includes("salary")) category = "Salary";
    else if (lower.includes("freelance")) category = "Freelance";
    else if (lower.includes("refund")) category = "Refund";
    else if (lower.includes("gift")) category = "Gift";
  } else {
    if (/(coffee|chai|lunch|dinner|breakfast|food|cafe|zomato|swiggy|restaurant)/.test(lower)) {
      category = "Food & Dining";
    } else if (/(grocery|groceries|milk|vegetables|blinkit|zepto|bigbasket)/.test(lower)) {
      category = "Groceries";
    } else if (/(rent|electricity|wifi|bill|water|gas)/.test(lower)) {
      category = "Rent & Bills";
    } else if (/(uber|ola|auto|metro|cab|petrol|fuel|bus|train)/.test(lower)) {
      category = "Transport";
    } else if (/(movie|netflix|spotify|game|concert)/.test(lower)) {
      category = "Entertainment";
    }
  }

  const atMatch = prompt.match(/\b(?:at|to|from)\s+([A-Za-z0-9 &'.-]{2,40})/i);
  const counterparty = atMatch?.[1]
    ? atMatch[1].replace(/\b(today|yesterday)\b/gi, "").trim().slice(0, 80)
    : "";

  return {
    type,
    amountRupees: amount,
    category: categories.includes(category) ? category : (categories[0] ?? category),
    occurredAt: resolveRelativeDate(prompt, referenceDate),
    counterparty,
    note: prompt.trim().slice(0, 240),
  };
}

export interface RosterMemberHint {
  id: string;
  username: string;
  displayName: string;
}

export function fallbackParsePartyExpense(
  prompt: string,
  currentUserId: string,
  members: RosterMemberHint[],
  referenceDate: Date = new Date(),
): PartyExpenseAiParsed | null {
  const amount = extractFirstAmount(prompt);
  if (!amount || members.length === 0) return null;

  const lower = prompt.toLowerCase();
  const mentioned = members.filter(
    (m) =>
      lower.includes(`@${m.username.toLowerCase()}`) ||
      lower.includes(m.username.toLowerCase()) ||
      lower.includes(m.displayName.toLowerCase()),
  );

  const participantIds =
    mentioned.length >= 2 && !/\b(everyone|all|us)\b/.test(lower)
      ? Array.from(new Set([currentUserId, ...mentioned.map((m) => m.id)]))
      : members.map((m) => m.id);

  let payerId = currentUserId;
  const paidByMatch = lower.match(/paid\s+by\s+@?([a-z0-9_]+)/i);
  if (paidByMatch?.[1]) {
    const token = paidByMatch[1].toLowerCase();
    const matched = members.find(
      (m) =>
        m.username.toLowerCase() === token ||
        m.displayName.toLowerCase().startsWith(token),
    );
    if (matched) payerId = matched.id;
  }

  const cleanedTitle = prompt
    .replace(/(?:₹|rs\.?|inr)?\s*\d[\d,]*(?:\.\d{1,2})?/gi, "")
    .replace(/\b(paid|by|split|equally|among|everyone|all|with|today|yesterday|for)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);

  return {
    title: cleanedTitle || "Shared expense",
    amountRupees: amount,
    occurredAt: resolveRelativeDate(prompt, referenceDate),
    payerMode: "single",
    payerId,
    multiPayersRupees: {},
    splitMethod: "equal",
    participantIds,
    fixedSharesRupees: {},
    notes: prompt.trim().slice(0, 240),
  };
}
