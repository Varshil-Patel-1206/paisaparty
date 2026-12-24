"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  PlusCircle,
  Scale,
  X,
} from "lucide-react";
import {
  createPartyExpenseAction,
  updatePartyExpenseAction,
} from "@/app/actions/expenses";
import { ReceiptScanButton } from "@/components/ai/receipt-scan-button";
import { SmartEntryBar } from "@/components/ai/smart-entry-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateCalendarPicker } from "@/components/ui/date-calendar-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoiceMicButton } from "@/components/ui/voice-mic-button";
import { formatPaise, parseRupeesToPaise } from "@/lib/money/currency";
import { computeEqualShares } from "@/lib/parties/ledger-math";
import type { PartyMemberWithProfile } from "@/lib/parties/queries";
import { cn } from "@/lib/utils";
import {
  partyExpenseFormSchema,
  type PartyExpenseFormInput,
  type PartyExpenseFormValues,
} from "@/lib/validators/expense";
import type {
  ExpensePayer,
  ExpenseShare,
  PartyExpense,
} from "@/types/database";

interface ExpenseFormDialogProps {
  mode: "create" | "edit";
  partyId: string;
  currentUserId: string;
  members: PartyMemberWithProfile[];
  expense?: PartyExpense;
  existingShares?: ExpenseShare[];
  existingPayers?: ExpensePayer[];
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  triggerSize?: "default" | "sm" | "lg" | "icon";
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function paiseToRupeeStr(paise: number): string {
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function ExpenseFormDialog({
  mode,
  partyId,
  currentUserId,
  members,
  expense,
  existingShares = [],
  existingPayers = [],
  triggerLabel,
  triggerVariant = "default",
  triggerSize = "default",
}: ExpenseFormDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const allMemberIds = members.map((m) => m.profile.id);
  const initialParticipants =
    existingShares.length > 0
      ? existingShares.map((s) => s.user_id)
      : allMemberIds;
  const initialMethod: "equal" | "fixed" =
    existingShares[0]?.split_method === "fixed" ? "fixed" : "equal";
  const initialFixedMap: Record<string, string> = {};
  for (const s of existingShares) {
    initialFixedMap[s.user_id] = paiseToRupeeStr(s.share_paise);
  }
  const initialPayerMode: "single" | "multiple" =
    existingPayers.length > 1 ? "multiple" : "single";
  const initialMultiPayersMap: Record<string, string> = {};
  for (const p of existingPayers) {
    initialMultiPayersMap[p.user_id] = paiseToRupeeStr(p.paid_paise);
  }

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PartyExpenseFormInput, unknown, PartyExpenseFormValues>({
    resolver: zodResolver(partyExpenseFormSchema),
    defaultValues: {
      partyId,
      title: expense?.title ?? "",
      amountRupees: expense ? paiseToRupeeStr(expense.total_paise) : "",
      payerMode: initialPayerMode,
      payerId: expense?.payer_id ?? currentUserId,
      multiPayersRupees: initialMultiPayersMap,
      occurredAt: expense?.occurred_at ?? todayStr(),
      notes: expense?.notes ?? "",
      splitMethod: initialMethod,
      participantIds: initialParticipants,
      fixedSharesRupees: initialFixedMap,
    },
  });

  const watchedAmount = useWatch({ control, name: "amountRupees" }) ?? "";
  const watchedPayerMode = useWatch({ control, name: "payerMode" }) ?? "single";
  const watchedMultiPayersMap =
    useWatch({ control, name: "multiPayersRupees" }) ?? {};
  const watchedDate = useWatch({ control, name: "occurredAt" }) ?? todayStr();
  const watchedMethod = useWatch({ control, name: "splitMethod" }) ?? "equal";
  const watchedParticipants =
    useWatch({ control, name: "participantIds" }) ?? initialParticipants;
  const watchedFixedMap =
    useWatch({ control, name: "fixedSharesRupees" }) ?? {};

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openDialog() {
    setServerError(null);
    setVoiceError(null);
    reset({
      partyId,
      title: expense?.title ?? "",
      amountRupees: expense ? paiseToRupeeStr(expense.total_paise) : "",
      payerMode: initialPayerMode,
      payerId: expense?.payer_id ?? currentUserId,
      multiPayersRupees: initialMultiPayersMap,
      occurredAt: expense?.occurred_at ?? todayStr(),
      notes: expense?.notes ?? "",
      splitMethod: initialMethod,
      participantIds: initialParticipants,
      fixedSharesRupees: initialFixedMap,
    });
    setOpen(true);
  }

  function toggleParticipant(uid: string) {
    const current = getValues("participantIds") ?? [];
    const next = current.includes(uid)
      ? current.filter((id) => id !== uid)
      : [...current, uid];
    setValue("participantIds", next, { shouldValidate: true });
  }

  // Live Pre-Save Share Preview
  let parsedTotalPaise: number | null = null;
  try {
    const val = parseRupeesToPaise(watchedAmount);
    if (val > 0) parsedTotalPaise = val;
  } catch {
    parsedTotalPaise = null;
  }

  const equalPreviewMap = new Map<string, number>();
  if (
    watchedMethod === "equal" &&
    parsedTotalPaise !== null &&
    watchedParticipants.length > 0
  ) {
    for (const row of computeEqualShares(parsedTotalPaise, watchedParticipants)) {
      equalPreviewMap.set(row.userId, row.sharePaise);
    }
  }

  let fixedSumPaise = 0;
  let fixedHasInvalid = false;
  if (watchedMethod === "fixed") {
    for (const uid of watchedParticipants) {
      const raw = watchedFixedMap[uid] ?? "";
      if (!raw.trim()) continue;
      try {
        fixedSumPaise += parseRupeesToPaise(raw);
      } catch {
        fixedHasInvalid = true;
      }
    }
  }

  const fixedMatchesTotal =
    watchedMethod === "fixed" &&
    parsedTotalPaise !== null &&
    !fixedHasInvalid &&
    fixedSumPaise === parsedTotalPaise;

  const canSaveFixed = watchedMethod === "equal" || fixedMatchesTotal;

  let payersSumPaise = 0;
  let payersHasInvalid = false;
  if (watchedPayerMode === "multiple") {
    for (const m of members) {
      const raw = watchedMultiPayersMap[m.profile.id] ?? "";
      if (!raw.trim()) continue;
      try {
        payersSumPaise += parseRupeesToPaise(raw);
      } catch {
        payersHasInvalid = true;
      }
    }
  }

  const payersMatchTotal =
    watchedPayerMode === "multiple" &&
    parsedTotalPaise !== null &&
    !payersHasInvalid &&
    payersSumPaise === parsedTotalPaise;

  const canSavePayers = watchedPayerMode === "single" || payersMatchTotal;

  async function onSubmit(values: PartyExpenseFormValues) {
    setServerError(null);
    const res =
      mode === "create"
        ? await createPartyExpenseAction(values)
        : await updatePartyExpenseAction(expense!.id, values);

    if (!res.ok) {
      setServerError(res.error ?? "Could not save expense.");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        onClick={openDialog}
        aria-label={
          mode === "edit" && !triggerLabel ? "Edit expense" : undefined
        }
      >
        {mode === "create" ? (
          <PlusCircle className="size-4" aria-hidden="true" />
        ) : (
          <Pencil className="size-3.5" aria-hidden="true" />
        )}
        {triggerLabel && <span>{triggerLabel}</span>}
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-dialog-title"
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#2C402C] bg-[#121B12] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#F3F5F0] shadow-2xl shadow-black/70 sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1C281C] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#85BB65]">
                  Shared Party Expense
                </p>
                <h2
                  id="expense-dialog-title"
                  className="mt-1 font-display text-xl font-bold tracking-tight text-[#F3F5F0]"
                >
                  {mode === "create" ? "Add shared expense" : "Edit expense"}
                </h2>
                <p className="mt-0.5 text-xs text-[#93A190]">
                  Exact integer paise math · Preview every member&apos;s share
                  before saving.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close dialog"
                onClick={() => setOpen(false)}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="mt-5 space-y-5"
              noValidate
            >
              {mode === "create" && (
                <div className="space-y-2.5">
                  <div className="flex justify-end">
                    <ReceiptScanButton
                      onScanned={(data) => {
                        setValue("title", data.title, { shouldValidate: true });
                        setValue("amountRupees", data.amountRupees, {
                          shouldValidate: true,
                        });
                        setValue("occurredAt", data.occurredAt, {
                          shouldValidate: true,
                        });
                        if (data.notes) {
                          setValue("notes", data.notes, { shouldValidate: true });
                        }
                      }}
                    />
                  </div>
                  <SmartEntryBar
                  scope="party"
                  partyId={partyId}
                  onParsed={(parsed) => {
                    setValue("title", parsed.title, { shouldValidate: true });
                    setValue("amountRupees", parsed.amountRupees, {
                      shouldValidate: true,
                    });
                    setValue("occurredAt", parsed.occurredAt, {
                      shouldValidate: true,
                    });
                    setValue("payerMode", parsed.payerMode, {
                      shouldValidate: true,
                    });
                    setValue("payerId", parsed.payerId, {
                      shouldValidate: true,
                    });
                    setValue(
                      "multiPayersRupees",
                      parsed.multiPayersRupees ?? {},
                      { shouldValidate: true },
                    );
                    setValue("splitMethod", parsed.splitMethod, {
                      shouldValidate: true,
                    });
                    setValue("participantIds", parsed.participantIds, {
                      shouldValidate: true,
                    });
                    setValue(
                      "fixedSharesRupees",
                      parsed.fixedSharesRupees ?? {},
                      { shouldValidate: true },
                    );
                    setValue("notes", parsed.notes, { shouldValidate: true });
                  }}
                />
                </div>
              )}

              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-[#FB7185]/35 bg-[#31151B] p-3.5 text-xs text-[#FDA4AF]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[#FB7185]"
                    aria-hidden="true"
                  />
                  <span>{serverError}</span>
                </div>
              )}

              {voiceError && (
                <p className="text-xs font-medium text-[#85BB65]">
                  {voiceError}
                </p>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="expTitle">
                  Expense Title{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (tap mic to speak)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="expTitle"
                    className="pr-11"
                    placeholder="Seafood dinner, cab to airport, villa deposit..."
                    aria-invalid={Boolean(errors.title)}
                    {...register("title")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="expense title"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("title") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("title", next.slice(0, 100), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>
                {errors.title && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.title.message}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="expAmount">Total Amount (INR)</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#85BB65]">
                      ₹
                    </span>
                    <Input
                      id="expAmount"
                      inputMode="decimal"
                      placeholder="1200.00"
                      className="pl-8 font-mono text-base tabular-nums"
                      aria-invalid={Boolean(errors.amountRupees)}
                      {...register("amountRupees")}
                    />
                  </div>
                  {errors.amountRupees && (
                    <p className="text-xs font-medium text-[#FB7185]">
                      {errors.amountRupees.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="expPayer">Paid By</Label>
                    <div className="inline-flex rounded-full border border-[#263626] bg-[#0C130C] p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() =>
                          setValue("payerMode", "single", {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "rounded-full px-2.5 py-0.5 transition-colors cursor-pointer",
                          watchedPayerMode === "single"
                            ? "bg-[#EEF2E6] text-[#111B11]"
                            : "text-[#93A190] hover:text-[#F3F5F0]",
                        )}
                      >
                        Single
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setValue("payerMode", "multiple", {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "rounded-full px-2.5 py-0.5 transition-colors cursor-pointer",
                          watchedPayerMode === "multiple"
                            ? "bg-[#EEF2E6] text-[#111B11]"
                            : "text-[#93A190] hover:text-[#F3F5F0]",
                        )}
                      >
                        Multiple
                      </button>
                    </div>
                  </div>

                  {watchedPayerMode === "single" ? (
                    <select
                      id="expPayer"
                      className="flex h-10 w-full rounded-xl border border-[#263626] bg-[#0C130C] px-3 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60"
                      {...register("payerId")}
                    >
                      {members.map(({ profile }) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.display_name} (@{profile.username})
                          {profile.id === currentUserId ? " · You" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-xl border border-[#263626] bg-[#0E150E] px-3 py-2 text-xs text-[#93A190]">
                      Enter how much each payer contributed below.
                    </p>
                  )}
                </div>
              </div>

              {watchedPayerMode === "multiple" && (
                <div className="space-y-2.5 rounded-2xl border border-[#263626] bg-[#0E150E] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#F3F5F0]">
                    <span>Who paid how much?</span>
                    {parsedTotalPaise !== null &&
                      (payersMatchTotal ? (
                        <Badge variant="settled">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Exact match
                        </Badge>
                      ) : (
                        <Badge variant="expense">
                          {payersHasInvalid
                            ? "Invalid amount"
                            : `Paid ${formatPaise(payersSumPaise)} / ${formatPaise(parsedTotalPaise)}`}
                        </Badge>
                      ))}
                  </div>
                  <div className="divide-y divide-[#1C281C] rounded-xl border border-[#263626] bg-[#121B12]">
                    {members.map(({ profile }) => (
                      <div
                        key={profile.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <span className="truncate text-xs font-medium text-[#F3F5F0]">
                          {profile.display_name} (@{profile.username})
                          {profile.id === currentUserId ? " · You" : ""}
                        </span>
                        <div className="relative w-28">
                          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-[#85BB65]">
                            ₹
                          </span>
                          <Input
                            inputMode="decimal"
                            placeholder="0"
                            className="h-8 pl-6 text-right font-mono text-xs tabular-nums"
                            {...register(`multiPayersRupees.${profile.id}`)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="expDate">Date (tap to select)</Label>
                <DateCalendarPicker
                  id="expDate"
                  value={watchedDate}
                  onChange={(d) =>
                    setValue("occurredAt", d, { shouldValidate: true })
                  }
                />
              </div>

              {/* Split Method & Live Share Preview */}
              <div className="space-y-3 rounded-2xl border border-[#263626] bg-[#0E150E] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F3F5F0]">
                    <Scale className="size-4 text-[#357D39]" aria-hidden="true" />
                    <span>Split &amp; Share Preview</span>
                  </div>

                  <div className="inline-flex rounded-full border border-[#263626] bg-[#0C130C] p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        setValue("splitMethod", "equal", {
                          shouldValidate: true,
                        })
                      }
                      className={cn(
                        "rounded-full px-3 py-1 transition-colors cursor-pointer",
                        watchedMethod === "equal"
                          ? "bg-[#EEF2E6] text-[#111B11]"
                          : "text-[#93A190] hover:text-[#F3F5F0]",
                      )}
                    >
                      Equal
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setValue("splitMethod", "fixed", {
                          shouldValidate: true,
                        })
                      }
                      className={cn(
                        "rounded-full px-3 py-1 transition-colors cursor-pointer",
                        watchedMethod === "fixed"
                          ? "bg-[#EEF2E6] text-[#111B11]"
                          : "text-[#93A190] hover:text-[#F3F5F0]",
                      )}
                    >
                      Fixed amounts
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#93A190]">
                  <span>
                    {watchedParticipants.length} of {members.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setValue("participantIds", allMemberIds, {
                        shouldValidate: true,
                      })
                    }
                    className="font-semibold text-[#85BB65] hover:text-[#357D39] cursor-pointer"
                  >
                    Select all
                  </button>
                </div>

                <div className="divide-y divide-[#1C281C] rounded-xl border border-[#263626] bg-[#121B12]">
                  {members.map(({ profile }) => {
                    const checked = watchedParticipants.includes(profile.id);
                    const equalShare = equalPreviewMap.get(profile.id) ?? 0;

                    return (
                      <div
                        key={profile.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParticipant(profile.id)}
                            className="size-4 accent-[#357D39]"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F3F5F0]">
                              {profile.display_name}
                              {profile.id === currentUserId ? " (You)" : ""}
                            </p>
                            <p className="font-mono text-[11px] text-[#93A190]">
                              @{profile.username}
                            </p>
                          </div>
                        </label>

                        {!checked ? (
                          <span className="font-mono text-xs text-[#93A190]">
                            Excluded
                          </span>
                        ) : watchedMethod === "equal" ? (
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F0]">
                            {parsedTotalPaise !== null
                              ? formatPaise(equalShare)
                              : "₹—"}
                          </span>
                        ) : (
                          <div className="relative w-28">
                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-[#85BB65]">
                              ₹
                            </span>
                            <Input
                              inputMode="decimal"
                              placeholder="0"
                              className="h-8 pl-6 text-right font-mono text-xs tabular-nums"
                              {...register(`fixedSharesRupees.${profile.id}`)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {errors.participantIds && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.participantIds.message}
                  </p>
                )}

                {watchedMethod === "fixed" && parsedTotalPaise !== null && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#93A190]">
                      Entered sum:{" "}
                      <span className="font-mono font-semibold text-[#F3F5F0]">
                        {formatPaise(fixedSumPaise)}
                      </span>{" "}
                      / {formatPaise(parsedTotalPaise)}
                    </span>
                    {fixedMatchesTotal ? (
                      <Badge variant="settled">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Exact match
                      </Badge>
                    ) : (
                      <Badge variant="expense">
                        {fixedHasInvalid
                          ? "Invalid share"
                          : `Off by ${formatPaise(Math.abs(parsedTotalPaise - fixedSumPaise))}`}
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="expNotes">
                  Notes{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (optional · tap mic to speak)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="expNotes"
                    className="pr-11"
                    placeholder="Bill reference or split context"
                    {...register("notes")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="expense notes"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("notes") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("notes", next.slice(0, 240), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#1C281C] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !canSaveFixed || !canSavePayers}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      Saving...
                    </>
                  ) : mode === "create" ? (
                    "Save expense"
                  ) : (
                    "Update expense"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
