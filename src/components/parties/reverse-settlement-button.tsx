"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw } from "lucide-react";
import { reverseSettlementAction } from "@/app/actions/settlements";
import { Button } from "@/components/ui/button";

export function ReverseSettlementButton({
  partyId,
  settlementId,
}: {
  partyId: string;
  settlementId: string;
}) {
  const router = useRouter();
  const [reversing, setReversing] = useState(false);

  async function handleReverse() {
    setReversing(true);
    await reverseSettlementAction(partyId, settlementId);
    setReversing(false);
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={reversing}
      onClick={handleReverse}
      title="Reverse settlement"
    >
      {reversing ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <RotateCcw className="size-3.5" aria-hidden="true" />
      )}
      <span>Reverse</span>
    </Button>
  );
}
