import type { Metadata } from "next";
import { Suspense } from "react";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import { ForgotPasswordWizard } from "@/modules/authentication/components/forgot-password-wizard";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

export const metadata: Metadata = {
  title: "Forgot Password | ScholoNix",
  description:
    "Reset your account password in a few simple steps using OTP verification via registered mobile number or email address on ScholoNix.",
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="relative min-h-screen overflow-x-clip bg-transparent flex items-center justify-center">
          <AtmosphericBackground />
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#7A38E5] border-t-transparent dark:border-[#1FA2FF] dark:border-t-transparent" />
        </div>
      }
    >
      <ForgotPasswordWizard />
    </Suspense>
  );
}
