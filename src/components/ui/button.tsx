import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-semibold transition-all duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-[#29D8F5]/55 dark:focus-visible:ring-offset-[#070C18] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#7A38E5] text-white shadow-[0_4px_14px_rgba(122,56,229,0.28)] hover:bg-[#4666E5] hover:shadow-[0_6px_20px_rgba(70,102,229,0.38)] dark:bg-[#8D54F0] dark:hover:bg-[#7A38E5]",
        gradient:
          "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_4px_16px_rgba(122,56,229,0.3)] hover:brightness-105 hover:shadow-[0_6px_22px_rgba(31,162,255,0.4)]",
        secondary:
          "border-[1.5px] border-[#E4D8FD] bg-white text-[#7A38E5] font-bold shadow-sm hover:border-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#164E63] dark:bg-[#0F172A] dark:text-[#29D8F5] dark:hover:border-[#29D8F5] dark:hover:bg-[#0A2236]",
        outline:
          "border border-[#E2E8F0] bg-white text-[#0F172A] shadow-sm hover:border-[#7A38E5] hover:bg-[#F7F9FC] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:bg-[#162036] dark:hover:text-[#29D8F5]",
        ghost:
          "text-[#1E293B] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#E2E8F0] dark:hover:bg-[#1D1538] dark:hover:text-[#29D8F5]",
        destructive:
          "bg-[#DC2626] text-white shadow-sm hover:bg-[#B91C1C] focus-visible:ring-red-400",
        link: "text-[#4666E5] underline-offset-4 hover:underline dark:text-[#29D8F5]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-[10px] px-3 text-xs",
        lg: "h-12 rounded-[14px] px-4 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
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
