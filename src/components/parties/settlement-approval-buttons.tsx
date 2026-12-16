"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { respondToSettlementAction } from "@/app/actions/settlements";
import { Button } from "@/components/ui/button";

export function SettlementApprovalButtons({
  partyId,
  settlementId,
}: {
  partyId: string;
  settlementId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(approve: boolean) {
    setBusy(approve ? "approve" : "reject");
    setError(null);
    const res = await respondToSettlementAction(partyId, settlementId, approve);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Could not submit response.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={busy !== null}
          onClick={() => void respond(true)}
        >
          {busy === "approve" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-3.5" aria-hidden="true" />
          )}
          Approve
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void respond(false)}
        >
          {busy === "reject" ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <X className="size-3.5" aria-hidden="true" />
          )}
          Decline
        </Button>
      </div>
      {error ? (
        <p className="text-[11px] font-medium text-[#FDA4AF]">{error}</p>
      ) : null}
    </div>
  );
}
