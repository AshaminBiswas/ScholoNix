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
          "bg-[#6D28D9] text-white shadow-[0_4px_14px_rgba(109,40,217,0.28)] hover:bg-[#2563EB] hover:shadow-[0_6px_20px_rgba(37,99,235,0.38)] dark:bg-[#9D4DFF] dark:hover:bg-[#6D28D9]",
        gradient:
          "bg-gradient-to-r from-[#6D28D9] via-[#2563EB] to-[#0E7490] text-white shadow-[0_4px_16px_rgba(109,40,217,0.32)] hover:brightness-110 hover:shadow-[0_6px_22px_rgba(34,211,238,0.38)]",
        secondary:
          "border-[1.5px] border-[#E9D5FF] bg-white text-[#6D28D9] font-bold shadow-sm hover:border-[#6D28D9] hover:bg-[#F5F3FF] dark:border-[#0E7490] dark:bg-[#151136] dark:text-[#22D3EE] dark:hover:border-[#22D3EE] dark:hover:bg-[#162044]",
        outline:
          "border border-[#E2E8F0] bg-white text-[#0F172A] shadow-sm hover:border-[#6D28D9] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:border-[#334155] dark:bg-[#151136] dark:text-[#E2E8F0] dark:hover:border-[#22D3EE] dark:hover:bg-[#1E1A47] dark:hover:text-[#22D3EE]",
        ghost:
          "text-[#1E293B] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#E2E8F0] dark:hover:bg-[#1D1538] dark:hover:text-[#22D3EE]",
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
