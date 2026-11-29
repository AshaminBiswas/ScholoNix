import Link from "next/link";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-clip bg-transparent p-6 text-center text-[var(--text-body)]">
      <AtmosphericBackground />
      <div className="w-full max-w-md rounded-[24px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/88 backdrop-blur-md p-8 shadow-[0_20px_48px_rgba(79,39,232,0.12)] space-y-4 dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/88 dark:shadow-[0_20px_48px_rgba(3,5,18,0.55)]">
        <span className="inline-flex rounded-full bg-[#EDE7FF] px-3 py-1 text-xs font-extrabold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
          404 • Not Found
        </span>
        <h1 className="text-2xl font-extrabold text-[var(--text-heading)]">Page not found</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          The resource you requested does not exist or is unavailable.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-[12px] bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(102,60,246,0.28)] transition hover:brightness-110"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
