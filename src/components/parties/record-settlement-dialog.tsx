"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Handshake, Info, Loader2, X } from "lucide-react";
import { recordSettlementAction } from "@/app/actions/settlements";
import { Button } from "@/components/ui/button";
import { DateCalendarPicker } from "@/components/ui/date-calendar-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoiceMicButton } from "@/components/ui/voice-mic-button";
import type { PartyMemberWithProfile } from "@/lib/parties/queries";
import {
  settlementFormSchema,
  type SettlementFormInput,
  type SettlementFormValues,
} from "@/lib/validators/settlement";

interface RecordSettlementDialogProps {
  partyId: string;
  currentUserId: string;
  members: PartyMemberWithProfile[];
  defaultPayerId?: string;
  defaultReceiverId?: string;
  defaultAmountPaise?: number;
  triggerLabel?: string;
  triggerVariant?: "default" | "cream" | "outline" | "secondary";
  triggerSize?: "default" | "sm" | "lg";
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function paiseToRupeeStr(paise?: number): string {
  if (!paise || paise <= 0) return "";
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function RecordSettlementDialog({
  partyId,
  currentUserId,
  members,
  defaultPayerId,
  defaultReceiverId,
  defaultAmountPaise,
  triggerLabel = "Record settlement",
  triggerVariant = "default",
  triggerSize = "default",
}: RecordSettlementDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const fallbackPayer = defaultPayerId ?? currentUserId;
  const fallbackReceiver =
    defaultReceiverId ??
    members.find((m) => m.profile.id !== fallbackPayer)?.profile.id ??
    fallbackPayer;

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SettlementFormInput, unknown, SettlementFormValues>({
    resolver: zodResolver(settlementFormSchema),
    defaultValues: {
      partyId,
      payerId: fallbackPayer,
      receiverId: fallbackReceiver,
      amountRupees: paiseToRupeeStr(defaultAmountPaise),
      settledAt: todayStr(),
      note: "",
      idempotencyKey: "pending-key",
    },
  });

  const watchedDate = useWatch({ control, name: "settledAt" }) ?? todayStr();
  const watchedReceiverId =
    useWatch({ control, name: "receiverId" }) ?? fallbackReceiver;
  const isReceiverRecording = watchedReceiverId === currentUserId;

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
    const freshKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `set-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    reset({
      partyId,
      payerId: fallbackPayer,
      receiverId: fallbackReceiver,
      amountRupees: paiseToRupeeStr(defaultAmountPaise),
      settledAt: todayStr(),
      note: "",
      idempotencyKey: freshKey,
    });
    setOpen(true);
  }

  async function onSubmit(values: SettlementFormValues) {
    setServerError(null);
    const res = await recordSettlementAction(values);
    if (!res.ok) {
      setServerError(res.error ?? "Could not record settlement.");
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
        disabled={members.length < 2}
      >
        <Handshake className="size-4" aria-hidden="true" />
        <span>{triggerLabel}</span>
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
            aria-labelledby="settlement-dialog-title"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#2C402C] bg-[#121B12] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#F3F5F0] shadow-2xl shadow-black/70 sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1C281C] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#85BB65]">
                  Manual Repayment
                </p>
                <h2
                  id="settlement-dialog-title"
                  className="mt-1 font-display text-xl font-bold tracking-tight text-[#F3F5F0]"
                >
                  Record manual settlement
                </h2>
                <p className="mt-0.5 text-xs text-[#93A190]">
                  Logs a repayment made outside the app (UPI, cash, or bank).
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
              <input type="hidden" {...register("idempotencyKey")} />

              <div className="flex items-start gap-2.5 rounded-2xl border border-[#85BB65]/30 bg-[#121D12] p-3.5 text-xs text-[#C6D0C0]">
                <Info className="mt-0.5 size-4 shrink-0 text-[#85BB65]" aria-hidden="true" />
                {isReceiverRecording ? (
                  <span>
                    <strong className="text-[#85BB65]">
                      Instant confirmation:
                    </strong>{" "}
                    Since you are receiving this money, balances update
                    immediately without asking the payer.
                  </span>
                ) : (
                  <span>
                    Starts as{" "}
                    <strong className="text-[#F3F5F0]">
                      Pending confirmation
                    </strong>
                    . Balances update only after the receiver confirms they got
                    the money.
                  </span>
                )}
              </div>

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

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="setPayer">Who paid</Label>
                  <select
                    id="setPayer"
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
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setReceiver">Paid to</Label>
                  <select
                    id="setReceiver"
                    className="flex h-10 w-full rounded-xl border border-[#263626] bg-[#0C130C] px-3 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60"
                    {...register("receiverId")}
                  >
                    {members.map(({ profile }) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.display_name} (@{profile.username})
                        {profile.id === currentUserId ? " · You" : ""}
                      </option>
                    ))}
                  </select>
                  {errors.receiverId && (
                    <p className="text-xs font-medium text-[#FB7185]">
                      {errors.receiverId.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setAmount">Amount (INR)</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#85BB65]">
                    ₹
                  </span>
                  <Input
                    id="setAmount"
                    inputMode="decimal"
                    placeholder="400.00"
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
                <Label htmlFor="setDate">Settlement Date (tap to select)</Label>
                <DateCalendarPicker
                  id="setDate"
                  value={watchedDate}
                  onChange={(d) =>
                    setValue("settledAt", d, { shouldValidate: true })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setNote">
                  Reference / Note{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (optional · tap mic to speak)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="setNote"
                    className="pr-11"
                    placeholder="UPI transfer, cash returned..."
                    {...register("note")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="settlement note"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("note") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("note", next.slice(0, 240), {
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
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      Recording...
                    </>
                  ) : (
                    "Confirm manual settlement"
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
