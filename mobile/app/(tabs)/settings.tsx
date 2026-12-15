import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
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
import { colors, radius } from "../../src/theme";

export default function SettingsScreen() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Asia/Kolkata");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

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
      const { error } = await supabase
        .from("profiles")
        .update({
          username: parsed.data.username,
          display_name: parsed.data.displayName,
          timezone: parsed.data.timezone,
        })
        .eq("id", user.id);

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
      <ScrollView contentContainerStyle={styles.container}>
        <View>
          <Text style={styles.eyebrow}>ACCOUNT PREFERENCES</Text>
          <Text style={styles.title}>Profile &amp; Settings</Text>
        </View>

        <Card style={{ gap: 14 }}>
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
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <FieldInput
            label="Unique Username"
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

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Timezone</Text>
            <View style={styles.tzWrap}>
              {SUPPORTED_TIMEZONES.map((tz) => {
                const active = timezone === tz;
                return (
                  <TouchableOpacity
                    key={tz}
                    onPress={() => setTimezone(tz)}
                    style={[styles.tzChip, active ? styles.tzChipActive : null]}
                  >
                    <Text
                      style={[
                        styles.tzText,
                        active ? styles.tzTextActive : null,
                      ]}
                    >
                      {tz}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <PrimaryButton
            title="Save changes"
            loading={saving}
            onPress={handleSave}
          />
        </Card>

        <Card style={{ gap: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Google Account</Text>
            <BadgePill label="Connected" tone="settled" />
          </View>

          <View style={styles.emailBox}>
            <Text style={styles.label}>EMAIL</Text>
            <Text style={styles.emailText}>
              {user?.email ?? "Signed in with Google"}
            </Text>
          </View>

          <PrimaryButton
            title="Sign out"
            variant="outline"
            onPress={() => void signOut()}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 2,
  },
  msgBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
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
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  tzWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tzChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tzChipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  tzText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  tzTextActive: {
    color: colors.creamText,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  emailBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 12,
    gap: 4,
  },
  emailText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
});
