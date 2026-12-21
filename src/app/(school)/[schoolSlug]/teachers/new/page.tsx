import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, DatabaseZap } from "lucide-react";
import { resolveTenantRouteAccess } from "@/server/school/resolve-tenant-route";
import { teacherService } from "@/server/school/teacher-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { AddTeacherWizard } from "@/modules/teachers/components/add-teacher-wizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add New Teacher | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolAddNewTeacherPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  const access = await resolveTenantRouteAccess(schoolSlug, `/${schoolSlug}/teachers/new`);

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return <TenantServiceUnavailableView schoolSlug={schoolSlug} message={access.message} />;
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

  const canWrite = hasPermission(permActor, "teachers:write");
  const canRead = hasPermission(permActor, "teachers:read");

  if (!canWrite || !canRead) {
    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff" activeSubNav="add-teacher">
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Add Teacher Access Restricted
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to create teacher profiles for{" "}
            {school.name}.
          </p>
          <Link
            href={buildSchoolRoute(school.slug, "staff")}
            className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
          >
            Back to Teachers &amp; Staff
          </Link>
        </div>
      </SchoolWorkspaceShell>
    );
  }

  try {
    const { snapshot } = await teacherService.getDashboardData({
      userId: access.session.user.id,
      userName: access.session.user.name,
      role: access.session.user.role,
      schoolId: access.school.id,
      schoolSlug: access.school.slug,
      schoolName: access.school.name,
    });

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff" activeSubNav="add-teacher">
        <AddTeacherWizard
          schoolSlug={school.slug}
          schoolName={school.name}
          departments={snapshot.departments}
          availableSubjects={snapshot.availableSubjects}
          availableClasses={snapshot.availableClasses}
          availableSections={snapshot.availableSections}
          canAssign={hasPermission(permActor, "teachers:assign")}
          canPortal={hasPermission(permActor, "teachers:portal")}
        />
      </SchoolWorkspaceShell>
    );
  } catch (error) {
    logger.error(
      { schoolId: access.school.id, error: error instanceof Error ? error.message : String(error) },
      "Failed to render Add New Teacher page",
    );
    captureException(error);

    const msg =
      error instanceof ServiceUnavailableError
        ? error.message
        : "Unable to load school options right now. Please try again shortly.";

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff" activeSubNav="add-teacher">
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Teachers Workspace Unavailable
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">{msg}</p>
          <Link
            href={buildSchoolRoute(school.slug, "staff")}
            className="inline-flex items-center justify-center rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
          >
            Back to Teachers &amp; Staff
          </Link>
        </div>
      </SchoolWorkspaceShell>
    );
  }
}
