import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { format } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { parseRupeesToPaise } from "../lib/currency";
import { supabase } from "../lib/supabase";
import { settlementFormSchema } from "../lib/validators";
import { colors, radius } from "../theme";
import { DatePickerField } from "./date-picker-field";
import type { MemberProfileLite } from "./party-expense-modal";
import { FieldInput, PrimaryButton } from "./ui";
import { VoiceMicButton } from "./voice-mic-button";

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
  const insets = useSafeAreaInsets();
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
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 22) },
          ]}
        >
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>MANUAL REPAYMENT</Text>
              <Text style={styles.title}>Record Settlement</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            <View style={styles.infoBox}>
              {receiverId === currentUserId ? (
                <Text style={styles.infoText}>
                  <Text style={{ fontWeight: "700", color: colors.accent }}>
                    Instant confirmation:{" "}
                  </Text>
                  Since you are receiving this money, balances update
                  immediately without asking the payer.
                </Text>
              ) : (
                <Text style={styles.infoText}>
                  Starts as{" "}
                  <Text style={{ fontWeight: "700", color: colors.text }}>
                    Pending confirmation
                  </Text>
                  . Balances update only after the receiver confirms they got
                  the money.
                </Text>
              )}
            </View>

            {error ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={styles.label}>WHO PAID</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipWrap}
              >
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
              </ScrollView>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={styles.label}>PAID TO</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipWrap}
              >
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
              </ScrollView>
            </View>

            <FieldInput
              label="Amount (INR ₹)"
              keyboardType="decimal-pad"
              placeholder="500"
              value={amountRupees}
              onChangeText={setAmountRupees}
              style={{ fontSize: 22, fontWeight: "800" }}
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
              rightAccessory={
                <VoiceMicButton
                  fieldLabel="Reference note"
                  onTranscript={(spoken) =>
                    setNote((prev) => (prev ? `${prev} ${spoken}` : spoken))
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
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 14,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.3,
  },
  title: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "800",
    marginTop: 2,
  },
  body: {
    gap: 16,
    paddingTop: 16,
    paddingBottom: 16,
  },
  infoBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bgSubtle,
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
    padding: 12,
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
    letterSpacing: 0.9,
  },
  chipWrap: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "700",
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
