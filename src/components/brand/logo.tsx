import Link from "next/link";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  className?: string;
}

export function BrandLogo({
  href = "/",
  compact = false,
  className,
}: BrandLogoProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#357D39] to-[#85BB65] text-[#F7FAF4] shadow-[0_8px_20px_-6px_rgba(78,159,74,0.7)]">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="size-5"
          aria-hidden="true"
        >
          <path
            d="M6 5h12M6 9.5h12M13.5 5c2.2 0 3.5 1.3 3.5 3.25S15.7 11.5 13.5 11.5H8l6.5 7.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-tight text-[#F3F5F0]">
            Paisa<span className="text-[#357D39]">Party</span>
          </span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#93A190]">
            Personal · Parties
          </span>
        </span>
      )}
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070A07]"
    >
      {content}
    </Link>
  );
}
