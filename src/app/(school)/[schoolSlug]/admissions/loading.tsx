import { Loader2 } from "lucide-react";

export default function AdmissionsLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading admissions view"
      className="flex min-h-[260px] w-full items-center justify-center p-6"
    >
      <div className="inline-flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#475569] shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]">
        <Loader2 className="h-4 w-4 animate-spin text-[#5B46C6] dark:text-[#29D8F5]" aria-hidden="true" />
        <span>Loading admissions...</span>
      </div>
    </div>
  );
}
