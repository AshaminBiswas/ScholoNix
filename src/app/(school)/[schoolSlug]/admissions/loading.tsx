import { Skeleton } from "@/components/ui/skeleton";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

export default function AdmissionsLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading admissions workspace"
      className="relative min-h-screen overflow-x-clip bg-transparent flex flex-col font-sans"
    >
      <AtmosphericBackground />
      <span className="sr-only">Loading admissions workspace...</span>
      <header className="sticky top-0 z-40 h-12 border-b border-[#E3E6F4]/90 surface-glass-chrome px-3 sm:px-4 flex items-center dark:border-[#272B4D]">
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-7 w-7 rounded-lg" />
            <Skeleton className="h-6 w-36 rounded-lg bg-[#EDE7FF] dark:bg-[#251D4A]" />
          </div>
          <Skeleton className="h-7 w-72 hidden md:block rounded-full" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-7 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden lg:block w-[224px] border-r border-[#E3E6F4]/90 surface-glass-chrome p-2.5 space-y-2 dark:border-[#272B4D]">
          <Skeleton className="h-12 w-full rounded-[10px]" />
          <Skeleton className="h-8 w-full rounded-[10px] bg-[#EDE7FF] dark:bg-[#251D4A]" />
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Skeleton key={i} className="h-7 w-full rounded-[8px]" />
          ))}
        </aside>

        <main className="flex-1 p-2.5 sm:p-4 lg:p-5 space-y-3 max-w-[1440px] mx-auto w-full">
          <div className="space-y-2">
            <Skeleton className="h-4 w-56" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Skeleton className="h-9 w-64" />
              <div className="flex gap-1.5">
                <Skeleton className="h-8 w-24 rounded-xl bg-[#EDE7FF] dark:bg-[#251D4A]" />
                <Skeleton className="h-8 w-28 rounded-xl" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-[14px]" />
            ))}
          </div>

          <Skeleton className="h-12 w-full rounded-[14px]" />
          <Skeleton className="h-72 w-full rounded-[14px]" />
        </main>
      </div>
    </div>
  );
}
