import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import {
  PartyExpenseModal,
  type MemberProfileLite,
} from "../../src/components/party-expense-modal";
import { SettlementModal } from "../../src/components/settlement-modal";
import {
  AvatarCircle,
  BadgePill,
  Card,
  FieldInput,
  MoneyText,
  PrimaryButton,
} from "../../src/components/ui";
import { formatPartyActivityLabel } from "../../src/lib/activity-label";
import { formatPaise } from "../../src/lib/currency";
import {
  buildReminderMessage,
  buildUpiPaymentLink,
  computePartyWrapped,
} from "../../src/lib/growth";
import {
  computePairwiseBalancesForUser,
  computePartyBalances,
} from "../../src/lib/ledger-math";
import {
  canMemberLeaveParty,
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
  PartyDeleteApproval,
  PartyDeleteRequest,
  PartyExpense,
  PartyMember,
  PartyRole,
  Profile,
  Settlement,
  SettlementApproval,
} from "../../src/types/database";

type TabKey = "ledger" | "members" | "log";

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
  const insets = useSafeAreaInsets();
  const { user, profile: myProfile } = useAuth();

  const [tab, setTab] = useState<TabKey>("ledger");
  const [party, setParty] = useState<Party | null>(null);
  const [myRole, setMyRole] = useState<PartyRole>("viewer");
  const [members, setMembers] = useState<MemberView[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInviteView[]>([]);
  const [logs, setLogs] = useState<PartyActivityLog[]>([]);

  const [expenses, setExpenses] = useState<PartyExpense[]>([]);
  const [shares, setShares] = useState<ExpenseShare[]>([]);
  const [payers, setPayers] = useState<ExpensePayer[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [approvals, setApprovals] = useState<SettlementApproval[]>([]);
  const [deleteReq, setDeleteReq] = useState<PartyDeleteRequest | null>(null);
  const [deleteApprovals, setDeleteApprovals] = useState<PartyDeleteApproval[]>(
    [],
  );
  const [respondingDelete, setRespondingDelete] = useState(false);
  const [partyNameDraft, setPartyNameDraft] = useState("");
  const [savingPartyName, setSavingPartyName] = useState(false);
  const [upiByUserId, setUpiByUserId] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Filters / modals / UI states
  const [expSearch, setExpSearch] = useState("");
  const [showArchivedExp, setShowArchivedExp] = useState(false);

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
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchResults, setSearchResults] = useState<
    Array<Pick<Profile, "id" | "username" | "display_name">>
  >([]);
  const [foundUser, setFoundUser] = useState<Pick<
    Profile,
    "id" | "username" | "display_name"
  > | null>(null);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [ownerTargetId, setOwnerTargetId] = useState<string>("");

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
    const stList = (sRes.data as Settlement[] | null) ?? [];
    setSettlements(stList);

    const [shRes, pyRes, apRes] = await Promise.all([
      expList.length > 0
        ? supabase
            .from("expense_shares")
            .select("*")
            .in(
              "expense_id",
              expList.map((e) => e.id),
            )
        : Promise.resolve({ data: [] as ExpenseShare[] }),
      expList.length > 0
        ? supabase
            .from("expense_payers")
            .select("*")
            .in(
              "expense_id",
              expList.map((e) => e.id),
            )
        : Promise.resolve({ data: [] as ExpensePayer[] }),
      stList.length > 0
        ? supabase
            .from("settlement_approvals")
            .select("*")
            .in(
              "settlement_id",
              stList.map((s) => s.id),
            )
        : Promise.resolve({ data: [] as SettlementApproval[], error: null }),
    ]);

    setShares((shRes.data as ExpenseShare[] | null) ?? []);
    setPayers((pyRes.data as ExpensePayer[] | null) ?? []);
    if ("error" in apRes && apRes.error) {
      setApprovals([]);
    } else {
      setApprovals((apRes.data as SettlementApproval[] | null) ?? []);
    }

    const delReqRes = await supabase
      .from("party_delete_requests")
      .select("*")
      .eq("party_id", partyId)
      .eq("status", "pending")
      .maybeSingle();

    // Safely load optional UPI IDs (gracefully returns empty if migration 0012 isn't applied yet)
    const rosterIds = parsedMembers.map((m) => m.profile.id);
    if (rosterIds.length > 0) {
      const { data: upiRows, error: upiErr } = await supabase
        .from("profiles")
        .select("id, upi_id")
        .in("id", rosterIds);
      if (!upiErr && upiRows) {
        const nextMap = new Map<string, string>();
        for (const r of upiRows as Array<{ id: string; upi_id?: string | null }>) {
          if (r.upi_id) nextMap.set(r.id, r.upi_id);
        }
        setUpiByUserId(nextMap);
      }
    }

    if (delReqRes.error || !delReqRes.data) {
      setDeleteReq(null);
      setDeleteApprovals([]);
    } else {
      const reqRow = delReqRes.data as PartyDeleteRequest;
      setDeleteReq(reqRow);
      const delApRes = await supabase
        .from("party_delete_approvals")
        .select("*")
        .eq("request_id", reqRow.id);
      setDeleteApprovals(
        (delApRes.data as PartyDeleteApproval[] | null) ?? [],
      );
    }
  }, [user, partyId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (party?.name) setPartyNameDraft(party.name);
  }, [party?.name]);

  async function savePartyName() {
    if (!party || !user) return;
    const clean = partyNameDraft.trim();
    if (clean.length < 2) {
      Alert.alert("Invalid name", "Party name must be at least 2 characters.");
      return;
    }
    if (clean.length > 60) {
      Alert.alert("Invalid name", "Party name must be 60 characters or fewer.");
      return;
    }

    setSavingPartyName(true);
    try {
      const { error } = await supabase
        .from("parties")
        .update({ name: clean })
        .eq("id", party.id);

      if (error) {
        Alert.alert("Could not rename", error.message);
        return;
      }

      await supabase.from("party_activity_logs").insert({
        party_id: party.id,
        actor_id: user.id,
        action: "party.renamed",
        entity_type: "party",
        entity_id: party.id,
        metadata: { name: clean },
      });

      Alert.alert("Updated", `Party renamed to "${clean}".`);
      await loadWorkspace();
    } finally {
      setSavingPartyName(false);
    }
  }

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

  // Privacy-scoped: ONLY my direct balances with each other member
  const myPairwiseBalances = useMemo(
    () =>
      user
        ? computePairwiseBalancesForUser(
            user.id,
            memberIds,
            expenses,
            shares,
            settlements,
            payers,
          )
        : [],
    [user, memberIds, expenses, shares, settlements, payers],
  );

  const wrapped = useMemo(() => {
    const profilesById: Record<
      string,
      { id: string; username: string; display_name: string }
    > = {};
    for (const m of members) {
      profilesById[m.profile.id] = m.profile;
    }
    return computePartyWrapped({ expenses, payers, profilesById });
  }, [members, expenses, payers]);

  const approvalsBySettlement = useMemo(() => {
    const map = new Map<string, SettlementApproval[]>();
    for (const row of approvals) {
      const list = map.get(row.settlement_id) ?? [];
      list.push(row);
      map.set(row.settlement_id, list);
    }
    return map;
  }, [approvals]);

  const pendingSettlements = useMemo(
    () => settlements.filter((s) => s.status === "pending"),
    [settlements],
  );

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

  async function respondToSettlement(settlementId: string, approve: boolean) {
    setRespondingId(settlementId);
    try {
      const { error } = await supabase.rpc("respond_to_settlement", {
        p_settlement_id: settlementId,
        p_approve: approve,
      });
      if (error) {
        const msg = error.message ?? "";
        if (
          msg.includes("Could not find the function") ||
          error.code === "PGRST202"
        ) {
          Alert.alert(
            "Database update required",
            "Run migration 0009_settlement_approvals.sql in Supabase SQL Editor to enable settlement approvals.",
          );
        } else {
          Alert.alert("Error", msg);
        }
        return;
      }
      await loadWorkspace();
    } finally {
      setRespondingId(null);
    }
  }

  useEffect(() => {
    const clean = normalizeUsername(inviteUsername);
    if (clean.length < 2 || foundUser) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void supabase
        .from("profiles")
        .select("id, username, display_name")
        .ilike("username", `${clean}%`)
        .order("username", { ascending: true })
        .limit(5)
        .then(({ data }) => {
          if (cancelled) return;
          const rows =
            (data as Array<Pick<Profile, "id" | "username" | "display_name">> | null) ??
            [];
          setSearchResults(
            rows.filter((r) => !members.some((m) => m.profile.id === r.id)),
          );
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inviteUsername, foundUser, members]);

  async function findUserByUsername() {
    setInviteMsg(null);
    setFoundUser(null);
    const clean = normalizeUsername(inviteUsername);
    if (clean.length < 3) {
      setInviteMsg("Enter at least 3 characters.");
      return;
    }

    setSearchingUsers(true);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .eq("username", clean)
        .maybeSingle();

      if (error || !data) {
        setInviteMsg(`No user found with @${clean}.`);
        return;
      }
      setSearchResults([]);
      setFoundUser(data as Pick<Profile, "id" | "username" | "display_name">);
    } finally {
      setSearchingUsers(false);
    }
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

  function isMissingRpcError(
    error: { code?: string; message?: string } | null,
  ) {
    if (!error) return false;
    const msg = error.message ?? "";
    return (
      error.code === "PGRST202" ||
      msg.includes("Could not find the function") ||
      msg.includes("schema cache")
    );
  }

  async function toggleCoOwner(
    targetUserId: string,
    username: string,
    makeOwner: boolean,
  ) {
    if (!party) return;
    const { error } = await supabase.rpc("set_party_co_owner", {
      p_party_id: party.id,
      p_target_user_id: targetUserId,
      p_make_owner: makeOwner,
    });
    if (error) {
      if (isMissingRpcError(error)) {
        Alert.alert(
          "Database update needed",
          "Run 0008_party_delete_multi_owner.sql in Supabase SQL Editor to manage co-owners.",
        );
      } else {
        Alert.alert("Error", error.message);
      }
      return;
    }
    Alert.alert(
      "Updated",
      makeOwner
        ? `@${username} is now a Co-Owner.`
        : `Changed @${username} from Co-Owner to Admin.`,
    );
    void loadWorkspace();
  }

  async function transferOwnership(targetUserId: string, username: string) {
    if (!party) return;
    Alert.alert(
      "Transfer Ownership",
      `Transfer ownership to @${username}? They will become an Owner and your role will change to Admin.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Transfer",
          style: "destructive",
          onPress: () => {
            void supabase
              .rpc("transfer_party_ownership", {
                p_party_id: party.id,
                p_new_owner_id: targetUserId,
              })
              .then(({ error }) => {
                if (error) {
                  if (isMissingRpcError(error)) {
                    Alert.alert(
                      "Database update needed",
                      "Run 0008_party_delete_multi_owner.sql in Supabase SQL Editor to transfer ownership.",
                    );
                  } else {
                    Alert.alert("Error", error.message);
                  }
                } else {
                  void loadWorkspace();
                }
              });
          },
        },
      ],
    );
  }

  async function leaveParty() {
    if (!party || !user) return;
    Alert.alert("Leave Party", `Leave "${party.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          void (async () => {
            const { error } = await supabase.rpc("leave_party_member", {
              p_party_id: party.id,
            });
            if (!error) {
              router.replace("/(tabs)/parties");
              return;
            }
            if (isMissingRpcError(error) && myRole !== "owner") {
              const { data: updatedRows, error: updErr } = await supabase
                .from("party_members")
                .update({ status: "left" })
                .eq("party_id", party.id)
                .eq("user_id", user.id)
                .select("id");
              if (!updErr && updatedRows && updatedRows.length > 0) {
                router.replace("/(tabs)/parties");
                return;
              }
            }
            if (isMissingRpcError(error)) {
              Alert.alert(
                "Database update needed",
                "Run 0008_party_delete_multi_owner.sql in Supabase SQL Editor so owners and members can leave Parties cleanly.",
              );
              return;
            }
            Alert.alert("Error", error.message);
          })();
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

  async function respondToDeleteRequest(approve: boolean) {
    if (!deleteReq) return;
    setRespondingDelete(true);
    try {
      const { data, error } = await supabase.rpc("respond_to_party_delete", {
        p_request_id: deleteReq.id,
        p_approve: approve,
      });
      if (error) {
        Alert.alert(
          "Could not update",
          isMissingRpcError(error)
            ? "Database migration 0010 needs to be applied to finish multi-owner delete approvals."
            : error.message,
        );
        return;
      }
      if (data === "deleted") {
        router.replace("/(tabs)/parties");
        return;
      }
      await loadWorkspace();
    } finally {
      setRespondingDelete(false);
    }
  }

  async function deleteParty() {
    if (!party) return;
    const ownerCount = members.filter(
      (m) => m.membership.role === "owner",
    ).length;
    Alert.alert(
      ownerCount > 1 ? "Request Party Deletion" : "Delete Party Permanently",
      ownerCount > 1
        ? `Send a delete request for "${party.name}"? All ${ownerCount} active owners must approve before the Party is permanently removed.`
        : `Delete "${party.name}" forever? All expenses, splits, settlements, and invites will be permanently removed for every member.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: ownerCount > 1 ? "Send Request" : "Delete Forever",
          style: "destructive",
          onPress: () => {
            void (async () => {
              const { data, error } = await supabase.rpc("delete_party", {
                p_party_id: party.id,
              });
              if (!error) {
                if (data === "pending_approval") {
                  Alert.alert(
                    "Delete Request Sent",
                    "Every active owner must approve before this Party is deleted.",
                  );
                  await loadWorkspace();
                } else {
                  router.replace("/(tabs)/parties");
                }
                return;
              }
              if (isMissingRpcError(error)) {
                if (ownerCount <= 1) {
                  const { data: deletedRows, error: delErr } = await supabase
                    .from("parties")
                    .delete()
                    .eq("id", party.id)
                    .select("id");
                  if (!delErr && deletedRows && deletedRows.length > 0) {
                    router.replace("/(tabs)/parties");
                    return;
                  }
                }
                Alert.alert(
                  "Quick Setup Required",
                  "Please apply the latest Supabase migration (0010_party_delete_approvals_and_receiver_settlements.sql) once in your Supabase SQL Editor so owner delete requests work on mobile.",
                );
                return;
              }
              Alert.alert("Error", error.message);
            })();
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
  const canDeleteParty = canPerformPartyAction(party, myRole, "delete_party");
  const activeOwnerCount = members.filter(
    (m) => m.membership.role === "owner",
  ).length;
  const canLeave = canMemberLeaveParty(party, myRole, activeOwnerCount);
  const nonOwnerMembers = members.filter(
    (m) => m.profile.id !== user.id && m.membership.role !== "owner",
  );
  const selectedOwnershipTarget =
    nonOwnerMembers.find((m) => m.profile.id === ownerTargetId) ??
    nonOwnerMembers[0];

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

      {/* Full-Width 3-Tab Segmented Control (never clips on Android) */}
      <View style={styles.segmentedTrack}>
        {(
          [
            ["ledger", "Splits", "receipt-outline"],
            ["members", `People (${members.length})`, "people-outline"],
            ["log", "Log", "time-outline"],
          ] as Array<[TabKey, string, React.ComponentProps<typeof Ionicons>["name"]]>
        ).map(([k, label, iconName]) => {
          const active = tab === k;
          const showPendingDot =
            k === "ledger" && (pendingSettlements.length > 0 || Boolean(deleteReq));
          return (
            <TouchableOpacity
              key={k}
              activeOpacity={0.85}
              onPress={() => setTab(k)}
              style={[
                styles.segmentedTab,
                active ? styles.segmentedTabActive : null,
              ]}
            >
              <Ionicons
                name={iconName}
                size={14}
                color={active ? colors.creamText : colors.textMuted}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.segmentedText,
                  active ? styles.segmentedTextActive : null,
                ]}
              >
                {label}
              </Text>
              {showPendingDot ? <View style={styles.pendingDot} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.body,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        {/* UNIFIED LEDGER: EVERYTHING ON ONE PAGE */}
        {tab === "ledger" && (
          <View style={{ gap: 16 }}>
            {deleteReq && (
              <Card
                style={{
                  gap: 10,
                  borderColor: "rgba(251,113,133,0.45)",
                  backgroundColor: "#241115",
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.sectionTitle, { color: "#FFE4E6" }]}>
                    Delete Request Pending
                  </Text>
                  <BadgePill label="Owner Vote" tone="expense" />
                </View>
                <Text style={{ color: "#FECDD3", fontSize: 12, lineHeight: 17 }}>
                  Requested by @
                  {memberMap.get(deleteReq.requested_by)?.username ?? "owner"}.
                  Every active owner must approve before this Party is deleted.
                </Text>
                {deleteApprovals.length > 0 && (
                  <View style={styles.shareWrap}>
                    {deleteApprovals.map((ap) => (
                      <View
                        key={ap.id}
                        style={[
                          styles.shareChip,
                          { borderColor: "rgba(251,113,133,0.35)" },
                        ]}
                      >
                        <Text style={styles.shareChipText}>
                          @{memberMap.get(ap.user_id)?.username ?? "owner"} ·{" "}
                          {ap.decision === "approved"
                            ? "✓ Approved"
                            : ap.decision === "rejected"
                              ? "✕ Declined"
                              : "⏳ Waiting"}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
                {isOwner &&
                  deleteApprovals.find((a) => a.user_id === user.id)
                    ?.decision !== "approved" && (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <PrimaryButton
                        title={respondingDelete ? "Saving..." : "Approve Delete"}
                        variant="danger"
                        disabled={respondingDelete}
                        onPress={() => void respondToDeleteRequest(true)}
                        style={{ flex: 1, minHeight: 38 }}
                      />
                      <PrimaryButton
                        title="Keep Party"
                        variant="outline"
                        disabled={respondingDelete}
                        onPress={() => void respondToDeleteRequest(false)}
                        style={{ flex: 1, minHeight: 38 }}
                      />
                    </View>
                  )}
              </Card>
            )}

            {/* Hero Summary */}
            <Card variant="cream" style={{ gap: 12, padding: 20 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.creamKpiLabel}>
                  YOUR SHARE IN THIS PARTY
                </Text>
                <BadgePill
                  label={
                    myNet > 0
                      ? "Owed to you"
                      : myNet < 0
                        ? "You owe"
                        : "All settled up"
                  }
                  tone="dark"
                />
              </View>
              <Text
                style={{
                  color:
                    myNet > 0
                      ? "#15803D"
                      : myNet < 0
                        ? "#BE123C"
                        : colors.creamText,
                  fontSize: 34,
                  fontWeight: "900",
                  letterSpacing: -0.9,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatPaise(myNet, { showSign: true })}
              </Text>
              <Text style={{ color: colors.creamMuted, fontSize: 12 }}>
                {myNet > 0
                  ? `Friends owe you ${formatPaise(myNet)} after confirmed splits.`
                  : myNet < 0
                    ? `You owe ${formatPaise(Math.abs(myNet))} in this group.`
                    : "Nobody owes anything in this group right now."}
              </Text>
              <View style={styles.creamFooterBar}>
                <Text style={styles.creamFooterLabel}>TOTAL GROUP SPENDING</Text>
                <Text
                  style={{
                    color: colors.creamText,
                    fontSize: 15,
                    fontWeight: "800",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatPaise(ledger.totalSpendingPaise)}
                </Text>
              </View>
            </Card>

            {/* Elite 3-Column Quick Action Dock */}
            {(canAddExpense || canSettle || canInvite) && (
              <View style={styles.quickDock}>
                {canAddExpense && (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => {
                      setEditingExpense(undefined);
                      setExpenseModalOpen(true);
                    }}
                    style={[styles.quickTile, styles.quickTilePrimary]}
                  >
                    <View
                      style={[
                        styles.quickIconCircle,
                        styles.quickIconCirclePrimary,
                      ]}
                    >
                      <Ionicons name="add" size={20} color="#06140B" />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.quickLabel, styles.quickLabelPrimary]}
                    >
                      Expense
                    </Text>
                  </TouchableOpacity>
                )}
                {canSettle && (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => {
                      setSettlementDefaults({});
                      setSettlementModalOpen(true);
                    }}
                    style={styles.quickTile}
                  >
                    <View style={styles.quickIconCircle}>
                      <Ionicons
                        name="checkmark-done-outline"
                        size={18}
                        color={colors.accent}
                      />
                    </View>
                    <Text numberOfLines={1} style={styles.quickLabel}>
                      Settle Up
                    </Text>
                  </TouchableOpacity>
                )}
                {canInvite && (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => setTab("members")}
                    style={styles.quickTile}
                  >
                    <View
                      style={[
                        styles.quickIconCircle,
                        styles.quickIconCircleCream,
                      ]}
                    >
                      <Ionicons
                        name="person-add-outline"
                        size={17}
                        color={colors.cream}
                      />
                    </View>
                    <Text numberOfLines={1} style={styles.quickLabel}>
                      Invite
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Pending Settlement Approvals */}
            {pendingSettlements.length > 0 && (
              <Card
                style={{
                  gap: 12,
                  borderColor: "rgba(251,191,36,0.45)",
                  backgroundColor: "#14180F",
                }}
              >
                <View style={{ gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.sectionTitle}>
                      Settlement Confirmations ({pendingSettlements.length})
                    </Text>
                    <BadgePill label="Pending" tone="muted" />
                  </View>
                  <Text style={styles.mutedSmall}>
                    Balances update only after the receiver confirms they got the
                    money.
                  </Text>
                </View>

                {pendingSettlements.map((st) => {
                  const stApprovals = approvalsBySettlement.get(st.id) ?? [];
                  const myApproval = stApprovals.find(
                    (a) => a.user_id === user.id,
                  );
                  const canRespond = myApproval?.decision === "pending";
                  const isReceiver = st.receiver_id === user.id;
                  const busy = respondingId === st.id;

                  return (
                    <View
                      key={st.id}
                      style={[
                        styles.mathBox,
                        { borderColor: "rgba(251,191,36,0.3)", gap: 10 },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>
                            {isReceiver ? (
                              <>
                                Did you receive payment from @
                                {memberMap.get(st.payer_id)?.username ??
                                  "member"}
                                ?
                              </>
                            ) : (
                              <>
                                @{memberMap.get(st.payer_id)?.username ??
                                  "member"}{" "}
                                <Text style={{ color: colors.accent }}>→</Text>{" "}
                                @{memberMap.get(st.receiver_id)?.username ??
                                  "member"}
                              </>
                            )}
                          </Text>
                          <Text style={styles.mutedSmall}>
                            {format(parseISO(st.settled_at), "dd MMM yyyy")}
                            {st.note ? ` · ${st.note}` : ""}
                          </Text>
                        </View>
                        <MoneyText paise={st.amount_paise} tone="neutral" />
                      </View>

                      {stApprovals.length > 0 && (
                        <View style={styles.shareWrap}>
                          {stApprovals.map((ap) => {
                            const uname =
                              memberMap.get(ap.user_id)?.username ?? "member";
                            const mark =
                              ap.decision === "approved"
                                ? "✓ Confirmed"
                                : ap.decision === "rejected"
                                  ? "✕ Declined"
                                  : "⏳ Waiting";
                            return (
                              <View
                                key={ap.id}
                                style={[
                                  styles.shareChip,
                                  ap.decision === "approved"
                                    ? {
                                        borderColor: "rgba(52,211,153,0.45)",
                                      }
                                    : ap.decision === "rejected"
                                      ? {
                                          borderColor: "rgba(251,113,133,0.45)",
                                        }
                                      : null,
                                ]}
                              >
                                <Text style={styles.shareChipText}>
                                  @{uname} · {mark}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      )}

                      {canRespond ? (
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <PrimaryButton
                            title={
                              busy
                                ? "Saving..."
                                : isReceiver
                                  ? "Yes, got it"
                                  : "Confirm paid"
                            }
                            icon="checkmark-outline"
                            disabled={busy}
                            onPress={() =>
                              void respondToSettlement(st.id, true)
                            }
                            style={{ flex: 1, minHeight: 38 }}
                          />
                          <PrimaryButton
                            title="Decline"
                            icon="close-outline"
                            variant="outline"
                            disabled={busy}
                            onPress={() =>
                              void respondToSettlement(st.id, false)
                            }
                            style={{
                              flex: 1,
                              minHeight: 38,
                              borderColor: "rgba(251,113,133,0.45)",
                            }}
                          />
                        </View>
                      ) : (
                        <Text style={styles.mutedSmall}>
                          {myApproval?.decision === "approved"
                            ? "You confirmed this settlement."
                            : "Waiting for the receiver to confirm they got the money."}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </Card>
            )}

            {/* Privacy-Scoped: Your Individual Balance With Each Member */}
            <Card style={{ gap: 10 }}>
              <View style={{ gap: 2 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>
                    Your Balances With Members
                  </Text>
                  <BadgePill label="Private" tone="muted" />
                </View>
                <Text style={styles.mutedSmall}>
                  Only shows what each person owes you or what you owe them.
                </Text>
              </View>
              {myPairwiseBalances.length === 0 ? (
                <View style={styles.settledEmptyRow}>
                  <View style={styles.settledCheckCircle}>
                    <Ionicons
                      name="people-outline"
                      size={14}
                      color={colors.income}
                    />
                  </View>
                  <Text style={[styles.mutedText, { flex: 1 }]}>
                    Invite friends to track individual balances here.
                  </Text>
                </View>
              ) : (
                myPairwiseBalances.map(({ otherUserId, netPaise }) => {
                  const other = memberMap.get(otherUserId);
                  const owesMe = netPaise > 0;
                  const iOwe = netPaise < 0;
                  const absPaise = Math.abs(netPaise);

                  return (
                    <View key={otherUserId} style={styles.transferRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          {other?.display_name ?? "Member"}{" "}
                          <Text
                            style={{
                              color: colors.textMuted,
                              fontWeight: "500",
                              fontSize: 12,
                            }}
                          >
                            @{other?.username ?? "member"}
                          </Text>
                        </Text>
                        <Text
                          style={{
                            color: owesMe
                              ? colors.income
                              : iOwe
                                ? colors.expense
                                : colors.textMuted,
                            fontSize: 12,
                            fontWeight: "600",
                            marginTop: 2,
                          }}
                        >
                          {owesMe
                            ? "Owes you"
                            : iOwe
                              ? "You owe"
                              : "All settled up"}
                        </Text>
                      </View>
                      {netPaise === 0 ? (
                        <Text
                          style={{
                            color: colors.accent,
                            fontSize: 13,
                            fontWeight: "700",
                          }}
                        >
                          ₹0.00
                        </Text>
                      ) : (
                        <View style={{ alignItems: "flex-end", gap: 6 }}>
                          <MoneyText
                            paise={absPaise}
                            tone={owesMe ? "owed" : "owe"}
                            style={{ fontSize: 15 }}
                          />
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            {iOwe &&
                              (() => {
                                const link = buildUpiPaymentLink({
                                  upiId: upiByUserId.get(otherUserId),
                                  payeeName: other?.display_name ?? "Member",
                                  amountPaise: absPaise,
                                  note: `${party.name} settlement`,
                                });
                                if (!link) return null;
                                return (
                                  <PrimaryButton
                                    title="UPI"
                                    variant="outline"
                                    onPress={() => void Linking.openURL(link)}
                                    style={{
                                      minHeight: 32,
                                      paddingHorizontal: 10,
                                      paddingVertical: 4,
                                    }}
                                  />
                                );
                              })()}
                            {owesMe && (
                              <PrimaryButton
                                title="Remind"
                                variant="outline"
                                onPress={() =>
                                  void Share.share({
                                    message: buildReminderMessage({
                                      friendName:
                                        other?.display_name ?? "Friend",
                                      friendUsername:
                                        other?.username ?? "member",
                                      amountPaise: absPaise,
                                      partyName: party.name,
                                      upiId: myProfile?.upi_id,
                                    }),
                                  })
                                }
                                style={{
                                  minHeight: 32,
                                  paddingHorizontal: 10,
                                  paddingVertical: 4,
                                }}
                              />
                            )}
                            {canSettle && (
                              <PrimaryButton
                                title="Settle"
                                variant="cream"
                                onPress={() => {
                                  setSettlementDefaults({
                                    payerId: iOwe ? user.id : otherUserId,
                                    receiverId: iOwe ? otherUserId : user.id,
                                    amountPaise: absPaise,
                                  });
                                  setSettlementModalOpen(true);
                                }}
                                style={{
                                  minHeight: 32,
                                  paddingHorizontal: 12,
                                  paddingVertical: 4,
                                }}
                              />
                            )}
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </Card>

            {/* Party Wrapped Insights */}
            {wrapped.expenseCount > 0 && (
              <Card style={{ gap: 10, borderColor: "rgba(134,239,172,0.28)" }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>Party Wrapped</Text>
                  <BadgePill
                    label={`${wrapped.expenseCount} bills`}
                    tone="settled"
                  />
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={styles.mathBox}>
                    <Text style={styles.mutedSmall}>BIGGEST SPENDER</Text>
                    <Text style={styles.itemTitle}>
                      {wrapped.biggestSpender
                        ? `@${wrapped.biggestSpender.username}`
                        : "—"}
                    </Text>
                    {wrapped.biggestSpender && (
                      <Text style={{ color: colors.accent, fontSize: 11.5 }}>
                        {formatPaise(wrapped.biggestSpender.paidPaise)}
                      </Text>
                    )}
                  </View>
                  <View style={[styles.mathBox, { flex: 1 }]}>
                    <Text style={styles.mutedSmall}>AVG / BILL</Text>
                    <Text style={styles.itemTitle}>
                      {formatPaise(wrapped.averageBillPaise)}
                    </Text>
                    <Text style={styles.mutedSmall}>
                      {formatPaise(wrapped.spendPerDayPaise)} / day
                    </Text>
                  </View>
                </View>
              </Card>
            )}

            {/* Shared Expenses */}
            <Card style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>
                  Shared Expenses ({filteredExpenses.length})
                </Text>
                {canAddExpense && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      setEditingExpense(undefined);
                      setExpenseModalOpen(true);
                    }}
                    style={styles.headerAddPill}
                  >
                    <Ionicons name="add" size={14} color={colors.creamText} />
                    <Text style={styles.headerAddPillText}>Add</Text>
                  </TouchableOpacity>
                )}
              </View>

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

              {filteredExpenses.length === 0 ? (
                <Text style={styles.mutedText}>
                  No expenses yet. Tap Add Expense to split your first bill!
                </Text>
              ) : (
                filteredExpenses.map((exp) => {
                  const expShares = shares.filter(
                    (s) => s.expense_id === exp.id,
                  );
                  const expPayers = payers.filter(
                    (p) => p.expense_id === exp.id,
                  );
                  const myShare = expShares.find(
                    (s) => s.user_id === user.id,
                  );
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
                      : canPerformPartyAction(
                          party,
                          myRole,
                          "edit_other_expense",
                        );

                  return (
                    <View
                      key={exp.id}
                      style={[
                        styles.mathBox,
                        { opacity: exp.archived_at ? 0.6 : 1, gap: 10 },
                      ]}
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
                            {myShare
                              ? formatPaise(myShare.share_paise)
                              : "₹0.00"}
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
                    </View>
                  );
                })
              )}
            </Card>

            {/* Settlement History */}
            <Card style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>
                  Settlement History ({settlements.length})
                </Text>
                {canSettle && (
                  <TouchableOpacity
                    onPress={() => {
                      setSettlementDefaults({});
                      setSettlementModalOpen(true);
                    }}
                    style={styles.smallPill}
                  >
                    <Text style={styles.smallPillText}>+ Record</Text>
                  </TouchableOpacity>
                )}
              </View>
              {settlements.length === 0 ? (
                <Text style={styles.mutedText}>
                  No settlements recorded yet.
                </Text>
              ) : (
                settlements.map((st) => {
                  const isRev = st.status === "reversed";
                  const isRej = st.status === "rejected";
                  const isPending = st.status === "pending";
                  const canRev =
                    !isRev &&
                    !isRej &&
                    party.status === "active" &&
                    (isOwner ||
                      (myRole === "admin" &&
                        (st.created_by === user.id ||
                          party.admin_can_edit_any_expense)) ||
                      (myRole === "member" && st.created_by === user.id));

                  const statusLabel = isPending
                    ? "Pending approval"
                    : isRej
                      ? "Declined"
                      : isRev
                        ? "Reversed"
                        : st.status === "confirmed"
                          ? "Confirmed"
                          : "Manual";

                  return (
                    <View
                      key={st.id}
                      style={[
                        styles.transferRow,
                        { opacity: isRev || isRej ? 0.55 : 1 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          @{memberMap.get(st.payer_id)?.username ?? "member"}{" "}
                          <Text style={{ color: colors.accent }}>paid</Text> @
                          {memberMap.get(st.receiver_id)?.username ?? "member"}
                        </Text>
                        <Text style={styles.mutedSmall}>
                          {format(parseISO(st.settled_at), "dd MMM yyyy")} ·{" "}
                          {statusLabel}
                          {st.note ? ` · ${st.note}` : ""}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        <MoneyText
                          paise={st.amount_paise}
                          tone={
                            isRev || isRej || isPending ? "neutral" : "settled"
                          }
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
                              {isPending ? "Cancel" : "Reverse"}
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

        {/* LOG TAB */}
        {tab === "log" && (
          <View style={{ gap: 14 }}>
            <Card style={{ gap: 12 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>
                  Activity Log ({logs.length})
                </Text>
                <BadgePill label="Recent" tone="muted" />
              </View>
              <Text style={styles.mutedSmall}>
                Timeline of expenses, settlements, approvals, and member updates.
              </Text>
              {logs.length === 0 ? (
                <Text style={styles.mutedText}>No activity logged yet.</Text>
              ) : (
                logs.map((l) => {
                  const actor = l.actor_id
                    ? memberMap.get(l.actor_id)
                    : undefined;
                  const meta =
                    l.metadata && typeof l.metadata === "object"
                      ? (l.metadata as Record<string, unknown>)
                      : {};
                  return (
                    <View key={l.id} style={styles.logItem}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.logAction}>
                          <Text style={{ color: colors.accent }}>
                            @{actor?.username ?? "member"}
                          </Text>{" "}
                          {formatPartyActivityLabel(l.action, meta)}
                        </Text>
                        <Text style={styles.mutedSmall}>
                          {format(parseISO(l.created_at), "dd MMM yyyy, HH:mm")}
                        </Text>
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
          <View style={{ gap: 14 }}>
            {deleteReq && (
              <Card
                style={{
                  gap: 10,
                  borderColor: "rgba(251,113,133,0.45)",
                  backgroundColor: "#241115",
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.sectionTitle, { color: "#FFE4E6" }]}>
                    Delete Request Pending
                  </Text>
                  <BadgePill label="Owner Vote" tone="expense" />
                </View>
                <Text style={{ color: "#FECDD3", fontSize: 12, lineHeight: 17 }}>
                  Requested by @
                  {memberMap.get(deleteReq.requested_by)?.username ?? "owner"}.
                  Every active owner must approve before this Party is deleted.
                </Text>
                {deleteApprovals.length > 0 && (
                  <View style={styles.shareWrap}>
                    {deleteApprovals.map((ap) => (
                      <View
                        key={ap.id}
                        style={[
                          styles.shareChip,
                          { borderColor: "rgba(251,113,133,0.35)" },
                        ]}
                      >
                        <Text style={styles.shareChipText}>
                          @{memberMap.get(ap.user_id)?.username ?? "owner"} ·{" "}
                          {ap.decision === "approved"
                            ? "✓ Approved"
                            : ap.decision === "rejected"
                              ? "✕ Declined"
                              : "⏳ Waiting"}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
                {isOwner &&
                  deleteApprovals.find((a) => a.user_id === user.id)
                    ?.decision !== "approved" && (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <PrimaryButton
                        title={respondingDelete ? "Saving..." : "Approve Delete"}
                        variant="danger"
                        disabled={respondingDelete}
                        onPress={() => void respondToDeleteRequest(true)}
                        style={{ flex: 1, minHeight: 38 }}
                      />
                      <PrimaryButton
                        title="Keep Party"
                        variant="outline"
                        disabled={respondingDelete}
                        onPress={() => void respondToDeleteRequest(false)}
                        style={{ flex: 1, minHeight: 38 }}
                      />
                    </View>
                  )}
              </Card>
            )}

            {canInvite && (
              <Card style={{ gap: 12 }}>
                <Text style={styles.sectionTitle}>Invite by @username</Text>
                <View style={styles.inviteSearchRow}>
                  <View style={styles.inviteInputBox}>
                    <Text style={styles.atPrefix}>@</Text>
                    <TextInput
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="username (e.g. jade_01)"
                      placeholderTextColor={colors.textMuted}
                      value={inviteUsername}
                      onChangeText={(txt) => {
                        setInviteUsername(normalizeUsername(txt));
                        setFoundUser(null);
                        setInviteMsg(null);
                      }}
                      onSubmitEditing={() => void findUserByUsername()}
                      returnKeyType="search"
                      style={styles.inviteInput}
                    />
                    {inviteUsername.length > 0 ? (
                      <TouchableOpacity
                        onPress={() => {
                          setInviteUsername("");
                          setFoundUser(null);
                          setSearchResults([]);
                          setInviteMsg(null);
                        }}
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
                  <PrimaryButton
                    title="Find"
                    variant="cream"
                    loading={searchingUsers}
                    onPress={() => void findUserByUsername()}
                    style={{ minHeight: 46, paddingHorizontal: 16 }}
                  />
                </View>

                {searchResults.length > 0 && !foundUser && (
                  <View style={styles.suggestList}>
                    {searchResults.map((candidate) => (
                      <TouchableOpacity
                        key={candidate.id}
                        activeOpacity={0.75}
                        onPress={() => {
                          setFoundUser(candidate);
                          setInviteUsername(candidate.username);
                          setSearchResults([]);
                          setInviteMsg(null);
                        }}
                        style={styles.suggestRow}
                      >
                        <AvatarCircle
                          label={candidate.display_name || candidate.username}
                          size={32}
                          tone="emerald"
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {candidate.display_name}
                          </Text>
                          <Text style={styles.mutedSmall}>
                            @{candidate.username}
                          </Text>
                        </View>
                        <Text style={styles.selectText}>Select</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {inviteMsg ? (
                  <Text style={styles.mutedSmall}>{inviteMsg}</Text>
                ) : null}

                {foundUser && (
                  <View style={styles.foundBox}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          {foundUser.display_name}
                        </Text>
                        <Text style={styles.mutedSmall}>
                          @{foundUser.username}
                        </Text>
                      </View>
                      <BadgePill label="Identity verified" tone="settled" />
                    </View>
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

            <Card style={{ gap: 12 }}>
              <Text style={styles.sectionTitle}>
                Active Members ({members.length})
              </Text>
              {members.map(({ membership, profile }) => {
                const isSelf = profile.id === user.id;
                const canMod = canModifyTargetMember(
                  party,
                  myRole,
                  user.id,
                  membership.role,
                  profile.id,
                );
                const canPromoteCoOwner =
                  isOwner &&
                  party.status === "active" &&
                  !isSelf &&
                  membership.role !== "owner";
                const canDemoteCoOwner =
                  isOwner &&
                  party.status === "active" &&
                  !isSelf &&
                  membership.role === "owner" &&
                  activeOwnerCount > 1;

                return (
                  <View key={membership.id} style={styles.memberBlock}>
                    <View style={styles.memberRowTop}>
                      <AvatarCircle
                        label={profile.display_name || profile.username}
                        size={38}
                        tone={membership.role === "owner" ? "cream" : "emerald"}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>
                          {profile.display_name}
                          {isSelf ? " (You)" : ""}
                        </Text>
                        <Text style={styles.mutedSmall}>
                          @{profile.username}
                        </Text>
                      </View>
                      <BadgePill
                        label={ROLE_LABELS[membership.role]}
                        tone={membership.role === "owner" ? "settled" : "muted"}
                      />
                    </View>

                    {(canMod || canPromoteCoOwner || canDemoteCoOwner) && (
                      <View style={styles.memberActionsRow}>
                        {canMod && (
                          <TouchableOpacity
                            onPress={() =>
                              void cycleRole(profile.id, membership.role)
                            }
                            style={styles.smallPill}
                          >
                            <Text style={styles.smallPillText}>
                              Role: {ROLE_LABELS[membership.role]} ↻
                            </Text>
                          </TouchableOpacity>
                        )}
                        {canPromoteCoOwner && (
                          <TouchableOpacity
                            onPress={() =>
                              void toggleCoOwner(
                                profile.id,
                                profile.username,
                                true,
                              )
                            }
                            style={styles.ownerChip}
                          >
                            <Ionicons
                              name="ribbon-outline"
                              size={12}
                              color={colors.accent}
                            />
                            <Text style={styles.ownerChipText}>+ Co-Owner</Text>
                          </TouchableOpacity>
                        )}
                        {canDemoteCoOwner && (
                          <TouchableOpacity
                            onPress={() =>
                              void toggleCoOwner(
                                profile.id,
                                profile.username,
                                false,
                              )
                            }
                            style={styles.smallPill}
                          >
                            <Text style={styles.smallPillText}>
                              Make Admin
                            </Text>
                          </TouchableOpacity>
                        )}
                        {canMod && (
                          <TouchableOpacity
                            onPress={() =>
                              void removeMember(profile.id, profile.username)
                            }
                            style={styles.removeChip}
                          >
                            <Ionicons
                              name="person-remove-outline"
                              size={13}
                              color={colors.expense}
                            />
                            <Text
                              style={[
                                styles.smallPillText,
                                { color: colors.expense },
                              ]}
                            >
                              Remove
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>

            {party.invite_token && (
              <Card style={{ gap: 12, alignItems: "center" }}>
                <View style={{ width: "100%", gap: 2 }}>
                  <Text style={styles.sectionTitle}>Join via QR / Link</Text>
                  <Text style={styles.mutedSmall}>
                    Let friends scan this QR or share the invite link to join instantly.
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: colors.cream,
                    borderRadius: 16,
                    padding: 8,
                  }}
                >
                  <Image
                    source={{
                      uri: `https://paisaparty-gilt.vercel.app/api/qr?text=${encodeURIComponent(
                        `https://paisaparty-gilt.vercel.app/join/${party.invite_token}`,
                      )}`,
                    }}
                    style={{ width: 148, height: 148 }}
                    resizeMode="contain"
                  />
                </View>
                <PrimaryButton
                  title="Share Invite Link"
                  icon="share-social-outline"
                  variant="cream"
                  onPress={() =>
                    void Share.share({
                      message: `Join my "${party.name}" Party on PaisaParty to split bills:\nhttps://paisaparty-gilt.vercel.app/join/${party.invite_token}`,
                    })
                  }
                  style={{ width: "100%" }}
                />
              </Card>
            )}

            {isOwner && party.status === "active" && (
              <Card style={{ gap: 10 }}>
                <Text style={styles.sectionTitle}>Party Name</Text>
                <Text style={styles.mutedSmall}>
                  Rename this Party for all members across lists and dashboards.
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      placeholder="Party name"
                      value={partyNameDraft}
                      onChangeText={setPartyNameDraft}
                      maxLength={60}
                    />
                  </View>
                  <PrimaryButton
                    title="Save"
                    variant="cream"
                    loading={savingPartyName}
                    disabled={
                      savingPartyName ||
                      partyNameDraft.trim().length < 2 ||
                      partyNameDraft.trim() === party.name
                    }
                    onPress={() => void savePartyName()}
                    style={{ minHeight: 46, paddingHorizontal: 18 }}
                  />
                </View>
              </Card>
            )}

            {isOwner && party.status === "active" && (
              <Card style={{ gap: 12 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>Ownership</Text>
                  <BadgePill
                    label={`${activeOwnerCount} ${
                      activeOwnerCount === 1 ? "owner" : "owners"
                    }`}
                    tone="settled"
                  />
                </View>
                <Text style={styles.mutedSmall}>
                  Add multiple Co-Owners so trusted friends share full control, or
                  transfer your ownership to another member (you become Admin).
                </Text>

                {nonOwnerMembers.length === 0 ? (
                  <Text style={styles.mutedSmall}>
                    Invite and onboard another non-owner member first to add a
                    Co-Owner or transfer ownership.
                  </Text>
                ) : (
                  <>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.shareWrap}
                    >
                      {nonOwnerMembers.map(({ profile }) => {
                        const active =
                          selectedOwnershipTarget?.profile.id === profile.id;
                        return (
                          <TouchableOpacity
                            key={profile.id}
                            onPress={() => setOwnerTargetId(profile.id)}
                            style={[
                              styles.smallPill,
                              active ? styles.smallPillActive : null,
                            ]}
                          >
                            <Text
                              style={[
                                styles.smallPillText,
                                active ? styles.smallPillTextActive : null,
                              ]}
                            >
                              @{profile.username}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    {selectedOwnershipTarget && (
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <PrimaryButton
                          title="Add Co-Owner"
                          variant="cream"
                          onPress={() =>
                            void toggleCoOwner(
                              selectedOwnershipTarget.profile.id,
                              selectedOwnershipTarget.profile.username,
                              true,
                            )
                          }
                          style={{ flex: 1, minHeight: 42, paddingVertical: 8 }}
                        />
                        <PrimaryButton
                          title="Transfer Owner"
                          variant="outline"
                          onPress={() =>
                            void transferOwnership(
                              selectedOwnershipTarget.profile.id,
                              selectedOwnershipTarget.profile.username,
                            )
                          }
                          style={{ flex: 1, minHeight: 42, paddingVertical: 8 }}
                        />
                      </View>
                    )}
                  </>
                )}
              </Card>
            )}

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
              {canLeave && (
                <PrimaryButton
                  title="Leave Party"
                  variant="outline"
                  icon="log-out-outline"
                  onPress={() => void leaveParty()}
                />
              )}
              {isOwner && party.status === "active" && (
                <PrimaryButton
                  title="Archive Party (Read-Only)"
                  variant="outline"
                  icon="archive-outline"
                  onPress={() => void archiveParty()}
                />
              )}
              {canDeleteParty && (
                <PrimaryButton
                  title={
                    activeOwnerCount > 1
                      ? "Request Delete Party"
                      : "Delete Party Forever"
                  }
                  variant="danger"
                  icon="trash-outline"
                  onPress={() => void deleteParty()}
                />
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
    paddingHorizontal: 20,
    paddingTop: 10,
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
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  partyTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    lineHeight: 34,
  },
  partySub: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  segmentedTrack: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginBottom: 14,
    padding: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#0D150D",
    gap: 4,
  },
  segmentedTab: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: radius.md,
    paddingHorizontal: 6,
  },
  segmentedTabActive: {
    backgroundColor: colors.cream,
  },
  segmentedText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    includeFontPadding: false,
  },
  segmentedTextActive: {
    color: colors.creamText,
  },
  pendingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#F59E0B",
  },
  quickDock: {
    flexDirection: "row",
    gap: 10,
  },
  quickTile: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#223322",
    backgroundColor: colors.surface,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  quickTilePrimary: {
    backgroundColor: colors.primaryBright,
    borderColor: "rgba(134, 239, 172, 0.35)",
  },
  quickIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(134, 239, 172, 0.13)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickIconCirclePrimary: {
    backgroundColor: "rgba(255, 255, 255, 0.28)",
  },
  quickIconCircleCream: {
    backgroundColor: "rgba(238, 242, 230, 0.11)",
  },
  quickLabel: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: "700",
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  quickLabelPrimary: {
    color: "#06140B",
  },
  settledEmptyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.18)",
    backgroundColor: "rgba(52, 211, 153, 0.06)",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settledCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.incomeBg,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAddPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.cream,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  headerAddPillText: {
    color: colors.creamText,
    fontSize: 12,
    fontWeight: "800",
    includeFontPadding: false,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
  },
  creamKpiLabel: {
    color: colors.creamMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  creamFooterBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(16, 25, 16, 0.06)",
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  creamFooterLabel: {
    color: colors.creamMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.9,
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
  inviteSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inviteInputBox: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 12,
  },
  atPrefix: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "800",
  },
  inviteInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: 10,
  },
  suggestList: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
  },
  suggestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  selectText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  memberBlock: {
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 12,
    gap: 8,
  },
  memberRowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  memberActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingLeft: 48,
  },
  ownerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(134,239,172,0.3)",
    backgroundColor: "rgba(47,133,90,0.16)",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  ownerChipText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
  },
  removeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(251,113,133,0.35)",
    backgroundColor: colors.expenseBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
});
