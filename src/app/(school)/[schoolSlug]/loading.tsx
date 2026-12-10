import { Skeleton } from "@/components/ui/skeleton";

export default function SchoolWorkspaceLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading school workspace view"
      className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto w-full"
    >
      <span className="sr-only">Loading school workspace view...</span>

      <div className="space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-5 space-y-3 shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85"
          >
            <Skeleton className="h-10 w-10 rounded-[12px] bg-[#F6F2FF] dark:bg-[#1D1538]" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-20" />
          </div>
        ))}
      </div>

      <div className="rounded-[20px] border border-[#E2E8F0]/90 bg-white/90 p-5 space-y-3 shadow-[0_8px_24px_rgba(15,23,42,0.04)] dark:border-[#334155]/90 dark:bg-[#0F172A]/90">
        <Skeleton className="h-5 w-48" />
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-11 w-full rounded-[12px]" />
        ))}
      </div>
    </div>
  );
}
