import { describe, expect, it } from "vitest";
import {
  formatPaise,
  parseRupeesToPaise,
  splitEquallyInPaise,
} from "./currency";

describe("parseRupeesToPaise", () => {
  it("parses whole and decimal rupee amounts into exact integer paise", () => {
    expect(parseRupeesToPaise("1200")).toBe(120000);
    expect(parseRupeesToPaise("1,200.50")).toBe(120050);
    expect(parseRupeesToPaise("₹400.5")).toBe(40050);
    expect(parseRupeesToPaise(19.99)).toBe(1999);
    expect(parseRupeesToPaise("0.01")).toBe(1);
  });

  it("rejects invalid or over-precise inputs", () => {
    expect(() => parseRupeesToPaise("")).toThrow();
    expect(() => parseRupeesToPaise("-50")).toThrow();
    expect(() => parseRupeesToPaise("10.123")).toThrow();
    expect(() => parseRupeesToPaise("abc")).toThrow();
  });
});

describe("formatPaise", () => {
  it("formats paise using Indian numbering and optional sign", () => {
    expect(formatPaise(120000)).toBe("₹1,200.00");
    expect(formatPaise(120000, { trimZeroDecimals: true })).toBe("₹1,200");
    expect(formatPaise(12000000, { trimZeroDecimals: true })).toBe("₹1,20,000");
    expect(formatPaise(80050, { showSign: true })).toBe("+₹800.50");
    expect(formatPaise(-40000, { showSign: true, trimZeroDecimals: true })).toBe(
      "−₹400",
    );
  });
});

describe("splitEquallyInPaise", () => {
  it("splits divisible totals evenly", () => {
    expect(splitEquallyInPaise(120000, 3)).toEqual([40000, 40000, 40000]);
  });

  it("distributes leftover paise deterministically and sums to total", () => {
    const shares = splitEquallyInPaise(10000, 3); // ₹100 / 3
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((sum, s) => sum + s, 0)).toBe(10000);
  });
});
