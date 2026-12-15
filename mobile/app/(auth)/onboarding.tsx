import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <BrandMark />
          <PrimaryButton
            title="Sign out"
            variant="outline"
            onPress={() => void signOut()}
            style={{ minHeight: 36, paddingHorizontal: 14, paddingVertical: 6 }}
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

          <View style={{ gap: 6 }}>
            <Text style={styles.tzLabel}>Timezone</Text>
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
            title="Finish setup & open Dashboard"
            loading={saving}
            onPress={handleSave}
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
    padding: 20,
    gap: 20,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
  },
  desc: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  errBox: {
    borderRadius: 12,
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
  tzLabel: {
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
});
