"use client";

import { useEffect } from "react";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-config";
import { ThemeToggle } from "@/components/theme/theme-toggle";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Global application error:", error.digest ?? error.message);
  }, [error]);

  return (
    <html lang="en" className="light" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#F3E8FE] via-[#E8F1FE] to-[#DDF5FE] p-4 text-center font-sans text-[#1E293B] dark:from-[#070C18] dark:via-[#0D1027] dark:to-[#0B192E] dark:text-[#E2E8F0]">
        <div className="fixed right-4 top-4 z-50">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md rounded-[24px] border border-[#E2E8F0]/90 bg-white/90 p-4 shadow-[0_20px_48px_rgba(79,39,232,0.14)] backdrop-blur-md space-y-4 dark:border-[#334155]/90 dark:bg-[#0F172A]/92 dark:shadow-black/60">
          <h1 className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Something went wrong</h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            An unexpected application error occurred. Please try again.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(122,56,229,0.28)] hover:brightness-110 cursor-pointer"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
