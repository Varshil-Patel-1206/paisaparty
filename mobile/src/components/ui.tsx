import React from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatPaise, type FormatMoneyOptions } from "../lib/currency";
import { colors, radius } from "../theme";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.brandRow}>
      <Image
        source={require("../../assets/brand-logo.png")}
        style={[styles.logoBadge, compact && styles.logoBadgeCompact]}
        resizeMode="cover"
      />
      <View>
        <Text style={[styles.logoTitle, compact && { fontSize: 16 }]}>
          Paisa<Text style={{ color: colors.accent }}>Party</Text>
        </Text>
        {!compact ? (
          <Text style={styles.logoSubtitle}>PERSONAL · PARTIES</Text>
        ) : null}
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

export function AvatarCircle({
  label,
  size = 42,
  tone = "emerald",
}: {
  label: string;
  size?: number;
  tone?: "emerald" | "cream" | "income" | "expense" | "muted";
}) {
  const letter = (label.trim()[0] ?? "P").toUpperCase();
  const bg =
    tone === "cream"
      ? colors.cream
      : tone === "income"
        ? colors.incomeBg
        : tone === "expense"
          ? colors.expenseBg
          : tone === "muted"
            ? colors.surfaceElevated
            : "rgba(47, 133, 90, 0.22)";

  const fg =
    tone === "cream"
      ? colors.creamText
      : tone === "income"
        ? colors.income
        : tone === "expense"
          ? colors.expense
          : tone === "muted"
            ? colors.textSecondary
            : colors.accent;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        borderWidth: tone === "emerald" ? 1 : 0,
        borderColor: "rgba(134, 239, 172, 0.24)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: fg,
          fontSize: Math.round(size * 0.4),
          fontWeight: "800",
        }}
      >
        {letter}
      </Text>
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeaderRow}>
      <Text style={styles.sectionHeaderTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.sectionActionBtn}
        >
          <Text style={styles.sectionActionText}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.accent} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

type MoneyTone = "neutral" | "income" | "expense" | "owed" | "owe" | "settled" | "dark";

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
    tone === "dark"
      ? colors.creamText
      : tone === "income" || tone === "owed"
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
  tone?: "income" | "expense" | "settled" | "muted" | "dark";
}) {
  const bg =
    tone === "dark"
      ? "rgba(16, 25, 16, 0.1)"
      : tone === "income"
        ? colors.incomeBg
        : tone === "expense"
          ? colors.expenseBg
          : tone === "muted"
            ? colors.surfaceElevated
            : "rgba(47, 133, 90, 0.18)";
  const textColor =
    tone === "dark"
      ? colors.creamText
      : tone === "income"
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
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "cream" | "outline" | "danger";
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const bgStyle =
    variant === "cream"
      ? { backgroundColor: colors.cream }
      : variant === "outline"
        ? {
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.borderStrong,
          }
        : variant === "danger"
          ? {
              backgroundColor: colors.expenseBg,
              borderWidth: 1,
              borderColor: "rgba(251,113,133,0.4)",
            }
          : { backgroundColor: colors.primaryBright };

  const textColor =
    variant === "cream"
      ? colors.creamText
      : variant === "danger"
        ? "#FDA4AF"
        : "#FFFFFF";

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.btnBase,
        bgStyle,
        (disabled || loading) && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={textColor}
          style={{ marginRight: 8 }}
        />
      ) : icon ? (
        <Ionicons
          name={icon}
          size={17}
          color={textColor}
          style={{ marginRight: 7 }}
        />
      ) : null}
      <Text style={[styles.btnText, { color: textColor }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function FieldInput({
  label,
  error,
  rightAccessory,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string;
  rightAccessory?: React.ReactNode;
}) {
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.inputRow}>
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            rightAccessory ? { flex: 1 } : { width: "100%" },
            error ? { borderColor: colors.expense } : null,
            style,
          ]}
          {...props}
        />
        {rightAccessory}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.primaryBright,
    alignItems: "center",
    justifyContent: "center",
  },
  logoBadgeCompact: {
    width: 34,
    height: 34,
    borderRadius: 11,
  },
  logoSymbol: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
  },
  logoTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  logoSubtitle: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.6,
    marginTop: 1,
  },
  cardBase: {
    borderRadius: radius.xl,
    borderCurve: "continuous",
    borderWidth: 1,
    padding: 18,
  },
  cardDark: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  cardCream: {
    backgroundColor: colors.cream,
    borderColor: "#D6DEC9",
  },
  cardAccent: {
    backgroundColor: colors.primary,
    borderColor: "rgba(134, 239, 172, 0.35)",
  },
  cardSubtle: {
    backgroundColor: colors.bgSubtle,
    borderColor: colors.border,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  sectionHeaderTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  sectionActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  sectionActionText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  moneyText: {
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: -0.3,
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
    minHeight: 48,
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  fieldWrap: {
    gap: 7,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  errorText: {
    color: colors.expense,
    fontSize: 12,
    fontWeight: "600",
  },
});
