/**
 * Exact minor-unit (INR paise) money utilities.
 * Authoritative financial calculations NEVER use binary floating-point math.
 */

export const DEFAULT_CURRENCY = "INR" as const;

export type SupportedCurrency = "INR";

const INR_SYMBOL = "₹";

/**
 * Parses a decimal rupee string or finite number into exact integer paise.
 * Throws an Error if the value is invalid, negative, or exceeds 2 decimal places.
 */
export function parseRupeesToPaise(input: string | number): number {
  const raw = typeof input === "number" ? String(input) : input.trim();
  if (!raw) {
    throw new Error("Amount is required.");
  }

  // Strip commas and optional leading currency symbol/whitespace
  const normalized = raw.replaceAll(",", "").replace(/^₹\s*/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Enter a valid positive amount with up to 2 decimal places.");
  }

  const [rupeesPart, paisePart = ""] = normalized.split(".");
  const rupees = Number.parseInt(rupeesPart, 10);
  const paise = Number.parseInt(paisePart.padEnd(2, "0"), 10);
  const totalPaise = rupees * 100 + paise;

  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) {
    throw new Error("Amount is out of supported range.");
  }

  return totalPaise;
}

export interface FormatMoneyOptions {
  /** Prefix `+` for positive values and `−` for negative values. */
  showSign?: boolean;
  /** Omit `.00` when the amount is a whole rupee value. */
  trimZeroDecimals?: boolean;
}

/**
 * Formats an integer minor-unit amount (paise) in Indian numbering (`en-IN`).
 */
export function formatPaise(
  paise: number,
  options: FormatMoneyOptions = {},
): string {
  if (!Number.isSafeInteger(paise)) {
    throw new Error("Money formatting requires an integer minor-unit value.");
  }

  const { showSign = false, trimZeroDecimals = false } = options;
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const wholeRupees = Math.floor(absPaise / 100);
  const remainderPaise = absPaise % 100;

  const formattedRupees = wholeRupees.toLocaleString("en-IN");
  const showDecimals = !trimZeroDecimals || remainderPaise !== 0;
  const decimalSuffix = showDecimals
    ? `.${String(remainderPaise).padStart(2, "0")}`
    : "";

  const sign = isNegative ? "−" : showSign && paise > 0 ? "+" : "";
  return `${sign}${INR_SYMBOL}${formattedRupees}${decimalSuffix}`;
}

/**
 * Splits `totalPaise` equally across `participantCount` participants.
 * Distributes any leftover paise (+1 paisa each) deterministically to the first `remainder` slots
 * so the sum of returned shares always equals `totalPaise` exactly.
 */
export function splitEquallyInPaise(
  totalPaise: number,
  participantCount: number,
): number[] {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error("Total amount must be a positive integer in paise.");
  }
  if (!Number.isSafeInteger(participantCount) || participantCount <= 0) {
    throw new Error("At least one participant is required.");
  }

  const baseShare = Math.floor(totalPaise / participantCount);
  const remainder = totalPaise % participantCount;

  return Array.from({ length: participantCount }, (_, index) =>
    index < remainder ? baseShare + 1 : baseShare,
  );
}
