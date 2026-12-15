import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070A07] cursor-pointer active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-r from-[#357D39] to-[#529B4B] text-[#F7FAF4] shadow-[0_10px_28px_-10px_rgba(78,159,74,0.75)] hover:brightness-110",
        cream:
          "bg-[#EEF2E6] text-[#111B11] shadow-sm hover:bg-[#F8FBF5]",
        destructive:
          "bg-[#E11D48] text-white shadow-sm hover:bg-[#BE123C]",
        outline:
          "border border-[#324832] bg-[#121B12]/90 text-[#F3F5F0] hover:border-[#357D39]/65 hover:bg-[#1B281B]",
        secondary:
          "border border-[#2C402C] bg-[#1B281B] text-[#F3F5F0] hover:border-[#85BB65]/40 hover:bg-[#243424]",
        ghost:
          "text-[#93A190] hover:bg-[#1B281B] hover:text-[#F3F5F0]",
        link: "rounded-md text-[#85BB65] underline-offset-4 hover:text-[#357D39] hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-12 px-6 text-sm",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
