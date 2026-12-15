import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  BadgePill,
  BrandMark,
  Card,
  PrimaryButton,
} from "../../src/components/ui";
import { useAuth } from "../../src/providers/auth-provider";
import { colors } from "../../src/theme";

export default function LoginScreen() {
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGooglePress() {
    setLoading(true);
    setError(null);
    const res = await signInWithGoogle();
    if (!res.ok) {
      setError(res.error ?? "Google sign-in failed.");
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <BrandMark />

        <View style={styles.heroCopy}>
          <BadgePill label="PRIVATE LEDGER · FAIR PARTIES" tone="settled" />
          <Text style={styles.title}>
            Calm, fair personal &amp;{" "}
            <Text style={{ color: colors.accent }}>Party money.</Text>
          </Text>
          <Text style={styles.subtitle}>
            Track your private monthly cash flow, split hostel or trip bills down
            to the exact paisa, and settle cleanly.
          </Text>
        </View>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Sign in with Google</Text>
          <Text style={styles.cardDesc}>
            Syncs instantly with your PaisaParty web ledger and Supabase RLS
            account.
          </Text>

          {error ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <PrimaryButton
            title="Continue with Google"
            variant="cream"
            loading={loading}
            onPress={handleGooglePress}
          />

          <View style={styles.trustRow}>
            <Ionicons name="shield-checkmark" size={14} color={colors.accent} />
            <Text style={styles.trustText}>
              Zero bank pulls · Integer paise math · Strict RLS
            </Text>
          </View>
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flex: 1,
    paddingHorizontal: 22,
    paddingVertical: 28,
    justifyContent: "space-between",
  },
  heroCopy: {
    gap: 12,
  },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "800",
    lineHeight: 40,
    letterSpacing: -0.6,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    gap: 14,
    padding: 20,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  cardDesc: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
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
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 4,
  },
  trustText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
});
