import { describe, expect, it } from "vitest";
import {
  computeCrossPartyBalances,
  computeSpendingAnalytics,
} from "./insights";

describe("computeCrossPartyBalances", () => {
  it("aggregates net balances across 3 parties with overlapping members", () => {
    const profiles = {
      me: { id: "me", username: "me", display_name: "Me" },
      p1: { id: "p1", username: "rahul", display_name: "Rahul" },
      p2: { id: "p2", username: "priya", display_name: "Priya" },
    };

    const result = computeCrossPartyBalances("me", [
      {
        party: { id: "a", name: "Hostel 302" },
        memberIds: ["me", "p1", "p2"],
        profilesById: profiles,
        expenses: [
          { id: "e1", payer_id: "me", total_paise: 150000, archived_at: null },
        ],
        shares: [
          { expense_id: "e1", user_id: "me", share_paise: 50000 },
          { expense_id: "e1", user_id: "p1", share_paise: 50000 }, // p1 owes me ₹500
          { expense_id: "e1", user_id: "p2", share_paise: 50000 }, // p2 owes me ₹500
        ],
        payers: [],
        settlements: [],
      },
      {
        party: { id: "b", name: "Goa Trip" },
        memberIds: ["me", "p1", "p2"],
        profilesById: profiles,
        expenses: [
          { id: "e2", payer_id: "p1", total_paise: 120000, archived_at: null },
        ],
        shares: [
          { expense_id: "e2", user_id: "me", share_paise: 40000 }, // I owe p1 ₹400
          { expense_id: "e2", user_id: "p1", share_paise: 40000 },
          { expense_id: "e2", user_id: "p2", share_paise: 40000 },
        ],
        payers: [],
        settlements: [],
      },
      {
        party: { id: "c", name: "Dinner Club" },
        memberIds: ["me", "p1"],
        profilesById: profiles,
        expenses: [
          { id: "e3", payer_id: "p1", total_paise: 60000, archived_at: null },
        ],
        shares: [
          { expense_id: "e3", user_id: "me", share_paise: 30000 }, // I owe p1 ₹300
          { expense_id: "e3", user_id: "p1", share_paise: 30000 },
        ],
        payers: [],
        settlements: [
          // pending settlement must NOT affect balance
          {
            payer_id: "me",
            receiver_id: "p1",
            amount_paise: 30000,
            status: "pending",
          },
        ],
      },
    ]);

    expect(result.activePartyCount).toBe(3);

    const p1 = result.friends.find((f) => f.otherUserId === "p1")!;
    const p2 = result.friends.find((f) => f.otherUserId === "p2")!;

    // Rahul (common in all 3): +500 - 400 - 300 = -₹200 (I owe Rahul ₹200)
    expect(p1.partyCount).toBe(3);
    expect(p1.totalNetPaise).toBe(-20000);

    // Priya (common in 2): +500 + 0 = +₹500 (Priya owes me ₹500)
    expect(p2.partyCount).toBe(2);
    expect(p2.totalNetPaise).toBe(50000);

    expect(result.totalOwedToMePaise).toBe(50000);
    expect(result.totalIOwePaise).toBe(20000);
    expect(result.overallNetPaise).toBe(30000);
  });
});

describe("computeSpendingAnalytics", () => {
  it("computes monthly spend series and max category across combined, personal, and party shares", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const personal = [
      {
        type: "expense" as const,
        amount_paise: 250000,
        category: "Food",
        occurred_at: "2026-12-05",
        archived_at: null,
      },
      {
        type: "expense" as const,
        amount_paise: 100000,
        category: "Transport",
        occurred_at: "2026-11-10",
        archived_at: null,
      },
      {
        type: "income" as const,
        amount_paise: 500000,
        category: "Salary",
        occurred_at: "2026-12-01",
        archived_at: null,
      },
    ];
    const partyShares = [
      {
        partyId: "h1",
        partyName: "Hostel 302",
        occurredAt: "2026-12-08",
        mySharePaise: 300000,
      },
      {
        partyId: "h1",
        partyName: "Hostel 302",
        occurredAt: "2026-10-12",
        mySharePaise: 150000,
      },
    ];

    const combined = computeSpendingAnalytics({
      scope: "combined",
      period: "this_month",
      personalTransactions: personal,
      partyShareExpenses: partyShares,
      now,
    });

    expect(combined.monthlySeries).toHaveLength(6);
    expect(combined.totalSpentPaise).toBe(550000); // ₹2,500 Food + ₹3,000 Hostel share
    expect(combined.maxCategory?.label).toBe("Hostel 302");
    expect(combined.maxCategory?.source).toBe("party");
    expect(combined.peakMonth?.monthKey).toBe("2026-12");
    expect(combined.peakMonth?.totalPaise).toBe(550000);
    // 3 non-zero months: Oct (150k), Nov (100k), Dec (550k) => avg = 800k/3 = 266667
    expect(combined.avgMonthlySpentPaise).toBe(266667);

    const personalOnly = computeSpendingAnalytics({
      scope: "personal",
      period: "this_month",
      personalTransactions: personal,
      partyShareExpenses: partyShares,
      now,
    });
    expect(personalOnly.totalSpentPaise).toBe(250000);
    expect(personalOnly.maxCategory?.label).toBe("Food");
  });
});
