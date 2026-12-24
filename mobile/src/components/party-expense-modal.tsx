import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { format } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { fallbackParsePartyExpense } from "../lib/ai-fallback";
import { formatPaise, parseRupeesToPaise } from "../lib/currency";
import { ReceiptScanButton } from "./receipt-scan-button";
import {
  computeEqualShares,
  validateFixedShares,
  validateMultiPayers,
} from "../lib/ledger-math";
import { supabase } from "../lib/supabase";
import { partyExpenseFormSchema } from "../lib/validators";
import { colors, radius } from "../theme";
import type {
  ExpensePayer,
  ExpenseShare,
  PartyExpense,
  Profile,
} from "../types/database";
import { DatePickerField } from "./date-picker-field";
import { BadgePill, FieldInput, PrimaryButton } from "./ui";
import { VoiceMicButton } from "./voice-mic-button";

export interface MemberProfileLite {
  profile: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export function PartyExpenseModal({
  visible,
  mode,
  partyId,
  currentUserId,
  members,
  expense,
  existingShares,
  existingPayers,
  onClose,
  onSaved,
}: {
  visible: boolean;
  mode: "create" | "edit";
  partyId: string;
  currentUserId: string;
  members: MemberProfileLite[];
  expense?: PartyExpense;
  existingShares?: ExpenseShare[];
  existingPayers?: ExpensePayer[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [payerMode, setPayerMode] = useState<"single" | "multiple">("single");
  const [payerId, setPayerId] = useState(currentUserId);
  const [multiPayers, setMultiPayers] = useState<Record<string, string>>({});
  const [occurredAt, setOccurredAt] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [splitMethod, setSplitMethod] = useState<"equal" | "fixed">("equal");
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [fixedShares, setFixedShares] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [smartPrompt, setSmartPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const allMemberIds = useMemo(
    () => members.map((m) => m.profile.id),
    [members],
  );

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setQuickOpen(mode === "create");
    setSmartPrompt("");

    if (mode === "edit" && expense) {
      setTitle(expense.title);
      setAmountRupees(
        (expense.total_paise / 100).toFixed(2).replace(/\.00$/, ""),
      );
      const isMulti = (existingPayers?.length ?? 0) > 1;
      setPayerMode(isMulti ? "multiple" : "single");
      setPayerId(expense.payer_id);
      const payerMap: Record<string, string> = {};
      for (const p of existingPayers ?? []) {
        payerMap[p.user_id] = (p.paid_paise / 100)
          .toFixed(2)
          .replace(/\.00$/, "");
      }
      setMultiPayers(payerMap);
      setOccurredAt(expense.occurred_at);
      setSplitMethod(
        existingShares?.[0]?.split_method === "fixed" ? "fixed" : "equal",
      );
      setParticipantIds(
        existingShares?.length
          ? existingShares.map((s) => s.user_id)
          : allMemberIds,
      );
      const shareMap: Record<string, string> = {};
      for (const s of existingShares ?? []) {
        shareMap[s.user_id] = (s.share_paise / 100)
          .toFixed(2)
          .replace(/\.00$/, "");
      }
      setFixedShares(shareMap);
      setNotes(expense.notes ?? "");
    } else {
      setTitle("");
      setAmountRupees("");
      setPayerMode("single");
      setPayerId(currentUserId);
      setMultiPayers({});
      setOccurredAt(format(new Date(), "yyyy-MM-dd"));
      setSplitMethod("equal");
      setParticipantIds(allMemberIds);
      setFixedShares({});
      setNotes("");
    }
  }, [
    visible,
    mode,
    expense,
    existingShares,
    existingPayers,
    currentUserId,
    allMemberIds,
  ]);

  const parsedTotalPaise = useMemo(() => {
    try {
      const p = parseRupeesToPaise(amountRupees);
      return p > 0 ? p : null;
    } catch {
      return null;
    }
  }, [amountRupees]);

  const equalPreview = useMemo(() => {
    const map = new Map<string, number>();
    if (!parsedTotalPaise || participantIds.length === 0) return map;
    for (const s of computeEqualShares(parsedTotalPaise, participantIds)) {
      map.set(s.userId, s.sharePaise);
    }
    return map;
  }, [parsedTotalPaise, participantIds]);

  const payersSumPaise = useMemo(() => {
    let sum = 0;
    for (const id of allMemberIds) {
      const raw = (multiPayers[id] ?? "").trim();
      if (!raw) continue;
      try {
        sum += parseRupeesToPaise(raw);
      } catch {
        return -1;
      }
    }
    return sum;
  }, [allMemberIds, multiPayers]);

  const fixedSumPaise = useMemo(() => {
    let sum = 0;
    for (const id of participantIds) {
      const raw = (fixedShares[id] ?? "").trim();
      if (!raw) continue;
      try {
        sum += parseRupeesToPaise(raw);
      } catch {
        return -1;
      }
    }
    return sum;
  }, [participantIds, fixedShares]);

  function toggleParticipant(uid: string) {
    setParticipantIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  }

  function applySmartFillText(promptText: string) {
    const parsed = fallbackParsePartyExpense(
      promptText,
      currentUserId,
      members.map((m) => ({
        id: m.profile.id,
        username: m.profile.username,
        displayName: m.profile.display_name,
      })),
    );
    if (!parsed) {
      setError("Include a rupee amount like 2000 in Quick Entry.");
      return;
    }
    setError(null);
    setTitle(parsed.title);
    setAmountRupees(parsed.amountRupees);
    setOccurredAt(parsed.occurredAt);
    setPayerMode(parsed.payerMode);
    setPayerId(parsed.payerId);
    setSplitMethod(parsed.splitMethod);
    setParticipantIds(parsed.participantIds);
    setNotes(parsed.notes);
    setQuickOpen(false);
  }

  function handleSmartFill() {
    applySmartFillText(smartPrompt);
  }

  async function handleSubmit() {
    setError(null);
    const parsed = partyExpenseFormSchema.safeParse({
      partyId,
      title,
      amountRupees,
      payerMode,
      payerId,
      multiPayersRupees: multiPayers,
      occurredAt,
      notes,
      splitMethod,
      participantIds,
      fixedSharesRupees: fixedShares,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your expense fields.");
      return;
    }

    try {
      const totalPaise = parseRupeesToPaise(parsed.data.amountRupees);
      const shares =
        parsed.data.splitMethod === "equal"
          ? computeEqualShares(totalPaise, parsed.data.participantIds)
          : validateFixedShares(
              totalPaise,
              parsed.data.participantIds.map((uid) => ({
                userId: uid,
                sharePaise:
                  (fixedShares[uid] ?? "").trim() === ""
                    ? 0
                    : parseRupeesToPaise(fixedShares[uid] ?? "0"),
              })),
            );

      const multiResolved =
        parsed.data.payerMode === "multiple"
          ? validateMultiPayers(
              totalPaise,
              allMemberIds.map((uid) => ({
                userId: uid,
                paidPaise:
                  (multiPayers[uid] ?? "").trim() === ""
                    ? 0
                    : parseRupeesToPaise(multiPayers[uid] ?? "0"),
              })),
            )
          : undefined;

      const primaryPayerId = multiResolved
        ? multiResolved[0].userId
        : parsed.data.payerId;

      setSaving(true);
      if (mode === "create") {
        const { error: rpcErr } = await supabase.rpc(
          "create_party_expense_with_shares",
          {
            p_party_id: partyId,
            p_title: parsed.data.title,
            p_total_paise: totalPaise,
            p_payer_id: primaryPayerId,
            p_occurred_at: parsed.data.occurredAt,
            p_notes: parsed.data.notes?.trim() || null,
            p_shares: shares,
            ...(multiResolved ? { p_payers: multiResolved } : {}),
          },
        );
        if (rpcErr) throw rpcErr;
      } else if (expense) {
        const { error: rpcErr } = await supabase.rpc(
          "update_party_expense_with_shares",
          {
            p_expense_id: expense.id,
            p_title: parsed.data.title,
            p_total_paise: totalPaise,
            p_payer_id: primaryPayerId,
            p_occurred_at: parsed.data.occurredAt,
            p_notes: parsed.data.notes?.trim() || null,
            p_shares: shares,
            ...(multiResolved ? { p_payers: multiResolved } : {}),
          },
        );
        if (rpcErr) throw rpcErr;
      }

      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 22) },
          ]}
        >
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>SHARED PARTY EXPENSE</Text>
              <Text style={styles.title}>
                {mode === "create" ? "Add Shared Expense" : "Edit Expense"}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {mode === "create" ? (
                <TouchableOpacity
                  onPress={() => setQuickOpen((o) => !o)}
                  style={[
                    styles.toggleChip,
                    {
                      borderWidth: 1,
                      borderColor: colors.borderStrong,
                      backgroundColor: quickOpen ? colors.cream : colors.bgSubtle,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    },
                  ]}
                >
                  <Ionicons
                    name="sparkles-outline"
                    size={13}
                    color={quickOpen ? colors.creamText : colors.accent}
                  />
                  <Text
                    style={{
                      color: quickOpen ? colors.creamText : colors.accent,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    Quick Fill
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {mode === "create" && (
              <ReceiptScanButton
                onScanned={(data) => {
                  setTitle(data.title);
                  setAmountRupees(data.amountRupees);
                  setOccurredAt(data.occurredAt);
                  if (data.notes) setNotes(data.notes);
                }}
              />
            )}

            {mode === "create" && quickOpen && (
              <View style={styles.smartBox}>
                <Text style={styles.smartLabel}>Type or speak a note to auto-fill</Text>
                <View style={styles.smartRow}>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      value={smartPrompt}
                      onChangeText={setSmartPrompt}
                      placeholder='e.g. "Dinner 1200 paid by @amit"'
                    />
                  </View>
                  <VoiceMicButton
                    fieldLabel="Quick Entry"
                    size="sm"
                    onTranscript={(spoken) => {
                      setSmartPrompt(spoken);
                      applySmartFillText(spoken);
                    }}
                    onError={setError}
                  />
                  <PrimaryButton
                    title="Fill"
                    variant="cream"
                    onPress={handleSmartFill}
                    style={{ minHeight: 46, paddingHorizontal: 14 }}
                  />
                </View>
              </View>
            )}

            {error ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            ) : null}

            <FieldInput
              label="Expense Title"
              placeholder="Electricity bill, hostel dinner..."
              value={title}
              onChangeText={setTitle}
              rightAccessory={
                <VoiceMicButton
                  fieldLabel="Expense Title"
                  onTranscript={(spoken) => setTitle(spoken)}
                  onError={setError}
                />
              }
            />

            <FieldInput
              label="Total Amount (INR ₹)"
              keyboardType="decimal-pad"
              placeholder="2000.00"
              value={amountRupees}
              onChangeText={setAmountRupees}
            />

            {/* Paid By Mode */}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>PAID BY</Text>
                <View style={styles.toggleRow}>
                  {(["single", "multiple"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setPayerMode(m)}
                      style={[
                        styles.toggleChip,
                        payerMode === m ? styles.toggleChipActive : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          payerMode === m ? styles.toggleTextActive : null,
                        ]}
                      >
                        {m === "single" ? "Single" : "Multiple"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {payerMode === "single" ? (
                <View style={styles.chipWrap}>
                  {members.map(({ profile }) => {
                    const active = payerId === profile.id;
                    return (
                      <TouchableOpacity
                        key={profile.id}
                        onPress={() => setPayerId(profile.id)}
                        style={[
                          styles.memberChip,
                          active ? styles.memberChipActive : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.memberChipText,
                            active ? styles.memberChipTextActive : null,
                          ]}
                        >
                          @{profile.username}
                          {profile.id === currentUserId ? " (You)" : ""}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.subBox}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.subBoxTitle}>Who paid how much?</Text>
                    {parsedTotalPaise !== null && (
                      <BadgePill
                        label={
                          payersSumPaise === parsedTotalPaise
                            ? "Exact match"
                            : payersSumPaise < 0
                              ? "Invalid"
                              : `${formatPaise(payersSumPaise)} / ${formatPaise(parsedTotalPaise)}`
                        }
                        tone={
                          payersSumPaise === parsedTotalPaise
                            ? "settled"
                            : "expense"
                        }
                      />
                    )}
                  </View>
                  {members.map(({ profile }) => (
                    <View key={profile.id} style={styles.amtRow}>
                      <Text style={styles.amtLabel} numberOfLines={1}>
                        @{profile.username}
                        {profile.id === currentUserId ? " (You)" : ""}
                      </Text>
                      <TextInput
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        value={multiPayers[profile.id] ?? ""}
                        onChangeText={(txt) =>
                          setMultiPayers((p) => ({ ...p, [profile.id]: txt }))
                        }
                        style={styles.amtInput}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>

            <DatePickerField value={occurredAt} onChange={setOccurredAt} />

            {/* Split & Share Preview */}
            <View style={styles.subBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.subBoxTitle}>Split &amp; Shares</Text>
                <View style={styles.toggleRow}>
                  {(["equal", "fixed"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setSplitMethod(m)}
                      style={[
                        styles.toggleChip,
                        splitMethod === m ? styles.toggleChipActive : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          splitMethod === m ? styles.toggleTextActive : null,
                        ]}
                      >
                        {m === "equal" ? "Equal" : "Fixed"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.rowBetween}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {participantIds.length} of {members.length} selected
                </Text>
                <TouchableOpacity onPress={() => setParticipantIds(allMemberIds)}>
                  <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "700" }}>
                    Select all
                  </Text>
                </TouchableOpacity>
              </View>

              {members.map(({ profile }) => {
                const checked = participantIds.includes(profile.id);
                const eqShare = equalPreview.get(profile.id) ?? 0;
                return (
                  <View key={profile.id} style={styles.amtRow}>
                    <TouchableOpacity
                      onPress={() => toggleParticipant(profile.id)}
                      style={styles.checkRow}
                    >
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={18}
                        color={checked ? colors.accent : colors.textMuted}
                      />
                      <Text style={styles.amtLabel} numberOfLines={1}>
                        @{profile.username}
                        {profile.id === currentUserId ? " (You)" : ""}
                      </Text>
                    </TouchableOpacity>

                    {!checked ? (
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                        Excluded
                      </Text>
                    ) : splitMethod === "equal" ? (
                      <Text style={styles.eqShareText}>
                        {parsedTotalPaise !== null
                          ? formatPaise(eqShare)
                          : "₹—"}
                      </Text>
                    ) : (
                      <TextInput
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        value={fixedShares[profile.id] ?? ""}
                        onChangeText={(txt) =>
                          setFixedShares((p) => ({ ...p, [profile.id]: txt }))
                        }
                        style={styles.amtInput}
                      />
                    )}
                  </View>
                );
              })}

              {splitMethod === "fixed" && parsedTotalPaise !== null && (
                <View style={styles.rowBetween}>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    Entered:{" "}
                    {fixedSumPaise >= 0 ? formatPaise(fixedSumPaise) : "Invalid"}{" "}
                    / {formatPaise(parsedTotalPaise)}
                  </Text>
                  <BadgePill
                    label={
                      fixedSumPaise === parsedTotalPaise
                        ? "Exact match"
                        : "Mismatch"
                    }
                    tone={
                      fixedSumPaise === parsedTotalPaise ? "settled" : "expense"
                    }
                  />
                </View>
              )}
            </View>

            <FieldInput
              label="Notes (optional)"
              placeholder="Bill reference..."
              value={notes}
              onChangeText={setNotes}
              rightAccessory={
                <VoiceMicButton
                  fieldLabel="Notes"
                  onTranscript={(spoken) =>
                    setNotes((prev) => (prev ? `${prev} ${spoken}` : spoken))
                  }
                  onError={setError}
                />
              }
            />

            <View style={styles.footer}>
              <PrimaryButton
                title="Cancel"
                variant="outline"
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={mode === "create" ? "Save Expense" : "Update"}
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
    maxHeight: "92%",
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
  body: {
    gap: 14,
    paddingTop: 14,
    paddingBottom: 24,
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
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  toggleRow: {
    flexDirection: "row",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 2,
    gap: 2,
  },
  toggleChip: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  toggleChipActive: {
    backgroundColor: colors.cream,
  },
  toggleText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  toggleTextActive: {
    color: colors.creamText,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  memberChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  memberChipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  memberChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  memberChipTextActive: {
    color: colors.creamText,
  },
  subBox: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#0E150E",
    padding: 12,
    gap: 10,
  },
  subBoxTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  amtRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  amtLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  amtInput: {
    width: 96,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    color: colors.text,
    textAlign: "right",
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: "700",
  },
  eqShareText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 6,
  },
});
