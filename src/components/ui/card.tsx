import * as React from "react";
import { cn } from "@/lib/utils/cn";

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-[16px] border border-[#E2E8F0] bg-gradient-to-br from-white via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 text-[#1E293B] shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-all duration-200 ease-in-out hover:border-[#7A38E5] hover:shadow-[0_14px_34px_rgba(122,56,229,0.14)] dark:border-[#1E293B] dark:bg-gradient-to-br dark:from-[#0F172A]/95 dark:via-[#111C33]/90 dark:to-[#0A2236]/85 dark:text-[#E2E8F0] dark:shadow-[0_10px_28px_rgba(2,6,23,0.5)] dark:hover:border-[#29D8F5] dark:hover:shadow-[0_14px_34px_rgba(41,216,245,0.20)]",
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = "Card";

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex flex-col space-y-1.5 pb-4", className)}
      {...props}
    />
  ),
);
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn("text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]", className)}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-xs leading-relaxed text-[#475569] font-medium dark:text-[#94A3B8]", className)}
    {...props}
  />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex items-center pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B]", className)}
      {...props}
    />
  ),
);
CardFooter.displayName = "CardFooter";

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };
