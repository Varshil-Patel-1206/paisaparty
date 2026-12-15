"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VoiceMicButton } from "@/components/ui/voice-mic-button";
import type {
  PartyExpenseAiParsed,
  PersonalAiParsed,
} from "@/lib/ai/schemas";

type SmartEntryBarProps =
  | {
      scope: "personal";
      expenseCategories: string[];
      incomeCategories: string[];
      onParsed: (parsed: PersonalAiParsed, source: "gemini" | "fallback") => void;
    }
  | {
      scope: "party";
      partyId: string;
      onParsed: (
        parsed: PartyExpenseAiParsed,
        source: "gemini" | "fallback",
      ) => void;
    };

/**
 * Natural-language + Voice AI Quick-Entry bar.
 * Pre-fills validated form fields for user review; never commits money directly.
 */
export function SmartEntryBar(props: SmartEntryBarProps) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  async function runParse(textToParse?: string) {
    const trimmed = (textToParse ?? prompt).trim();
    if (trimmed.length < 3) {
      setError("Type or speak a short description first (e.g. Coffee 180 today).");
      return;
    }

    setLoading(true);
    setError(null);
    setStatusNote(null);

    try {
      const payload =
        props.scope === "personal"
          ? {
              scope: "personal" as const,
              prompt: trimmed,
              expenseCategories: props.expenseCategories,
              incomeCategories: props.incomeCategories,
            }
          : {
              scope: "party" as const,
              partyId: props.partyId,
              prompt: trimmed,
            };

      const res = await fetch("/api/ai/parse-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not parse that description.");
        return;
      }

      if (props.scope === "personal") {
        props.onParsed(data.parsed as PersonalAiParsed, data.source);
      } else {
        props.onParsed(data.parsed as PartyExpenseAiParsed, data.source);
      }

      setStatusNote(
        data.source === "gemini"
          ? "Prefilled by Gemini AI — review & confirm below."
          : "Prefilled via smart parser — review & confirm below.",
      );
    } catch {
      setError("Network error while parsing. Please fill fields below.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#357D39]/30 bg-gradient-to-br from-[#357D39]/12 to-[#0C130C] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#85BB65]">
          <Sparkles className="size-3.5" aria-hidden="true" />
          AI Quick-Entry (Type or Speak)
        </span>
        <span className="text-[11px] text-[#93A190]">
          You review before saving
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runParse();
              }
            }}
            placeholder={
              props.scope === "personal"
                ? 'e.g. "Spent 450 on coffee at Blue Tokai yesterday"'
                : 'e.g. "Hostel bill 2000, 1500 by me, 500 by Jade"'
            }
            aria-label="AI quick entry description"
            className="pr-10 text-xs"
          />
          <div className="absolute top-1/2 right-1 -translate-y-1/2">
            <VoiceMicButton
              fieldLabel="quick entry"
              onError={setError}
              onTranscript={(spoken) => {
                const next = prompt.trim() ? `${prompt.trim()} ${spoken}` : spoken;
                setPrompt(next);
                void runParse(next);
              }}
            />
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={loading || prompt.trim().length < 3}
          onClick={() => void runParse()}
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="size-3.5" aria-hidden="true" />
          )}
          <span>Autofill</span>
        </Button>
      </div>

      {error && (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {statusNote && (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{statusNote}</span>
        </p>
      )}
    </div>
  );
}
