import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-xl border border-[#2A3C2A] bg-[#0C130C] px-3.5 py-2 text-sm text-[#F3F5F0] placeholder:text-[#786B62] transition-colors focus-visible:outline-none focus-visible:border-[#357D39] focus-visible:ring-2 focus-visible:ring-[#357D39]/30 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
