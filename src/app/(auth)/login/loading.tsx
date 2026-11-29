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

      <div className="w-full max-w-md rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/88 backdrop-blur-md p-8 shadow-[0_20px_48px_rgba(102,60,246,0.12)] space-y-6 dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/88 dark:shadow-black/50">
        {/* Header Icon & Title */}
        <div className="flex flex-col items-center text-center space-y-2">
          <Skeleton className="h-12 w-12 rounded-[14px] bg-[#EDE7FF] dark:bg-[#251D4A]" />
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
          <Skeleton className="h-11 w-full rounded-[12px] bg-[#EDE7FF] dark:bg-[#251D4A] mt-2" />
        </div>

        {/* Footer */}
        <div className="pt-2 text-center border-t border-[#DFE3F5] dark:border-[#232746]">
          <Skeleton className="mx-auto h-3.5 w-60" />
        </div>
      </div>
    </div>
  );
}
