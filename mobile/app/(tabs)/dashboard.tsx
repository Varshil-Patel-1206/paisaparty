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
  AvatarCircle,
  BadgePill,
  Card,
  MoneyText,
  PrimaryButton,
  SectionHeader,
} from "../../src/components/ui";
import { formatPaise } from "../../src/lib/currency";
import { supabase } from "../../src/lib/supabase";
import {
  computePersonalSummary,
  getPeriodDateRange,
  type PersonalCashFlowSummary,
  type SummaryPeriod,
} from "../../src/lib/summary";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius, spacing } from "../../src/theme";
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
  const [editingTx, setEditingTx] = useState<PersonalTransaction | undefined>(
    undefined,
  );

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
        .limit(5),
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

  const firstName = (profile?.display_name ?? "there").trim().split(/\s+/)[0];
  const netStatusLabel =
    summary.netCashFlowPaise > 0
      ? "Surplus"
      : summary.netCashFlowPaise < 0
        ? "Deficit"
        : "Balanced";

  const netHeroColor =
    summary.netCashFlowPaise > 0
      ? "#15803D"
      : summary.netCashFlowPaise < 0
        ? "#BE123C"
        : colors.creamText;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        {/* Open Editorial Greeting */}
        <View style={styles.topHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>
              YOUR PERSONAL MONEY ·{" "}
              {getPeriodDateRange(period).label.toUpperCase()}
            </Text>
            <Text style={styles.greeting} numberOfLines={1}>
              Hey, {firstName}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/settings")}
            activeOpacity={0.8}
            style={styles.profilePill}
          >
            <AvatarCircle
              label={profile?.display_name ?? profile?.username ?? "P"}
              size={38}
              tone="emerald"
            />
          </TouchableOpacity>
        </View>

        {/* Sleek Single-Row Horizontal Period Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodRow}
        >
          {PERIODS.map((p) => {
            const active = p.value === period;
            return (
              <TouchableOpacity
                key={p.value}
                onPress={() => setPeriod(p.value)}
                style={[
                  styles.periodPill,
                  active ? styles.periodPillActive : null,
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
        </ScrollView>

        {/* Warm Cream Centerpiece Hero Card */}
        <Card variant="cream" style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>YOUR BALANCE</Text>
            <BadgePill
              label={`${netStatusLabel} · ${summary.transactionCount} ${
                summary.transactionCount === 1 ? "entry" : "entries"
              }`}
              tone="dark"
            />
          </View>

          <Text
            style={[
              styles.heroAmount,
              { color: netHeroColor, fontVariant: ["tabular-nums"] },
            ]}
          >
            {formatPaise(summary.netCashFlowPaise, { showSign: true })}
          </Text>

          <View style={styles.heroStatsBar}>
            <View style={styles.heroStatCol}>
              <View style={styles.statTagRow}>
                <Ionicons name="arrow-down-circle" size={14} color="#15803D" />
                <Text style={styles.statTag}>EARNED</Text>
              </View>
              <Text
                style={[
                  styles.statVal,
                  { color: "#15803D", fontVariant: ["tabular-nums"] },
                ]}
              >
                {formatPaise(summary.incomePaise)}
              </Text>
            </View>

            <View style={styles.heroStatDivider} />

            <View style={styles.heroStatCol}>
              <View style={styles.statTagRow}>
                <Ionicons name="arrow-up-circle" size={14} color="#BE123C" />
                <Text style={styles.statTag}>SPENT</Text>
              </View>
              <Text
                style={[
                  styles.statVal,
                  { color: "#BE123C", fontVariant: ["tabular-nums"] },
                ]}
              >
                {formatPaise(summary.expensePaise)}
              </Text>
            </View>
          </View>
        </Card>

        {/* Primary Thumb Actions */}
        <View style={styles.actionRow}>
          <PrimaryButton
            title="Add Entry"
            icon="add-circle-outline"
            onPress={() => {
              setEditingTx(undefined);
              setModalOpen(true);
            }}
            style={{ flex: 1.15 }}
          />
          <PrimaryButton
            title="Parties"
            icon="people-outline"
            variant="outline"
            onPress={() => router.push("/(tabs)/parties")}
            style={{ flex: 0.85 }}
          />
        </View>

        {summary.transactionCount === 0 && (
          <Card
            style={{
              gap: 10,
              borderColor: "rgba(133, 187, 101, 0.35)",
              backgroundColor: "#111A11",
            }}
          >
            <Text
              style={{
                color: colors.accent,
                fontSize: 12,
                fontWeight: "800",
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              Quick Start
            </Text>
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
              1. Tap <Text style={{ fontWeight: "800" }}>Add Entry</Text> to log
              your personal income or expenses.
            </Text>
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
              2. Open <Text style={{ fontWeight: "800" }}>Parties</Text> to
              split group bills (hostel, trips, dinners) with friends.
            </Text>
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
              3. Settlements wait for member approval before balances change.
            </Text>
          </Card>
        )}

        {/* Spending Breakdown */}
        <View style={styles.sectionBlock}>
          <SectionHeader title="Where it went" />
          <Card style={{ gap: 14 }}>
            {summary.topExpenseCategories.length === 0 ? (
              <Text style={styles.mutedText}>
                No expenses recorded for this period yet.
              </Text>
            ) : (
              summary.topExpenseCategories.slice(0, 4).map((item) => (
                <View key={item.category} style={{ gap: 7 }}>
                  <View style={styles.catRow}>
                    <Text style={styles.catName}>
                      {item.category}{" "}
                      <Text style={styles.catPct}>
                        · {item.percentOfExpense}%
                      </Text>
                    </Text>
                    <MoneyText
                      paise={item.totalPaise}
                      style={{ fontSize: 13 }}
                    />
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
        </View>

        {/* Recent Activity List */}
        <View style={styles.sectionBlock}>
          <SectionHeader
            title="Recent activity"
            actionLabel="See all"
            onAction={() => router.push("/(tabs)/transactions")}
          />

          <Card style={styles.listCard}>
            {recent.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons
                  name="wallet-outline"
                  size={24}
                  color={colors.textMuted}
                />
                <Text style={styles.mutedText}>
                  No entries yet. Tap Add Entry above to log your first rupee.
                </Text>
              </View>
            ) : (
              recent.map((tx, idx) => {
                const isIncome = tx.type === "income";
                return (
                  <TouchableOpacity
                    key={tx.id}
                    activeOpacity={0.75}
                    onPress={() => {
                      setEditingTx(tx);
                      setModalOpen(true);
                    }}
                    style={[styles.txRow, idx > 0 ? styles.txDivider : null]}
                  >
                    <View
                      style={[
                        styles.txIconWrap,
                        {
                          backgroundColor: isIncome
                            ? colors.incomeBg
                            : colors.expenseBg,
                        },
                      ]}
                    >
                      <Ionicons
                        name={isIncome ? "arrow-down" : "arrow-up"}
                        size={16}
                        color={isIncome ? colors.income : colors.expense}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {tx.counterparty || tx.note || tx.category}
                      </Text>
                      <Text style={styles.txMeta} numberOfLines={1}>
                        {tx.category} ·{" "}
                        {format(parseISO(tx.occurred_at), "dd MMM")}
                      </Text>
                    </View>
                    <MoneyText
                      paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                      tone={isIncome ? "income" : "expense"}
                      showSign
                      style={{ fontSize: 15 }}
                    />
                  </TouchableOpacity>
                );
              })
            )}
          </Card>
        </View>
      </ScrollView>

      {user && (
        <TransactionModal
          visible={modalOpen}
          mode={editingTx ? "edit" : "create"}
          userId={user.id}
          transaction={editingTx}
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
    paddingHorizontal: spacing.pageX,
    paddingTop: 14,
    paddingBottom: 32,
    gap: spacing.sectionGap,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  greeting: {
    color: colors.text,
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 2,
  },
  profilePill: {
    borderRadius: radius.pill,
  },
  periodRow: {
    gap: 8,
    paddingVertical: 2,
  },
  periodPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  periodPillActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  periodText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  periodTextActive: {
    color: colors.creamText,
  },
  heroCard: {
    padding: 20,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heroLabel: {
    color: colors.creamMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  heroAmount: {
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: -1,
  },
  heroStatsBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(16, 25, 16, 0.06)",
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  heroStatCol: {
    flex: 1,
    gap: 3,
  },
  heroStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: "rgba(16, 25, 16, 0.14)",
  },
  statTagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  statTag: {
    color: colors.creamMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  statVal: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  sectionBlock: {
    gap: 10,
  },
  catRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  catName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  catPct: {
    color: colors.textMuted,
    fontWeight: "600",
  },
  barTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.bgSubtle,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.primaryBright,
  },
  listCard: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  emptyBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 20,
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
  },
  txDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  txIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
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
