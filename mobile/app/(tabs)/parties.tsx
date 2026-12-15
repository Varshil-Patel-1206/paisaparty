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
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  BadgePill,
  Card,
  FieldInput,
  PrimaryButton,
} from "../../src/components/ui";
import { ROLE_LABELS } from "../../src/lib/permissions";
import { supabase } from "../../src/lib/supabase";
import { createPartySchema } from "../../src/lib/validators";
import { useAuth } from "../../src/providers/auth-provider";
import { colors, radius } from "../../src/theme";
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
  const [parties, setParties] = useState<PartyItem[]>([]);
  const [invites, setInvites] = useState<IncomingInvite[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    if (!user) return;
    const [mRes, iRes] = await Promise.all([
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
    ]);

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

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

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
            title="+ New Party"
            onPress={() => {
              setCreateErr(null);
              setCreateOpen(true);
            }}
            style={{ minHeight: 40, paddingHorizontal: 14 }}
          />
        </View>

        {invites.length > 0 && (
          <Card variant="cream" style={{ gap: 12 }}>
            <Text style={[styles.sectionTitle, { color: colors.creamText }]}>
              Pending Invitations ({invites.length})
            </Text>
            {invites.map(({ invitation, party, inviter }) => (
              <View key={invitation.id} style={styles.inviteRow}>
                <View style={{ gap: 4 }}>
                  <Text style={[styles.inviteParty, { color: colors.creamText }]}>
                    {party.name}
                  </Text>
                  <Text style={{ color: "#50614F", fontSize: 12 }}>
                    Role: {ROLE_LABELS[invitation.role]} · Invited by{" "}
                    {inviter ? `@${inviter.username}` : "a member"}
                  </Text>
                </View>
                <View style={styles.inviteBtns}>
                  <PrimaryButton
                    title="Accept"
                    onPress={() => void respondInvite(invitation.id, true)}
                    style={{ flex: 1, minHeight: 38, paddingVertical: 8 }}
                  />
                  <PrimaryButton
                    title="Decline"
                    variant="outline"
                    onPress={() => void respondInvite(invitation.id, false)}
                    style={{ flex: 1, minHeight: 38, paddingVertical: 8 }}
                  />
                </View>
              </View>
            ))}
          </Card>
        )}

        {parties.length === 0 ? (
          <Card style={{ alignItems: "center", gap: 10, paddingVertical: 28 }}>
            <Ionicons name="people-outline" size={30} color={colors.accent} />
            <Text style={styles.sectionTitle}>No Parties yet</Text>
            <Text style={styles.emptyDesc}>
              Create a Party for a trip, flatmates, or hostel bill and invite
              friends by @username.
            </Text>
            <PrimaryButton
              title="Create first Party"
              variant="cream"
              onPress={() => setCreateOpen(true)}
            />
          </Card>
        ) : (
          parties.map(({ party, myRole, memberCount }) => (
            <TouchableOpacity
              key={party.id}
              activeOpacity={0.85}
              onPress={() => router.push(`/party/${party.id}`)}
            >
              <Card style={{ gap: 10 }}>
                <View style={styles.partyTop}>
                  <Text style={styles.partyName} numberOfLines={1}>
                    {party.name}
                  </Text>
                  <BadgePill
                    label={ROLE_LABELS[myRole]}
                    tone={party.status === "archived" ? "muted" : "settled"}
                  />
                </View>
                <Text style={styles.partyDesc} numberOfLines={2}>
                  {party.description ||
                    "Shared expenses and transparent settlements."}
                </Text>
                <View style={styles.partyFoot}>
                  <Text style={styles.partyMeta}>
                    {memberCount} {memberCount === 1 ? "member" : "members"} ·{" "}
                    {party.base_currency}
                  </Text>
                  <Text style={styles.openLink}>Open →</Text>
                </View>
              </Card>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sectionTitle}>Create a Party</Text>
              <TouchableOpacity onPress={() => setCreateOpen(false)}>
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
            />
            <FieldInput
              label="Description (optional)"
              placeholder="Trip expenses, rent & electricity..."
              value={description}
              onChangeText={setDescription}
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
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  inviteRow: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(17,27,17,0.12)",
    paddingTop: 10,
  },
  inviteParty: {
    fontSize: 15,
    fontWeight: "800",
  },
  inviteBtns: {
    flexDirection: "row",
    gap: 8,
  },
  emptyDesc: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  partyTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  partyName: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  partyDesc: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  partyFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 10,
  },
  partyMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  openLink: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
    padding: 10,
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
