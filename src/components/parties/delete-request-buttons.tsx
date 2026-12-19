"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { respondToPartyDeleteAction } from "@/app/actions/parties";
import { Button } from "@/components/ui/button";

export function DeleteRequestButtons({
  partyId,
  requestId,
}: {
  partyId: string;
  requestId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(approve: boolean) {
    setError(null);
    setBusy(approve ? "approve" : "decline");
    try {
      const res = await respondToPartyDeleteAction(partyId, requestId, approve);
      if (!res.ok) {
        setError(res.error ?? "Could not save response.");
        return;
      }
      if (res.status === "deleted") {
        router.push("/parties");
        router.refresh();
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy !== null}
          onClick={() => void respond(true)}
        >
          {busy === "approve" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-3.5" aria-hidden="true" />
          )}
          Approve delete
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void respond(false)}
        >
          {busy === "decline" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <X className="size-3.5" aria-hidden="true" />
          )}
          Keep Party
        </Button>
      </div>
      {error && <p className="text-xs text-[#FDA4AF]">{error}</p>}
    </div>
  );
}
