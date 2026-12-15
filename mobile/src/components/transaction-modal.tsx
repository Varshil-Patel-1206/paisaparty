import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { format } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { fallbackParsePersonalEntry } from "../lib/ai-fallback";
import { parseRupeesToPaise } from "../lib/currency";
import { supabase } from "../lib/supabase";
import { SYSTEM_CATEGORIES, transactionFormSchema } from "../lib/validators";
import { colors, radius } from "../theme";
import type { PersonalCategory, PersonalTransaction, TransactionType } from "../types/database";
import { DatePickerField } from "./date-picker-field";
import { FieldInput, PrimaryButton } from "./ui";

export function TransactionModal({
  visible,
  mode,
  userId,
  transaction,
  customCategories,
  onClose,
  onSaved,
}: {
  visible: boolean;
  mode: "create" | "edit";
  userId: string;
  transaction?: PersonalTransaction;
  customCategories: PersonalCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<TransactionType>("expense");
  const [amountRupees, setAmountRupees] = useState("");
  const [category, setCategory] = useState<string>(SYSTEM_CATEGORIES.expense[0]);
  const [occurredAt, setOccurredAt] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [counterparty, setCounterparty] = useState("");
  const [note, setNote] = useState("");
  const [smartPrompt, setSmartPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setSmartPrompt("");
    if (mode === "edit" && transaction) {
      setType(transaction.type);
      setAmountRupees((transaction.amount_paise / 100).toFixed(2).replace(/\.00$/, ""));
      setCategory(transaction.category);
      setOccurredAt(transaction.occurred_at);
      setCounterparty(transaction.counterparty ?? "");
      setNote(transaction.note ?? "");
    } else {
      setType("expense");
      setAmountRupees("");
      setCategory(SYSTEM_CATEGORIES.expense[0]);
      setOccurredAt(format(new Date(), "yyyy-MM-dd"));
      setCounterparty("");
      setNote("");
    }
  }, [visible, mode, transaction]);

  const categoryChoices = Array.from(
    new Set([
      ...SYSTEM_CATEGORIES[type],
      ...customCategories.filter((c) => c.type === type).map((c) => c.name),
    ]),
  );

  function handleSmartFill() {
    const expCats = [
      ...SYSTEM_CATEGORIES.expense,
      ...customCategories.filter((c) => c.type === "expense").map((c) => c.name),
    ];
    const incCats = [
      ...SYSTEM_CATEGORIES.income,
      ...customCategories.filter((c) => c.type === "income").map((c) => c.name),
    ];
    const parsed = fallbackParsePersonalEntry(smartPrompt, expCats, incCats);
    if (!parsed) {
      setError("Include a rupee amount like 450 in Quick Entry.");
      return;
    }
    setError(null);
    setType(parsed.type);
    setAmountRupees(parsed.amountRupees);
    setCategory(parsed.category);
    setOccurredAt(parsed.occurredAt);
    setCounterparty(parsed.counterparty);
    setNote(parsed.note);
  }

  async function handleSubmit() {
    setError(null);
    const parsed = transactionFormSchema.safeParse({
      type,
      amountRupees,
      category,
      occurredAt,
      counterparty,
      note,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your inputs.");
      return;
    }

    const amountPaise = parseRupeesToPaise(parsed.data.amountRupees);
    setSaving(true);
    try {
      if (mode === "create") {
        const { error: insertErr } = await supabase
          .from("personal_transactions")
          .insert({
            user_id: userId,
            type: parsed.data.type,
            amount_paise: amountPaise,
            currency: "INR",
            category: parsed.data.category,
            occurred_at: parsed.data.occurredAt,
            counterparty: parsed.data.counterparty?.trim() || null,
            note: parsed.data.note?.trim() || null,
          });
        if (insertErr) throw insertErr;
      } else if (transaction) {
        const { error: updateErr } = await supabase
          .from("personal_transactions")
          .update({
            type: parsed.data.type,
            amount_paise: amountPaise,
            category: parsed.data.category,
            occurred_at: parsed.data.occurredAt,
            counterparty: parsed.data.counterparty?.trim() || null,
            note: parsed.data.note?.trim() || null,
          })
          .eq("id", transaction.id)
          .eq("user_id", userId);
        if (updateErr) throw updateErr;
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save transaction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>PERSONAL LEDGER</Text>
              <Text style={styles.title}>
                {mode === "create" ? "Add Transaction" : "Edit Transaction"}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {mode === "create" && (
              <View style={styles.smartBox}>
                <Text style={styles.smartLabel}>
                  Smart Quick-Fill (Type a note)
                </Text>
                <View style={styles.smartRow}>
                  <FieldInput
                    value={smartPrompt}
                    onChangeText={setSmartPrompt}
                    placeholder='e.g. "Spent 180 on coffee at Blue Tokai today"'
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Fill"
                    variant="outline"
                    onPress={handleSmartFill}
                    style={{ minHeight: 44 }}
                  />
                </View>
              </View>
            )}

            {error ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.typeRow}>
              {(["expense", "income"] as const).map((t) => {
                const active = type === t;
                return (
                  <TouchableOpacity
                    key={t}
                    onPress={() => {
                      setType(t);
                      setCategory(SYSTEM_CATEGORIES[t][0]);
                    }}
                    style={[
                      styles.typeBtn,
                      active
                        ? t === "income"
                          ? styles.incomeActive
                          : styles.expenseActive
                        : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeBtnText,
                        active
                          ? {
                              color:
                                t === "income" ? colors.income : colors.expense,
                            }
                          : null,
                      ]}
                    >
                      {t === "income" ? "Income" : "Expense"}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <FieldInput
              label="Amount (INR ₹)"
              keyboardType="decimal-pad"
              placeholder="450.00"
              value={amountRupees}
              onChangeText={setAmountRupees}
            />

            <View style={{ gap: 6 }}>
              <Text style={styles.catLabel}>Category</Text>
              <View style={styles.catWrap}>
                {categoryChoices.map((cat) => {
                  const selected = category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.catChip,
                        selected ? styles.catChipActive : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          selected ? styles.catChipTextActive : null,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <DatePickerField value={occurredAt} onChange={setOccurredAt} />

            <FieldInput
              label={type === "income" ? "Received from" : "Paid to"}
              placeholder={
                type === "income" ? "Employer, client..." : "Merchant, store..."
              }
              value={counterparty}
              onChangeText={setCounterparty}
            />

            <FieldInput
              label="Notes (optional)"
              placeholder="Any context..."
              value={note}
              onChangeText={setNote}
            />

            <View style={styles.footer}>
              <PrimaryButton
                title="Cancel"
                variant="outline"
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={mode === "create" ? "Save" : "Update"}
                loading={saving}
                onPress={handleSubmit}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "90%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 1,
    borderBottomColor: "#1C281C",
    paddingBottom: 12,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    gap: 14,
    paddingTop: 14,
    paddingBottom: 20,
  },
  smartBox: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(53,125,57,0.35)",
    backgroundColor: "#0E170E",
    padding: 12,
    gap: 8,
  },
  smartLabel: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
  },
  smartRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  errBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(251,113,133,0.4)",
    backgroundColor: colors.expenseBg,
    padding: 10,
  },
  errText: {
    color: "#FDA4AF",
    fontSize: 12,
    fontWeight: "600",
  },
  typeRow: {
    flexDirection: "row",
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 4,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.pill,
    alignItems: "center",
  },
  expenseActive: {
    backgroundColor: colors.expenseBg,
  },
  incomeActive: {
    backgroundColor: colors.incomeBg,
  },
  typeBtnText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "700",
  },
  catLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  catWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  catChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  catChipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  catChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  catChipTextActive: {
    color: colors.creamText,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 6,
  },
});
