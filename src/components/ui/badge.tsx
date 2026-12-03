import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/30",
  {
    variants: {
      variant: {
        default:
          "border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] hover:bg-[#EDE4FF] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD] dark:hover:bg-[#291E4E]",
        brand:
          "border-[#7A38E5] bg-[#7A38E5] text-white shadow-sm hover:bg-[#4666E5] dark:border-[#8D54F0] dark:bg-[#8D54F0]",
        success:
          "border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D] hover:bg-[#CBFAD7] dark:border-[#1E603A] dark:bg-[#102E20] dark:text-[#6EE7B7] dark:hover:bg-[#143B29]",
        pending:
          "border-[#FDE68A] bg-[#FFF7DF] text-[#B45309] hover:bg-[#FEF0C7] dark:border-[#784915] dark:bg-[#2B1F0B] dark:text-[#FCD34D] dark:hover:bg-[#382910]",
        error:
          "border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FCD2D2] dark:border-[#7F2424] dark:bg-[#321216] dark:text-[#FCA5A5] dark:hover:bg-[#42181D]",
        info: "border-[#CBEBFA] bg-[#EFFAFF] text-[#0369A1] hover:bg-[#DFF4FE] dark:border-[#164E63] dark:bg-[#0A2236] dark:text-[#29D8F5] dark:hover:bg-[#0E2E47]",
        neutral:
          "border-[#E2E8F0] bg-[#F7F9FC] text-[#475569] hover:bg-[#EDF2F7] dark:border-[#334155] dark:bg-[#162036] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]",
        outline:
          "border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F7F9FC] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:bg-[#162036]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
