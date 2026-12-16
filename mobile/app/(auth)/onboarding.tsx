import React, { useState } from "react";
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
  BadgePill,
  BrandMark,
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
import { colors, radius } from "../../src/theme";

export default function OnboardingScreen() {
  const { user, refreshProfile, signOut } = useAuth();
  const insets = useSafeAreaInsets();

  const initialName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user?.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";

  const suggestedHandle = (user?.email?.split("@")[0] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 20);

  const [username, setUsername] = useState(
    suggestedHandle.length >= 3 ? suggestedHandle : "",
  );
  const [displayName, setDisplayName] = useState(initialName);
  const [timezone, setTimezone] = useState<string>("Asia/Kolkata");
  const [tzSheetOpen, setTzSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!user) return;
    setError(null);

    const parsed = profileFormSchema.safeParse({
      username,
      displayName,
      defaultCurrency: "INR",
      timezone,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your profile details.");
      return;
    }

    setSaving(true);
    try {
      const { error: insertErr } = await supabase.from("profiles").insert({
        id: user.id,
        username: parsed.data.username,
        display_name: parsed.data.displayName,
        avatar_url:
          typeof user.user_metadata?.avatar_url === "string"
            ? user.user_metadata.avatar_url
            : null,
        default_currency: "INR",
        timezone: parsed.data.timezone,
      });

      if (insertErr) {
        if (insertErr.code === "23505") {
          setError(`@${parsed.data.username} is already taken.`);
        } else {
          setError(insertErr.message);
        }
        return;
      }

      await refreshProfile();
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.container}
      >
        <View style={styles.topBar}>
          <BrandMark compact />
          <PrimaryButton
            title="Sign out"
            variant="outline"
            onPress={() => void signOut()}
            style={{ minHeight: 38, paddingHorizontal: 14, paddingVertical: 6 }}
          />
        </View>

        <Card style={{ gap: 16 }}>
          <BadgePill label="FIRST-TIME SETUP" tone="settled" />
          <View>
            <Text style={styles.title}>Claim your @username</Text>
            <Text style={styles.desc}>
              Pick a unique lowercase handle so friends can invite you to shared
              Parties.
            </Text>
          </View>

          {error ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <FieldInput
            label="Unique Username (@handle)"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="jade_01"
            value={username}
            onChangeText={(txt) => setUsername(normalizeUsername(txt))}
          />

          <FieldInput
            label="Display Name"
            placeholder="Your Name"
            value={displayName}
            onChangeText={setDisplayName}
          />

          <View style={{ gap: 7 }}>
            <Text style={styles.tzLabel}>Timezone</Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setTzSheetOpen(true)}
              style={styles.tzSelectBtn}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Ionicons name="globe-outline" size={18} color={colors.accent} />
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: "600" }}>
                  {timezone}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <PrimaryButton
            title="Finish setup & open Home"
            loading={saving}
            onPress={handleSave}
          />
        </Card>
      </ScrollView>

      <Modal visible={tzSheetOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 22) },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>
                Select Timezone
              </Text>
              <TouchableOpacity onPress={() => setTzSheetOpen(false)}>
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
                      style={{
                        color: active ? colors.accent : colors.text,
                        fontSize: 15,
                        fontWeight: active ? "800" : "600",
                      }}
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
    padding: 20,
    gap: 20,
    paddingBottom: 36,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: colors.text,
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  desc: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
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
  tzLabel: {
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
});
