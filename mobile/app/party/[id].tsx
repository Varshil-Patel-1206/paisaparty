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
import { useLocalSearchParams, useRouter } from "expo-router";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import {
  PartyExpenseModal,
  type MemberProfileLite,
} from "../../src/components/party-expense-modal";
import { SettlementModal } from "../../src/components/settlement-modal";
import {
  BadgePill,
  Card,
  FieldInput,
  MoneyText,
  PrimaryButton,
} from "../../src/components/ui";
import { formatPaise } from "../../src/lib/currency";
import {
  buildMemberBalanceExplanation,
  computePartyBalances,
} from "../../src/lib/ledger-math";
import {
  canModifyTargetMember,
  canPerformPartyAction,
  ROLE_LABELS,
} from "../../src/lib/permissions";
import { supabase } from "../../src/lib/supabase";
import { normalizeUsername } from "../../src/lib/validators";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius } from "../../src/theme";
import type {
  ExpensePayer,
  ExpenseShare,
  Invitation,
  Party,
  PartyActivityLog,
  PartyExpense,
  PartyMember,
  PartyRole,
  Profile,
  Settlement,
} from "../../src/types/database";

type TabKey = "overview" | "expenses" | "balances" | "settlements" | "members";

interface MemberView extends MemberProfileLite {
  membership: PartyMember;
}

interface PendingInviteView {
  invitation: Invitation;
  invitedUser: Pick<Profile, "id" | "username" | "display_name"> | null;
}

export default function PartyWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const partyId = String(id ?? "");
  const router = useRouter();
  const { user } = useAuth();

  const [tab, setTab] = useState<TabKey>("overview");
  const [party, setParty] = useState<Party | null>(null);
  const [myRole, setMyRole] = useState<PartyRole>("viewer");
  const [members, setMembers] = useState<MemberView[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInviteView[]>([]);
  const [logs, setLogs] = useState<PartyActivityLog[]>([]);

  const [expenses, setExpenses] = useState<PartyExpense[]>([]);
  const [shares, setShares] = useState<ExpenseShare[]>([]);
  const [payers, setPayers] = useState<ExpensePayer[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Filters / modals / UI states
  const [expSearch, setExpSearch] = useState("");
  const [showArchivedExp, setShowArchivedExp] = useState(false);
  const [expandedMathUser, setExpandedMathUser] = useState<string | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<PartyExpense | undefined>(
    undefined,
  );

  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [settlementDefaults, setSettlementDefaults] = useState<{
    payerId?: string;
    receiverId?: string;
    amountPaise?: number;
  }>({});

  // Invite / permissions states
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "viewer" | "admin">(
    "member",
  );
  const [foundUser, setFoundUser] = useState<Pick<
    Profile,
    "id" | "username" | "display_name"
  > | null>(null);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!user || !partyId) return;

    const [pRes, mListRes, iRes, lRes, eRes, sRes] = await Promise.all([
      supabase.from("parties").select("*").eq("id", partyId).maybeSingle(),
      supabase
        .from("party_members")
        .select(
          "*, profile:profiles!party_members_user_id_fkey(id, username, display_name, avatar_url)",
        )
        .eq("party_id", partyId)
        .eq("status", "active")
        .order("joined_at", { ascending: true }),
      supabase
        .from("invitations")
        .select(
          "*, invitedUser:profiles!invitations_invited_user_id_fkey(id, username, display_name)",
        )
        .eq("party_id", partyId)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("party_activity_logs")
        .select("*")
        .eq("party_id", partyId)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("party_expenses")
        .select("*")
        .eq("party_id", partyId)
        .order("occurred_at", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("settlements")
        .select("*")
        .eq("party_id", partyId)
        .order("settled_at", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    const partyData = pRes.data as Party | null;
    if (!partyData) {
      setParty(null);
      return;
    }
    setParty(partyData);

    type MemRow = PartyMember & {
      profile: Pick<
        Profile,
        "id" | "username" | "display_name" | "avatar_url"
      > | null;
    };
    const rawMembers = (mListRes.data as unknown as MemRow[]) ?? [];
    const parsedMembers: MemberView[] = rawMembers
      .filter((r) => Boolean(r.profile))
      .map((r) => ({ membership: r, profile: r.profile! }));
    setMembers(parsedMembers);

    const mine = parsedMembers.find((m) => m.profile.id === user.id);
    if (mine) setMyRole(mine.membership.role);

    type InvRow = Invitation & {
      invitedUser: Pick<Profile, "id" | "username" | "display_name"> | null;
    };
    setPendingInvites(
      ((iRes.data as unknown as InvRow[]) ?? []).map((r) => ({
        invitation: r,
        invitedUser: r.invitedUser,
      })),
    );

    setLogs((lRes.data as PartyActivityLog[] | null) ?? []);
    const expList = (eRes.data as PartyExpense[] | null) ?? [];
    setExpenses(expList);
    setSettlements((sRes.data as Settlement[] | null) ?? []);

    if (expList.length > 0) {
      const expIds = expList.map((e) => e.id);
      const [shRes, pyRes] = await Promise.all([
        supabase.from("expense_shares").select("*").in("expense_id", expIds),
        supabase.from("expense_payers").select("*").in("expense_id", expIds),
      ]);
      setShares((shRes.data as ExpenseShare[] | null) ?? []);
      setPayers((pyRes.data as ExpensePayer[] | null) ?? []);
    } else {
      setShares([]);
      setPayers([]);
    }
  }, [user, partyId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadWorkspace();
    setRefreshing(false);
  }

  const memberMap = useMemo(() => {
    const map = new Map<string, MemberView["profile"]>();
    for (const m of members) map.set(m.profile.id, m.profile);
    return map;
  }, [members]);

  const memberIds = useMemo(
    () => members.map((m) => m.profile.id),
    [members],
  );

  const ledger = useMemo(
    () =>
      computePartyBalances(
        memberIds,
        expenses,
        shares,
        settlements,
        payers,
      ),
    [memberIds, expenses, shares, settlements, payers],
  );

  const myBalance = ledger.memberBalances.find(
    (b) => b.userId === user?.id,
  );
  const myNet = myBalance?.netPositionPaise ?? 0;

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!showArchivedExp && e.archived_at) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [expenses, expSearch, showArchivedExp]);

  async function toggleArchiveExpense(exp: PartyExpense) {
    const { error } = await supabase.rpc("archive_party_expense", {
      p_expense_id: exp.id,
      p_archive: !exp.archived_at,
    });
    if (error) {
      Alert.alert("Error", error.message);
      return;
    }
    void loadWorkspace();
  }

  async function reverseSettlement(settlementId: string) {
    const { error } = await supabase.rpc("reverse_party_settlement", {
      p_settlement_id: settlementId,
    });
    if (error) {
      Alert.alert("Error", error.message);
      return;
    }
    void loadWorkspace();
  }

  async function findUserByUsername() {
    setInviteMsg(null);
    setFoundUser(null);
    const clean = normalizeUsername(inviteUsername);
    if (clean.length < 3) {
      setInviteMsg("Enter at least 3 characters.");
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, display_name")
      .eq("username", clean)
      .maybeSingle();

    if (error || !data) {
      setInviteMsg(`No user found with @${clean}.`);
      return;
    }
    setFoundUser(data as Pick<Profile, "id" | "username" | "display_name">);
  }

  async function sendInvite() {
    if (!foundUser || !user || !party) return;
    if (members.some((m) => m.profile.id === foundUser.id)) {
      setInviteMsg(`@${foundUser.username} is already a member.`);
      return;
    }

    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    const { data: inv, error } = await supabase
      .from("invitations")
      .insert({
        party_id: party.id,
        invited_user_id: foundUser.id,
        inviter_id: user.id,
        role: inviteRole,
        status: "pending",
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (error) {
      setInviteMsg(
        error.code === "23505"
          ? `@${foundUser.username} already has a pending invite.`
          : error.message,
      );
      return;
    }

    await supabase.from("party_activity_logs").insert({
      party_id: party.id,
      actor_id: user.id,
      action: "invitation.sent",
      entity_type: "invitation",
      entity_id: inv.id,
      metadata: { invited_username: foundUser.username, role: inviteRole },
    });

    setInviteUsername("");
    setFoundUser(null);
    setInviteMsg(`Invitation sent to @${foundUser.username}.`);
    void loadWorkspace();
  }

  async function cancelInvite(invId: string) {
    if (!party) return;
    const { error } = await supabase
      .from("invitations")
      .update({ status: "cancelled", responded_at: new Date().toISOString() })
      .eq("id", invId)
      .eq("party_id", party.id);

    if (error) Alert.alert("Error", error.message);
    else void loadWorkspace();
  }

  async function cycleRole(targetUserId: string, currentRole: PartyRole) {
    if (!party) return;
    const nextRole =
      currentRole === "member"
        ? "admin"
        : currentRole === "admin"
          ? "viewer"
          : "member";
    const { error } = await supabase
      .from("party_members")
      .update({ role: nextRole })
      .eq("party_id", party.id)
      .eq("user_id", targetUserId);
    if (error) Alert.alert("Error", error.message);
    else void loadWorkspace();
  }

  async function removeMember(targetUserId: string, username: string) {
    if (!party) return;
    Alert.alert("Remove member", `Remove @${username} from this Party?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          void supabase
            .from("party_members")
            .update({ status: "removed" })
            .eq("party_id", party.id)
            .eq("user_id", targetUserId)
            .then(({ error }) => {
              if (error) Alert.alert("Error", error.message);
              else void loadWorkspace();
            });
        },
      },
    ]);
  }

  async function leaveParty() {
    if (!party || !user) return;
    Alert.alert("Leave Party", `Leave "${party.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          void supabase
            .from("party_members")
            .update({ status: "left" })
            .eq("party_id", party.id)
            .eq("user_id", user.id)
            .then(({ error }) => {
              if (error) Alert.alert("Error", error.message);
              else router.replace("/(tabs)/parties");
            });
        },
      },
    ]);
  }

  async function archiveParty() {
    if (!party) return;
    Alert.alert(
      "Archive Party",
      `Archive "${party.name}"? It will become read-only.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Archive",
          style: "destructive",
          onPress: () => {
            void supabase
              .from("parties")
              .update({ status: "archived" })
              .eq("id", party.id)
              .then(({ error }) => {
                if (error) Alert.alert("Error", error.message);
                else void loadWorkspace();
              });
          },
        },
      ],
    );
  }

  if (!party || !user) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.mutedText}>Loading Party workspace...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const canAddExpense = canPerformPartyAction(party, myRole, "add_expense");
  const canSettle = canPerformPartyAction(party, myRole, "record_settlement");
  const canInvite = canPerformPartyAction(party, myRole, "invite_members");
  const isOwner = myRole === "owner";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.topHeader}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={18} color={colors.text} />
          <Text style={styles.backText}>Parties</Text>
        </TouchableOpacity>
        <BadgePill
          label={ROLE_LABELS[myRole]}
          tone={party.status === "archived" ? "muted" : "settled"}
        />
      </View>

      <View style={styles.titleBlock}>
        <Text style={styles.partyTitle} numberOfLines={1}>
          {party.name}
        </Text>
        <Text style={styles.partySub}>
          {members.length} members · {party.base_currency}
          {party.status === "archived" ? " · Archived" : ""}
        </Text>
      </View>

      {/* Segmented Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabStrip}
        style={{ flexGrow: 0 }}
      >
        {(
          [
            ["overview", "Overview"],
            ["expenses", "Expenses"],
            ["balances", "Balances"],
            ["settlements", "Settlements"],
            ["members", `Members (${members.length})`],
          ] as Array<[TabKey, string]>
        ).map(([k, label]) => {
          const active = tab === k;
          return (
            <TouchableOpacity
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tabPill, active ? styles.tabPillActive : null]}
            >
              <Text
                style={[styles.tabText, active ? styles.tabTextActive : null]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        {/* OVERVIEW */}
        {tab === "overview" && (
          <View style={{ gap: 12 }}>
            <Card style={{ borderColor: "rgba(53,125,57,0.45)", gap: 6 }}>
              <Text style={styles.kpiLabel}>YOUR NET POSITION</Text>
              <MoneyText
                paise={myNet}
                tone={myNet > 0 ? "owed" : myNet < 0 ? "owe" : "settled"}
                showSign
                style={{ fontSize: 28 }}
              />
              <Text style={styles.mutedText}>
                {myNet > 0
                  ? "Owed to you across this Party."
                  : myNet < 0
                    ? "You owe this net amount."
                    : "All squared up."}
              </Text>
            </Card>

            <Card style={{ gap: 6 }}>
              <Text style={styles.kpiLabel}>TOTAL PARTY SPENDING</Text>
              <MoneyText
                paise={ledger.totalSpendingPaise}
                style={{ fontSize: 24 }}
              />
            </Card>

            <View style={{ flexDirection: "row", gap: 10 }}>
              {canAddExpense && (
                <PrimaryButton
                  title="+ Add expense"
                  onPress={() => {
                    setEditingExpense(undefined);
                    setExpenseModalOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
              )}
              {canSettle && (
                <PrimaryButton
                  title="Record settle"
                  variant="cream"
                  onPress={() => {
                    setSettlementDefaults({});
                    setSettlementModalOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
              )}
            </View>

            <Card style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>Recent Activity</Text>
              {logs.length === 0 ? (
                <Text style={styles.mutedText}>No activity logged yet.</Text>
              ) : (
                logs.map((l) => (
                  <View key={l.id} style={styles.logItem}>
                    <Text style={styles.logAction}>
                      {l.action.replace(".", " · ")}
                    </Text>
                    <Text style={styles.mutedSmall}>
                      {format(parseISO(l.created_at), "dd MMM, HH:mm")}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </View>
        )}

        {/* EXPENSES */}
        {tab === "expenses" && (
          <View style={{ gap: 12 }}>
            {canAddExpense && (
              <PrimaryButton
                title="+ Add shared expense"
                onPress={() => {
                  setEditingExpense(undefined);
                  setExpenseModalOpen(true);
                }}
              />
            )}

            <Card style={{ gap: 10 }}>
              <FieldInput
                placeholder="Search expense title or notes..."
                value={expSearch}
                onChangeText={setExpSearch}
              />
              <TouchableOpacity
                onPress={() => setShowArchivedExp((s) => !s)}
                style={[
                  styles.smallPill,
                  showArchivedExp ? styles.smallPillActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.smallPillText,
                    showArchivedExp ? styles.smallPillTextActive : null,
                  ]}
                >
                  {showArchivedExp ? "Showing archived" : "Show archived"}
                </Text>
              </TouchableOpacity>
            </Card>

            {filteredExpenses.length === 0 ? (
              <Card>
                <Text style={styles.mutedText}>No expenses found.</Text>
              </Card>
            ) : (
              filteredExpenses.map((exp) => {
                const expShares = shares.filter((s) => s.expense_id === exp.id);
                const expPayers = payers.filter((p) => p.expense_id === exp.id);
                const myShare = expShares.find((s) => s.user_id === user.id);
                const paidSummary =
                  expPayers.length > 1
                    ? expPayers
                        .map(
                          (p) =>
                            `@${memberMap.get(p.user_id)?.username ?? "member"} (${formatPaise(p.paid_paise)})`,
                        )
                        .join(" + ")
                    : `@${memberMap.get(exp.payer_id)?.username ?? "member"}`;

                const canEdit =
                  exp.created_by === user.id
                    ? canPerformPartyAction(party, myRole, "edit_own_expense")
                    : canPerformPartyAction(party, myRole, "edit_other_expense");

                return (
                  <Card
                    key={exp.id}
                    style={{ opacity: exp.archived_at ? 0.6 : 1, gap: 10 }}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.itemTitle}>{exp.title}</Text>
                        <Text style={styles.mutedSmall}>
                          Paid by {paidSummary} ·{" "}
                          {format(parseISO(exp.occurred_at), "dd MMM yyyy")}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <MoneyText
                          paise={exp.total_paise}
                          style={{ fontSize: 16 }}
                        />
                        <Text style={styles.mutedSmall}>
                          Yours:{" "}
                          {myShare ? formatPaise(myShare.share_paise) : "₹0.00"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.shareWrap}>
                      {expShares.map((s) => (
                        <View key={s.id} style={styles.shareChip}>
                          <Text style={styles.shareChipText}>
                            @{memberMap.get(s.user_id)?.username ?? "member"}{" "}
                            <Text style={{ color: colors.accent }}>
                              {formatPaise(s.share_paise)}
                            </Text>
                          </Text>
                        </View>
                      ))}
                    </View>

                    {canEdit && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingExpense(exp);
                            setExpenseModalOpen(true);
                          }}
                          style={styles.actionChip}
                        >
                          <Text style={styles.actionChipText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void toggleArchiveExpense(exp)}
                          style={styles.actionChip}
                        >
                          <Text style={styles.actionChipText}>
                            {exp.archived_at ? "Restore" : "Archive"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </Card>
                );
              })
            )}
          </View>
        )}

        {/* BALANCES */}
        {tab === "balances" && (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>Who Owes Whom</Text>
              {ledger.transfers.length === 0 ? (
                <Text style={styles.mutedText}>
                  Everyone is settled! No repayments needed.
                </Text>
              ) : (
                ledger.transfers.map((tr) => {
                  const debtor = memberMap.get(tr.fromUserId);
                  const creditor = memberMap.get(tr.toUserId);
                  return (
                    <View
                      key={`${tr.fromUserId}-${tr.toUserId}`}
                      style={styles.transferRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          @{debtor?.username ?? "member"}{" "}
                          <Text style={{ color: colors.accent }}>owes</Text> @
                          {creditor?.username ?? "member"}
                        </Text>
                        <MoneyText
                          paise={tr.amountPaise}
                          tone={
                            tr.fromUserId === user.id
                              ? "owe"
                              : tr.toUserId === user.id
                                ? "owed"
                                : "neutral"
                          }
                          style={{ fontSize: 15, marginTop: 2 }}
                        />
                      </View>
                      {canSettle && (
                        <PrimaryButton
                          title="Settle up"
                          variant="cream"
                          onPress={() => {
                            setSettlementDefaults({
                              payerId: tr.fromUserId,
                              receiverId: tr.toUserId,
                              amountPaise: tr.amountPaise,
                            });
                            setSettlementModalOpen(true);
                          }}
                          style={{ minHeight: 36, paddingHorizontal: 12 }}
                        />
                      )}
                    </View>
                  );
                })
              )}
            </Card>

            <Card style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>Inspect Member Math</Text>
              {members.map(({ profile }) => {
                const exp = buildMemberBalanceExplanation(
                  profile.id,
                  expenses,
                  shares,
                  payers,
                  settlements,
                );
                const open = expandedMathUser === profile.id;
                const net = exp.summary.netPositionPaise;
                return (
                  <View key={profile.id} style={styles.mathBox}>
                    <TouchableOpacity
                      onPress={() =>
                        setExpandedMathUser(open ? null : profile.id)
                      }
                      style={styles.rowBetween}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          {profile.display_name} (@{profile.username})
                        </Text>
                        <Text style={styles.mutedSmall}>
                          Paid {formatPaise(exp.summary.paidPaise)} · Share{" "}
                          {formatPaise(exp.summary.sharePaise)}
                        </Text>
                      </View>
                      <MoneyText
                        paise={net}
                        tone={net > 0 ? "owed" : net < 0 ? "owe" : "settled"}
                        showSign
                      />
                    </TouchableOpacity>

                    {open && (
                      <View style={styles.mathDetails}>
                        <Text style={styles.mutedSmall}>
                          Expenses ({exp.expenseLines.length}) · Settlements (
                          {exp.settlementLines.length})
                        </Text>
                        {exp.expenseLines.map((line) => (
                          <View key={line.expenseId} style={styles.rowBetween}>
                            <Text style={styles.mutedSmall} numberOfLines={1}>
                              {line.title}
                            </Text>
                            <MoneyText
                              paise={line.netImpactPaise}
                              tone={
                                line.netImpactPaise > 0
                                  ? "owed"
                                  : line.netImpactPaise < 0
                                    ? "owe"
                                    : "settled"
                              }
                              showSign
                              style={{ fontSize: 12 }}
                            />
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          </View>
        )}

        {/* SETTLEMENTS */}
        {tab === "settlements" && (
          <View style={{ gap: 12 }}>
            {canSettle && (
              <PrimaryButton
                title="Record manual settlement"
                onPress={() => {
                  setSettlementDefaults({});
                  setSettlementModalOpen(true);
                }}
              />
            )}

            <Card style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>
                Settlement History ({settlements.length})
              </Text>
              {settlements.length === 0 ? (
                <Text style={styles.mutedText}>
                  No settlements recorded yet.
                </Text>
              ) : (
                settlements.map((st) => {
                  const isRev = st.status === "reversed";
                  const canRev =
                    !isRev &&
                    party.status === "active" &&
                    (isOwner ||
                      (myRole === "admin" &&
                        (st.created_by === user.id ||
                          party.admin_can_edit_any_expense)) ||
                      (myRole === "member" && st.created_by === user.id));

                  return (
                    <View
                      key={st.id}
                      style={[
                        styles.transferRow,
                        { opacity: isRev ? 0.55 : 1 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          @{memberMap.get(st.payer_id)?.username ?? "member"}{" "}
                          <Text style={{ color: colors.accent }}>paid</Text> @
                          {memberMap.get(st.receiver_id)?.username ?? "member"}
                        </Text>
                        <Text style={styles.mutedSmall}>
                          {format(parseISO(st.settled_at), "dd MMM yyyy")}
                          {isRev ? " · Reversed" : " · Manual"}
                          {st.note ? ` · ${st.note}` : ""}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        <MoneyText
                          paise={st.amount_paise}
                          tone={isRev ? "neutral" : "settled"}
                        />
                        {canRev && (
                          <TouchableOpacity
                            onPress={() => void reverseSettlement(st.id)}
                          >
                            <Text
                              style={{
                                color: colors.expense,
                                fontSize: 11,
                                fontWeight: "700",
                              }}
                            >
                              Reverse
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </View>
        )}

        {/* MEMBERS */}
        {tab === "members" && (
          <View style={{ gap: 12 }}>
            {canInvite && (
              <Card style={{ gap: 10 }}>
                <Text style={styles.sectionTitle}>Invite by @username</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <FieldInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="jade_01"
                    value={inviteUsername}
                    onChangeText={(txt) => {
                      setInviteUsername(normalizeUsername(txt));
                      setFoundUser(null);
                      setInviteMsg(null);
                    }}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Find"
                    variant="cream"
                    onPress={() => void findUserByUsername()}
                  />
                </View>

                {inviteMsg ? (
                  <Text style={styles.mutedSmall}>{inviteMsg}</Text>
                ) : null}

                {foundUser && (
                  <View style={styles.foundBox}>
                    <Text style={styles.itemTitle}>
                      {foundUser.display_name} (@{foundUser.username})
                    </Text>
                    <View style={styles.shareWrap}>
                      {(["member", "viewer", "admin"] as const).map((r) => (
                        <TouchableOpacity
                          key={r}
                          onPress={() => setInviteRole(r)}
                          style={[
                            styles.smallPill,
                            inviteRole === r ? styles.smallPillActive : null,
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallPillText,
                              inviteRole === r
                                ? styles.smallPillTextActive
                                : null,
                            ]}
                          >
                            {ROLE_LABELS[r]}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <PrimaryButton
                      title="Send invitation"
                      onPress={() => void sendInvite()}
                    />
                  </View>
                )}
              </Card>
            )}

            <Card style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>
                Active Members ({members.length})
              </Text>
              {members.map(({ membership, profile }) => {
                const canMod = canModifyTargetMember(
                  party,
                  myRole,
                  user.id,
                  membership.role,
                  profile.id,
                );
                return (
                  <View key={membership.id} style={styles.transferRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>
                        {profile.display_name}
                        {profile.id === user.id ? " (You)" : ""}
                      </Text>
                      <Text style={styles.mutedSmall}>@{profile.username}</Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                      {canMod ? (
                        <>
                          <TouchableOpacity
                            onPress={() =>
                              void cycleRole(profile.id, membership.role)
                            }
                            style={styles.smallPill}
                          >
                            <Text style={styles.smallPillText}>
                              {ROLE_LABELS[membership.role]} ↻
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              void removeMember(profile.id, profile.username)
                            }
                          >
                            <Ionicons
                              name="person-remove-outline"
                              size={18}
                              color={colors.expense}
                            />
                          </TouchableOpacity>
                        </>
                      ) : (
                        <BadgePill
                          label={ROLE_LABELS[membership.role]}
                          tone="settled"
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </Card>

            {pendingInvites.length > 0 && (
              <Card style={{ gap: 10 }}>
                <Text style={styles.sectionTitle}>
                  Pending Invitations ({pendingInvites.length})
                </Text>
                {pendingInvites.map(({ invitation, invitedUser }) => (
                  <View key={invitation.id} style={styles.transferRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>
                        @{invitedUser?.username ?? "user"}
                      </Text>
                      <Text style={styles.mutedSmall}>
                        Role: {ROLE_LABELS[invitation.role]}
                      </Text>
                    </View>
                    {canInvite && (
                      <TouchableOpacity
                        onPress={() => void cancelInvite(invitation.id)}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={colors.expense}
                        />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </Card>
            )}

            <View style={{ gap: 10 }}>
              {!isOwner ? (
                <PrimaryButton
                  title="Leave Party"
                  variant="outline"
                  onPress={() => void leaveParty()}
                />
              ) : (
                party.status === "active" && (
                  <PrimaryButton
                    title="Archive Party"
                    variant="danger"
                    onPress={() => void archiveParty()}
                  />
                )
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <PartyExpenseModal
        visible={expenseModalOpen}
        mode={editingExpense ? "edit" : "create"}
        partyId={party.id}
        currentUserId={user.id}
        members={members}
        expense={editingExpense}
        existingShares={
          editingExpense
            ? shares.filter((s) => s.expense_id === editingExpense.id)
            : undefined
        }
        existingPayers={
          editingExpense
            ? payers.filter((p) => p.expense_id === editingExpense.id)
            : undefined
        }
        onClose={() => setExpenseModalOpen(false)}
        onSaved={() => void loadWorkspace()}
      />

      <SettlementModal
        visible={settlementModalOpen}
        partyId={party.id}
        currentUserId={user.id}
        members={members}
        defaultPayerId={settlementDefaults.payerId}
        defaultReceiverId={settlementDefaults.receiverId}
        defaultAmountPaise={settlementDefaults.amountPaise}
        onClose={() => setSettlementModalOpen(false)}
        onSaved={() => void loadWorkspace()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  backText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  titleBlock: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  partyTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
  },
  partySub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  tabStrip: {
    paddingHorizontal: 16,
    gap: 6,
    paddingBottom: 10,
  },
  tabPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabPillActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  tabText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  tabTextActive: {
    color: colors.creamText,
  },
  body: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 32,
  },
  kpiLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  mutedSmall: {
    color: colors.textMuted,
    fontSize: 12,
  },
  logItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 8,
  },
  logAction: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  shareWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  shareChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  shareChipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 8,
  },
  actionChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 10,
  },
  mathBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 12,
    gap: 8,
  },
  mathDetails: {
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 8,
    gap: 6,
  },
  smallPill: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallPillActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  smallPillText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  smallPillTextActive: {
    color: colors.creamText,
  },
  foundBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(53,125,57,0.45)",
    backgroundColor: "#0E150E",
    padding: 12,
    gap: 10,
  },
});
