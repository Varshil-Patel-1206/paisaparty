import { NextResponse } from "next/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { format } from "date-fns";
import { z } from "zod";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { SYSTEM_CATEGORIES } from "@/lib/validators/transaction";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const requestSchema = z.object({
  imageBase64: z.string().min(20).max(8_000_000),
  mimeType: z
    .enum(["image/jpeg", "image/png", "image/webp", "image/heic"])
    .default("image/jpeg"),
  expenseCategories: z.array(z.string()).optional(),
});

const ocrResultSchema = z.object({
  title: z.string().trim().min(1).max(80),
  amountRupees: z.string().trim().regex(/^\d+(\.\d{1,2})?$/),
  occurredAt: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.string().trim().min(1).max(40),
  notes: z.string().trim().max(160).optional().default(""),
});

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  let user: { id: string } | null = null;

  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const { url, anonKey } = getSupabasePublicEnv();
    const tokenClient = createSupabaseJsClient(url, anonKey);
    const { data } = await tokenClient.auth.getUser(token);
    user = data.user;
  } else {
    const supabase = await createClient();
    const {
      data: { user: cookieUser },
    } = await supabase.auth.getUser();
    user = cookieUser;
  }

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Receipt scanning requires GEMINI_API_KEY on the server." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Upload a valid receipt image (JPEG/PNG/WebP under 6MB)." },
      { status: 400 },
    );
  }

  const categories = parsed.data.expenseCategories?.length
    ? parsed.data.expenseCategories
    : [...SYSTEM_CATEGORIES.expense];
  const today = format(new Date(), "yyyy-MM-dd");

  const systemPrompt = [
    "You extract receipt/bill details into strict JSON for an Indian INR finance app.",
    `Today's date is ${today}. If the receipt has no visible date, use ${today}.`,
    `Allowed categories: ${categories.join(", ")}.`,
    'Return ONLY a JSON object with keys: "title" (merchant or bill name, max 60 chars), "amountRupees" (final grand total as positive decimal string without ₹ or commas), "occurredAt" (YYYY-MM-DD), "category" (best match from allowed categories), "notes" (short summary of key items, max 120 chars).',
  ].join("\n");

  try {
    const cleanBase64 = parsed.data.imageBase64.replace(
      /^data:image\/[a-zA-Z+]+;base64,/,
      "",
    );

    const res = await fetch(
      `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            {
              parts: [
                { text: "Read this receipt and extract the grand total bill details." },
                {
                  inlineData: {
                    mimeType: parsed.data.mimeType,
                    data: cleanBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(18000),
      },
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: `Receipt scanner unavailable (${res.status}).` },
        { status: 502 },
      );
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "Could not read a total from that image. Try a clearer photo." },
        { status: 422 },
      );
    }

    const validated = ocrResultSchema.safeParse(JSON.parse(rawText));
    if (!validated.success) {
      return NextResponse.json(
        { error: "Receipt total was unclear. Try cropping closer to the total." },
        { status: 422 },
      );
    }

    return NextResponse.json({ ok: true, parsed: validated.data });
  } catch (err) {
    console.warn("[scan-receipt] error:", err);
    return NextResponse.json(
      { error: "Could not scan receipt right now. Please enter manually." },
      { status: 502 },
    );
  }
}
