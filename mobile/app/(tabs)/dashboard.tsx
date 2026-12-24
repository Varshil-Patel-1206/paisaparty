import React, { useCallback, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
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
import { computeBudgetProgress } from "../../src/lib/growth";
import {
  computeSpendingAnalytics,
  type CrossPartyNetSummary,
  type DashboardScope,
  type PartyUserShareExpense,
} from "../../src/lib/insights";
import {
  loadMobilePartyInsights,
  loadMobilePersonalExpenses,
} from "../../src/lib/insights-queries";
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

const SCOPES: Array<{ value: DashboardScope; label: string }> = [
  { value: "combined", label: "All" },
  { value: "personal", label: "Personal" },
  { value: "parties", label: "Parties" },
];

function compactRupees(paise: number): string {
  const rupees = Math.round(paise / 100);
  if (rupees === 0) return "₹0";
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  if (rupees >= 1000) {
    return `₹${(rupees / 1000).toFixed(rupees >= 10000 ? 0 : 1)}k`;
  }
  return `₹${rupees}`;
}

export default function DashboardScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [period, setPeriod] = useState<SummaryPeriod>("this_month");
  const [scope, setScope] = useState<DashboardScope>("combined");
  const [summary, setSummary] = useState<PersonalCashFlowSummary>(() =>
    computePersonalSummary([]),
  );
  const [allPersonalExpenses, setAllPersonalExpenses] = useState<
    Pick<
      PersonalTransaction,
      "type" | "amount_paise" | "category" | "occurred_at" | "archived_at"
    >[]
  >([]);
  const [partyShareExpenses, setPartyShareExpenses] = useState<
    PartyUserShareExpense[]
  >([]);
  const [crossParty, setCrossParty] = useState<CrossPartyNetSummary | null>(
    null,
  );
  const [recent, setRecent] = useState<PersonalTransaction[]>([]);
  const [categories, setCategories] = useState<PersonalCategory[]>([]);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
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

    const [pRes, rRes, cRes, pExpRows, partyInsights] = await Promise.all([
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
      loadMobilePersonalExpenses(user.id),
      loadMobilePartyInsights(user.id),
    ]);

    // Safe unread notifications badge count
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null)
      .then(({ count, error }) => {
        if (!error && typeof count === "number") setUnreadAlerts(count);
        else setUnreadAlerts(0);
      });

    if (pRes.data) {
      setSummary(computePersonalSummary(pRes.data as PersonalTransaction[]));
    }
    setRecent((rRes.data as PersonalTransaction[] | null) ?? []);
    setCategories((cRes.data as PersonalCategory[] | null) ?? []);
    setAllPersonalExpenses(pExpRows);
    setPartyShareExpenses(partyInsights.myPartyShareExpenses);
    setCrossParty(partyInsights.crossParty);
  }, [user, period]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const analytics = useMemo(
    () =>
      computeSpendingAnalytics({
        scope,
        period,
        personalTransactions: allPersonalExpenses,
        partyShareExpenses,
      }),
    [scope, period, allPersonalExpenses, partyShareExpenses],
  );

  const maxMonthTotal = Math.max(
    1,
    ...analytics.monthlySeries.map((m) => m.totalPaise),
  );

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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <TouchableOpacity
              onPress={() => router.push("/notifications")}
              activeOpacity={0.8}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name="notifications-outline"
                size={18}
                color={colors.text}
              />
              {unreadAlerts > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 7,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors.primaryLight,
                  }}
                />
              )}
            </TouchableOpacity>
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

        {/* Monthly Budget Alert Card */}
        {(() => {
          const bp = computeBudgetProgress(
            analytics.totalSpentPaise,
            profile?.monthly_budget_paise,
          );
          if (!bp) return null;
          const barColor =
            bp.status === "over"
              ? colors.expense
              : bp.status === "warning"
                ? "#F59E0B"
                : colors.primaryBright;
          return (
            <Card
              style={{
                gap: 8,
                borderColor:
                  bp.status === "over"
                    ? "rgba(251,113,133,0.45)"
                    : bp.status === "warning"
                      ? "rgba(245,158,11,0.45)"
                      : colors.borderStrong,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: "700" }}>
                  Monthly Budget ({bp.percent}%)
                </Text>
                <Text style={{ color: barColor, fontSize: 12, fontWeight: "800" }}>
                  {formatPaise(bp.spentPaise)} / {formatPaise(bp.budgetPaise)}
                </Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={{
                    height: "100%",
                    borderRadius: radius.pill,
                    width: `${Math.min(100, Math.max(3, bp.percent))}%`,
                    backgroundColor: barColor,
                  }}
                />
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
                {bp.status === "over"
                  ? `Over budget by ${formatPaise(Math.abs(bp.remainingPaise))}.`
                  : bp.status === "warning"
                    ? `${formatPaise(bp.remainingPaise)} left before hitting your limit.`
                    : `${formatPaise(bp.remainingPaise)} remaining this period.`}
              </Text>
            </Card>
          );
        })()}

        {/* Monthly Personal + Party Spending Analytics */}
        <View style={styles.sectionBlock}>
          <SectionHeader title="Monthly spending" />
          <View style={styles.scopeTrack}>
            {SCOPES.map((s) => {
              const active = s.value === scope;
              return (
                <TouchableOpacity
                  key={s.value}
                  activeOpacity={0.85}
                  onPress={() => setScope(s.value)}
                  style={[
                    styles.scopeTab,
                    active ? styles.scopeTabActive : null,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.scopeTabText,
                      active ? styles.scopeTabTextActive : null,
                    ]}
                  >
                    {s.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Card style={{ gap: 14 }}>
            <View style={styles.chartHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.chartTitle}>
                  {scope === "personal"
                    ? "Personal (6 mo)"
                    : scope === "parties"
                      ? "Party Share (6 mo)"
                      : "Combined (6 mo)"}
                </Text>
                {analytics.maxCategory ? (
                  <Text style={styles.chartSub}>
                    Max:{" "}
                    <Text style={{ color: colors.accent, fontWeight: "700" }}>
                      {analytics.maxCategory.label}
                    </Text>{" "}
                    ({formatPaise(analytics.maxCategory.totalPaise)} ·{" "}
                    {analytics.maxCategory.percentOfTotal}%)
                  </Text>
                ) : (
                  <Text style={styles.chartSub}>
                    No expenses recorded for this selection.
                  </Text>
                )}
              </View>
              {analytics.avgMonthlySpentPaise > 0 && (
                <BadgePill
                  label={`Avg ${compactRupees(analytics.avgMonthlySpentPaise)}`}
                  tone="muted"
                />
              )}
            </View>

            <View style={styles.chartGrid}>
              {analytics.monthlySeries.map((pt) => {
                const totalPct =
                  pt.totalPaise > 0
                    ? Math.max(8, Math.round((pt.totalPaise / maxMonthTotal) * 100))
                    : 0;
                const partyPct =
                  pt.totalPaise > 0
                    ? Math.round((pt.partyPaise / pt.totalPaise) * 100)
                    : 0;
                const personalPct = 100 - partyPct;
                const isPeak = analytics.peakMonth?.monthKey === pt.monthKey;

                return (
                  <View key={pt.monthKey} style={styles.chartCol}>
                    <Text
                      style={[
                        styles.chartValLabel,
                        isPeak ? { color: colors.accent, fontWeight: "800" } : null,
                      ]}
                    >
                      {compactRupees(pt.totalPaise)}
                    </Text>
                    <View style={styles.chartBarTrack}>
                      {totalPct > 0 && (
                        <View
                          style={[styles.chartBarFillWrap, { height: `${totalPct}%` }]}
                        >
                          {pt.partyPaise > 0 && (
                            <View
                              style={{
                                width: "100%",
                                height: `${partyPct}%`,
                                backgroundColor: colors.cream,
                              }}
                            />
                          )}
                          {pt.personalPaise > 0 && (
                            <View
                              style={{
                                width: "100%",
                                height: `${personalPct}%`,
                                backgroundColor: colors.primaryBright,
                              }}
                            />
                          )}
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.chartMonthLabel,
                        isPeak ? { color: colors.text, fontWeight: "800" } : null,
                      ]}
                    >
                      {pt.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.chartLegendRow}>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {(scope === "combined" || scope === "personal") && (
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: colors.primaryBright },
                      ]}
                    />
                    <Text style={styles.legendText}>Personal</Text>
                  </View>
                )}
                {(scope === "combined" || scope === "parties") && (
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: colors.cream },
                      ]}
                    />
                    <Text style={styles.legendText}>Party Share</Text>
                  </View>
                )}
              </View>
              <Text style={styles.chartTotalText}>
                {formatPaise(analytics.totalSpentPaise)}
              </Text>
            </View>
          </Card>
        </View>

        {/* Cross-Party Net With Friends Summary */}
        {crossParty && crossParty.friends.length > 0 && (
          <View style={styles.sectionBlock}>
            <SectionHeader
              title="Net with friends"
              actionLabel="See all"
              onAction={() => router.push("/(tabs)/parties")}
            />
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={styles.miniNetPill}>
                  <Text style={styles.miniNetLabel}>GET BACK</Text>
                  <Text style={[styles.miniNetVal, { color: colors.income }]}>
                    {formatPaise(crossParty.totalOwedToMePaise)}
                  </Text>
                </View>
                <View style={styles.miniNetPill}>
                  <Text style={styles.miniNetLabel}>YOU OWE</Text>
                  <Text style={[styles.miniNetVal, { color: colors.expense }]}>
                    {formatPaise(crossParty.totalIOwePaise)}
                  </Text>
                </View>
              </View>

              {crossParty.friends.slice(0, 3).map((friend) => {
                const owesMe = friend.totalNetPaise > 0;
                const iOwe = friend.totalNetPaise < 0;
                return (
                  <View key={friend.otherUserId} style={styles.friendCompactRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catName} numberOfLines={1}>
                        {friend.displayName}{" "}
                        <Text style={styles.catPct}>@{friend.username}</Text>
                      </Text>
                      <Text style={styles.txMeta}>
                        Across {friend.partyCount}{" "}
                        {friend.partyCount === 1 ? "party" : "parties"} ·{" "}
                        {owesMe
                          ? "Owes you"
                          : iOwe
                            ? "You owe"
                            : "Settled"}
                      </Text>
                    </View>
                    <MoneyText
                      paise={Math.abs(friend.totalNetPaise)}
                      tone={owesMe ? "owed" : iOwe ? "owe" : "settled"}
                      style={{ fontSize: 13 }}
                    />
                  </View>
                );
              })}
            </Card>
          </View>
        )}

        {/* Spending Breakdown */}
        <View style={styles.sectionBlock}>
          <SectionHeader
            title={
              scope === "parties"
                ? "Top parties (my share)"
                : scope === "combined"
                  ? "Where it went (all)"
                  : "Where it went"
            }
          />
          <Card style={{ gap: 14 }}>
            {analytics.topCategories.length === 0 ? (
              <Text style={styles.mutedText}>
                No expenses recorded for this period yet.
              </Text>
            ) : (
              analytics.topCategories.slice(0, 5).map((item, idx) => (
                <View key={item.key} style={{ gap: 7 }}>
                  <View style={styles.catRow}>
                    <Text style={[styles.catName, { flex: 1 }]} numberOfLines={1}>
                      {item.label}{" "}
                      {idx === 0 && (
                        <Text style={{ color: colors.accent, fontSize: 11 }}>
                          · MAX
                        </Text>
                      )}
                      {scope === "combined" && (
                        <Text style={styles.catPct}>
                          {" "}
                          · {item.source === "party" ? "Party" : "Personal"}
                        </Text>
                      )}{" "}
                      <Text style={styles.catPct}>
                        ({item.percentOfTotal}%)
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
                        {
                          width: `${Math.max(4, item.percentOfTotal)}%`,
                          backgroundColor:
                            item.source === "party"
                              ? colors.cream
                              : colors.primaryBright,
                        },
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
  scopeTrack: {
    flexDirection: "row",
    alignItems: "center",
    padding: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#0D150D",
    gap: 4,
  },
  scopeTab: {
    flex: 1,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  scopeTabActive: {
    backgroundColor: colors.cream,
  },
  scopeTabText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    includeFontPadding: false,
  },
  scopeTabTextActive: {
    color: colors.creamText,
  },
  chartHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  chartTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
  },
  chartSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  chartGrid: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 6,
    paddingTop: 4,
  },
  chartCol: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  chartValLabel: {
    color: colors.textMuted,
    fontSize: 9.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  chartBarTrack: {
    width: "78%",
    height: 112,
    borderRadius: 10,
    backgroundColor: colors.bgSubtle,
    justifyContent: "flex-end",
    overflow: "hidden",
    padding: 2,
  },
  chartBarFillWrap: {
    width: "100%",
    borderRadius: 7,
    overflow: "hidden",
  },
  chartMonthLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
  chartLegendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
  chartTotalText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  miniNetPill: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  miniNetLabel: {
    color: colors.textMuted,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  miniNetVal: {
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  friendCompactRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
});
