import type { PersonalTransaction } from "@/types/database";

export type SummaryPeriod = "this_month" | "last_month" | "last_90_days" | "all_time";

export interface PersonalCashFlowSummary {
  incomePaise: number;
  expensePaise: number;
  netCashFlowPaise: number;
  transactionCount: number;
  topExpenseCategories: Array<{
    category: string;
    totalPaise: number;
    percentOfExpense: number;
  }>;
}

/**
 * Computes personal cash-flow totals from active (non-archived) personal transactions.
 * All totals are computed in exact integer paise.
 */
export function computePersonalSummary(
  transactions: Pick<
    PersonalTransaction,
    "type" | "amount_paise" | "category" | "archived_at"
  >[],
): PersonalCashFlowSummary {
  let incomePaise = 0;
  let expensePaise = 0;
  let transactionCount = 0;
  const expenseByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.archived_at) continue;
    transactionCount += 1;

    if (tx.type === "income") {
      incomePaise += tx.amount_paise;
    } else {
      expensePaise += tx.amount_paise;
      expenseByCategory.set(
        tx.category,
        (expenseByCategory.get(tx.category) ?? 0) + tx.amount_paise,
      );
    }
  }

  const topExpenseCategories = Array.from(expenseByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, totalPaise]) => ({
      category,
      totalPaise,
      percentOfExpense:
        expensePaise > 0 ? Math.round((totalPaise / expensePaise) * 100) : 0,
    }));

  return {
    incomePaise,
    expensePaise,
    netCashFlowPaise: incomePaise - expensePaise,
    transactionCount,
    topExpenseCategories,
  };
}

/**
 * Returns inclusive YYYY-MM-DD date bounds for a dashboard period in the given reference date.
 */
export function getPeriodDateRange(
  period: SummaryPeriod,
  referenceDate: Date = new Date(),
): { from: string | null; to: string | null; label: string } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();

  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  switch (period) {
    case "this_month": {
      const start = new Date(year, month, 1);
      const end = new Date(year, month + 1, 0);
      return { from: fmt(start), to: fmt(end), label: "This month" };
    }
    case "last_month": {
      const start = new Date(year, month - 1, 1);
      const end = new Date(year, month, 0);
      return { from: fmt(start), to: fmt(end), label: "Last month" };
    }
    case "last_90_days": {
      const start = new Date(referenceDate);
      start.setDate(start.getDate() - 89);
      return {
        from: fmt(start),
        to: fmt(referenceDate),
        label: "Last 90 days",
      };
    }
    case "all_time":
      return { from: null, to: null, label: "All time" };
  }
}
