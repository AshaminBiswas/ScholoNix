import type { Metadata } from "next";
import Link from "next/link";
import { DatabaseZap, ShieldAlert } from "lucide-react";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { academicsService } from "@/server/school/academics-service";
import { teacherService } from "@/server/school/teacher-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { AddSubjectGroupPage } from "@/modules/academics/components/add-subject-group-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add Subject Group | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolAddNewSubjectGroupPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  const decodedSlug = decodeURIComponent(schoolSlug);
  const access = await resolvePortalRouteAccess({
    schoolSlug: decodedSlug,
    portal: "admin",
    requiredModule: "academics",
    callbackPath: `/${decodedSlug}/academics/groups/new`,
  });

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return <TenantServiceUnavailableView schoolSlug={decodedSlug} message={access.message} />;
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
  const permActor = {
    id: access.session.user.id,
    role: access.session.user.role,
    schoolId: access.school.id,
  };

  const canRead = hasPermission(permActor, "academics:read");
  const canWrite = hasPermission(permActor, "academics:write");

  if (!canRead || !canWrite) {
    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="academics"
        activeAcademicSection="subjects"
      >
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Add Subject Group Access Restricted
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to create subject groups for{" "}
            {school.name}.
          </p>
          <Link
            href={buildSchoolRoute(school.slug, "academics/subjects")}
            className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
          >
            Back to Subjects &amp; Groups
          </Link>
        </div>
      </SchoolWorkspaceShell>
    );
  }

  try {
    const actorCtx = {
      userId: access.session.user.id,
      userName: access.session.user.name,
      role: access.session.user.role,
      schoolId: access.school.id,
      schoolSlug: access.school.slug,
      schoolName: access.school.name,
    };
    const snapshot = await academicsService.getWorkspace(actorCtx);

    let teacherSuggestions: string[] = [];
    if (hasPermission(permActor, "teachers:read")) {
      try {
        const teacherData = await teacherService.getDashboardData(actorCtx);
        teacherSuggestions = teacherData.snapshot.teachers
          .map((t) => t.fullName)
          .filter(Boolean);
      } catch {
        // Fallback to academic snapshot teacher names silently
      }
    }

    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="academics"
        activeAcademicSection="subjects"
      >
        <AddSubjectGroupPage snapshot={snapshot} teacherSuggestions={teacherSuggestions} />
      </SchoolWorkspaceShell>
    );
  } catch (error) {
    logger.error(
      { schoolId: access.school.id, error: error instanceof Error ? error.message : String(error) },
      "Failed to render Add Subject Group page",
    );
    captureException(error);

    const msg =
      error instanceof ServiceUnavailableError
        ? error.message
        : "Unable to load subjects workspace right now. Please try again shortly.";

    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="academics"
        activeAcademicSection="subjects"
      >
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Academics Workspace Unavailable
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">{msg}</p>
          <Link
            href={buildSchoolRoute(school.slug, "academics/subjects")}
            className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
          >
            Back to Subjects &amp; Groups
          </Link>
        </div>
      </SchoolWorkspaceShell>
    );
  }
}
