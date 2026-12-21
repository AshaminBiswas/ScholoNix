import type { Metadata } from "next";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { schoolDashboardService } from "@/server/school/school-dashboard-service";
import { SchoolDashboard } from "@/modules/school/components/school-dashboard";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { getConfiguredPlatformAdminSlug } from "@/server/platform/admin-route-config";
import { renderCompanyAdminPage } from "@/server/platform/render-company-admin";
import { captureException } from "@/lib/observability/error-reporter";
import type { SchoolDashboardData } from "@/modules/school/types";

export const dynamic = "force-dynamic";

interface SchoolWorkspacePageProps {
  params: Promise<{ schoolSlug: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "School Workspace | ScholoNix",
    robots: { index: false, follow: false },
  };
}

export default async function SchoolWorkspacePage({ params }: SchoolWorkspacePageProps) {
  const { schoolSlug } = await params;
  const configuredAdminSlug = getConfiguredPlatformAdminSlug();
  if (configuredAdminSlug && schoolSlug.trim().toLowerCase() === configuredAdminSlug) {
    return renderCompanyAdminPage(configuredAdminSlug);
  }
  const access = await resolvePortalRouteAccess({
    schoolSlug,
    portal: "admin",
    callbackPath: `/${schoolSlug}`,
  });

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return (
        <TenantServiceUnavailableView
          schoolSlug={schoolSlug}
          message={access.message}
        />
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

  let dashboardData: SchoolDashboardData;
  try {
    const result = await schoolDashboardService.getDashboardDataFromSession(
      access.school,
      access.session.user,
    );
    dashboardData = result.data;
  } catch (err: unknown) {
    captureException(err, {
      schoolId: access.school.id,
      userId: access.session.user.id,
      tags: { area: "SchoolWorkspacePage.getDashboardDataFromSession" },
    });
    dashboardData = schoolDashboardService.getSafeFallbackDashboardData(
      access.school,
      access.session.user,
    );
  }

  return (
    <SchoolDashboard
      initialData={dashboardData}
      entitlements={access.entitlements}
      user={{
        id: access.session.user.id,
        name: access.session.user.name,
        email: access.session.user.email,
        phone: access.session.user.phone,
        role: access.session.user.role,
      }}
    />
  );
}
