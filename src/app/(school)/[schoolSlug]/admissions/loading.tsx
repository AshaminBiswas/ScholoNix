import { Skeleton } from "@/components/ui/skeleton";

export default function AdmissionsLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading admissions view"
      className="flex-1 p-4 space-y-4 max-w-[1600px] mx-auto w-full"
    >
      <span className="sr-only">Loading admissions view...</span>

      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#E2E8F0]/90 bg-white/95 p-4 space-y-3 dark:border-[#334155]/90 dark:bg-[#0F172A]/95"
          >
            <Skeleton className="h-9 w-9 rounded-xl bg-[#F6F2FF] dark:bg-[#1D1538]" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E2E8F0]/90 bg-white/95 p-4 space-y-3 dark:border-[#334155]/90 dark:bg-[#0F172A]/95">
        <Skeleton className="h-5 w-44" />
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-10 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
