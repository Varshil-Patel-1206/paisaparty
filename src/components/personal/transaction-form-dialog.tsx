"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Loader2,
  Pencil,
  Plus,
  PlusCircle,
  X,
} from "lucide-react";
import {
  createPersonalCategoryAction,
  createPersonalTransactionAction,
  updatePersonalTransactionAction,
} from "@/app/actions/transactions";
import { ReceiptScanButton } from "@/components/ai/receipt-scan-button";
import { SmartEntryBar } from "@/components/ai/smart-entry-bar";
import { Button } from "@/components/ui/button";
import { DateCalendarPicker } from "@/components/ui/date-calendar-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoiceMicButton } from "@/components/ui/voice-mic-button";
import {
  SYSTEM_CATEGORIES,
  transactionFormSchema,
  type TransactionFormInput,
  type TransactionFormValues,
} from "@/lib/validators/transaction";
import { cn } from "@/lib/utils";
import type {
  PersonalCategory,
  PersonalTransaction,
  TransactionType,
} from "@/types/database";

interface TransactionFormDialogProps {
  mode: "create" | "edit";
  transaction?: PersonalTransaction;
  customCategories: PersonalCategory[];
  defaultType?: TransactionType;
  triggerLabel?: string;
  triggerVariant?: "default" | "cream" | "outline" | "ghost" | "secondary";
  triggerSize?: "default" | "sm" | "lg" | "icon";
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function paiseToInputString(paise: number): string {
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function TransactionFormDialog({
  mode,
  transaction,
  customCategories,
  defaultType = "expense",
  triggerLabel,
  triggerVariant = "default",
  triggerSize = "default",
}: TransactionFormDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [addedCategories, setAddedCategories] = useState<PersonalCategory[]>([]);

  const localCategories = [...customCategories, ...addedCategories];

  const initialType: TransactionType = transaction?.type ?? defaultType;

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormInput, unknown, TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      type: initialType,
      amountRupees: transaction ? paiseToInputString(transaction.amount_paise) : "",
      category:
        transaction?.category ?? SYSTEM_CATEGORIES[initialType][0],
      occurredAt: transaction?.occurred_at ?? getTodayDateString(),
      counterparty: transaction?.counterparty ?? "",
      note: transaction?.note ?? "",
    },
  });

  const activeType = useWatch({ control, name: "type" }) ?? initialType;
  const selectedCategory = useWatch({ control, name: "category" }) ?? "";
  const selectedDate =
    useWatch({ control, name: "occurredAt" }) ?? getTodayDateString();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openDialog() {
    setServerError(null);
    setVoiceError(null);
    setShowNewCategory(false);
    setNewCategoryName("");
    reset({
      type: transaction?.type ?? defaultType,
      amountRupees: transaction ? paiseToInputString(transaction.amount_paise) : "",
      category:
        transaction?.category ??
        SYSTEM_CATEGORIES[transaction?.type ?? defaultType][0],
      occurredAt: transaction?.occurred_at ?? getTodayDateString(),
      counterparty: transaction?.counterparty ?? "",
      note: transaction?.note ?? "",
    });
    setOpen(true);
  }

  function handleTypeSwitch(nextType: TransactionType) {
    setValue("type", nextType, { shouldValidate: true });
    const validForNext = [
      ...SYSTEM_CATEGORIES[nextType],
      ...localCategories
        .filter((c) => c.type === nextType)
        .map((c) => c.name),
    ];
    if (!validForNext.includes(selectedCategory)) {
      setValue("category", SYSTEM_CATEGORIES[nextType][0], {
        shouldValidate: true,
      });
    }
  }

  async function handleAddCustomCategory() {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setSavingCategory(true);
    setServerError(null);

    const res = await createPersonalCategoryAction({
      type: activeType,
      name: trimmed,
    });
    setSavingCategory(false);

    if (!res.ok) {
      setServerError(res.error ?? "Could not add category.");
      return;
    }

    setAddedCategories((prev) => {
      const exists = [...customCategories, ...prev].some(
        (c) =>
          c.type === activeType &&
          c.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) return prev;
      return [
        ...prev,
        {
          id: `local-${trimmed}`,
          user_id: "",
          type: activeType,
          name: trimmed,
          created_at: new Date().toISOString(),
        },
      ];
    });
    setValue("category", trimmed, { shouldValidate: true });
    setNewCategoryName("");
    setShowNewCategory(false);
  }

  async function onSubmit(values: TransactionFormValues) {
    setServerError(null);
    const result =
      mode === "create"
        ? await createPersonalTransactionAction(values)
        : await updatePersonalTransactionAction(transaction!.id, values);

    if (!result.ok) {
      setServerError(result.error ?? "Could not save transaction.");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  const availableCategories = Array.from(
    new Set([
      ...SYSTEM_CATEGORIES[activeType],
      ...localCategories
        .filter((c) => c.type === activeType)
        .map((c) => c.name),
    ]),
  );

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        onClick={openDialog}
        aria-label={
          mode === "edit" && !triggerLabel ? "Edit transaction" : undefined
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
            aria-labelledby="tx-dialog-title"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#2C402C] bg-[#121B12] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#F3F5F0] shadow-2xl shadow-black/70 sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#223122] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#85BB65]">
                  Personal Ledger
                </p>
                <h2
                  id="tx-dialog-title"
                  className="mt-1 font-display text-xl font-bold tracking-tight text-[#F3F5F0]"
                >
                  {mode === "create"
                    ? "Add personal transaction"
                    : "Edit transaction"}
                </h2>
                <p className="mt-0.5 text-xs text-[#93A190]">
                  Strictly private to your personal ledger.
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
                      expenseCategories={[
                        ...SYSTEM_CATEGORIES.expense,
                        ...localCategories
                          .filter((c) => c.type === "expense")
                          .map((c) => c.name),
                      ]}
                      onScanned={(data) => {
                        setValue("type", "expense");
                        setValue("amountRupees", data.amountRupees);
                        setValue("occurredAt", data.occurredAt);
                        setValue("category", data.category);
                        setValue("counterparty", data.title);
                        if (data.notes) setValue("note", data.notes);
                      }}
                    />
                  </div>
                  <SmartEntryBar
                  scope="personal"
                  expenseCategories={[
                    ...SYSTEM_CATEGORIES.expense,
                    ...localCategories
                      .filter((c) => c.type === "expense")
                      .map((c) => c.name),
                  ]}
                  incomeCategories={[
                    ...SYSTEM_CATEGORIES.income,
                    ...localCategories
                      .filter((c) => c.type === "income")
                      .map((c) => c.name),
                  ]}
                  onParsed={(parsed) => {
                    setValue("type", parsed.type, { shouldValidate: true });
                    setValue("amountRupees", parsed.amountRupees, {
                      shouldValidate: true,
                    });
                    setValue("category", parsed.category, {
                      shouldValidate: true,
                    });
                    setValue("occurredAt", parsed.occurredAt, {
                      shouldValidate: true,
                    });
                    setValue("counterparty", parsed.counterparty, {
                      shouldValidate: true,
                    });
                    setValue("note", parsed.note, { shouldValidate: true });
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

              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[#263626] bg-[#0C130C] p-1">
                <button
                  type="button"
                  onClick={() => handleTypeSwitch("expense")}
                  className={cn(
                    "rounded-full py-2 text-sm font-semibold transition-all cursor-pointer",
                    activeType === "expense"
                      ? "bg-[#2C171B] text-[#FB7185] border border-[#FB7185]/35 shadow-sm"
                      : "text-[#93A190] hover:text-[#F3F5F0]",
                  )}
                >
                  Expense
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeSwitch("income")}
                  className={cn(
                    "rounded-full py-2 text-sm font-semibold transition-all cursor-pointer",
                    activeType === "income"
                      ? "bg-[#15281F] text-[#34D399] border border-[#34D399]/35 shadow-sm"
                      : "text-[#93A190] hover:text-[#F3F5F0]",
                  )}
                >
                  Income
                </button>
              </div>

              {/* Amount */}
              <div className="space-y-1.5">
                <Label htmlFor="amountRupees">Amount (INR)</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#85BB65]">
                    ₹
                  </span>
                  <Input
                    id="amountRupees"
                    inputMode="decimal"
                    placeholder="450.00"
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

              {/* Direct Visual Date Calendar */}
              <div className="space-y-1.5">
                <Label htmlFor="occurredAtPicker">Date (tap to select)</Label>
                <DateCalendarPicker
                  id="occurredAtPicker"
                  value={selectedDate}
                  onChange={(nextDate) =>
                    setValue("occurredAt", nextDate, { shouldValidate: true })
                  }
                />
                {errors.occurredAt && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.occurredAt.message}
                  </p>
                )}
              </div>

              {/* Category Pills + Custom Category */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Category</Label>
                  <button
                    type="button"
                    onClick={() => setShowNewCategory((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#85BB65] hover:text-[#357D39] cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Custom category
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {availableCategories.map((cat) => {
                    const selected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setValue("category", cat, { shouldValidate: true })
                        }
                        className={cn(
                          "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                          selected
                            ? "border-[#357D39] bg-[#357D39] text-[#F7FAF4] font-semibold shadow-sm shadow-[#357D39]/25"
                            : "border-[#263626] bg-[#0C130C] text-[#93A190] hover:border-[#456245] hover:text-[#F3F5F0]",
                        )}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {showNewCategory && (
                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder={`New ${activeType} category (e.g. Coffee)`}
                      maxLength={32}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="cream"
                      disabled={savingCategory || !newCategoryName.trim()}
                      onClick={handleAddCustomCategory}
                    >
                      {savingCategory ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        "Add"
                      )}
                    </Button>
                  </div>
                )}

                {errors.category && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.category.message}
                  </p>
                )}
              </div>

              {/* Counterparty / Organization & Description / Note with Voice Input */}
              {voiceError && (
                <p className="text-xs font-medium text-[#85BB65]">
                  {voiceError}
                </p>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="counterparty">
                  {activeType === "income"
                    ? "Organization / Received from"
                    : "Organization / Paid to"}{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (optional · tap mic to speak)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="counterparty"
                    className="pr-11"
                    placeholder={
                      activeType === "income"
                        ? "Company, client, or person"
                        : "Store, cafe, company, or landlord"
                    }
                    {...register("counterparty")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="organization name"
                      onError={setVoiceError}
                      onTranscript={(spoken) => {
                        const existing = (getValues("counterparty") ?? "").trim();
                        const next = existing ? `${existing} ${spoken}` : spoken;
                        setValue("counterparty", next.slice(0, 80), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>
                {errors.counterparty && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.counterparty.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="note">
                  Description / Note{" "}
                  <span className="text-[11px] font-normal normal-case tracking-normal text-[#93A190]">
                    (optional · tap mic to speak)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="note"
                    className="pr-11"
                    placeholder="Short description for future-you"
                    {...register("note")}
                  />
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
                    <VoiceMicButton
                      fieldLabel="description"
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
                {errors.note && (
                  <p className="text-xs font-medium text-[#FB7185]">
                    {errors.note.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#223122] pt-4">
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
                      Saving...
                    </>
                  ) : mode === "create" ? (
                    "Save transaction"
                  ) : (
                    "Update transaction"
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
