import { describe, expect, it } from "vitest";
import {
  buildReminderMessage,
  buildUpiPaymentLink,
  computeBudgetProgress,
  computePartyWrapped,
} from "./growth";

describe("growth helpers", () => {
  it("builds valid UPI deep links and rejects missing UPI IDs", () => {
    expect(
      buildUpiPaymentLink({
        upiId: "rahul@okaxis",
        payeeName: "Rahul",
        amountPaise: 42550,
        note: "Hostel bill",
      }),
    ).toContain("upi://pay?pa=rahul%40okaxis");
    expect(
      buildUpiPaymentLink({
        upiId: "",
        payeeName: "Rahul",
        amountPaise: 42550,
      }),
    ).toBeNull();
  });

  it("formats polite WhatsApp reminder copy with UPI ID", () => {
    const msg = buildReminderMessage({
      friendName: "Rahul",
      friendUsername: "rahul",
      amountPaise: 50000,
      partyName: "Hostel 302",
      upiId: "me@upi",
    });
    expect(msg).toContain("Rahul");
    expect(msg).toContain("Hostel 302");
    expect(msg).toContain("me@upi");
  });

  it("computes budget progress status thresholds cleanly", () => {
    expect(computeBudgetProgress(50000, 100000)?.status).toBe("ok");
    expect(computeBudgetProgress(85000, 100000)?.status).toBe("warning");
    expect(computeBudgetProgress(120000, 100000)?.status).toBe("over");
    expect(computeBudgetProgress(10000, null)).toBeNull();
  });

  it("computes Party Wrapped highlights accurately", () => {
    const wrapped = computePartyWrapped({
      expenses: [
        {
          id: "e1",
          payer_id: "a",
          total_paise: 120000,
          occurred_at: "2026-12-01",
          archived_at: null,
        },
        {
          id: "e2",
          payer_id: "b",
          total_paise: 30000,
          occurred_at: "2026-12-02",
          archived_at: null,
        },
        {
          id: "e3",
          payer_id: "b",
          total_paise: 30000,
          occurred_at: "2026-12-02",
          archived_at: null,
        },
      ],
      payers: [],
      profilesById: {
        a: { id: "a", username: "amit", display_name: "Amit" },
        b: { id: "b", username: "bina", display_name: "Bina" },
      },
    });

    expect(wrapped.expenseCount).toBe(3);
    expect(wrapped.totalSpentPaise).toBe(180000);
    expect(wrapped.averageBillPaise).toBe(60000);
    expect(wrapped.spendPerDayPaise).toBe(90000);
    expect(wrapped.biggestSpender?.username).toBe("amit");
    expect(wrapped.mostFrequentPayer?.username).toBe("bina");
    expect(wrapped.mostFrequentPayer?.billCount).toBe(2);
  });
});
