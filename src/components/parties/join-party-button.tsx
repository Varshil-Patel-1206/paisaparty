"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Users } from "lucide-react";
import { joinPartyByTokenAction } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";

export function JoinPartyButton({
  token,
  alreadyMember,
  partyId,
}: {
  token: string;
  alreadyMember: boolean;
  partyId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    if (alreadyMember) {
      router.push(`/parties/${partyId}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await joinPartyByTokenAction(token);
      if (!res.ok || !res.partyId) {
        setError(res.error ?? "Could not join Party.");
        return;
      }
      router.push(`/parties/${res.partyId}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="cream"
        size="lg"
        disabled={busy}
        onClick={() => void handleJoin()}
        className="w-full"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Users className="size-4" aria-hidden="true" />
        )}
        {alreadyMember ? "Open Party" : "Join Party Now"}
      </Button>
      {error && <p className="text-center text-xs text-rose-300">{error}</p>}
    </div>
  );
}
