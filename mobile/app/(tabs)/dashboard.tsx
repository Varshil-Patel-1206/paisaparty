import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { TransactionModal } from "../../src/components/transaction-modal";
import {
  BadgePill,
  Card,
  MoneyText,
  PrimaryButton,
} from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import {
  computePersonalSummary,
  getPeriodDateRange,
  type PersonalCashFlowSummary,
  type SummaryPeriod,
} from "../../src/lib/summary";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius } from "../../src/theme";
import type { PersonalCategory, PersonalTransaction } from "../../src/types/database";

const PERIODS: Array<{ value: SummaryPeriod; label: string }> = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_90_days", label: "90 days" },
  { value: "all_time", label: "All time" },
];

export default function DashboardScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [period, setPeriod] = useState<SummaryPeriod>("this_month");
  const [summary, setSummary] = useState<PersonalCashFlowSummary>(() =>
    computePersonalSummary([]),
  );
  const [recent, setRecent] = useState<PersonalTransaction[]>([]);
  const [categories, setCategories] = useState<PersonalCategory[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const { from, to } = getPeriodDateRange(period);

    let periodQ = supabase
      .from("personal_transactions")
      .select("type, amount_paise, category, archived_at")
      .eq("user_id", user.id)
      .is("archived_at", null);

    if (from) periodQ = periodQ.gte("occurred_at", from);
    if (to) periodQ = periodQ.lte("occurred_at", to);

    const [pRes, rRes, cRes] = await Promise.all([
      periodQ,
      supabase
        .from("personal_transactions")
        .select("*")
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("occurred_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("personal_categories")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
    ]);

    if (pRes.data) {
      setSummary(computePersonalSummary(pRes.data as PersonalTransaction[]));
    }
    setRecent((rRes.data as PersonalTransaction[] | null) ?? []);
    setCategories((cRes.data as PersonalCategory[] | null) ?? []);
  }, [user, period]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  const netTone =
    summary.netCashFlowPaise > 0
      ? "income"
      : summary.netCashFlowPaise < 0
        ? "expense"
        : "settled";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        {/* Header Vault Banner */}
        <Card style={styles.heroCard}>
          <View style={styles.eyebrowRow}>
            <Ionicons name="lock-closed" size={12} color={colors.accent} />
            <Text style={styles.eyebrow}>
              PRIVATE CASH FLOW · {getPeriodDateRange(period).label.toUpperCase()}
            </Text>
          </View>

          <View style={styles.greetingRow}>
            <Text style={styles.greeting}>
              Hey, {profile?.display_name ?? "there"}
            </Text>
            {profile?.username ? (
              <BadgePill label={`@${profile.username}`} tone="settled" />
            ) : null}
          </View>

          {/* Period 2x2 Matrix */}
          <View style={styles.periodGrid}>
            {PERIODS.map((p) => {
              const active = p.value === period;
              return (
                <TouchableOpacity
                  key={p.value}
                  onPress={() => setPeriod(p.value)}
                  style={[
                    styles.periodBtn,
                    active ? styles.periodBtnActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.periodText,
                      active ? styles.periodTextActive : null,
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <PrimaryButton
            title="+ Add transaction"
            onPress={() => setModalOpen(true)}
          />
        </Card>

        {/* KPI Cards */}
        <Card style={{ borderColor: "rgba(53,125,57,0.45)", gap: 6 }}>
          <View style={styles.kpiHeader}>
            <Text style={styles.kpiLabel}>NET CASH FLOW</Text>
            <View style={styles.kpiIcon}>
              <Ionicons name="wallet-outline" size={16} color={colors.accent} />
            </View>
          </View>
          <MoneyText
            paise={summary.netCashFlowPaise}
            tone={netTone}
            showSign
            style={{ fontSize: 30 }}
          />
          <Text style={styles.kpiSub}>
            Across {summary.transactionCount} active{" "}
            {summary.transactionCount === 1 ? "entry" : "entries"}
          </Text>
        </Card>

        <View style={styles.twoCol}>
          <Card style={{ flex: 1, gap: 6 }}>
            <Text style={styles.kpiLabel}>INCOME</Text>
            <MoneyText
              paise={summary.incomePaise}
              tone="income"
              style={{ fontSize: 20 }}
            />
          </Card>
          <Card style={{ flex: 1, gap: 6 }}>
            <Text style={styles.kpiLabel}>EXPENSE</Text>
            <MoneyText
              paise={summary.expensePaise}
              tone="expense"
              style={{ fontSize: 20 }}
            />
          </Card>
        </View>

        {/* Top Categories */}
        <Card style={{ gap: 12 }}>
          <Text style={styles.sectionTitle}>Top expense categories</Text>
          {summary.topExpenseCategories.length === 0 ? (
            <Text style={styles.mutedText}>
              No personal expenses recorded in this period yet.
            </Text>
          ) : (
            summary.topExpenseCategories.map((item) => (
              <View key={item.category} style={{ gap: 6 }}>
                <View style={styles.catRow}>
                  <Text style={styles.catName}>
                    {item.category}{" "}
                    <Text style={{ color: colors.textMuted }}>
                      ({item.percentOfExpense}%)
                    </Text>
                  </Text>
                  <MoneyText paise={item.totalPaise} style={{ fontSize: 13 }} />
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${Math.max(4, item.percentOfExpense)}%` },
                    ]}
                  />
                </View>
              </View>
            ))
          )}
        </Card>

        {/* Recent Transactions */}
        <Card style={{ gap: 12 }}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent transactions</Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/transactions")}
            >
              <Text style={styles.linkText}>View all →</Text>
            </TouchableOpacity>
          </View>

          {recent.length === 0 ? (
            <Text style={styles.mutedText}>
              Your wallet is suspiciously peaceful. Tap "+ Add transaction" to
              log your first entry.
            </Text>
          ) : (
            recent.map((tx, idx) => {
              const isIncome = tx.type === "income";
              return (
                <View
                  key={tx.id}
                  style={[
                    styles.txRow,
                    idx > 0 ? styles.txDivider : null,
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {tx.counterparty || tx.note || tx.category}
                    </Text>
                    <Text style={styles.txMeta} numberOfLines={1}>
                      {tx.category} ·{" "}
                      {format(parseISO(tx.occurred_at), "dd MMM yyyy")}
                    </Text>
                  </View>
                  <MoneyText
                    paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                    tone={isIncome ? "income" : "expense"}
                    showSign
                    style={{ fontSize: 14 }}
                  />
                </View>
              );
            })
          )}
        </Card>

        {/* Shared Parties Callout */}
        <Card style={{ borderColor: "#344B34", gap: 10 }}>
          <BadgePill label="SHARED LEDGERS" tone="settled" />
          <Text style={styles.sectionTitle}>Shared Parties</Text>
          <Text style={styles.mutedText}>
            Split trips, hostel bills, and flat rent without mixing them into
            your private ledger.
          </Text>
          <PrimaryButton
            title="Open Parties"
            variant="cream"
            onPress={() => router.push("/(tabs)/parties")}
          />
        </Card>
      </ScrollView>

      {user && (
        <TransactionModal
          visible={modalOpen}
          mode="create"
          userId={user.id}
          customCategories={categories}
          onClose={() => setModalOpen(false)}
          onSaved={() => void loadData()}
        />
      )}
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
  heroCard: {
    backgroundColor: "#0B120B",
    borderColor: "#2C402C",
    gap: 14,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  greetingRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  greeting: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "800",
  },
  periodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    backgroundColor: "#0F170F",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#2A3C2A",
    padding: 4,
  },
  periodBtn: {
    width: "48.8%",
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
  },
  periodBtnActive: {
    backgroundColor: colors.cream,
  },
  periodText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  periodTextActive: {
    color: colors.creamText,
  },
  kpiHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  kpiLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  kpiIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#15281F",
    alignItems: "center",
    justifyContent: "center",
  },
  kpiSub: {
    color: colors.textMuted,
    fontSize: 12,
  },
  twoCol: {
    flexDirection: "row",
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  linkText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  catRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  catName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  barTrack: {
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: "#1C281C",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  txDivider: {
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
  },
  txTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  txMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
