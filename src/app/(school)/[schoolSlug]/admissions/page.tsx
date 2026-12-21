import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldAlert, DatabaseZap } from "lucide-react";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { admissionsService } from "@/server/school/admissions-service";
import { studentService } from "@/server/school/student-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { AdmissionsWorkspace } from "@/modules/school/admissions/components/admissions-workspace";
import type { AdmissionsOverviewData, AdmissionsTab } from "@/modules/school/admissions/types";
import type { StudentWorkspaceSnapshot } from "@/modules/students/types";

export const dynamic = "force-dynamic";

interface SchoolAdmissionsPageProps {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ tab?: string; search?: string }>;
}

const VALID_TABS = new Set<AdmissionsTab>([
  "enquiries",
  "new-admission",
  "archive",
  "admitted",
  "settings",
]);

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Admissions | ScholoNix",
    robots: { index: false, follow: false },
  };
}

export default async function SchoolAdmissionsPage({
  params,
  searchParams,
}: SchoolAdmissionsPageProps) {
  const [{ schoolSlug }, sp] = await Promise.all([params, searchParams]);
  const rawTab = sp.tab?.toLowerCase();
  if (rawTab === "overview" || rawTab === "id-cards") {
    notFound();
  }
  const tabParam = (rawTab || "enquiries") as AdmissionsTab;
  const activeTab: AdmissionsTab = VALID_TABS.has(tabParam) ? tabParam : "enquiries";
  const initialSearch = typeof sp.search === "string" ? sp.search.trim() : "";

  const requiredModule =
    activeTab === "enquiries"
      ? "enquiries"
      : activeTab === "admitted"
        ? "admittedStudents"
        : "admissions";

  const access = await resolvePortalRouteAccess({
    schoolSlug,
    portal: "admin",
    requiredModule,
    callbackPath: `/${schoolSlug}/admissions${activeTab !== "overview" ? `?tab=${activeTab}` : ""}`,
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

  const { school, user } = buildSchoolShellProps(access.school, access.session.user);
  const canReadAdmissions = hasPermission(
    {
      id: access.session.user.id,
      role: access.session.user.role,
      schoolId: access.school.id,
    },
    "admissions:read",
  );

  if (!canReadAdmissions) {
    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="admissions"
        activeAdmissionsTab={activeTab}
      >
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Admissions Access Restricted</h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to view student admission
            applications and guardian records for {school.name}.
          </p>
          <Link
            href={buildSchoolRoute(school.slug)}
            className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
          >
            Back to Dashboard
          </Link>
        </div>
      </SchoolWorkspaceShell>
    );
  }

  const canReadStudents = hasPermission(
    {
      id: access.session.user.id,
      role: access.session.user.role,
      schoolId: access.school.id,
    },
    "students:read",
  );

  let initialData: AdmissionsOverviewData | null = null;
  let initialStudentSnapshot: StudentWorkspaceSnapshot | null = null;
  let loadErrorMessage: string | null = null;

  const actorCtx = {
    userId: access.session.user.id,
    userName: access.session.user.name,
    role: access.session.user.role,
    schoolId: access.school.id,
    schoolSlug: access.school.slug,
    schoolName: access.school.name,
  };

  const needsStudentSnapshot =
    canReadStudents && activeTab !== "enquiries" && activeTab !== "new-admission";

  try {
    const [overviewResult, studentResult] = await Promise.all([
      admissionsService.getOverview(
        actorCtx,
        initialSearch ? { search: initialSearch } : undefined,
      ),
      needsStudentSnapshot
        ? studentService.getDashboardData(actorCtx).catch(() => null)
        : Promise.resolve(null),
    ]);
    initialData = overviewResult;
    initialStudentSnapshot = studentResult?.snapshot ?? null;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Admissions service unavailable.";
    logger.error(
      { schoolId: access.school.id, error: message },
      "[SchoolAdmissionsPage] Failed to load admissions overview",
    );
    captureException(err, {
      schoolId: access.school.id,
      userId: access.session.user.id,
      tags: { area: "SchoolAdmissionsPage.getOverview" },
    });
    loadErrorMessage =
      err instanceof ServiceUnavailableError
        ? err.message
        : "Unable to load admissions data right now. Please try again shortly.";
  }

  if (!initialData) {
    const isMigrationPending = Boolean(
      loadErrorMessage &&
        /migration|tables are not provisioned/i.test(loadErrorMessage),
    );
    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="admissions"
        activeAdmissionsTab={activeTab}
      >
        <div className="mx-auto max-w-xl rounded-[22px] border border-amber-200 bg-white p-4 text-center shadow-xs space-y-4 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {isMigrationPending
              ? "Admissions Setup Pending Database Migration"
              : "Admissions Data Temporarily Unavailable"}
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">{loadErrorMessage}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href={buildSchoolRoute(school.slug, "admissions")}
              className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] dark:bg-[#8D54F0] dark:hover:bg-[#7A38E5]"
            >
              Retry Loading Admissions
            </Link>
            <Link
              href={buildSchoolRoute(school.slug)}
              className="inline-flex items-center justify-center rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </SchoolWorkspaceShell>
    );
  }

  return (
    <AdmissionsWorkspace
      school={school}
      user={user}
      initialData={initialData}
      initialTab={activeTab}
      initialStudentSnapshot={initialStudentSnapshot}
      entitlements={access.entitlements}
    />
  );
}
