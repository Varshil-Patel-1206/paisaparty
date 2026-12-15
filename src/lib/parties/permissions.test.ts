import { describe, expect, it } from "vitest";
import {
  canModifyTargetMember,
  canPerformPartyAction,
  type PartyPolicyFlags,
} from "./permissions";

const defaultActiveParty: PartyPolicyFlags = {
  status: "active",
  admin_can_invite: true,
  admin_can_manage_members: false,
  admin_can_edit_any_expense: true,
  members_can_add_expenses: true,
};

describe("canPerformPartyAction", () => {
  it("blocks viewer from all write operations", () => {
    expect(canPerformPartyAction(defaultActiveParty, "viewer", "view_party")).toBe(
      true,
    );
    expect(canPerformPartyAction(defaultActiveParty, "viewer", "add_expense")).toBe(
      false,
    );
    expect(
      canPerformPartyAction(defaultActiveParty, "viewer", "edit_own_expense"),
    ).toBe(false);
    expect(
      canPerformPartyAction(defaultActiveParty, "viewer", "record_settlement"),
    ).toBe(false);
    expect(
      canPerformPartyAction(defaultActiveParty, "viewer", "invite_members"),
    ).toBe(false);
  });

  it("enforces owner-only transfer & prevents owner from leaving directly", () => {
    expect(
      canPerformPartyAction(defaultActiveParty, "owner", "transfer_ownership"),
    ).toBe(true);
    expect(canPerformPartyAction(defaultActiveParty, "owner", "leave_party")).toBe(
      false,
    );
    expect(
      canPerformPartyAction(defaultActiveParty, "admin", "transfer_ownership"),
    ).toBe(false);
    expect(canPerformPartyAction(defaultActiveParty, "member", "leave_party")).toBe(
      true,
    );
  });

  it("respects configurable admin and member flags", () => {
    expect(
      canPerformPartyAction(defaultActiveParty, "admin", "manage_members"),
    ).toBe(false);
    expect(
      canPerformPartyAction(
        { ...defaultActiveParty, admin_can_manage_members: true },
        "admin",
        "manage_members",
      ),
    ).toBe(true);

    expect(
      canPerformPartyAction(
        { ...defaultActiveParty, members_can_add_expenses: false },
        "member",
        "add_expense",
      ),
    ).toBe(false);
  });

  it("protects owner from being modified or removed by admins", () => {
    const permissiveParty = {
      ...defaultActiveParty,
      admin_can_manage_members: true,
    };
    expect(
      canModifyTargetMember(permissiveParty, "admin", "admin-1", "owner", "owner-1"),
    ).toBe(false);
    expect(
      canModifyTargetMember(
        permissiveParty,
        "admin",
        "admin-1",
        "member",
        "member-1",
      ),
    ).toBe(true);
  });
});
