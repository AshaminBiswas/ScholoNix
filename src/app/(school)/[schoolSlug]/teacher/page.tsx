import type { Metadata } from "next";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { portalService } from "@/server/school/portal-service";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { TeacherPortalView } from "@/modules/school/components/portals/teacher-portal-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teacher Portal | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function TeacherPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ teacherId?: string }>;
}) {
  const { schoolSlug } = await params;
  const { teacherId } = await searchParams;
  const decodedSlug = decodeURIComponent(schoolSlug);

  const access = await resolvePortalRouteAccess({
    schoolSlug: decodedSlug,
    portal: "teacher",
    callbackPath: `/${decodedSlug}/teacher`,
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

  const data = await portalService.getTeacherPortalData(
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
    teacherId,
  );

  return (
    <TeacherPortalView
      schoolSlug={access.school.slug}
      data={data}
      school={{
        id: access.school.id,
        name: access.school.name,
        slug: access.school.slug,
        uniqueId: access.school.uniqueId,
        code: access.school.code,
        affiliationBoard: access.school.affiliationBoard,
      }}
      user={{
        id: access.session.user.id,
        name: access.session.user.name,
        role: access.session.user.role,
        email: access.session.user.email,
        phone: access.session.user.phone,
      }}
      planName={access.entitlements.planName}
      entitlements={access.entitlements}
    />
  );
}
