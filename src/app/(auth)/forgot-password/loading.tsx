import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

export default function Loading() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-transparent flex items-center justify-center">
      <AtmosphericBackground />
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#7A38E5] border-t-transparent dark:border-[#1FA2FF]" />
    </div>
  );
}
