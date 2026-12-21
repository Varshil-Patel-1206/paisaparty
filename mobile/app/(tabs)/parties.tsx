import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  AvatarCircle,
  BadgePill,
  Card,
  FieldInput,
  PrimaryButton,
} from "../../src/components/ui";
import { VoiceMicButton } from "../../src/components/voice-mic-button";
import { formatPaise } from "../../src/lib/currency";
import { type CrossPartyNetSummary } from "../../src/lib/insights";
import { loadMobilePartyInsights } from "../../src/lib/insights-queries";
import { ROLE_LABELS } from "../../src/lib/permissions";
import { supabase } from "../../src/lib/supabase";
import { createPartySchema } from "../../src/lib/validators";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius, spacing } from "../../src/theme";
import type { Invitation, Party, PartyRole, Profile } from "../../src/types/database";

interface PartyItem {
  party: Party;
  myRole: PartyRole;
  memberCount: number;
}

interface IncomingInvite {
  invitation: Invitation;
  party: Pick<Party, "id" | "name" | "description" | "base_currency">;
  inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
}

export default function PartiesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [parties, setParties] = useState<PartyItem[]>([]);
  const [invites, setInvites] = useState<IncomingInvite[]>([]);
  const [crossParty, setCrossParty] = useState<CrossPartyNetSummary | null>(
    null,
  );
  const [expandedFriendId, setExpandedFriendId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    if (!user) return;
    const [mRes, iRes, insightsData] = await Promise.all([
      supabase
        .from("party_members")
        .select("role, party:parties(*)")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("joined_at", { ascending: false }),
      supabase
        .from("invitations")
        .select(
          "*, party:parties(id, name, description, base_currency), inviter:profiles!invitations_inviter_id_fkey(id, username, display_name)",
        )
        .eq("invited_user_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      loadMobilePartyInsights(user.id),
    ]);
    setCrossParty(insightsData.crossParty);

    type MemRow = { role: PartyRole; party: Party | null };
    const memRows = (mRes.data as unknown as MemRow[]) ?? [];
    const partyIds = memRows
      .map((r) => r.party?.id)
      .filter((id): id is string => Boolean(id));

    const counts = new Map<string, number>();
    if (partyIds.length > 0) {
      const { data: countRows } = await supabase
        .from("party_members")
        .select("party_id")
        .in("party_id", partyIds)
        .eq("status", "active");
      for (const r of (countRows as { party_id: string }[] | null) ?? []) {
        counts.set(r.party_id, (counts.get(r.party_id) ?? 0) + 1);
      }
    }

    setParties(
      memRows
        .filter((r): r is { role: PartyRole; party: Party } => Boolean(r.party))
        .map((r) => ({
          party: r.party,
          myRole: r.role,
          memberCount: counts.get(r.party.id) ?? 1,
        })),
    );

    type InvRow = Invitation & {
      party: Pick<Party, "id" | "name" | "description" | "base_currency"> | null;
      inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
    };
    const invRows = (iRes.data as unknown as InvRow[]) ?? [];
    setInvites(
      invRows
        .filter((r) => Boolean(r.party))
        .map((r) => ({
          invitation: r,
          party: r.party!,
          inviter: r.inviter,
        })),
    );
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadHub();
    }, [loadHub]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await loadHub();
    setRefreshing(false);
  }

  async function respondInvite(invitationId: string, accept: boolean) {
    const { data, error } = await supabase.rpc("respond_to_party_invitation", {
      p_invitation_id: invitationId,
      p_accept: accept,
    });
    if (error) {
      Alert.alert("Error", error.message);
      return;
    }
    await loadHub();
    if (accept && data) {
      router.push(`/party/${String(data)}`);
    }
  }

  async function handleCreateParty() {
    setCreateErr(null);
    const parsed = createPartySchema.safeParse({ name, description });
    if (!parsed.success) {
      setCreateErr(parsed.error.issues[0]?.message ?? "Check Party name.");
      return;
    }

    setCreating(true);
    try {
      const { data: partyId, error } = await supabase.rpc(
        "create_party_with_owner",
        {
          p_name: parsed.data.name,
          p_description: parsed.data.description?.trim() || null,
        },
      );
      if (error || !partyId) {
        setCreateErr(error?.message ?? "Could not create Party.");
        return;
      }
      setName("");
      setDescription("");
      setCreateOpen(false);
      await loadHub();
      router.push(`/party/${String(partyId)}`);
    } finally {
      setCreating(false);
    }
  }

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
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>SHARED LEDGERS</Text>
            <Text style={styles.title}>Parties</Text>
          </View>
          <PrimaryButton
            title="New Party"
            icon="add"
            onPress={() => {
              setCreateErr(null);
              setCreateOpen(true);
            }}
            style={{ minHeight: 42, paddingHorizontal: 16, paddingVertical: 8 }}
          />
        </View>

        {invites.length > 0 && (
          <Card variant="cream" style={{ gap: 14 }}>
            <View style={styles.inviteHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.creamText }]}>
                Pending Invitations
              </Text>
              <BadgePill label={`${invites.length}`} tone="dark" />
            </View>
            {invites.map(({ invitation, party, inviter }) => (
              <View key={invitation.id} style={styles.inviteRow}>
                <View style={{ gap: 3 }}>
                  <Text style={[styles.inviteParty, { color: colors.creamText }]}>
                    {party.name}
                  </Text>
                  <Text style={{ color: colors.creamMuted, fontSize: 12 }}>
                    {ROLE_LABELS[invitation.role]} · Invited by{" "}
                    {inviter ? `@${inviter.username}` : "a member"}
                  </Text>
                </View>
                <View style={styles.inviteBtns}>
                  <PrimaryButton
                    title="Accept"
                    onPress={() => void respondInvite(invitation.id, true)}
                    style={{ flex: 1, minHeight: 40, paddingVertical: 8 }}
                  />
                  <PrimaryButton
                    title="Decline"
                    variant="outline"
                    onPress={() => void respondInvite(invitation.id, false)}
                    style={{ flex: 1, minHeight: 40, paddingVertical: 8 }}
                  />
                </View>
              </View>
            ))}
          </Card>
        )}

        {crossParty && crossParty.friends.length > 0 && (
          <Card style={{ gap: 12 }}>
            <View style={styles.partyTitleRow}>
              <Text style={styles.sectionTitle}>Net With People</Text>
              <BadgePill
                label={`${crossParty.activePartyCount} ${
                  crossParty.activePartyCount === 1 ? "party" : "parties"
                }`}
                tone="muted"
              />
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={styles.netMiniBox}>
                <Text style={styles.netMiniLabel}>GET BACK</Text>
                <Text
                  style={[
                    styles.netMiniVal,
                    { color: colors.income, fontVariant: ["tabular-nums"] },
                  ]}
                >
                  {formatPaise(crossParty.totalOwedToMePaise)}
                </Text>
              </View>
              <View style={styles.netMiniBox}>
                <Text style={styles.netMiniLabel}>YOU OWE</Text>
                <Text
                  style={[
                    styles.netMiniVal,
                    { color: colors.expense, fontVariant: ["tabular-nums"] },
                  ]}
                >
                  {formatPaise(crossParty.totalIOwePaise)}
                </Text>
              </View>
              <View style={styles.netMiniBox}>
                <Text style={styles.netMiniLabel}>NET</Text>
                <Text
                  style={[
                    styles.netMiniVal,
                    {
                      color:
                        crossParty.overallNetPaise > 0
                          ? colors.income
                          : crossParty.overallNetPaise < 0
                            ? colors.expense
                            : colors.accent,
                      fontVariant: ["tabular-nums"],
                    },
                  ]}
                >
                  {formatPaise(crossParty.overallNetPaise, { showSign: true })}
                </Text>
              </View>
            </View>

            {crossParty.friends.map((friend) => {
              const expanded = expandedFriendId === friend.otherUserId;
              const owesMe = friend.totalNetPaise > 0;
              const iOwe = friend.totalNetPaise < 0;
              return (
                <TouchableOpacity
                  key={friend.otherUserId}
                  activeOpacity={0.8}
                  onPress={() =>
                    setExpandedFriendId(expanded ? null : friend.otherUserId)
                  }
                  style={styles.friendNetRow}
                >
                  <View style={styles.partyTitleRow}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        flex: 1,
                      }}
                    >
                      <AvatarCircle
                        label={friend.displayName}
                        size={34}
                        tone="emerald"
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.friendName} numberOfLines={1}>
                          {friend.displayName}{" "}
                          <Text style={styles.friendUser}>
                            @{friend.username}
                          </Text>
                        </Text>
                        <Text style={styles.partyMeta}>
                          Common in {friend.partyCount}{" "}
                          {friend.partyCount === 1 ? "party" : "parties"} ·{" "}
                          {owesMe
                            ? "Owes you"
                            : iOwe
                              ? "You owe"
                              : "Settled up"}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={{
                        color: owesMe
                          ? colors.income
                          : iOwe
                            ? colors.expense
                            : colors.accent,
                        fontSize: 14,
                        fontWeight: "800",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {friend.totalNetPaise === 0
                        ? "₹0.00"
                        : formatPaise(Math.abs(friend.totalNetPaise))}
                    </Text>
                  </View>

                  {expanded && friend.parties.length > 0 && (
                    <View style={styles.breakdownWrap}>
                      {friend.parties.map((item) => (
                        <View key={item.partyId} style={styles.breakdownChip}>
                          <Text style={styles.breakdownChipText}>
                            {item.partyName}:{" "}
                            <Text
                              style={{
                                color:
                                  item.netPaise > 0
                                    ? colors.income
                                    : item.netPaise < 0
                                      ? colors.expense
                                      : colors.textMuted,
                                fontWeight: "700",
                              }}
                            >
                              {formatPaise(item.netPaise, { showSign: true })}
                            </Text>
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </Card>
        )}

        {parties.length === 0 ? (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="people-outline" size={28} color={colors.accent} />
            </View>
            <Text style={styles.sectionTitle}>No Parties yet</Text>
            <Text style={styles.emptyDesc}>
              Split trips, hostel bills, or flat rent with friends down to the
              exact paisa.
            </Text>
            <PrimaryButton
              title="Create first Party"
              variant="cream"
              onPress={() => setCreateOpen(true)}
              style={{ marginTop: 4 }}
            />
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            {parties.map(({ party, myRole, memberCount }) => (
              <TouchableOpacity
                key={party.id}
                activeOpacity={0.8}
                onPress={() => router.push(`/party/${party.id}`)}
              >
                <Card style={styles.partyCard}>
                  <AvatarCircle label={party.name} size={46} tone="emerald" />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.partyTitleRow}>
                      <Text style={styles.partyName} numberOfLines={1}>
                        {party.name}
                      </Text>
                      <BadgePill
                        label={ROLE_LABELS[myRole]}
                        tone={party.status === "archived" ? "muted" : "settled"}
                      />
                    </View>
                    <Text style={styles.partyMeta} numberOfLines={1}>
                      {memberCount} {memberCount === 1 ? "member" : "members"} ·{" "}
                      {party.base_currency}
                      {party.description ? ` · ${party.description}` : ""}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textMuted}
                  />
                </Card>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 22) },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.sectionTitle}>Create a Party</Text>
              <TouchableOpacity
                onPress={() => setCreateOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {createErr ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{createErr}</Text>
              </View>
            ) : null}

            <FieldInput
              label="Party Name"
              placeholder="Goa Weekend, Flat 402, Hostel..."
              value={name}
              onChangeText={setName}
              rightAccessory={
                <VoiceMicButton
                  fieldLabel="Party Name"
                  onTranscript={(spoken) => setName(spoken)}
                  onError={setCreateErr}
                />
              }
            />
            <FieldInput
              label="Description (optional)"
              placeholder="Trip expenses, rent & electricity..."
              value={description}
              onChangeText={setDescription}
              rightAccessory={
                <VoiceMicButton
                  fieldLabel="Description"
                  onTranscript={(spoken) =>
                    setDescription((prev) =>
                      prev ? `${prev} ${spoken}` : spoken,
                    )
                  }
                  onError={setCreateErr}
                />
              }
            />
            <View style={styles.sheetFoot}>
              <PrimaryButton
                title="Cancel"
                variant="outline"
                onPress={() => setCreateOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Create Party"
                loading={creating}
                onPress={handleCreateParty}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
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
    gap: 18,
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
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  inviteHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inviteRow: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(16,25,16,0.12)",
    paddingTop: 12,
  },
  inviteParty: {
    fontSize: 15,
    fontWeight: "800",
  },
  inviteBtns: {
    flexDirection: "row",
    gap: 10,
  },
  emptyCard: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 32,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(47, 133, 90, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyDesc: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
  },
  partyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
  },
  partyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  partyName: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  partyMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  netMiniBox: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  netMiniLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  netMiniVal: {
    fontSize: 12,
    fontWeight: "800",
  },
  friendNetRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 8,
  },
  friendName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  friendUser: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "500",
  },
  breakdownWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingLeft: 44,
  },
  breakdownChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  breakdownChipText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    padding: 20,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  errBox: {
    borderRadius: radius.md,
    backgroundColor: colors.expenseBg,
    borderWidth: 1,
    borderColor: "rgba(251,113,133,0.4)",
    padding: 12,
  },
  errText: {
    color: "#FDA4AF",
    fontSize: 12,
    fontWeight: "600",
  },
  sheetFoot: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 4,
  },
});
