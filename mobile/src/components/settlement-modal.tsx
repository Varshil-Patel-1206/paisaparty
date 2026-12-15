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
import { parseRupeesToPaise } from "../lib/currency";
import { supabase } from "../lib/supabase";
import { settlementFormSchema } from "../lib/validators";
import { colors, radius } from "../theme";
import { DatePickerField } from "./date-picker-field";
import type { MemberProfileLite } from "./party-expense-modal";
import { FieldInput, PrimaryButton } from "./ui";

function generateIdempotencyKey() {
  return `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function SettlementModal({
  visible,
  partyId,
  currentUserId,
  members,
  defaultPayerId,
  defaultReceiverId,
  defaultAmountPaise,
  onClose,
  onSaved,
}: {
  visible: boolean;
  partyId: string;
  currentUserId: string;
  members: MemberProfileLite[];
  defaultPayerId?: string;
  defaultReceiverId?: string;
  defaultAmountPaise?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [payerId, setPayerId] = useState(currentUserId);
  const [receiverId, setReceiverId] = useState(currentUserId);
  const [amountRupees, setAmountRupees] = useState("");
  const [settledAt, setSettledAt] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [note, setNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(generateIdempotencyKey);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    const fallbackOther =
      members.find((m) => m.profile.id !== currentUserId)?.profile.id ??
      currentUserId;
    setPayerId(defaultPayerId ?? currentUserId);
    setReceiverId(defaultReceiverId ?? fallbackOther);
    setAmountRupees(
      defaultAmountPaise
        ? (defaultAmountPaise / 100).toFixed(2).replace(/\.00$/, "")
        : "",
    );
    setSettledAt(format(new Date(), "yyyy-MM-dd"));
    setNote("");
    setIdempotencyKey(generateIdempotencyKey());
  }, [
    visible,
    members,
    currentUserId,
    defaultPayerId,
    defaultReceiverId,
    defaultAmountPaise,
  ]);

  async function handleSubmit() {
    setError(null);
    const parsed = settlementFormSchema.safeParse({
      partyId,
      payerId,
      receiverId,
      amountRupees,
      settledAt,
      note,
      idempotencyKey,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check settlement fields.");
      return;
    }

    setSaving(true);
    try {
      const amountPaise = parseRupeesToPaise(parsed.data.amountRupees);
      const { error: rpcErr } = await supabase.rpc("record_party_settlement", {
        p_party_id: partyId,
        p_payer_id: parsed.data.payerId,
        p_receiver_id: parsed.data.receiverId,
        p_amount_paise: amountPaise,
        p_settled_at: parsed.data.settledAt,
        p_note: parsed.data.note?.trim() || null,
        p_idempotency_key: parsed.data.idempotencyKey,
      });
      if (rpcErr) throw rpcErr;
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record settlement.");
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
              <Text style={styles.eyebrow}>MANUAL REPAYMENT</Text>
              <Text style={styles.title}>Record Settlement</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                Settle via UPI, cash, or bank transfer, then log it here as{" "}
                <Text style={{ fontWeight: "700", color: colors.text }}>
                  Manual · Self-reported
                </Text>
                .
              </Text>
            </View>

            {error ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            ) : null}

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>WHO PAID</Text>
              <View style={styles.chipWrap}>
                {members.map(({ profile }) => {
                  const active = payerId === profile.id;
                  return (
                    <TouchableOpacity
                      key={profile.id}
                      onPress={() => setPayerId(profile.id)}
                      style={[styles.chip, active ? styles.chipActive : null]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active ? styles.chipTextActive : null,
                        ]}
                      >
                        @{profile.username}
                        {profile.id === currentUserId ? " (You)" : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>PAID TO</Text>
              <View style={styles.chipWrap}>
                {members.map(({ profile }) => {
                  const active = receiverId === profile.id;
                  return (
                    <TouchableOpacity
                      key={profile.id}
                      onPress={() => setReceiverId(profile.id)}
                      style={[styles.chip, active ? styles.chipActive : null]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active ? styles.chipTextActive : null,
                        ]}
                      >
                        @{profile.username}
                        {profile.id === currentUserId ? " (You)" : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <FieldInput
              label="Amount (INR ₹)"
              keyboardType="decimal-pad"
              placeholder="500.00"
              value={amountRupees}
              onChangeText={setAmountRupees}
            />

            <DatePickerField
              label="Settlement Date"
              value={settledAt}
              onChange={setSettledAt}
            />

            <FieldInput
              label="Reference / Note (optional)"
              placeholder="UPI transfer, cash returned..."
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
                title="Record"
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
  body: {
    gap: 14,
    paddingTop: 14,
    paddingBottom: 20,
  },
  infoBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(133,187,101,0.3)",
    backgroundColor: "#121D12",
    padding: 12,
  },
  infoText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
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
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  chipTextActive: {
    color: colors.creamText,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 6,
  },
});
