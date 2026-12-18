import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { AccountVerificationWizard } from "@/modules/authentication/components/account-verification-wizard";
import { isReservedSchoolSlug } from "@/modules/schools/services/registration-service";
import { authRepository } from "@/server/auth/auth-repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify School Account | ScholoNix",
  robots: { index: false, follow: false },
};

interface SchoolVerifyAccountPageProps {
  params: Promise<{ schoolSlug: string }>;
}

export default async function SchoolVerifyAccountPage({
  params,
}: SchoolVerifyAccountPageProps) {
  const { schoolSlug } = await params;
  const normalizedSlug = schoolSlug.trim().toLowerCase();

  if (!normalizedSlug || isReservedSchoolSlug(normalizedSlug)) {
    notFound();
  }

  const school = await authRepository.findSchoolBySlug(normalizedSlug);
  if (!school) {
    notFound();
  }

  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-transparent">
          <AtmosphericBackground />
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#7A38E5] border-t-transparent dark:border-[#1FA2FF] dark:border-t-transparent" />
        </div>
      }
    >
      <AccountVerificationWizard
        lockedSchoolSlug={school.slug}
        schoolName={school.name}
      />
    </Suspense>
  );
}
