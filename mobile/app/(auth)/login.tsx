import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  BrandMark,
  Card,
  PrimaryButton,
} from "../../src/components/ui";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius } from "../../src/theme";

const HIGHLIGHTS: Array<{ icon: keyof typeof Ionicons.glyphMap; text: string }> = [
  { icon: "lock-closed-outline", text: "Private personal ledger & cash flow" },
  { icon: "people-outline", text: "Fair multi-payer & exact paisa splits" },
  { icon: "sync-outline", text: "Live sync with your PaisaParty web account" },
];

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

        <View style={styles.heroBlock}>
          <View style={styles.emblemRing}>
            <Image
              source={require("../../assets/brand-logo.png")}
              style={styles.emblemInner}
              resizeMode="cover"
            />
          </View>

          <Text style={styles.title}>
            Calm money for you &amp;{" "}
            <Text style={{ color: colors.accent }}>your Parties.</Text>
          </Text>

          <Text style={styles.subtitle}>
            Track monthly cash flow privately and split hostel, trip, or flat
            expenses cleanly.
          </Text>

          <View style={styles.highlightList}>
            {HIGHLIGHTS.map((h) => (
              <View key={h.text} style={styles.highlightRow}>
                <View style={styles.highlightIcon}>
                  <Ionicons name={h.icon} size={15} color={colors.accent} />
                </View>
                <Text style={styles.highlightText}>{h.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <Card style={styles.card}>
          {error ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <PrimaryButton
            title="Continue with Google"
            icon="logo-google"
            variant="cream"
            loading={loading}
            onPress={handleGooglePress}
          />

          <Text style={styles.trustText}>
            Integer paise math · Zero bank credentials needed
          </Text>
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
    paddingTop: 18,
    paddingBottom: 24,
    justifyContent: "space-between",
  },
  heroBlock: {
    gap: 14,
  },
  emblemRing: {
    width: 62,
    height: 62,
    borderRadius: 22,
    backgroundColor: "rgba(56, 161, 105, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(134, 239, 172, 0.25)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emblemInner: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.primaryBright,
    alignItems: "center",
    justifyContent: "center",
  },
  emblemText: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
  },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "800",
    lineHeight: 41,
    letterSpacing: -0.7,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  highlightList: {
    gap: 10,
    marginTop: 6,
  },
  highlightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  highlightIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  highlightText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  card: {
    gap: 12,
    padding: 18,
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
  trustText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
});
