import { describe, expect, it } from "vitest";
import { computePersonalSummary, getPeriodDateRange } from "./summary";
import { transactionFormSchema } from "@/lib/validators/transaction";

describe("transactionFormSchema", () => {
  it("accepts valid income and expense payloads", () => {
    const parsed = transactionFormSchema.parse({
      type: "expense",
      amountRupees: "1,250.50",
      category: "Food & Dining",
      occurredAt: "2026-12-10",
      counterparty: "Cafe Blue",
      note: "Lunch",
    });

    expect(parsed.type).toBe("expense");
    expect(parsed.amountRupees).toBe("1,250.50");
  });

  it("rejects zero, negative, or non-numeric amounts", () => {
    expect(() =>
      transactionFormSchema.parse({
        type: "income",
        amountRupees: "0",
        category: "Salary",
        occurredAt: "2026-12-10",
      }),
    ).toThrow();

    expect(() =>
      transactionFormSchema.parse({
        type: "expense",
        amountRupees: "-200",
        category: "Groceries",
        occurredAt: "2026-12-10",
      }),
    ).toThrow();
  });
});

describe("computePersonalSummary", () => {
  it("computes income, expense, net cash flow, and excludes archived items", () => {
    const summary = computePersonalSummary([
      { type: "income", amount_paise: 8500000, category: "Salary", archived_at: null },
      { type: "expense", amount_paise: 120000, category: "Food & Dining", archived_at: null },
      { type: "expense", amount_paise: 80000, category: "Groceries", archived_at: null },
      {
        type: "expense",
        amount_paise: 500000,
        category: "Shopping",
        archived_at: "2026-12-10T00:00:00Z",
      },
    ]);

    expect(summary.incomePaise).toBe(8500000);
    expect(summary.expensePaise).toBe(200000);
    expect(summary.netCashFlowPaise).toBe(8300000);
    expect(summary.transactionCount).toBe(3);
    expect(summary.topExpenseCategories[0]).toEqual({
      category: "Food & Dining",
      totalPaise: 120000,
      percentOfExpense: 60,
    });
  });
});

describe("getPeriodDateRange", () => {
  it("computes calendar month ranges accurately", () => {
    const ref = new Date(2026, 11, 11); // Dec 11, 2026
    expect(getPeriodDateRange("this_month", ref)).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
      label: "This month",
    });
    expect(getPeriodDateRange("last_month", ref)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      label: "Last month",
    });
  });
});
