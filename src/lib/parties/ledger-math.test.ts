import { describe, expect, it } from "vitest";
import {
  buildMemberBalanceExplanation,
  computeEqualShares,
  computePairwiseBalancesForUser,
  computePartyBalances,
  validateFixedShares,
  validateMultiPayers,
} from "./ledger-math";

describe("computeEqualShares", () => {
  it("splits ₹1,200 equally across three participants (Jade, Varshil, Julie)", () => {
    const shares = computeEqualShares(120000, ["jade", "varshil", "julie"]);
    expect(shares.map((s) => s.sharePaise)).toEqual([40000, 40000, 40000]);
    expect(shares.reduce((acc, s) => acc + s.sharePaise, 0)).toBe(120000);
  });

  it("distributes leftover paise deterministically and sums exactly to total", () => {
    const shares = computeEqualShares(10000, ["u3", "u1", "u2"]); // ₹100 / 3
    expect(shares).toEqual([
      { userId: "u1", sharePaise: 3334, splitMethod: "equal" },
      { userId: "u2", sharePaise: 3333, splitMethod: "equal" },
      { userId: "u3", sharePaise: 3333, splitMethod: "equal" },
    ]);
    expect(shares.reduce((acc, s) => acc + s.sharePaise, 0)).toBe(10000);
  });
});

describe("validateFixedShares", () => {
  it("accepts unequal shares when their sum matches totalPaise exactly", () => {
    const shares = validateFixedShares(100000, [
      { userId: "jade", sharePaise: 70000 },
      { userId: "varshil", sharePaise: 30000 },
    ]);
    expect(shares).toHaveLength(2);
  });

  it("blocks mismatched split totals", () => {
    expect(() =>
      validateFixedShares(100000, [
        { userId: "jade", sharePaise: 60000 },
        { userId: "varshil", sharePaise: 30000 },
      ]),
    ).toThrow();
  });
});

describe("computePartyBalances (PRD §19 scenarios)", () => {
  it("computes net positions and who-owes-whom for Jade ₹1,200 / 3 ways", () => {
    const result = computePartyBalances(
      ["jade", "varshil", "julie", "excluded"],
      [
        {
          id: "exp-1",
          payer_id: "jade",
          total_paise: 120000,
          archived_at: null,
        },
      ],
      [
        { expense_id: "exp-1", user_id: "jade", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "varshil", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "julie", share_paise: 40000 },
      ],
    );

    const byId = Object.fromEntries(
      result.memberBalances.map((m) => [m.userId, m.netPositionPaise]),
    );

    expect(byId.jade).toBe(80000);
    expect(byId.varshil).toBe(-40000);
    expect(byId.julie).toBe(-40000);
    expect(byId.excluded).toBe(0);
    expect(result.transfers).toEqual([
      { fromUserId: "julie", toUserId: "jade", amountPaise: 40000 },
      { fromUserId: "varshil", toUserId: "jade", amountPaise: 40000 },
    ]);
  });

  it("clears Varshil's debt after a ₹400 settlement to Jade and ignores archived/reversed records", () => {
    const result = computePartyBalances(
      ["jade", "varshil", "julie"],
      [
        {
          id: "exp-1",
          payer_id: "jade",
          total_paise: 120000,
          archived_at: null,
        },
        {
          id: "exp-archived",
          payer_id: "varshil",
          total_paise: 50000,
          archived_at: "2026-12-10T00:00:00Z",
        },
      ],
      [
        { expense_id: "exp-1", user_id: "jade", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "varshil", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "julie", share_paise: 40000 },
        { expense_id: "exp-archived", user_id: "jade", share_paise: 50000 },
      ],
      [
        {
          payer_id: "varshil",
          receiver_id: "jade",
          amount_paise: 40000,
          status: "reported",
        },
        {
          payer_id: "julie",
          receiver_id: "jade",
          amount_paise: 40000,
          status: "reversed",
        },
      ],
    );

    const byId = Object.fromEntries(
      result.memberBalances.map((m) => [m.userId, m.netPositionPaise]),
    );

    expect(byId.varshil).toBe(0);
    expect(byId.jade).toBe(40000);
    expect(byId.julie).toBe(-40000);
    expect(result.transfers).toEqual([
      { fromUserId: "julie", toUserId: "jade", amountPaise: 40000 },
    ]);
  });

  it("handles hostel electricity ₹2,000 paid ₹1,500 + ₹500 and split equally among 4", () => {
    const payers = validateMultiPayers(200000, [
      { userId: "me", paidPaise: 150000 },
      { userId: "other", paidPaise: 50000 },
      { userId: "r3", paidPaise: 0 },
    ]);

    const shares = computeEqualShares(200000, ["me", "other", "r3", "r4"]);

    const result = computePartyBalances(
      ["me", "other", "r3", "r4"],
      [
        {
          id: "elec-1",
          payer_id: "me",
          total_paise: 200000,
          archived_at: null,
        },
      ],
      shares.map((s) => ({
        expense_id: "elec-1",
        user_id: s.userId,
        share_paise: s.sharePaise,
      })),
      [],
      payers.map((p) => ({
        expense_id: "elec-1",
        user_id: p.userId,
        paid_paise: p.paidPaise,
      })),
    );

    const byId = Object.fromEntries(
      result.memberBalances.map((m) => [m.userId, m.netPositionPaise]),
    );

    expect(byId.me).toBe(100000);
    expect(byId.other).toBe(0);
    expect(byId.r3).toBe(-50000);
    expect(byId.r4).toBe(-50000);
    expect(result.transfers).toEqual([
      { fromUserId: "r3", toUserId: "me", amountPaise: 50000 },
      { fromUserId: "r4", toUserId: "me", amountPaise: 50000 },
    ]);
  });

  it("explains a member's balance line by line reconciling to exact net position", () => {
    const explanation = buildMemberBalanceExplanation(
      "jade",
      [
        {
          id: "exp-1",
          title: "Dinner",
          occurred_at: "2026-12-10",
          payer_id: "jade",
          total_paise: 120000,
          archived_at: null,
        },
      ],
      [
        { expense_id: "exp-1", user_id: "jade", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "varshil", share_paise: 40000 },
        { expense_id: "exp-1", user_id: "julie", share_paise: 40000 },
      ],
      [],
      [
        {
          id: "set-1",
          payer_id: "varshil",
          receiver_id: "jade",
          amount_paise: 40000,
          status: "reported",
          settled_at: "2026-12-11",
          note: "UPI",
        },
      ],
    );

    expect(explanation.expenseLines).toHaveLength(1);
    expect(explanation.settlementLines).toHaveLength(1);
    expect(explanation.summary.netPositionPaise).toBe(40000);
  });

  it("does not update balances for pending or rejected settlements until confirmed", () => {
    const result = computePartyBalances(
      ["jade", "varshil"],
      [
        {
          id: "exp-1",
          payer_id: "jade",
          total_paise: 100000,
          archived_at: null,
        },
      ],
      [
        { expense_id: "exp-1", user_id: "jade", share_paise: 50000 },
        { expense_id: "exp-1", user_id: "varshil", share_paise: 50000 },
      ],
      [
        {
          payer_id: "varshil",
          receiver_id: "jade",
          amount_paise: 50000,
          status: "pending",
        },
        {
          payer_id: "varshil",
          receiver_id: "jade",
          amount_paise: 20000,
          status: "rejected",
        },
      ],
    );

    expect(result.transfers).toEqual([
      { fromUserId: "varshil", toUserId: "jade", amountPaise: 50000 },
    ]);
  });
});

describe("computePairwiseBalancesForUser", () => {
  it("shows exact per-person balances including multi-payer hostel bill and confirmed settlements", () => {
    const members = ["me", "b", "c", "d"];
    const expenses = [
      {
        id: "bill",
        payer_id: "me",
        total_paise: 200000, // ₹2,000 electricity bill
        archived_at: null,
      },
      {
        id: "lunch",
        payer_id: "b",
        total_paise: 60000, // ₹600 lunch paid by b for b & c (me not included)
        archived_at: null,
      },
    ];
    const shares = [
      { expense_id: "bill", user_id: "me", share_paise: 50000 },
      { expense_id: "bill", user_id: "b", share_paise: 50000 },
      { expense_id: "bill", user_id: "c", share_paise: 50000 },
      { expense_id: "bill", user_id: "d", share_paise: 50000 },
      { expense_id: "lunch", user_id: "b", share_paise: 30000 },
      { expense_id: "lunch", user_id: "c", share_paise: 30000 },
    ];
    const payers = [
      { expense_id: "bill", user_id: "me", paid_paise: 150000 },
      { expense_id: "bill", user_id: "b", paid_paise: 50000 },
      { expense_id: "lunch", user_id: "b", paid_paise: 60000 },
    ];
    const settlements = [
      // c paid me ₹200 confirmed; d paid me ₹500 pending (ignored!)
      {
        payer_id: "c",
        receiver_id: "me",
        amount_paise: 20000,
        status: "confirmed" as const,
      },
      {
        payer_id: "d",
        receiver_id: "me",
        amount_paise: 50000,
        status: "pending" as const,
      },
    ];

    const myPairs = computePairwiseBalancesForUser(
      "me",
      members,
      expenses,
      shares,
      settlements,
      payers,
    );
    const byOther = Object.fromEntries(
      myPairs.map((p) => [p.otherUserId, p.netPaise]),
    );

    // me gets ₹500 from d (pending ignored), ₹300 from c (₹500 - ₹200), ₹0 from b
    expect(byOther).toEqual({ d: 50000, c: 30000, b: 0 });

    const bPairs = computePairwiseBalancesForUser(
      "b",
      members,
      expenses,
      shares,
      settlements,
      payers,
    );
    const bByOther = Object.fromEntries(
      bPairs.map((p) => [p.otherUserId, p.netPaise]),
    );
    // b sees ONLY their own balances: c owes b ₹300 (lunch), me & d are ₹0
    expect(bByOther).toEqual({ c: 30000, d: 0, me: 0 });

    // Invariant: sum of pairwise balances === overall netPositionPaise
    const summary = computePartyBalances(members, expenses, shares, settlements, payers);
    const myNet = summary.memberBalances.find((m) => m.userId === "me")!.netPositionPaise;
    expect(myPairs.reduce((acc, p) => acc + p.netPaise, 0)).toBe(myNet);
  });
});
