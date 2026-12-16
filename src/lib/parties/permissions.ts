import type { Party, PartyRole } from "@/types/database";

export type PartyPermissionAction =
  | "view_party"
  | "add_expense"
  | "edit_own_expense"
  | "edit_other_expense"
  | "record_settlement"
  | "invite_members"
  | "manage_members"
  | "manage_co_owners"
  | "transfer_ownership"
  | "archive_party"
  | "delete_party"
  | "leave_party";

export type PartyPolicyFlags = Pick<
  Party,
  | "status"
  | "admin_can_invite"
  | "admin_can_manage_members"
  | "admin_can_edit_any_expense"
  | "members_can_add_expenses"
>;

/**
 * Authoritative PRD §6.4 role & configurable permission matrix.
 * Shared across server guards and client UI state.
 */
export function canPerformPartyAction(
  party: PartyPolicyFlags,
  role: PartyRole | null | undefined,
  action: PartyPermissionAction,
): boolean {
  if (!role) return false;
  if (action === "view_party") return true;
  if (action === "delete_party") return role === "owner";

  // Archived Parties are strictly read-only except viewing & owner deletion.
  if (party.status !== "active") {
    return false;
  }

  switch (action) {
    case "add_expense":
      if (role === "owner" || role === "admin") return true;
      if (role === "member") return party.members_can_add_expenses;
      return false;

    case "edit_own_expense":
      return role === "owner" || role === "admin" || role === "member";

    case "edit_other_expense":
      if (role === "owner") return true;
      if (role === "admin") return party.admin_can_edit_any_expense;
      return false;

    case "record_settlement":
      return role === "owner" || role === "admin" || role === "member";

    case "invite_members":
      if (role === "owner") return true;
      if (role === "admin") return party.admin_can_invite;
      return false;

    case "manage_members":
      if (role === "owner") return true;
      if (role === "admin") return party.admin_can_manage_members;
      return false;

    case "manage_co_owners":
    case "transfer_ownership":
    case "archive_party":
      return role === "owner";

    case "leave_party":
      // Single owner must transfer/add another owner before leaving.
      return role !== "owner";
  }
}

/** Whether a member (including co-owners when 2+ owners exist) can leave an active Party. */
export function canMemberLeaveParty(
  party: PartyPolicyFlags,
  role: PartyRole | null | undefined,
  activeOwnerCount: number,
): boolean {
  if (!role || party.status !== "active") return false;
  if (role !== "owner") return true;
  return activeOwnerCount > 1;
}

/** Validates whether an actor can modify or remove a specific target member. */
export function canModifyTargetMember(
  party: PartyPolicyFlags,
  actorRole: PartyRole | null | undefined,
  actorUserId: string,
  targetRole: PartyRole,
  targetUserId: string,
): boolean {
  if (!canPerformPartyAction(party, actorRole, "manage_members")) {
    return false;
  }
  if (targetRole === "owner") {
    return false;
  }
  if (actorUserId === targetUserId) {
    return false;
  }
  return true;
}

export const ROLE_LABELS: Record<PartyRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};
