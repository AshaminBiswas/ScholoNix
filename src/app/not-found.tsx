import Link from "next/link";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-clip bg-transparent p-4 text-center text-[var(--text-body)]">
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <AtmosphericBackground />
      <div className="w-full max-w-md rounded-[24px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 backdrop-blur-md p-4 shadow-[0_20px_48px_rgba(79,39,232,0.12)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-[0_20px_48px_rgba(2,6,23,0.55)]">
        <span className="inline-flex rounded-full bg-[#F6F2FF] px-3 py-1 text-xs font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
          404 • Not Found
        </span>
        <h1 className="text-2xl font-extrabold text-[var(--text-heading)]">Page not found</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          The resource you requested does not exist or is unavailable.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(122,56,229,0.28)] transition hover:brightness-110"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
