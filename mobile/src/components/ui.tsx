import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { formatPaise, type FormatMoneyOptions } from "../lib/currency";
import { colors, radius } from "../theme";

export function BrandMark() {
  return (
    <View style={styles.brandRow}>
      <View style={styles.logoBadge}>
        <Text style={styles.logoSymbol}>₹</Text>
      </View>
      <View>
        <Text style={styles.logoTitle}>
          Paisa<Text style={{ color: colors.accent }}>Party</Text>
        </Text>
        <Text style={styles.logoSubtitle}>PERSONAL · PARTIES</Text>
      </View>
    </View>
  );
}

export function Card({
  children,
  variant = "dark",
  style,
}: {
  children: React.ReactNode;
  variant?: "dark" | "cream" | "accent" | "subtle";
  style?: ViewStyle;
}) {
  const variantStyle =
    variant === "cream"
      ? styles.cardCream
      : variant === "accent"
        ? styles.cardAccent
        : variant === "subtle"
          ? styles.cardSubtle
          : styles.cardDark;

  return <View style={[styles.cardBase, variantStyle, style]}>{children}</View>;
}

type MoneyTone = "neutral" | "income" | "expense" | "owed" | "owe" | "settled";

export function MoneyText({
  paise,
  tone = "neutral",
  showSign = false,
  trimZeroDecimals = false,
  style,
}: FormatMoneyOptions & {
  paise: number;
  tone?: MoneyTone;
  style?: TextStyle;
}) {
  const color =
    tone === "income" || tone === "owed"
      ? colors.income
      : tone === "expense" || tone === "owe"
        ? colors.expense
        : tone === "settled"
          ? colors.accent
          : colors.text;

  return (
    <Text
      style={[
        styles.moneyText,
        { color, fontVariant: ["tabular-nums"] },
        style,
      ]}
    >
      {formatPaise(paise, { showSign, trimZeroDecimals })}
    </Text>
  );
}

export function BadgePill({
  label,
  tone = "settled",
}: {
  label: string;
  tone?: "income" | "expense" | "settled" | "muted";
}) {
  const bg =
    tone === "income"
      ? colors.incomeBg
      : tone === "expense"
        ? colors.expenseBg
        : tone === "muted"
          ? colors.bgSubtle
          : "#15281F";
  const textColor =
    tone === "income"
      ? colors.income
      : tone === "expense"
        ? colors.expense
        : tone === "muted"
          ? colors.textMuted
          : colors.accent;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "cream" | "outline" | "danger";
  style?: ViewStyle;
}) {
  const bgStyle =
    variant === "cream"
      ? { backgroundColor: colors.cream }
      : variant === "outline"
        ? {
            backgroundColor: colors.bgSubtle,
            borderWidth: 1,
            borderColor: colors.borderStrong,
          }
        : variant === "danger"
          ? {
              backgroundColor: colors.expenseBg,
              borderWidth: 1,
              borderColor: "rgba(251,113,133,0.4)",
            }
          : { backgroundColor: colors.primary };

  const textColor =
    variant === "cream"
      ? colors.creamText
      : variant === "danger"
        ? "#FDA4AF"
        : colors.text;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.btnBase,
        bgStyle,
        (disabled || loading) && { opacity: 0.55 },
        style,
      ]}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={textColor}
          style={{ marginRight: 8 }}
        />
      )}
      <Text style={[styles.btnText, { color: textColor }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function FieldInput({
  label,
  error,
  style,
  ...props
}: TextInputProps & { label?: string; error?: string }) {
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          error ? { borderColor: colors.expense } : null,
          style,
        ]}
        {...props}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  logoSymbol: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  logoTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  logoSubtitle: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginTop: 1,
  },
  cardBase: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  cardDark: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  cardCream: {
    backgroundColor: colors.cream,
    borderColor: "#D3DCC5",
  },
  cardAccent: {
    backgroundColor: colors.primary,
    borderColor: "rgba(133,187,101,0.35)",
  },
  cardSubtle: {
    backgroundColor: colors.bgSubtle,
    borderColor: colors.border,
  },
  moneyText: {
    fontWeight: "700",
    fontSize: 16,
  },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  btnBase: {
    minHeight: 44,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  fieldWrap: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  input: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  errorText: {
    color: colors.expense,
    fontSize: 12,
    fontWeight: "600",
  },
});
