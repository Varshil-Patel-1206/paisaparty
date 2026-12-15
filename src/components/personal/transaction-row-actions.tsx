"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { toggleArchivePersonalTransactionAction } from "@/app/actions/transactions";
import { TransactionFormDialog } from "@/components/personal/transaction-form-dialog";
import { Button } from "@/components/ui/button";
import type { PersonalCategory, PersonalTransaction } from "@/types/database";

interface TransactionRowActionsProps {
  transaction: PersonalTransaction;
  customCategories: PersonalCategory[];
}

export function TransactionRowActions({
  transaction,
  customCategories,
}: TransactionRowActionsProps) {
  const router = useRouter();
  const [toggling, setToggling] = useState(false);
  const isArchived = Boolean(transaction.archived_at);

  async function handleArchiveToggle() {
    setToggling(true);
    await toggleArchivePersonalTransactionAction(transaction.id, !isArchived);
    setToggling(false);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {!isArchived && (
        <TransactionFormDialog
          mode="edit"
          transaction={transaction}
          customCategories={customCategories}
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
        title={isArchived ? "Restore transaction" : "Archive transaction"}
        aria-label={isArchived ? "Restore transaction" : "Archive transaction"}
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
