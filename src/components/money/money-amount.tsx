import { ArrowDownLeft, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { formatPaise, type FormatMoneyOptions } from "@/lib/money/currency";
import { cn } from "@/lib/utils";

type MoneyTone = "neutral" | "income" | "expense" | "owed" | "owe" | "settled";

interface MoneyAmountProps extends FormatMoneyOptions {
  paise: number;
  tone?: MoneyTone;
  showIcon?: boolean;
  className?: string;
}

const TONE_STYLES: Record<MoneyTone, string> = {
  neutral: "text-inherit",
  income: "text-[var(--money-income)]",
  owed: "text-[var(--money-income)]",
  expense: "text-[var(--money-expense)]",
  owe: "text-[var(--money-expense)]",
  settled: "text-[var(--money-settled)]",
};

/**
 * Displays an exact integer-paise monetary amount with aligned tabular numerals
 * and optional directional icons so meaning never relies on color alone.
 */
export function MoneyAmount({
  paise,
  tone = "neutral",
  showIcon = false,
  showSign = false,
  trimZeroDecimals = false,
  className,
}: MoneyAmountProps) {
  const formatted = formatPaise(paise, { showSign, trimZeroDecimals });

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono font-semibold tabular-nums tracking-tight",
        TONE_STYLES[tone],
        className,
      )}
    >
      {showIcon && (tone === "income" || tone === "owed") && (
        <ArrowDownLeft className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      {showIcon && (tone === "expense" || tone === "owe") && (
        <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      {showIcon && tone === "settled" && (
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{formatted}</span>
    </span>
  );
}
