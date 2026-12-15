"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  Loader2,
  Search,
  Send,
  UserCheck,
} from "lucide-react";
import { inviteMemberAction } from "@/app/actions/parties";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeUsername } from "@/lib/validators/profile";

interface LookedUpUser {
  id: string;
  username: string;
  displayName: string;
}

export function InviteMemberForm({ partyId }: { partyId: string }) {
  const router = useRouter();
  const [usernameInput, setUsernameInput] = useState("");
  const [role, setRole] = useState<"member" | "viewer" | "admin">("member");
  const [lookingUp, setLookingUp] = useState(false);
  const [sending, setSending] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    found: boolean;
    user?: LookedUpUser;
    alreadyMember?: boolean;
    alreadyInvited?: boolean;
    reason?: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeUsername(usernameInput);
    if (!normalized) return;

    setLookingUp(true);
    setFeedback(null);
    setLookupResult(null);

    try {
      const res = await fetch(
        `/api/parties/${partyId}/lookup-user?username=${encodeURIComponent(normalized)}`,
      );
      const data = await res.json();
      setLookupResult(data);
    } catch {
      setLookupResult({
        found: false,
        reason: "Could not look up username right now.",
      });
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSendInvite() {
    if (!lookupResult?.found || !lookupResult.user) return;
    setSending(true);
    setFeedback(null);

    const res = await inviteMemberAction({
      partyId,
      username: lookupResult.user.username,
      role,
    });
    setSending(false);

    if (!res.ok) {
      setFeedback({
        type: "error",
        message: res.error ?? "Could not send invitation.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Invitation sent to @${lookupResult.user.username}.`,
    });
    setUsernameInput("");
    setLookupResult(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleLookup} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="inviteUsername">Find registered user by @username</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <AtSign
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#93A190]"
                aria-hidden="true"
              />
              <Input
                id="inviteUsername"
                value={usernameInput}
                onChange={(e) => {
                  const cleaned = e.target.value
                    .toLowerCase()
                    .replace(/^@+/, "")
                    .replace(/\s+/g, "");
                  setUsernameInput(cleaned);
                  setLookupResult(null);
                  setFeedback(null);
                }}
                placeholder="jade_01"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="pl-10 font-mono lowercase"
              />
            </div>
            <Button
              type="submit"
              variant="cream"
              disabled={lookingUp || usernameInput.length < 3}
            >
              {lookingUp ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="size-4" aria-hidden="true" />
              )}
              <span>Find</span>
            </Button>
          </div>
        </div>
      </form>

      {lookupResult && !lookupResult.found && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#FB7185]/35 bg-[#31151B] p-3.5 text-xs text-[#FDA4AF]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#FB7185]" aria-hidden="true" />
          <span>{lookupResult.reason}</span>
        </div>
      )}

      {lookupResult?.found && lookupResult.user && (
        <div className="space-y-3 rounded-2xl border border-[#357D39]/40 bg-[#0E150E] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-[#357D39]/15 text-sm font-bold text-[#85BB65]">
                {(lookupResult.user.displayName[0] ?? "U").toUpperCase()}
              </span>
              <div>
                <p className="text-sm font-semibold text-[#F3F5F0]">
                  {lookupResult.user.displayName}
                </p>
                <p className="font-mono text-xs text-[#93A190]">
                  @{lookupResult.user.username}
                </p>
              </div>
            </div>
            <Badge variant="settled">
              <UserCheck className="size-3" aria-hidden="true" />
              Confirm identity
            </Badge>
          </div>

          {lookupResult.alreadyMember ? (
            <p className="text-xs font-medium text-[#85BB65]">
              @{lookupResult.user.username} is already an active member of this
              Party.
            </p>
          ) : lookupResult.alreadyInvited ? (
            <p className="text-xs font-medium text-[#85BB65]">
              @{lookupResult.user.username} already has a pending invitation.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1C281C] pt-3">
              <label className="flex items-center gap-2 text-xs font-medium text-[#93A190]">
                <span>Role:</span>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "member" | "viewer" | "admin")
                  }
                  className="h-9 w-full min-w-0 max-w-full rounded-xl border border-[#263626] bg-[#0C130C] px-2.5 text-xs text-[#F3F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60 sm:w-auto"
                >
                  <option value="member">Member (add &amp; split)</option>
                  <option value="viewer">Viewer (read-only)</option>
                  <option value="admin">Admin</option>
                </select>
              </label>

              <Button
                type="button"
                size="sm"
                disabled={sending}
                onClick={handleSendInvite}
              >
                {sending ? (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Send className="size-3.5" aria-hidden="true" />
                )}
                Send invitation
              </Button>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-2xl border border-[#FB7185]/35 bg-[#31151B] p-3.5 text-xs text-[#FDA4AF]"
              : "flex items-start gap-2.5 rounded-2xl border border-[#34D399]/35 bg-[#12261D] p-3.5 text-xs text-[#6EE7B7]"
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
    </div>
  );
}
