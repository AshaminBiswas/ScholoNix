import type { Metadata } from "next";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { portalService } from "@/server/school/portal-service";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { TenantPortalShell } from "@/modules/school/components/portals/tenant-portal-shell";
import { StudentPortalView } from "@/modules/school/components/portals/student-portal-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Student Portal | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function StudentPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { schoolSlug } = await params;
  const { studentId } = await searchParams;
  const decodedSlug = decodeURIComponent(schoolSlug);

  const access = await resolvePortalRouteAccess({
    schoolSlug: decodedSlug,
    portal: "student",
    callbackPath: `/${decodedSlug}/student`,
  });

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return (
        <TenantServiceUnavailableView schoolSlug={decodedSlug} message={access.message} />
      );
    }
    if (access.reason === "FEATURE_NOT_ENTITLED") {
      return (
        <TenantFeatureLockedView
          schoolName={access.school.name}
          schoolSlug={access.school.slug}
          planName={access.entitlements.planName}
          moduleLabel={access.moduleLabel}
          moduleKey={access.moduleKey}
          userRole={access.userRole}
        />
      );
    }
    return (
      <TenantUnauthorizedView
        ownSchoolSlug={access.ownSchool.slug}
        ownSchoolName={access.ownSchool.name}
      />
    );
  }

  const data = await portalService.getStudentPortalData(
    {
      userId: access.session.user.id,
      userName: access.session.user.name,
      role: access.session.user.role,
      email: access.session.user.email,
      phone: access.session.user.phone,
      schoolId: access.school.id,
      schoolSlug: access.school.slug,
      schoolName: access.school.name,
    },
    studentId,
  );

  return (
    <TenantPortalShell
      school={access.school}
      user={access.session.user}
      activePortal="student"
      planName={access.entitlements.planName}
    >
      <StudentPortalView schoolSlug={access.school.slug} data={data} />
    </TenantPortalShell>
  );
}
