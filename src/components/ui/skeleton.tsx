import { cn } from "@/lib/utils";

/**
 * Animated placeholder container shown while data loads.
 */
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-xl bg-[#1F2D1F]", className)}
      {...props}
    />
  );
}
