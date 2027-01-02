import type { Metadata } from "next";
import { Suspense } from "react";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { AccountVerificationWizard } from "@/modules/authentication/components/account-verification-wizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify Account | ScholoNix",
  description:
    "Verify your email address and mobile number to activate your ScholoNix account and access your school portal.",
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default function VerifyAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-transparent">
          <AtmosphericBackground />
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#7A38E5] border-t-transparent dark:border-[#1FA2FF] dark:border-t-transparent" />
        </div>
      }
    >
      <AccountVerificationWizard />
    </Suspense>
  );
}
