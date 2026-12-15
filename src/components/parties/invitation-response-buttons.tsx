"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { respondToInvitationAction } from "@/app/actions/parties";
import { Button } from "@/components/ui/button";

export function InvitationResponseButtons({
  invitationId,
}: {
  invitationId: string;
}) {
  const router = useRouter();
  const [loadingAction, setLoadingAction] = useState<"accept" | "decline" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function respond(accept: boolean) {
    setLoadingAction(accept ? "accept" : "decline");
    setError(null);
    const res = await respondToInvitationAction(invitationId, accept);
    setLoadingAction(null);

    if (!res.ok) {
      setError(res.error ?? "Could not process response.");
      return;
    }

    if (accept && res.data?.partyId) {
      router.push(`/parties/${res.data.partyId}`);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={loadingAction !== null}
          onClick={() => respond(true)}
        >
          {loadingAction === "accept" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-3.5" aria-hidden="true" />
          )}
          Accept
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loadingAction !== null}
          onClick={() => respond(false)}
        >
          {loadingAction === "decline" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <X className="size-3.5" aria-hidden="true" />
          )}
          Decline
        </Button>
      </div>
      {error && (
        <p className="text-xs font-medium text-[#FB7185]">{error}</p>
      )}
    </div>
  );
}
