import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { TransactionModal } from "../../src/components/transaction-modal";
import {
  BadgePill,
  Card,
  MoneyText,
  PrimaryButton,
} from "../../src/components/ui";
import { formatPaise } from "../../src/lib/currency";
import {
  computeSpendingAnalytics,
  type PartyUserShareExpense,
} from "../../src/lib/insights";
import { loadMobilePartyInsights } from "../../src/lib/insights-queries";
import { supabase } from "../../src/lib/supabase";
import { computePersonalSummary } from "../../src/lib/summary";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius, spacing } from "../../src/theme";
import type { PersonalCategory, PersonalTransaction } from "../../src/types/database";

export default function TransactionsScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<PersonalTransaction[]>([]);
  const [categories, setCategories] = useState<PersonalCategory[]>([]);
  const [partyShares, setPartyShares] = useState<PartyUserShareExpense[]>([]);
  const [includeParties, setIncludeParties] = useState(true);
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<PersonalTransaction | undefined>(
    undefined,
  );

  const loadTransactions = useCallback(async () => {
    if (!user) return;
    let q = supabase
      .from("personal_transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    if (!showArchived) {
      q = q.is("archived_at", null);
    }
    if (typeFilter !== "all") {
      q = q.eq("type", typeFilter);
    }

    const [txRes, catRes, partyInsights] = await Promise.all([
      q,
      supabase
        .from("personal_categories")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
      loadMobilePartyInsights(user.id),
    ]);

    setRows((txRes.data as PersonalTransaction[] | null) ?? []);
    setCategories((catRes.data as PersonalCategory[] | null) ?? []);
    setPartyShares(partyInsights.myPartyShareExpenses);
  }, [user, typeFilter, showArchived]);

  useFocusEffect(
    useCallback(() => {
      void loadTransactions();
    }, [loadTransactions]),
  );

  const partyShareSummary = useMemo(
    () =>
      computeSpendingAnalytics({
        scope: "parties",
        period: "all_time",
        personalTransactions: [],
        partyShareExpenses: partyShares,
      }),
    [partyShares],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (tx) =>
        tx.category.toLowerCase().includes(q) ||
        (tx.counterparty ?? "").toLowerCase().includes(q) ||
        (tx.note ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  const summary = useMemo(
    () => computePersonalSummary(filteredRows),
    [filteredRows],
  );

  async function handleRefresh() {
    setRefreshing(true);
    await loadTransactions();
    setRefreshing(false);
  }

  async function toggleArchive(tx: PersonalTransaction) {
    if (!user) return;
    const isArchived = Boolean(tx.archived_at);
    const { error } = await supabase
      .from("personal_transactions")
      .update({ archived_at: isArchived ? null : new Date().toISOString() })
      .eq("id", tx.id)
      .eq("user_id", user.id);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }
    void loadTransactions();
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>
              @{profile?.username ?? "you"} · PRIVATE LEDGER
            </Text>
            <Text style={styles.title}>Ledger</Text>
          </View>
          <PrimaryButton
            title="Add"
            icon="add"
            onPress={() => {
              setEditingTx(undefined);
              setModalVisible(true);
            }}
            style={{ minHeight: 42, paddingHorizontal: 16, paddingVertical: 8 }}
          />
        </View>

        {/* Compact Search Bar */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search category, payee, or note..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          {search.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearch("")}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* View Switcher: All (+ Party Shares) vs Personal Only */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            onPress={() => setIncludeParties(true)}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: radius.pill,
              alignItems: "center",
              backgroundColor: includeParties ? colors.cream : colors.surface,
              borderWidth: 1,
              borderColor: includeParties ? colors.cream : colors.border,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: includeParties ? colors.creamText : colors.textMuted,
              }}
            >
              All (+ Party Shares)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setIncludeParties(false)}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: radius.pill,
              alignItems: "center",
              backgroundColor: !includeParties ? colors.cream : colors.surface,
              borderWidth: 1,
              borderColor: !includeParties ? colors.cream : colors.border,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: !includeParties ? colors.creamText : colors.textMuted,
              }}
            >
              Personal Only
            </Text>
          </TouchableOpacity>
        </View>

        {includeParties && partyShareSummary.topCategories.length > 0 && (
          <Card style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: "800" }}>
                My Shared Party Expenses
              </Text>
              <BadgePill
                label={formatPaise(partyShareSummary.partySpentPaise)}
                tone="settled"
              />
            </View>
            {partyShareSummary.topCategories.map((item) => {
              const partyId = item.key.replace(/^party:/, "");
              return (
                <TouchableOpacity
                  key={item.key}
                  activeOpacity={0.8}
                  onPress={() => router.push(`/party/${partyId}`)}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    paddingTop: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ color: colors.text, fontSize: 13.5, fontWeight: "700" }}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
                      My share ({item.percentOfTotal}%)
                    </Text>
                  </View>
                  <MoneyText
                    paise={item.totalPaise}
                    tone="expense"
                    style={{ fontSize: 13.5 }}
                  />
                </TouchableOpacity>
              );
            })}
          </Card>
        )}

        {/* Single-Row Horizontal Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(["all", "income", "expense"] as const).map((t) => {
            const active = typeFilter === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setTypeFilter(t)}
                style={[styles.pill, active ? styles.pillActive : null]}
              >
                <Text
                  style={[
                    styles.pillText,
                    active ? styles.pillTextActive : null,
                  ]}
                >
                  {t === "all" ? "All" : t === "income" ? "Income" : "Expense"}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={() => setShowArchived((s) => !s)}
            style={[styles.pill, showArchived ? styles.pillActive : null]}
          >
            <Text
              style={[
                styles.pillText,
                showArchived ? styles.pillTextActive : null,
              ]}
            >
              Archived
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Slim Net Summary Bar */}
        <View style={styles.summaryRibbon}>
          <View>
            <Text style={styles.summaryLabel}>
              FILTERED NET ({filteredRows.length})
            </Text>
            <MoneyText
              paise={summary.netCashFlowPaise}
              tone={
                summary.netCashFlowPaise > 0
                  ? "income"
                  : summary.netCashFlowPaise < 0
                    ? "expense"
                    : "settled"
              }
              showSign
              style={{ fontSize: 18, marginTop: 2 }}
            />
          </View>
          <View style={styles.ribbonRight}>
            <Text style={styles.miniStat}>
              In <Text style={{ color: colors.income }}>{formatPaise(summary.incomePaise)}</Text>
            </Text>
            <Text style={styles.miniStat}>
              Out <Text style={{ color: colors.expense }}>{formatPaise(summary.expensePaise)}</Text>
            </Text>
          </View>
        </View>

        {/* Clean Unstuffed Ledger List */}
        <Card style={styles.listCard}>
          {filteredRows.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons
                name="receipt-outline"
                size={26}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>
                No matching transactions found.
              </Text>
            </View>
          ) : (
            filteredRows.map((tx, idx) => {
              const isIncome = tx.type === "income";
              const archived = Boolean(tx.archived_at);
              return (
                <TouchableOpacity
                  key={tx.id}
                  activeOpacity={0.75}
                  onPress={() => {
                    setEditingTx(tx);
                    setModalVisible(true);
                  }}
                  style={[
                    styles.txRow,
                    idx > 0 ? styles.txDivider : null,
                    archived ? { opacity: 0.55 } : null,
                  ]}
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

                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.txName} numberOfLines={1}>
                      {tx.counterparty || tx.note || tx.category}
                    </Text>
                    <Text style={styles.txDate} numberOfLines={1}>
                      {tx.category} · {format(parseISO(tx.occurred_at), "dd MMM")}
                      {archived ? " · Archived" : ""}
                    </Text>
                  </View>

                  <View style={styles.txRight}>
                    <MoneyText
                      paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                      tone={isIncome ? "income" : "expense"}
                      showSign
                      style={{ fontSize: 15 }}
                    />
                    <TouchableOpacity
                      onPress={() => void toggleArchive(tx)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      style={styles.archiveIconBtn}
                    >
                      <Ionicons
                        name={archived ? "refresh-outline" : "archive-outline"}
                        size={16}
                        color={archived ? colors.accent : colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </Card>
      </ScrollView>

      {user && (
        <TransactionModal
          visible={modalVisible}
          mode={editingTx ? "edit" : "create"}
          userId={user.id}
          transaction={editingTx}
          customCategories={categories}
          onClose={() => setModalVisible(false)}
          onSaved={() => void loadTransactions()}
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
    gap: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.text,
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 2,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: 10,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  pill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  pillActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  pillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  pillTextActive: {
    color: colors.creamText,
  },
  summaryRibbon: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  ribbonRight: {
    alignItems: "flex-end",
    gap: 3,
  },
  miniStat: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  listCard: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  emptyBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 28,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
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
  txName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  txDate: {
    color: colors.textMuted,
    fontSize: 12,
  },
  txRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  archiveIconBtn: {
    padding: 4,
  },
});
