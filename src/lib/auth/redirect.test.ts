import { describe, expect, it } from "vitest";
import { getSafeNextPath } from "./redirect";

describe("getSafeNextPath", () => {
  it("allows relative internal routes", () => {
    expect(getSafeNextPath("/dashboard")).toBe("/dashboard");
    expect(getSafeNextPath("/parties/123?tab=balances")).toBe(
      "/parties/123?tab=balances",
    );
  });

  it("rejects external or protocol-relative URLs", () => {
    expect(getSafeNextPath("https://evil.example")).toBe("/dashboard");
    expect(getSafeNextPath("//evil.example")).toBe("/dashboard");
    expect(getSafeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(getSafeNextPath("")).toBe("/dashboard");
  });
});
