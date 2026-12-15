import { describe, expect, it } from "vitest";
import {
  normalizeUsername,
  profileFormSchema,
  usernameSchema,
} from "./profile";

describe("normalizeUsername", () => {
  it("strips leading @, trims whitespace, and lowercases", () => {
    expect(normalizeUsername("  @Varshil_99 ")).toBe("varshil_99");
    expect(normalizeUsername("@@Jade")).toBe("jade");
  });
});

describe("usernameSchema", () => {
  it("accepts valid normalized usernames", () => {
    expect(usernameSchema.parse("@Jade_01")).toBe("jade_01");
    expect(usernameSchema.parse("varshil")).toBe("varshil");
  });

  it("rejects short, invalid-character, or reserved usernames", () => {
    expect(() => usernameSchema.parse("ab")).toThrow();
    expect(() => usernameSchema.parse("jade-doe")).toThrow();
    expect(() => usernameSchema.parse("admin")).toThrow();
    expect(() => usernameSchema.parse("PaisaParty")).toThrow();
  });
});

describe("profileFormSchema", () => {
  it("validates a complete onboarding profile payload", () => {
    const parsed = profileFormSchema.parse({
      username: "@Julie_S",
      displayName: "Julie",
      defaultCurrency: "INR",
      timezone: "Asia/Kolkata",
    });

    expect(parsed).toEqual({
      username: "julie_s",
      displayName: "Julie",
      defaultCurrency: "INR",
      timezone: "Asia/Kolkata",
    });
  });
});
