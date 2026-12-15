import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type {
  Invitation,
  Party,
  PartyActivityLog,
  PartyMember,
  PartyRole,
  Profile,
} from "@/types/database";

const uuidSchema = z.string().uuid();

export interface UserPartySummary {
  party: Party;
  myRole: PartyRole;
  joinedAt: string;
  memberCount: number;
}

export interface IncomingInvitationView {
  invitation: Invitation;
  party: Pick<Party, "id" | "name" | "description" | "base_currency">;
  inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
}

export interface PartiesHubData {
  schemaReady: boolean;
  schemaError?: string;
  parties: UserPartySummary[];
  incomingInvitations: IncomingInvitationView[];
}

export interface PartyMemberWithProfile {
  membership: PartyMember;
  profile: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface PendingInviteWithProfiles {
  invitation: Invitation;
  invitedUser: Pick<Profile, "id" | "username" | "display_name"> | null;
  inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
}

export interface ActivityLogWithActor {
  log: PartyActivityLog;
  actor: Pick<Profile, "id" | "username" | "display_name"> | null;
}

export interface PartyWorkspaceData {
  party: Party;
  myRole: PartyRole;
  members: PartyMemberWithProfile[];
  pendingInvitations: PendingInviteWithProfiles[];
  activityLogs: ActivityLogWithActor[];
}

function isSchemaIssue(code?: string | null): boolean {
  return code === "42P01" || code === "PGRST205" || code === "42501";
}

export async function listUserPartiesAndInvitations(
  userId: string,
): Promise<PartiesHubData> {
  const supabase = await createClient();

  const [membershipsRes, invitationsRes] = await Promise.all([
    supabase
      .from("party_members")
      .select("role, joined_at, party:parties(*)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("joined_at", { ascending: false }),
    supabase
      .from("invitations")
      .select(
        "*, party:parties(id, name, description, base_currency), inviter:profiles!invitations_inviter_id_fkey(id, username, display_name)",
      )
      .eq("invited_user_id", userId)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ]);

  const err = membershipsRes.error ?? invitationsRes.error;
  if (err) {
    return {
      schemaReady: !isSchemaIssue(err.code),
      schemaError: err.message,
      parties: [],
      incomingInvitations: [],
    };
  }

  type MembershipRow = {
    role: PartyRole;
    joined_at: string;
    party: Party | null;
  };

  const membershipRows =
    (membershipsRes.data as unknown as MembershipRow[]) ?? [];
  const partyIds = membershipRows
    .map((m) => m.party?.id)
    .filter((id): id is string => Boolean(id));

  const memberCountMap = new Map<string, number>();
  if (partyIds.length > 0) {
    const { data: countsData } = await supabase
      .from("party_members")
      .select("party_id")
      .in("party_id", partyIds)
      .eq("status", "active");

    for (const row of (countsData as { party_id: string }[] | null) ?? []) {
      memberCountMap.set(
        row.party_id,
        (memberCountMap.get(row.party_id) ?? 0) + 1,
      );
    }
  }

  const parties: UserPartySummary[] = membershipRows
    .filter((row): row is MembershipRow & { party: Party } => Boolean(row.party))
    .map((row) => ({
      party: row.party,
      myRole: row.role,
      joinedAt: row.joined_at,
      memberCount: memberCountMap.get(row.party.id) ?? 1,
    }));

  type RawIncomingInvite = Invitation & {
    party: Pick<Party, "id" | "name" | "description" | "base_currency"> | null;
    inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
  };

  const incomingInvitations: IncomingInvitationView[] = (
    (invitationsRes.data as unknown as RawIncomingInvite[]) ?? []
  )
    .filter(
      (
        row,
      ): row is RawIncomingInvite & {
        party: Pick<Party, "id" | "name" | "description" | "base_currency">;
      } => Boolean(row.party),
    )
    .map((row) => ({
      invitation: {
        id: row.id,
        party_id: row.party_id,
        invited_user_id: row.invited_user_id,
        inviter_id: row.inviter_id,
        role: row.role,
        status: row.status,
        expires_at: row.expires_at,
        created_at: row.created_at,
        responded_at: row.responded_at,
      },
      party: row.party,
      inviter: row.inviter,
    }));

  return {
    schemaReady: true,
    parties,
    incomingInvitations,
  };
}

/**
 * Loads a Party workspace ONLY if the caller is an active member.
 * Returns null if the Party does not exist or caller lacks membership.
 */
export async function getPartyWorkspace(
  partyId: string,
  userId: string,
): Promise<PartyWorkspaceData | null> {
  if (!uuidSchema.safeParse(partyId).success) {
    return null;
  }

  const supabase = await createClient();

  const { data: myMembership } = await supabase
    .from("party_members")
    .select("role")
    .eq("party_id", partyId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (!myMembership) {
    return null;
  }

  const [partyRes, membersRes, invitesRes, logsRes] = await Promise.all([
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
        "*, invitedUser:profiles!invitations_invited_user_id_fkey(id, username, display_name), inviter:profiles!invitations_inviter_id_fkey(id, username, display_name)",
      )
      .eq("party_id", partyId)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase
      .from("party_activity_logs")
      .select(
        "*, actor:profiles!party_activity_logs_actor_id_fkey(id, username, display_name)",
      )
      .eq("party_id", partyId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const party = partyRes.data as Party | null;
  if (!party) {
    return null;
  }

  type RawMemberRow = PartyMember & {
    profile: Pick<
      Profile,
      "id" | "username" | "display_name" | "avatar_url"
    > | null;
  };

  const roleWeight: Record<PartyRole, number> = {
    owner: 0,
    admin: 1,
    member: 2,
    viewer: 3,
  };

  const members: PartyMemberWithProfile[] = (
    (membersRes.data as unknown as RawMemberRow[]) ?? []
  )
    .filter((row): row is RawMemberRow & { profile: NonNullable<RawMemberRow["profile"]> } =>
      Boolean(row.profile),
    )
    .map((row) => ({
      membership: {
        id: row.id,
        party_id: row.party_id,
        user_id: row.user_id,
        role: row.role,
        status: row.status,
        joined_at: row.joined_at,
        updated_at: row.updated_at,
      },
      profile: row.profile,
    }))
    .sort(
      (a, b) => roleWeight[a.membership.role] - roleWeight[b.membership.role],
    );

  type RawInviteRow = Invitation & {
    invitedUser: Pick<Profile, "id" | "username" | "display_name"> | null;
    inviter: Pick<Profile, "id" | "username" | "display_name"> | null;
  };

  const pendingInvitations: PendingInviteWithProfiles[] = (
    (invitesRes.data as unknown as RawInviteRow[]) ?? []
  ).map((row) => ({
    invitation: {
      id: row.id,
      party_id: row.party_id,
      invited_user_id: row.invited_user_id,
      inviter_id: row.inviter_id,
      role: row.role,
      status: row.status,
      expires_at: row.expires_at,
      created_at: row.created_at,
      responded_at: row.responded_at,
    },
    invitedUser: row.invitedUser,
    inviter: row.inviter,
  }));

  type RawLogRow = PartyActivityLog & {
    actor: Pick<Profile, "id" | "username" | "display_name"> | null;
  };

  const activityLogs: ActivityLogWithActor[] = (
    (logsRes.data as unknown as RawLogRow[]) ?? []
  ).map((row) => ({
    log: {
      id: row.id,
      party_id: row.party_id,
      actor_id: row.actor_id,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      metadata: row.metadata ?? {},
      created_at: row.created_at,
    },
    actor: row.actor,
  }));

  return {
    party,
    myRole: myMembership.role as PartyRole,
    members,
    pendingInvitations,
    activityLogs,
  };
}
