"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-config";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en" className="light" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#F3E8FE] via-[#E8F1FE] to-[#DDF5FE] p-6 text-center font-sans text-[#1B1D45] dark:from-[#070917] dark:via-[#0D1027] dark:to-[#0B192E] dark:text-[#DCE1F9]">
        <div className="w-full max-w-md rounded-[24px] border border-[#D6DBF0]/90 bg-white/90 p-8 shadow-[0_20px_48px_rgba(79,39,232,0.14)] backdrop-blur-md space-y-4 dark:border-[#2C3159]/90 dark:bg-[#141731]/92 dark:shadow-black/60">
          <h1 className="text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Something went wrong</h1>
          <p className="text-sm text-[#4D5072] dark:text-[#9DA6CC]">
            An unexpected application error occurred. Please try again.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-[12px] bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(102,60,246,0.28)] hover:brightness-110 cursor-pointer"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
