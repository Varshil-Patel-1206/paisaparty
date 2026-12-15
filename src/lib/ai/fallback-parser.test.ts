import { describe, expect, it } from "vitest";
import {
  fallbackParsePartyExpense,
  fallbackParsePersonalEntry,
} from "./fallback-parser";

describe("fallbackParsePersonalEntry", () => {
  it("parses expense prompt with relative date and counterparty", () => {
    const ref = new Date(2026, 11, 11); // Dec 11, 2026
    const result = fallbackParsePersonalEntry(
      "Spent 450 on coffee at Blue Tokai yesterday",
      undefined,
      undefined,
      ref,
    );

    expect(result).toMatchObject({
      type: "expense",
      amountRupees: "450",
      category: "Food & Dining",
      occurredAt: "2026-12-10",
    });
  });

  it("detects income entries accurately", () => {
    const result = fallbackParsePersonalEntry("Received 85000 salary today");
    expect(result).toMatchObject({
      type: "income",
      amountRupees: "85000",
      category: "Salary",
    });
  });
});

describe("fallbackParsePartyExpense", () => {
  it("parses title, amount, payer, and participants", () => {
    const members = [
      { id: "11111111-1111-1111-1111-111111111111", username: "varshil", displayName: "Varshil" },
      { id: "22222222-2222-2222-2222-222222222222", username: "jade", displayName: "Jade" },
      { id: "33333333-3333-3333-3333-333333333333", username: "julie", displayName: "Julie" },
    ];

    const result = fallbackParsePartyExpense(
      "Seafood dinner 1200 paid by Jade with Varshil and Julie",
      members[0].id,
      members,
    );

    expect(result).toMatchObject({
      amountRupees: "1200",
      payerId: members[1].id,
      splitMethod: "equal",
      participantIds: [members[0].id, members[1].id, members[2].id],
    });
  });
});
