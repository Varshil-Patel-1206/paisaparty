"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { archivePartyExpenseAction } from "@/app/actions/expenses";
import { ExpenseFormDialog } from "@/components/parties/expense-form-dialog";
import { Button } from "@/components/ui/button";
import type { PartyMemberWithProfile } from "@/lib/parties/queries";
import type {
  ExpensePayer,
  ExpenseShare,
  PartyExpense,
} from "@/types/database";

interface ExpenseRowActionsProps {
  partyId: string;
  currentUserId: string;
  members: PartyMemberWithProfile[];
  expense: PartyExpense;
  shares: ExpenseShare[];
  payers: ExpensePayer[];
}

export function ExpenseRowActions({
  partyId,
  currentUserId,
  members,
  expense,
  shares,
  payers,
}: ExpenseRowActionsProps) {
  const router = useRouter();
  const [toggling, setToggling] = useState(false);
  const isArchived = Boolean(expense.archived_at);

  async function handleArchiveToggle() {
    setToggling(true);
    await archivePartyExpenseAction(partyId, expense.id, !isArchived);
    setToggling(false);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1">
      {!isArchived && (
        <ExpenseFormDialog
          mode="edit"
          partyId={partyId}
          currentUserId={currentUserId}
          members={members}
          expense={expense}
          existingShares={shares}
          existingPayers={payers}
          triggerVariant="ghost"
          triggerSize="icon"
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={toggling}
        onClick={handleArchiveToggle}
        title={isArchived ? "Restore expense" : "Archive expense"}
        aria-label={isArchived ? "Restore expense" : "Archive expense"}
      >
        {toggling ? (
          <Loader2 className="size-4 animate-spin text-[#357D39]" aria-hidden="true" />
        ) : isArchived ? (
          <ArchiveRestore className="size-4 text-[#85BB65]" aria-hidden="true" />
        ) : (
          <Archive
            className="size-4 text-[#93A190] hover:text-[#F3F5F0]"
            aria-hidden="true"
          />
        )}
      </Button>
    </div>
  );
}
