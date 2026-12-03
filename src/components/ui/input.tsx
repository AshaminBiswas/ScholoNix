import * as React from "react";
import { cn } from "@/lib/utils/cn";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#1E293B] shadow-xs transition-all duration-150 placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 disabled:cursor-not-allowed disabled:bg-[#F7F9FC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5] dark:focus:ring-[#29D8F5]/30 dark:disabled:bg-[#162036]",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
