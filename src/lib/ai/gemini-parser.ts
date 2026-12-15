import { format } from "date-fns";
import {
  fallbackParsePartyExpense,
  fallbackParsePersonalEntry,
  type RosterMemberHint,
} from "@/lib/ai/fallback-parser";
import {
  partyExpenseAiParsedSchema,
  personalAiParsedSchema,
  type PartyExpenseAiParsed,
  type PersonalAiParsed,
} from "@/lib/ai/schemas";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

async function callGeminiJson(systemPrompt: string, userPrompt: string) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const response = await fetch(
    `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(12000),
    },
  );

  if (!response.ok) {
    throw new Error(`Gemini API returned ${response.status}`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;
  return JSON.parse(rawText) as unknown;
}

export async function parsePersonalWithAi(
  prompt: string,
  expenseCategories: string[],
  incomeCategories: string[],
): Promise<{ source: "gemini" | "fallback"; parsed: PersonalAiParsed } | null> {
  const today = format(new Date(), "yyyy-MM-dd");
  const systemPrompt = [
    "You extract personal finance transactions into strict JSON for an Indian INR ledger.",
    `Today's date is ${today}.`,
    `Allowed expense categories: ${expenseCategories.join(", ")}.`,
    `Allowed income categories: ${incomeCategories.join(", ")}.`,
    'Return ONLY a JSON object with keys: "type" ("income"|"expense"), "amountRupees" (positive decimal string without currency symbol or commas, max 2 decimals), "category" (must match one of the allowed categories), "occurredAt" (YYYY-MM-DD), "counterparty" (string, empty if unknown), "note" (concise summary string).',
  ].join("\n");

  try {
    const raw = await callGeminiJson(systemPrompt, prompt);
    if (raw) {
      const validated = personalAiParsedSchema.safeParse(raw);
      if (validated.success) {
        return { source: "gemini", parsed: validated.data };
      }
    }
  } catch (err) {
    console.warn("[AI personal parse] Falling back to local parser:", err);
  }

  const fallback = fallbackParsePersonalEntry(
    prompt,
    expenseCategories,
    incomeCategories,
  );
  return fallback ? { source: "fallback", parsed: fallback } : null;
}

export async function parsePartyExpenseWithAi(
  prompt: string,
  currentUserId: string,
  members: RosterMemberHint[],
): Promise<{ source: "gemini" | "fallback"; parsed: PartyExpenseAiParsed } | null> {
  const today = format(new Date(), "yyyy-MM-dd");
  const validMemberIds = new Set(members.map((m) => m.id));
  const rosterDescription = members
    .map(
      (m) =>
        `- id: "${m.id}", username: "@${m.username}", name: "${m.displayName}"${m.id === currentUserId ? " (THIS IS THE CURRENT USER / 'me')" : ""}`,
    )
    .join("\n");

  const systemPrompt = [
    "You extract shared group expenses into strict JSON for an Indian INR expense splitter.",
    `Today's date is ${today}.`,
    "Party members:",
    rosterDescription,
    "Rules:",
    '- Use exact member UUIDs from the list above. "me" or "I" refers to the current user.',
    '- If more than one member contributed to paying the bill (e.g. "2000 total, 1500 by me and 500 by Jade"), set payerMode="multiple" and populate multiPayersRupees as { "<userId>": "<rupees>" } summing to amountRupees; also set payerId to the largest payer UUID.',
    '- Otherwise set payerMode="single", payerId to the single payer UUID, and multiPayersRupees={}.',
    '- If specific unequal shares are given per person, set splitMethod="fixed" and populate fixedSharesRupees={ "<userId>": "<rupees>" }. Otherwise set splitMethod="equal" and fixedSharesRupees={}.',
    '- participantIds must include every member UUID sharing the cost (default to all members if the user says "everyone", "all", or doesn\'t exclude anyone).',
    'Return ONLY JSON with keys: "title", "amountRupees" (positive numeric string without commas), "occurredAt" (YYYY-MM-DD), "payerMode" ("single"|"multiple"), "payerId" (UUID), "multiPayersRupees" (object), "splitMethod" ("equal"|"fixed"), "participantIds" (UUID[]), "fixedSharesRupees" (object), "notes" (string).',
  ].join("\n");

  try {
    const raw = await callGeminiJson(systemPrompt, prompt);
    if (raw) {
      const validated = partyExpenseAiParsedSchema.safeParse(raw);
      if (validated.success) {
        const cleanedParticipants = validated.data.participantIds.filter((id) =>
          validMemberIds.has(id),
        );
        const safePayerId = validMemberIds.has(validated.data.payerId)
          ? validated.data.payerId
          : currentUserId;

        return {
          source: "gemini",
          parsed: {
            ...validated.data,
            payerId: safePayerId,
            participantIds:
              cleanedParticipants.length > 0
                ? cleanedParticipants
                : members.map((m) => m.id),
          },
        };
      }
    }
  } catch (err) {
    console.warn("[AI party parse] Falling back to local parser:", err);
  }

  const fallback = fallbackParsePartyExpense(prompt, currentUserId, members);
  return fallback ? { source: "fallback", parsed: fallback } : null;
}
