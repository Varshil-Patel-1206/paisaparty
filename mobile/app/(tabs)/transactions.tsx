import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { TransactionModal } from "../../src/components/transaction-modal";
import {
  BadgePill,
  Card,
  FieldInput,
  MoneyText,
  PrimaryButton,
} from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import { computePersonalSummary } from "../../src/lib/summary";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius } from "../../src/theme";
import type { PersonalCategory, PersonalTransaction } from "../../src/types/database";

export default function TransactionsScreen() {
  const { user, profile } = useAuth();
  const [rows, setRows] = useState<PersonalTransaction[]>([]);
  const [categories, setCategories] = useState<PersonalCategory[]>([]);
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

    const [txRes, catRes] = await Promise.all([
      q,
      supabase
        .from("personal_categories")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
    ]);

    setRows((txRes.data as PersonalTransaction[] | null) ?? []);
    setCategories((catRes.data as PersonalCategory[] | null) ?? []);
  }, [user, typeFilter, showArchived]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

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
              PRIVATE TO @{profile?.username ?? "you"}
            </Text>
            <Text style={styles.title}>Personal Ledger</Text>
          </View>
          <PrimaryButton
            title="+ Add"
            onPress={() => {
              setEditingTx(undefined);
              setModalVisible(true);
            }}
            style={{ minHeight: 40, paddingHorizontal: 14 }}
          />
        </View>

        <Card style={{ borderColor: "rgba(53,125,57,0.4)" }}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              NET CASH FLOW ({summary.transactionCount})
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
            />
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <FieldInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search category, payee, or note..."
          />

          <View style={styles.filterRow}>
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
              style={[
                styles.pill,
                showArchived ? styles.pillActive : null,
              ]}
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
          </View>
        </Card>

        {filteredRows.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>
              No matching transactions found.
            </Text>
          </Card>
        ) : (
          filteredRows.map((tx) => {
            const isIncome = tx.type === "income";
            const archived = Boolean(tx.archived_at);
            return (
              <Card
                key={tx.id}
                style={{ opacity: archived ? 0.6 : 1, gap: 10 }}
              >
                <View style={styles.rowTop}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.badgeLine}>
                      <BadgePill
                        label={isIncome ? "Income" : "Expense"}
                        tone={isIncome ? "income" : "expense"}
                      />
                      <BadgePill label={tx.category} tone="muted" />
                      {archived ? <BadgePill label="Archived" tone="muted" /> : null}
                    </View>
                    <Text style={styles.txName}>
                      {tx.counterparty || tx.note || tx.category}
                    </Text>
                    <Text style={styles.txDate}>
                      {format(parseISO(tx.occurred_at), "dd MMM yyyy")}
                      {tx.counterparty && tx.note ? ` · ${tx.note}` : ""}
                    </Text>
                  </View>

                  <MoneyText
                    paise={isIncome ? tx.amount_paise : -tx.amount_paise}
                    tone={isIncome ? "income" : "expense"}
                    showSign
                    style={{ fontSize: 16 }}
                  />
                </View>

                <View style={styles.rowActions}>
                  <TouchableOpacity
                    onPress={() => {
                      setEditingTx(tx);
                      setModalVisible(true);
                    }}
                    style={styles.actionChip}
                  >
                    <Ionicons
                      name="create-outline"
                      size={14}
                      color={colors.textSecondary}
                    />
                    <Text style={styles.actionText}>Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => void toggleArchive(tx)}
                    style={styles.actionChip}
                  >
                    <Ionicons
                      name={archived ? "refresh-outline" : "archive-outline"}
                      size={14}
                      color={archived ? colors.accent : colors.textMuted}
                    />
                    <Text style={styles.actionText}>
                      {archived ? "Restore" : "Archive"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })
        )}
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
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  pill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  pillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  pillTextActive: {
    color: colors.creamText,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 20,
  },
  rowTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  badgeLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  txName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  txDate: {
    color: colors.textMuted,
    fontSize: 12,
  },
  rowActions: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 10,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
});
