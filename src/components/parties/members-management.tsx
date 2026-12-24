"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Crown,
  Loader2,
  LogOut,
  Shield,
  Trash2,
  UserMinus,
} from "lucide-react";
import {
  archivePartyAction,
  cancelInvitationAction,
  deletePartyAction,
  leavePartyAction,
  removeMemberAction,
  renamePartyAction,
  setCoOwnerAction,
  transferOwnershipAction,
  updateMemberRoleAction,
  updatePartyPermissionsAction,
} from "@/app/actions/parties";
import { InviteMemberForm } from "@/components/parties/invite-member-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  canMemberLeaveParty,
  canModifyTargetMember,
  canPerformPartyAction,
  ROLE_LABELS,
} from "@/lib/parties/permissions";
import type {
  PartyMemberWithProfile,
  PendingInviteWithProfiles,
} from "@/lib/parties/queries";
import type { Party, PartyRole } from "@/types/database";

interface MembersManagementProps {
  party: Party;
  myRole: PartyRole;
  currentUserId: string;
  members: PartyMemberWithProfile[];
  pendingInvitations: PendingInviteWithProfiles[];
}

export function MembersManagement({
  party,
  myRole,
  currentUserId,
  members,
  pendingInvitations,
}: MembersManagementProps) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Owner-configurable permission flags
  const [adminCanInvite, setAdminCanInvite] = useState(party.admin_can_invite);
  const [adminCanManageMembers, setAdminCanManageMembers] = useState(
    party.admin_can_manage_members,
  );
  const [adminCanEditAnyExpense, setAdminCanEditAnyExpense] = useState(
    party.admin_can_edit_any_expense,
  );
  const [membersCanAddExpenses, setMembersCanAddExpenses] = useState(
    party.members_can_add_expenses,
  );

  const otherActiveMembers = members.filter(
    (m) => m.profile.id !== currentUserId,
  );
  const activeOwnerCount = members.filter(
    (m) => m.membership.role === "owner",
  ).length;
  const nonOwnerMembers = otherActiveMembers.filter(
    (m) => m.membership.role !== "owner",
  );
  const [transferTargetId, setTransferTargetId] = useState<string>(
    otherActiveMembers[0]?.profile.id ?? "",
  );
  const [partyNameDraft, setPartyNameDraft] = useState(party.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canInvite = canPerformPartyAction(party, myRole, "invite_members");
  const isOwner = myRole === "owner" && party.status === "active";
  const canDeleteParty = canPerformPartyAction(party, myRole, "delete_party");
  const canLeave = canMemberLeaveParty(party, myRole, activeOwnerCount);

  async function runAction(
    key: string,
    fn: () => Promise<{ ok: boolean; error?: string }>,
    successMsg: string,
    redirectAfter?: string,
  ) {
    setBusyKey(key);
    setFeedback(null);
    const res = await fn();
    setBusyKey(null);

    if (!res.ok) {
      setFeedback({
        type: "error",
        message: res.error ?? "Action failed.",
      });
      return;
    }

    if (redirectAfter) {
      router.push(redirectAfter);
      router.refresh();
      return;
    }

    setFeedback({ type: "success", message: successMsg });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-2xl border border-[#FB7185]/35 bg-[#31151B] p-4 text-sm text-[#FDA4AF]"
              : "flex items-start gap-2.5 rounded-2xl border border-[#34D399]/35 bg-[#12261D] p-4 text-sm text-[#6EE7B7]"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Active Roster & Pending Invites */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <CardTitle>Active Members ({members.length})</CardTitle>
              <CardDescription>
                Roles are enforced on both server actions and PostgreSQL RLS.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[#1C281C] pt-4">
              {members.map(({ membership, profile }) => {
                const isSelf = profile.id === currentUserId;
                const canModify = canModifyTargetMember(
                  party,
                  myRole,
                  currentUserId,
                  membership.role,
                  profile.id,
                );

                return (
                  <div
                    key={membership.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-full bg-[#357D39]/15 text-xs font-bold text-[#85BB65]">
                        {(profile.display_name[0] ?? "U").toUpperCase()}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F3F5F0]">
                            {profile.display_name}
                          </span>
                          {isSelf && <Badge variant="secondary">You</Badge>}
                        </div>
                        <p className="font-mono text-xs text-[#93A190]">
                          @{profile.username}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canModify ? (
                        <>
                          <select
                            aria-label={`Role for ${profile.username}`}
                            value={membership.role}
                            disabled={busyKey === `role-${profile.id}`}
                            onChange={(e) => {
                              const nextRole = e.target.value as
                                | "admin"
                                | "member"
                                | "viewer";
                              runAction(
                                `role-${profile.id}`,
                                () =>
                                  updateMemberRoleAction({
                                    partyId: party.id,
                                    targetUserId: profile.id,
                                    role: nextRole,
                                  }),
                                `Updated @${profile.username} to ${ROLE_LABELS[nextRole]}.`,
                              );
                            }}
                            className="h-8 rounded-lg border border-[#263626] bg-[#0C130C] px-2.5 text-xs font-medium text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60"
                          >
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </select>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busyKey === `remove-${profile.id}`}
                            title={`Remove @${profile.username}`}
                            aria-label={`Remove @${profile.username}`}
                            onClick={() =>
                              runAction(
                                `remove-${profile.id}`,
                                () =>
                                  removeMemberAction(party.id, profile.id),
                                `Removed @${profile.username} from Party.`,
                              )
                            }
                          >
                            {busyKey === `remove-${profile.id}` ? (
                              <Loader2
                                className="size-4 animate-spin text-[#357D39]"
                                aria-hidden="true"
                              />
                            ) : (
                              <UserMinus
                                className="size-4 text-[#FB7185]"
                                aria-hidden="true"
                              />
                            )}
                          </Button>
                        </>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              membership.role === "owner" ? "settled" : "outline"
                            }
                          >
                            {membership.role === "owner" && (
                              <Crown className="size-3" aria-hidden="true" />
                            )}
                            {ROLE_LABELS[membership.role]}
                          </Badge>
                          {isOwner &&
                            membership.role === "owner" &&
                            !isSelf &&
                            activeOwnerCount > 1 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyKey === `demote-${profile.id}`}
                                onClick={() =>
                                  runAction(
                                    `demote-${profile.id}`,
                                    () =>
                                      setCoOwnerAction(
                                        party.id,
                                        profile.id,
                                        false,
                                      ),
                                    `Changed @${profile.username} from Co-Owner to Admin.`,
                                  )
                                }
                              >
                                Make Admin
                              </Button>
                            )}
                        </div>
                      )}
                      {isOwner &&
                        membership.role !== "owner" &&
                        !isSelf && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyKey === `promote-${profile.id}`}
                            title={`Make @${profile.username} a Co-Owner`}
                            onClick={() =>
                              runAction(
                                `promote-${profile.id}`,
                                () =>
                                  setCoOwnerAction(party.id, profile.id, true),
                                `@${profile.username} is now a Co-Owner.`,
                              )
                            }
                          >
                            <Crown className="size-3" aria-hidden="true" />
                            Co-Owner
                          </Button>
                        )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <CardTitle>Pending Invitations ({pendingInvitations.length})</CardTitle>
              <CardDescription>
                Invited users can accept or decline from their Parties hub.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {pendingInvitations.length === 0 ? (
                <p className="text-sm text-[#93A190]">
                  No pending invitations right now.
                </p>
              ) : (
                <ul className="divide-y divide-[#1C281C]">
                  {pendingInvitations.map(({ invitation, invitedUser, inviter }) => (
                    <li
                      key={invitation.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F3F5F0]">
                          {invitedUser?.display_name ?? "User"}{" "}
                          <span className="font-mono text-xs font-normal text-[#93A190]">
                            @{invitedUser?.username ?? "unknown"}
                          </span>
                        </p>
                        <p className="text-xs text-[#93A190]">
                          Role: {ROLE_LABELS[invitation.role]} · Invited by @
                          {inviter?.username ?? "member"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge variant="pending">Pending</Badge>
                        {canInvite && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busyKey === `cancel-${invitation.id}`}
                            title="Cancel invitation"
                            aria-label="Cancel invitation"
                            onClick={() =>
                              runAction(
                                `cancel-${invitation.id}`,
                                () =>
                                  cancelInvitationAction(
                                    party.id,
                                    invitation.id,
                                  ),
                                "Invitation cancelled.",
                              )
                            }
                          >
                            {busyKey === `cancel-${invitation.id}` ? (
                              <Loader2
                                className="size-4 animate-spin text-[#357D39]"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash2
                                className="size-4 text-[#93A190] hover:text-[#FB7185]"
                                aria-hidden="true"
                              />
                            )}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Invite + Governance */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <CardTitle>Invite by @username</CardTitle>
              <CardDescription>
                Only registered PaisaParty users can be invited, with identity
                confirmation before sending.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {canInvite ? (
                <InviteMemberForm partyId={party.id} />
              ) : (
                <p className="text-sm text-[#93A190]">
                  Only the Owner{party.admin_can_invite ? " and Admins" : ""} can
                  invite new members to this Party.
                </p>
              )}
            </CardContent>
          </Card>

          {isOwner && (
            <Card>
              <CardHeader className="border-b border-[#1C281C] pb-4">
                <CardTitle className="text-base">Party Name (Owner)</CardTitle>
                <CardDescription>
                  Update how this Party appears across all members&apos; lists and dashboards.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="Party name"
                    value={partyNameDraft}
                    onChange={(e) => setPartyNameDraft(e.target.value)}
                    maxLength={60}
                    placeholder="Enter Party name"
                    className="h-9 min-w-0 flex-1 rounded-xl border border-[#263626] bg-[#0C130C] px-3 text-sm text-[#F3F5F0] placeholder:text-[#6E7E6C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="cream"
                    disabled={
                      busyKey === "rename-party" ||
                      partyNameDraft.trim().length < 2 ||
                      partyNameDraft.trim() === party.name
                    }
                    onClick={() =>
                      runAction(
                        "rename-party",
                        () => renamePartyAction(party.id, partyNameDraft),
                        `Party renamed to "${partyNameDraft.trim()}".`,
                      )
                    }
                  >
                    {busyKey === "rename-party" && (
                      <Loader2
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    Save name
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {isOwner && (
            <Card>
              <CardHeader className="border-b border-[#1C281C] pb-4">
                <div className="flex items-center gap-2">
                  <Shield className="size-4 text-[#357D39]" aria-hidden="true" />
                  <CardTitle className="text-base">
                    Role Permissions (Owner)
                  </CardTitle>
                </div>
                <CardDescription>
                  Configure what Admins and Members can do in this Party.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm">
                {[
                  {
                    label: "Admins can invite new members",
                    checked: adminCanInvite,
                    onChange: setAdminCanInvite,
                  },
                  {
                    label: "Admins can change roles & remove members",
                    checked: adminCanManageMembers,
                    onChange: setAdminCanManageMembers,
                  },
                  {
                    label: "Admins can edit another member's expense",
                    checked: adminCanEditAnyExpense,
                    onChange: setAdminCanEditAnyExpense,
                  },
                  {
                    label: "Members can add shared expenses",
                    checked: membersCanAddExpenses,
                    onChange: setMembersCanAddExpenses,
                  },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#263626] bg-[#0C130C] px-3.5 py-2.5 text-[#F3F5F0] transition-colors hover:border-[#456245]"
                  >
                    <span className="text-xs font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="size-4 accent-[#357D39]"
                    />
                  </label>
                ))}

                <Button
                  type="button"
                  size="sm"
                  disabled={busyKey === "permissions"}
                  onClick={() =>
                    runAction(
                      "permissions",
                      () =>
                        updatePartyPermissionsAction({
                          partyId: party.id,
                          adminCanInvite,
                          adminCanManageMembers,
                          adminCanEditAnyExpense,
                          membersCanAddExpenses,
                        }),
                      "Party permission settings updated.",
                    )
                  }
                >
                  {busyKey === "permissions" && (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  Save permissions
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Transfer Ownership / Leave / Archive */}
          <Card>
            <CardHeader className="border-b border-[#1C281C] pb-4">
              <CardTitle className="text-base">Membership &amp; Ownership</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {isOwner && (
                <div className="space-y-2.5 rounded-2xl border border-[#263626] bg-[#0C130C] p-4">
                  <p className="text-xs font-semibold text-[#F3F5F0]">
                    Ownership &amp; Co-Owners ({activeOwnerCount}{" "}
                    {activeOwnerCount === 1 ? "owner" : "owners"})
                  </p>
                  <p className="text-xs text-[#93A190]">
                    Add Co-Owners from the member list above, or transfer your
                    ownership below (you become Admin).
                  </p>
                  {nonOwnerMembers.length === 0 ? (
                    <p className="text-xs text-[#93A190]">
                      No non-owner members to transfer ownership to yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="New Party owner"
                        value={
                          nonOwnerMembers.some(
                            (m) => m.profile.id === transferTargetId,
                          )
                            ? transferTargetId
                            : (nonOwnerMembers[0]?.profile.id ?? "")
                        }
                        onChange={(e) => setTransferTargetId(e.target.value)}
                        className="h-9 w-full min-w-0 flex-1 rounded-xl border border-[#263626] bg-[#121B12] px-2.5 text-xs text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60"
                      >
                        {nonOwnerMembers.map((m) => (
                          <option key={m.profile.id} value={m.profile.id}>
                            {m.profile.display_name} (@{m.profile.username})
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyKey === "transfer-owner"}
                        onClick={() => {
                          const target = nonOwnerMembers.some(
                            (m) => m.profile.id === transferTargetId,
                          )
                            ? transferTargetId
                            : (nonOwnerMembers[0]?.profile.id ?? "");
                          if (!target) return;
                          void runAction(
                            "transfer-owner",
                            () => transferOwnershipAction(party.id, target),
                            "Ownership transferred. You are now an Admin.",
                          );
                        }}
                      >
                        {busyKey === "transfer-owner" && (
                          <Loader2
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        )}
                        Transfer
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {!canLeave && myRole === "owner" ? (
                  <p className="text-xs text-[#93A190]">
                    You are the only Owner. Add a Co-Owner or transfer ownership
                    before leaving, or archive/delete this Party below.
                  </p>
                ) : (
                  canLeave && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyKey === "leave-party"}
                      onClick={() =>
                        runAction(
                          "leave-party",
                          () => leavePartyAction(party.id),
                          "You left the Party.",
                          "/parties",
                        )
                      }
                    >
                      {busyKey === "leave-party" ? (
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <LogOut className="size-3.5" aria-hidden="true" />
                      )}
                      Leave Party
                    </Button>
                  )
                )}

                {isOwner && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyKey === "archive-party"}
                    onClick={() =>
                      runAction(
                        "archive-party",
                        () => archivePartyAction(party.id),
                        "Party archived (read-only).",
                      )
                    }
                  >
                    {busyKey === "archive-party" ? (
                      <Loader2
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Archive className="size-3.5" aria-hidden="true" />
                    )}
                    Archive Party
                  </Button>
                )}

                {canDeleteParty && !confirmDelete && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete Party
                  </Button>
                )}
              </div>

              {canDeleteParty && confirmDelete && (
                <div className="space-y-3 rounded-2xl border border-[#FB7185]/40 bg-[#31151B] p-4">
                  <p className="text-xs font-medium text-[#FDA4AF]">
                    {activeOwnerCount > 1
                      ? `Request to delete "${party.name}"? All ${activeOwnerCount} active owners must approve before the Party is permanently removed.`
                      : `Permanently delete "${party.name}"? This removes all expenses, splits, settlements, and invites for all members and cannot be undone.`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busyKey === "delete-party"}
                      onClick={async () => {
                        setBusyKey("delete-party");
                        setFeedback(null);
                        const res = await deletePartyAction(party.id);
                        setBusyKey(null);
                        setConfirmDelete(false);
                        if (!res.ok) {
                          setFeedback({
                            type: "error",
                            message: res.error ?? "Could not delete Party.",
                          });
                          return;
                        }
                        if (res.status === "pending_approval") {
                          setFeedback({
                            type: "success",
                            message:
                              res.message ??
                              "Delete request sent. Every owner must approve before this Party is deleted.",
                          });
                          router.refresh();
                          return;
                        }
                        router.push("/parties");
                        router.refresh();
                      }}
                    >
                      {busyKey === "delete-party" ? (
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      )}
                      Yes, delete permanently
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
