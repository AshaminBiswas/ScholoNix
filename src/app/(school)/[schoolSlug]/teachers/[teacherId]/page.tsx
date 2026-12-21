import type { Metadata } from "next";
import Link from "next/link";
import { DatabaseZap, ShieldAlert } from "lucide-react";
import { resolveTenantRouteAccess } from "@/server/school/resolve-tenant-route";
import { teacherService } from "@/server/school/teacher-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError, NotFoundError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TeacherDetailsPage } from "@/modules/teachers/components/teacher-details-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teacher Details | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolTeacherProfilePage({
  params,
}: {
  params: Promise<{ schoolSlug: string; teacherId: string }>;
}) {
  const { schoolSlug, teacherId } = await params;
  const access = await resolveTenantRouteAccess(
    schoolSlug,
    `/${schoolSlug}/teachers/${teacherId}`,
  );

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

  if (!hasPermission(permActor, "teachers:read")) {
    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff">
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Teacher Profile Access Restricted
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to view teacher profiles.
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

  const actorCtx = {
    userId: access.session.user.id,
    userName: access.session.user.name,
    role: access.session.user.role,
    schoolId: access.school.id,
    schoolSlug: access.school.slug,
    schoolName: access.school.name,
  };

  try {
    const [teacher, dash] = await Promise.all([
      teacherService.getTeacherDetail(actorCtx, teacherId),
      teacherService.getDashboardData(actorCtx),
    ]);

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff">
        <TeacherDetailsPage
          schoolSlug={school.slug}
          schoolCode={school.uniqueId || school.slug}
          schoolName={school.name}
          initialTeacher={teacher}
          availableClasses={dash.snapshot.availableClasses}
          availableSections={dash.snapshot.availableSections}
          availableSubjects={dash.snapshot.availableSubjects}
          departments={dash.snapshot.departments}
          permissions={{
            canWrite: hasPermission(permActor, "teachers:write"),
            canAssign: hasPermission(permActor, "teachers:assign"),
            canPortal: hasPermission(permActor, "teachers:portal"),
          }}
        />
      </SchoolWorkspaceShell>
    );
  } catch (err: unknown) {
    const message =
      err instanceof NotFoundError
        ? "Teacher profile not found."
        : err instanceof Error
          ? err.message
          : "Unable to load teacher details.";
    logger.error(
      { schoolId: access.school.id, teacherId, error: message },
      "[SchoolTeacherProfilePage] Failed to load teacher details",
    );
    if (!(err instanceof NotFoundError)) {
      captureException(err, {
        schoolId: access.school.id,
        userId: access.session.user.id,
        tags: { area: "SchoolTeacherProfilePage" },
      });
    }

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff">
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Unable to Load Teacher Details
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            {err instanceof ServiceUnavailableError ? err.message : message}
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
}
