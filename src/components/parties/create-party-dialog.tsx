"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, PlusCircle, Users, X } from "lucide-react";
import { createPartyAction } from "@/app/actions/parties";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoiceMicButton } from "@/components/ui/voice-mic-button";
import {
  createPartySchema,
  type CreatePartyInput,
  type CreatePartyValues,
} from "@/lib/validators/party";

export function CreatePartyDialog({
  triggerLabel = "Create Party",
  triggerVariant = "default",
  triggerSize = "default",
}: {
  triggerLabel?: string;
  triggerVariant?: "default" | "cream" | "outline" | "secondary";
  triggerSize?: "default" | "sm" | "lg";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePartyInput, unknown, CreatePartyValues>({
    resolver: zodResolver(createPartySchema),
    defaultValues: { name: "", description: "" },
  });

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openModal() {
    setServerError(null);
    setVoiceError(null);
    reset({ name: "", description: "" });
    setOpen(true);
  }

  async function onSubmit(values: CreatePartyValues) {
    setServerError(null);
    const res = await createPartyAction(values);
    if (!res.ok || !res.data?.partyId) {
      setServerError(res.error ?? "Could not create Party.");
      return;
    }

    setOpen(false);
    router.push(`/parties/${res.data.partyId}`);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        onClick={openModal}
      >
        <PlusCircle className="size-4" aria-hidden="true" />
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
            aria-labelledby="create-party-title"
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#2C402C] bg-[#121B12] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#F3F5F0] shadow-2xl shadow-black/70 sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1C281C] pb-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-[#357D39]/15 text-[#85BB65]">
                  <Users className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="create-party-title"
                    className="font-display text-lg font-bold tracking-tight text-[#F3F5F0]"
                  >
                    Create a Party
                  </h2>
                  <p className="text-xs text-[#93A190]">
                    Invite-only group ledger in INR.
                  </p>
                </div>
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
              className="mt-5 space-y-4"
              noValidate
            >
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
                <Label htmlFor="partyName">Party Name</Label>
                <div className="relative">
                  <Input
                    id="partyName"
                    placeholder="Goa Weekend, Flat 402, Chai Gang..."
                    className="pr-11"
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="Party name"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("name") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("name", next.slice(0, 80), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>
                {errors.name && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partyDescription">
                  Description{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (optional)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="partyDescription"
                    placeholder="Shared villas, scooters, and seafood dinners"
                    className="pr-11"
                    {...register("description")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="Party description"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("description") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("description", next.slice(0, 240), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>
                {errors.description && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.description.message}
                  </p>
                )}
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
                      Creating...
                    </>
                  ) : (
                    "Create Party"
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
