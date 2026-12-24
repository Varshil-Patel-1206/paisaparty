"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  canModifyTargetMember,
  canPerformPartyAction,
} from "@/lib/parties/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createPartySchema,
  inviteByUsernameSchema,
  partySettingsSchema,
  updateMemberRoleSchema,
  type CreatePartyInput,
} from "@/lib/validators/party";
import type { Party, PartyRole } from "@/types/database";

export interface PartyActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
  status?: "deleted" | "pending_approval" | "pending" | "rejected";
  message?: string;
}

const uuidSchema = z.string().uuid("Invalid identifier.");

async function getAuthorizedPartyContext(partyId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Please sign in to continue." as const };
  }

  if (!uuidSchema.safeParse(partyId).success) {
    return { error: "Invalid Party identifier." as const };
  }

  const [partyRes, memberRes] = await Promise.all([
    supabase.from("parties").select("*").eq("id", partyId).maybeSingle(),
    supabase
      .from("party_members")
      .select("role")
      .eq("party_id", partyId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  const party = partyRes.data as Party | null;
  const role = (memberRes.data?.role as PartyRole | undefined) ?? null;

  if (!party || !role) {
    return { error: "Party not found or access denied." as const };
  }

  return { supabase, user, party, role };
}

export async function createPartyAction(
  input: CreatePartyInput,
): Promise<PartyActionResult<{ partyId: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to create a Party." };
  }

  const parsed = createPartySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check your inputs.",
    };
  }

  const { data: partyId, error } = await supabase.rpc("create_party_with_owner", {
    p_name: parsed.data.name,
    p_description: parsed.data.description?.trim() || null,
  });

  if (error || !partyId) {
    return { ok: false, error: error?.message ?? "Could not create Party." };
  }

  revalidatePath("/parties");
  revalidatePath("/dashboard");
  return { ok: true, data: { partyId: String(partyId) } };
}

export async function respondToInvitationAction(
  invitationId: string,
  accept: boolean,
): Promise<PartyActionResult<{ partyId: string }>> {
  if (!uuidSchema.safeParse(invitationId).success) {
    return { ok: false, error: "Invalid invitation ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to respond." };
  }

  const { data: partyId, error } = await supabase.rpc(
    "respond_to_party_invitation",
    {
      p_invitation_id: invitationId,
      p_accept: accept,
    },
  );

  if (error || !partyId) {
    return {
      ok: false,
      error: error?.message ?? "Could not respond to invitation.",
    };
  }

  revalidatePath("/parties");
  revalidatePath(`/parties/${String(partyId)}`);
  revalidatePath(`/parties/${String(partyId)}/members`);
  return { ok: true, data: { partyId: String(partyId) } };
}

export async function inviteMemberAction(input: {
  partyId: string;
  username: string;
  role: "admin" | "member" | "viewer";
}): Promise<PartyActionResult> {
  const parsed = inviteByUsernameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid invitation details.",
    };
  }

  const ctx = await getAuthorizedPartyContext(parsed.data.partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "invite_members")) {
    return {
      ok: false,
      error: "You do not have permission to invite members to this Party.",
    };
  }

  const { data: targetProfile } = await ctx.supabase
    .from("profiles")
    .select("id, username")
    .eq("username", parsed.data.username)
    .maybeSingle();

  if (!targetProfile) {
    return {
      ok: false,
      error: `No registered user found with @${parsed.data.username}.`,
    };
  }

  const { data: existingMember } = await ctx.supabase
    .from("party_members")
    .select("id")
    .eq("party_id", ctx.party.id)
    .eq("user_id", targetProfile.id)
    .eq("status", "active")
    .maybeSingle();

  if (existingMember) {
    return {
      ok: false,
      error: `@${targetProfile.username} is already an active member.`,
    };
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: invite, error } = await ctx.supabase
    .from("invitations")
    .insert({
      party_id: ctx.party.id,
      invited_user_id: targetProfile.id,
      inviter_id: ctx.user.id,
      role: parsed.data.role,
      status: "pending",
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `@${targetProfile.username} already has a pending invitation.`,
      };
    }
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "invitation.sent",
    entity_type: "invitation",
    entity_id: invite.id,
    metadata: {
      invited_username: targetProfile.username,
      role: parsed.data.role,
    },
  });

  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function cancelInvitationAction(
  partyId: string,
  invitationId: string,
): Promise<PartyActionResult> {
  if (!uuidSchema.safeParse(invitationId).success) {
    return { ok: false, error: "Invalid invitation ID." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "invite_members")) {
    return { ok: false, error: "Not authorized to cancel invitations." };
  }

  const { data, error } = await ctx.supabase
    .from("invitations")
    .update({ status: "cancelled", responded_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("party_id", ctx.party.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? "Pending invitation not found.",
    };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "invitation.cancelled",
    entity_type: "invitation",
    entity_id: invitationId,
    metadata: {},
  });

  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function updateMemberRoleAction(input: {
  partyId: string;
  targetUserId: string;
  role: "admin" | "member" | "viewer";
}): Promise<PartyActionResult> {
  const parsed = updateMemberRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const ctx = await getAuthorizedPartyContext(parsed.data.partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  const { data: targetMember } = await ctx.supabase
    .from("party_members")
    .select("role")
    .eq("party_id", ctx.party.id)
    .eq("user_id", parsed.data.targetUserId)
    .eq("status", "active")
    .maybeSingle();

  if (!targetMember) {
    return { ok: false, error: "Member not found." };
  }

  if (
    !canModifyTargetMember(
      ctx.party,
      ctx.role,
      ctx.user.id,
      targetMember.role as PartyRole,
      parsed.data.targetUserId,
    )
  ) {
    return { ok: false, error: "You are not authorized to change this role." };
  }

  const { error } = await ctx.supabase
    .from("party_members")
    .update({ role: parsed.data.role })
    .eq("party_id", ctx.party.id)
    .eq("user_id", parsed.data.targetUserId)
    .eq("status", "active");

  if (error) {
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "member.role_updated",
    entity_type: "party_member",
    entity_id: parsed.data.targetUserId,
    metadata: { from_role: targetMember.role, to_role: parsed.data.role },
  });

  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function removeMemberAction(
  partyId: string,
  targetUserId: string,
): Promise<PartyActionResult> {
  if (!uuidSchema.safeParse(targetUserId).success) {
    return { ok: false, error: "Invalid member ID." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  const { data: targetMember } = await ctx.supabase
    .from("party_members")
    .select("role")
    .eq("party_id", ctx.party.id)
    .eq("user_id", targetUserId)
    .eq("status", "active")
    .maybeSingle();

  if (!targetMember) {
    return { ok: false, error: "Active member not found." };
  }

  if (
    !canModifyTargetMember(
      ctx.party,
      ctx.role,
      ctx.user.id,
      targetMember.role as PartyRole,
      targetUserId,
    )
  ) {
    return { ok: false, error: "You cannot remove this member." };
  }

  const { error } = await ctx.supabase
    .from("party_members")
    .update({ status: "removed" })
    .eq("party_id", ctx.party.id)
    .eq("user_id", targetUserId);

  if (error) {
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "member.removed",
    entity_type: "party_member",
    entity_id: targetUserId,
    metadata: { removed_role: targetMember.role },
  });

  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

function isMissingRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    Boolean(err.message?.toLowerCase().includes("could not find the function"))
  );
}

export async function leavePartyAction(
  partyId: string,
): Promise<PartyActionResult> {
  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (ctx.party.status !== "active") {
    return { ok: false, error: "Archived Parties are read-only." };
  }

  const { error } = await ctx.supabase.rpc("leave_party_member", {
    p_party_id: ctx.party.id,
  });

  if (error) {
    if (!isMissingRpcError(error)) {
      return { ok: false, error: error.message };
    }
    if (!canPerformPartyAction(ctx.party, ctx.role, "leave_party")) {
      return {
        ok: false,
        error:
          "You are the only Owner. Add another Co-Owner or transfer ownership before leaving, or delete the Party.",
      };
    }
    try {
      const admin = createAdminClient();
      if (ctx.role === "owner") {
        const { data: otherOwners } = await admin
          .from("party_members")
          .select("user_id")
          .eq("party_id", ctx.party.id)
          .eq("status", "active")
          .eq("role", "owner")
          .neq("user_id", ctx.user.id)
          .order("joined_at", { ascending: true })
          .limit(1);
        if (!otherOwners || otherOwners.length === 0) {
          return {
            ok: false,
            error:
              "You are the only Owner. Add another Co-Owner or transfer ownership before leaving, or delete the Party.",
          };
        }
        if (ctx.party.owner_id === ctx.user.id) {
          await admin
            .from("parties")
            .update({ owner_id: otherOwners[0].user_id })
            .eq("id", ctx.party.id);
        }
      }
      const { error: leaveErr } = await admin
        .from("party_members")
        .update({
          status: "left",
          role: ctx.role === "owner" ? "admin" : ctx.role,
        })
        .eq("party_id", ctx.party.id)
        .eq("user_id", ctx.user.id);
      if (leaveErr) return { ok: false, error: leaveErr.message };
    } catch {
      const { error: leaveErr } = await ctx.supabase
        .from("party_members")
        .update({ status: "left" })
        .eq("party_id", ctx.party.id)
        .eq("user_id", ctx.user.id);
      if (leaveErr) return { ok: false, error: leaveErr.message };
    }
  }

  revalidatePath("/parties");
  revalidatePath(`/parties/${ctx.party.id}`);
  return { ok: true };
}

export async function setCoOwnerAction(
  partyId: string,
  targetUserId: string,
  makeOwner: boolean,
): Promise<PartyActionResult> {
  if (!uuidSchema.safeParse(targetUserId).success) {
    return { ok: false, error: "Select a valid member." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "manage_co_owners")) {
    return { ok: false, error: "Only an Owner can manage Party ownership." };
  }

  const { error } = await ctx.supabase.rpc("set_party_co_owner", {
    p_party_id: ctx.party.id,
    p_target_user_id: targetUserId,
    p_make_owner: makeOwner,
  });

  if (error) {
    if (!isMissingRpcError(error)) {
      return { ok: false, error: error.message };
    }
    try {
      const admin = createAdminClient();
      if (!makeOwner) {
        const { data: owners } = await admin
          .from("party_members")
          .select("user_id")
          .eq("party_id", ctx.party.id)
          .eq("status", "active")
          .eq("role", "owner")
          .neq("user_id", targetUserId);
        if (!owners || owners.length === 0) {
          return { ok: false, error: "A Party must keep at least one Owner." };
        }
        if (ctx.party.owner_id === targetUserId) {
          await admin
            .from("parties")
            .update({ owner_id: owners[0].user_id })
            .eq("id", ctx.party.id);
        }
      }
      const { error: updErr } = await admin
        .from("party_members")
        .update({ role: makeOwner ? "owner" : "admin" })
        .eq("party_id", ctx.party.id)
        .eq("user_id", targetUserId)
        .eq("status", "active");
      if (updErr) return { ok: false, error: updErr.message };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : error.message,
      };
    }
  }

  revalidatePath("/parties");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function deletePartyAction(
  partyId: string,
): Promise<PartyActionResult> {
  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "delete_party")) {
    return { ok: false, error: "Only an Owner can delete this Party." };
  }

  const { data: rpcResult, error } = await ctx.supabase.rpc("delete_party", {
    p_party_id: ctx.party.id,
  });

  if (error) {
    if (!isMissingRpcError(error)) {
      return { ok: false, error: error.message };
    }
    try {
      const admin = createAdminClient();
      const { data: owners } = await admin
        .from("party_members")
        .select("user_id")
        .eq("party_id", ctx.party.id)
        .eq("status", "active")
        .eq("role", "owner");

      const activeOwners = owners ?? [];
      if (activeOwners.length <= 1) {
        const { error: delErr } = await admin
          .from("parties")
          .delete()
          .eq("id", ctx.party.id);
        if (delErr) return { ok: false, error: delErr.message };

        revalidatePath("/parties");
        revalidatePath("/dashboard");
        return { ok: true, status: "deleted" };
      }

      // Multiple active owners: create unanimous delete approval request
      const { data: existing } = await admin
        .from("party_delete_requests")
        .select("id")
        .eq("party_id", ctx.party.id)
        .eq("status", "pending")
        .maybeSingle();

      if (!existing) {
        const { data: reqRow, error: reqErr } = await admin
          .from("party_delete_requests")
          .insert({
            party_id: ctx.party.id,
            requested_by: ctx.user.id,
            status: "pending",
          })
          .select("id")
          .single();

        if (reqErr || !reqRow) {
          return {
            ok: false,
            error:
              "Multiple owners must approve deleting this Party. Please try again after setup completes.",
          };
        }

        const nowIso = new Date().toISOString();
        await admin.from("party_delete_approvals").insert(
          activeOwners.map((o) => ({
            request_id: reqRow.id,
            user_id: o.user_id,
            decision: o.user_id === ctx.user.id ? "approved" : "pending",
            decided_at: o.user_id === ctx.user.id ? nowIso : null,
          })),
        );
      }

      revalidatePath(`/parties/${ctx.party.id}`);
      revalidatePath(`/parties/${ctx.party.id}/members`);
      return {
        ok: true,
        status: "pending_approval",
        message:
          "Delete request sent. Every owner must approve before this Party is removed.",
      };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : error.message,
      };
    }
  }

  revalidatePath("/parties");
  revalidatePath("/dashboard");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);

  if (rpcResult === "pending_approval") {
    return {
      ok: true,
      status: "pending_approval",
      message:
        "Delete request sent. Every owner must approve before this Party is removed.",
    };
  }
  return { ok: true, status: "deleted" };
}

export async function respondToPartyDeleteAction(
  partyId: string,
  requestId: string,
  approve: boolean,
): Promise<PartyActionResult> {
  if (!uuidSchema.safeParse(requestId).success) {
    return { ok: false, error: "Invalid delete request." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (ctx.role !== "owner") {
    return {
      ok: false,
      error: "Only an active Owner can respond to delete requests.",
    };
  }

  const { data: rpcStatus, error } = await ctx.supabase.rpc(
    "respond_to_party_delete",
    {
      p_request_id: requestId,
      p_approve: approve,
    },
  );

  if (error) {
    if (!isMissingRpcError(error)) {
      return { ok: false, error: error.message };
    }
    try {
      const admin = createAdminClient();
      const nowIso = new Date().toISOString();
      await admin.from("party_delete_approvals").upsert(
        {
          request_id: requestId,
          user_id: ctx.user.id,
          decision: approve ? "approved" : "rejected",
          decided_at: nowIso,
        },
        { onConflict: "request_id,user_id" },
      );

      if (!approve) {
        await admin
          .from("party_delete_requests")
          .update({ status: "rejected" })
          .eq("id", requestId);
        revalidatePath(`/parties/${ctx.party.id}`);
        revalidatePath(`/parties/${ctx.party.id}/members`);
        return {
          ok: true,
          status: "rejected",
          message: "Delete request declined. The Party was kept.",
        };
      }

      const [ownersRes, approvalsRes] = await Promise.all([
        admin
          .from("party_members")
          .select("user_id")
          .eq("party_id", ctx.party.id)
          .eq("role", "owner")
          .eq("status", "active"),
        admin
          .from("party_delete_approvals")
          .select("user_id, decision")
          .eq("request_id", requestId),
      ]);

      const approvedSet = new Set(
        (approvalsRes.data ?? [])
          .filter((a) => a.decision === "approved")
          .map((a) => a.user_id),
      );
      const remaining = (ownersRes.data ?? []).filter(
        (o) => !approvedSet.has(o.user_id),
      );

      if (remaining.length === 0) {
        await admin.from("parties").delete().eq("id", ctx.party.id);
        revalidatePath("/parties");
        revalidatePath("/dashboard");
        return { ok: true, status: "deleted" };
      }

      revalidatePath(`/parties/${ctx.party.id}`);
      revalidatePath(`/parties/${ctx.party.id}/members`);
      return {
        ok: true,
        status: "pending",
        message: "Approved. Waiting for the remaining owners to confirm.",
      };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : error.message,
      };
    }
  }

  revalidatePath("/parties");
  revalidatePath("/dashboard");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);

  if (rpcStatus === "deleted") return { ok: true, status: "deleted" };
  if (rpcStatus === "rejected") {
    return {
      ok: true,
      status: "rejected",
      message: "Delete request declined. The Party was kept.",
    };
  }
  return {
    ok: true,
    status: "pending",
    message: "Approved. Waiting for the remaining owners to confirm.",
  };
}

export async function transferOwnershipAction(
  partyId: string,
  newOwnerId: string,
): Promise<PartyActionResult> {
  if (!uuidSchema.safeParse(newOwnerId).success) {
    return { ok: false, error: "Select a valid member." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "transfer_ownership")) {
    return { ok: false, error: "Only the Party owner can transfer ownership." };
  }

  const { error } = await ctx.supabase.rpc("transfer_party_ownership", {
    p_party_id: ctx.party.id,
    p_new_owner_id: newOwnerId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/parties");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function updatePartyPermissionsAction(input: {
  partyId: string;
  adminCanInvite: boolean;
  adminCanManageMembers: boolean;
  adminCanEditAnyExpense: boolean;
  membersCanAddExpenses: boolean;
}): Promise<PartyActionResult> {
  const parsed = partySettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid permission settings." };
  }

  const ctx = await getAuthorizedPartyContext(parsed.data.partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (ctx.role !== "owner") {
    return {
      ok: false,
      error: "Only the Party owner can update permission settings.",
    };
  }

  const { error } = await ctx.supabase
    .from("parties")
    .update({
      admin_can_invite: parsed.data.adminCanInvite,
      admin_can_manage_members: parsed.data.adminCanManageMembers,
      admin_can_edit_any_expense: parsed.data.adminCanEditAnyExpense,
      members_can_add_expenses: parsed.data.membersCanAddExpenses,
    })
    .eq("id", ctx.party.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "party.permissions_updated",
    entity_type: "party",
    entity_id: ctx.party.id,
    metadata: {
      admin_can_invite: parsed.data.adminCanInvite,
      admin_can_manage_members: parsed.data.adminCanManageMembers,
      admin_can_edit_any_expense: parsed.data.adminCanEditAnyExpense,
      members_can_add_expenses: parsed.data.membersCanAddExpenses,
    },
  });

  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function archivePartyAction(
  partyId: string,
): Promise<PartyActionResult> {
  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (!canPerformPartyAction(ctx.party, ctx.role, "archive_party")) {
    return { ok: false, error: "Only the Party owner can archive this Party." };
  }

  const { error } = await ctx.supabase
    .from("parties")
    .update({ status: "archived" })
    .eq("id", ctx.party.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "party.archived",
    entity_type: "party",
    entity_id: ctx.party.id,
    metadata: {},
  });

  revalidatePath("/parties");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  return { ok: true };
}

export async function renamePartyAction(
  partyId: string,
  rawName: string,
): Promise<PartyActionResult> {
  const cleanName = rawName.trim();
  if (cleanName.length < 2) {
    return { ok: false, error: "Party name must be at least 2 characters." };
  }
  if (cleanName.length > 60) {
    return { ok: false, error: "Party name must be 60 characters or fewer." };
  }

  const ctx = await getAuthorizedPartyContext(partyId);
  if ("error" in ctx) {
    return { ok: false, error: ctx.error };
  }

  if (ctx.role !== "owner") {
    return { ok: false, error: "Only a Party owner can rename this Party." };
  }

  if (ctx.party.status !== "active") {
    return { ok: false, error: "Archived Parties are read-only." };
  }

  const { error } = await ctx.supabase
    .from("parties")
    .update({ name: cleanName })
    .eq("id", ctx.party.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  await ctx.supabase.from("party_activity_logs").insert({
    party_id: ctx.party.id,
    actor_id: ctx.user.id,
    action: "party.renamed",
    entity_type: "party",
    entity_id: ctx.party.id,
    metadata: { name: cleanName },
  });

  revalidatePath("/parties");
  revalidatePath("/dashboard");
  revalidatePath(`/parties/${ctx.party.id}`);
  revalidatePath(`/parties/${ctx.party.id}/members`);
  revalidatePath(`/parties/${ctx.party.id}/log`);
  return { ok: true, message: `Party renamed to "${cleanName}".` };
}
