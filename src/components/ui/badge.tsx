import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[#357D39]/30 bg-[#357D39]/15 text-[#85BB65]",
        secondary:
          "border-[#2C4437] bg-[#1B2B22] text-[#B8C3B3]",
        cream:
          "border-[#CED8C0] bg-[#EEF2E6] text-[#111B11]",
        income:
          "border-emerald-500/30 bg-emerald-500/12 text-emerald-300 [.card-cream_&]:border-emerald-700/25 [.card-cream_&]:bg-emerald-700/12 [.card-cream_&]:text-emerald-800",
        expense:
          "border-rose-500/30 bg-rose-500/12 text-rose-300 [.card-cream_&]:border-rose-700/25 [.card-cream_&]:bg-rose-700/12 [.card-cream_&]:text-rose-800",
        owed:
          "border-emerald-500/30 bg-emerald-500/12 text-emerald-300 [.card-cream_&]:border-emerald-700/25 [.card-cream_&]:bg-emerald-700/12 [.card-cream_&]:text-emerald-800",
        owe:
          "border-rose-500/30 bg-rose-500/12 text-rose-300 [.card-cream_&]:border-rose-700/25 [.card-cream_&]:bg-rose-700/12 [.card-cream_&]:text-rose-800",
        settled:
          "border-[#85BB65]/35 bg-[#357D39]/15 text-[#85BB65] [.card-cream_&]:border-[#357D39]/30 [.card-cream_&]:bg-[#357D39]/15 [.card-cream_&]:text-[#205224]",
        pending:
          "border-amber-400/35 bg-amber-400/12 text-amber-300 [.card-cream_&]:border-amber-700/30 [.card-cream_&]:bg-amber-700/12 [.card-cream_&]:text-amber-900",
        outline:
          "border-border bg-transparent text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
