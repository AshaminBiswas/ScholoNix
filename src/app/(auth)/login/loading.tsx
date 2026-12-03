import { Skeleton } from "@/components/ui/skeleton";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

/**
 * Sign In Page Loading Skeleton Body
 * Displayed automatically by Next.js when navigating to /login.
 */
export default function LoginLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading sign in page"
      className="relative flex min-h-screen overflow-x-clip bg-transparent flex-col items-center justify-center p-4"
    >
      <AtmosphericBackground />
      <span className="sr-only">Loading sign in page...</span>

      <div className="w-full max-w-md rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 backdrop-blur-md p-8 shadow-[0_20px_48px_rgba(122, 56, 229,0.12)] space-y-6 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-black/50">
        {/* Header Icon & Title */}
        <div className="flex flex-col items-center text-center space-y-2">
          <Skeleton className="h-12 w-12 rounded-[14px] bg-[#F6F2FF] dark:bg-[#1D1538]" />
          <Skeleton className="mt-2 h-7 w-56" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>

        {/* Inputs */}
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-10 w-full rounded-[10px]" />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-24" />
            </div>
            <Skeleton className="h-10 w-full rounded-[10px]" />
          </div>

          {/* Button */}
          <Skeleton className="h-11 w-full rounded-[12px] bg-[#F6F2FF] dark:bg-[#1D1538] mt-2" />
        </div>

        {/* Footer */}
        <div className="pt-2 text-center border-t border-[#E2E8F0] dark:border-[#1E293B]">
          <Skeleton className="mx-auto h-3.5 w-60" />
        </div>
      </div>
    </div>
  );
}
