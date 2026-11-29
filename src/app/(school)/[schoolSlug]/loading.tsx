import { Skeleton } from "@/components/ui/skeleton";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

export default function SchoolWorkspaceLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading school workspace"
      className="relative min-h-screen overflow-x-clip bg-transparent flex flex-col font-sans"
    >
      <AtmosphericBackground />
      <span className="sr-only">Loading school workspace...</span>
      <header className="sticky top-0 z-40 h-14 border-b border-[#D6DBF0]/85 surface-glass-chrome px-4 sm:px-6 flex items-center dark:border-[#2C3159]/85">
        <div className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-44 rounded-full bg-[#EDE7FF] dark:bg-[#251D4A]" />
          </div>
          <Skeleton className="h-8 w-80 hidden md:block rounded-[10px]" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden lg:block w-64 border-r border-[#D6DBF0]/85 surface-glass-chrome p-4 space-y-2 dark:border-[#2C3159]/85">
          <Skeleton className="h-10 w-full rounded-[12px] bg-[#EDE7FF] dark:bg-[#251D4A]" />
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-9 w-full rounded-[10px]" />
          ))}
        </aside>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto w-full">
          <div className="space-y-2">
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 space-y-3 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85"
              >
                <Skeleton className="h-10 w-10 rounded-[12px] bg-[#EDE7FF] dark:bg-[#251D4A]" />
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-20" />
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
