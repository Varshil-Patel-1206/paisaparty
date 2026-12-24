import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  AvatarCircle,
  BadgePill,
  Card,
  FieldInput,
  PrimaryButton,
} from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import {
  normalizeUsername,
  profileFormSchema,
  SUPPORTED_TIMEZONES,
} from "../../src/lib/validators";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius, spacing } from "../../src/theme";

export default function SettingsScreen() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [upiId, setUpiId] = useState(profile?.upi_id ?? "");
  const [budgetRupees, setBudgetRupees] = useState(
    profile?.monthly_budget_paise && profile.monthly_budget_paise > 0
      ? String(Math.round(profile.monthly_budget_paise / 100))
      : "",
  );
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Asia/Kolkata");
  const [tzSheetOpen, setTzSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username ?? "");
    setDisplayName(profile.display_name ?? "");
    setUpiId(profile.upi_id ?? "");
    setBudgetRupees(
      profile.monthly_budget_paise && profile.monthly_budget_paise > 0
        ? String(Math.round(profile.monthly_budget_paise / 100))
        : "",
    );
    setTimezone(profile.timezone ?? "Asia/Kolkata");
  }, [profile]);

  async function handleSave() {
    if (!user) return;
    setFeedback(null);

    const parsed = profileFormSchema.safeParse({
      username,
      displayName,
      defaultCurrency: "INR",
      timezone,
    });
    if (!parsed.success) {
      setFeedback({
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Check your profile details.",
      });
      return;
    }

    setSaving(true);
    try {
      const cleanUpi = upiId.trim();
      if (cleanUpi && !cleanUpi.includes("@")) {
        setFeedback({
          ok: false,
          message: "Enter a valid UPI ID (e.g. yourname@okaxis) or leave blank.",
        });
        return;
      }

      let budgetPaise: number | null = null;
      const cleanBudget = budgetRupees.trim();
      if (cleanBudget) {
        const num = Number(cleanBudget);
        if (!Number.isFinite(num) || num <= 0) {
          setFeedback({
            ok: false,
            message: "Monthly budget must be a positive amount.",
          });
          return;
        }
        budgetPaise = Math.round(num * 100);
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          username: parsed.data.username,
          display_name: parsed.data.displayName,
          timezone: parsed.data.timezone,
          upi_id: cleanUpi || null,
          monthly_budget_paise: budgetPaise,
        })
        .eq("id", user.id);

      if (error && (error.code === "42703" || error.message.includes("column"))) {
        // Fallback so basic profile save still works before migration 0012
        const { error: baseErr } = await supabase
          .from("profiles")
          .update({
            username: parsed.data.username,
            display_name: parsed.data.displayName,
            timezone: parsed.data.timezone,
          })
          .eq("id", user.id);
        if (baseErr) {
          setFeedback({ ok: false, message: baseErr.message });
          return;
        }
        await refreshProfile();
        setFeedback({
          ok: true,
          message:
            "Profile saved. Run migration 0012 in Supabase SQL Editor to enable UPI ID & budget goals.",
        });
        return;
      }

      if (error) {
        setFeedback({
          ok: false,
          message:
            error.code === "23505"
              ? `@${parsed.data.username} is already taken.`
              : error.message,
        });
        return;
      }

      await refreshProfile();
      setFeedback({ ok: true, message: "Profile preferences saved." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.container}
      >
        <View>
          <Text style={styles.eyebrow}>ACCOUNT PREFERENCES</Text>
          <Text style={styles.title}>Settings</Text>
        </View>

        {/* User Identity Header */}
        <Card style={styles.profileBanner}>
          <AvatarCircle
            label={displayName || username || "P"}
            size={54}
            tone="cream"
          />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.bannerName} numberOfLines={1}>
              {profile?.display_name || "PaisaParty User"}
            </Text>
            <Text style={styles.bannerHandle} numberOfLines={1}>
              @{profile?.username || "username"}
            </Text>
            <Text style={styles.bannerEmail} numberOfLines={1}>
              {user?.email ?? "Signed in with Google"}
            </Text>
          </View>
          <BadgePill label="Google" tone="settled" />
        </Card>

        {/* Profile Edit Form */}
        <Card style={{ gap: 16 }}>
          {feedback ? (
            <View
              style={[
                styles.msgBox,
                feedback.ok ? styles.okBox : styles.errBox,
              ]}
            >
              <Text
                style={{
                  color: feedback.ok ? "#6EE7B7" : "#FDA4AF",
                  fontSize: 13,
                  fontWeight: "600",
                }}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <FieldInput
            label="Unique Username (@handle)"
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={(txt) => setUsername(normalizeUsername(txt))}
          />

          <FieldInput
            label="Display Name"
            value={displayName}
            onChangeText={setDisplayName}
          />

          <FieldInput
            label="Your UPI ID (optional, for GPay/PhonePe)"
            placeholder="yourname@okaxis"
            autoCapitalize="none"
            autoCorrect={false}
            value={upiId}
            onChangeText={setUpiId}
          />

          <FieldInput
            label="Monthly Spending Budget (₹)"
            placeholder="e.g. 15000"
            keyboardType="numeric"
            value={budgetRupees}
            onChangeText={setBudgetRupees}
          />

          <View style={{ gap: 7 }}>
            <Text style={styles.label}>Timezone</Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setTzSheetOpen(true)}
              style={styles.tzSelectBtn}
            >
              <View style={styles.tzSelectLeft}>
                <Ionicons name="globe-outline" size={18} color={colors.accent} />
                <Text style={styles.tzSelectValue}>{timezone}</Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={18}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          <PrimaryButton
            title="Save changes"
            loading={saving}
            onPress={handleSave}
          />
        </Card>

        {/* Sign Out */}
        <PrimaryButton
          title="Sign out"
          icon="log-out-outline"
          variant="outline"
          onPress={() => void signOut()}
        />
      </ScrollView>

      {/* Clean Timezone Picker Sheet */}
      <Modal visible={tzSheetOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 22) },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Timezone</Text>
              <TouchableOpacity
                onPress={() => setTzSheetOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 360 }}>
              {SUPPORTED_TIMEZONES.map((tz) => {
                const active = tz === timezone;
                return (
                  <TouchableOpacity
                    key={tz}
                    onPress={() => {
                      setTimezone(tz);
                      setTzSheetOpen(false);
                    }}
                    style={[styles.tzOption, active ? styles.tzOptionActive : null]}
                  >
                    <Text
                      style={[
                        styles.tzOptionText,
                        active ? { color: colors.accent, fontWeight: "800" } : null,
                      ]}
                    >
                      {tz}
                    </Text>
                    {active ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colors.accent}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    paddingHorizontal: spacing.pageX,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 18,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.text,
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 2,
  },
  profileBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  bannerName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  bannerHandle: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  bannerEmail: {
    color: colors.textMuted,
    fontSize: 12,
  },
  msgBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 12,
  },
  okBox: {
    backgroundColor: colors.incomeBg,
    borderColor: "rgba(52,211,153,0.35)",
  },
  errBox: {
    backgroundColor: colors.expenseBg,
    borderColor: "rgba(251,113,133,0.35)",
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  tzSelectBtn: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tzSelectLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  tzSelectValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    padding: 20,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  tzOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  tzOptionActive: {
    backgroundColor: colors.bgSubtle,
  },
  tzOptionText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
});
