import Link from "next/link";
import { DatabaseZap, ShieldAlert } from "lucide-react";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { academicsService } from "@/server/school/academics-service";
import { teacherService } from "@/server/school/teacher-service";
import { studentService } from "@/server/school/student-service";
import { parentService } from "@/server/school/parent-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import {
  SchoolAcademicsHubClient,
  type AcademicsHubModule,
} from "@/modules/academics/components/school-academics-hub-client";
import type { AcademicNavSection } from "@/modules/academics/types";
import type { TeacherNavSection } from "@/modules/teachers/types";
import type { StudentNavSection } from "@/modules/students/types";
import type { ParentNavSection } from "@/modules/parents/types";

export async function renderSchoolAcademicsHubPage({
  schoolSlug,
  initialModule,
  routeSubPath,
  academicSection = "overview",
  teacherSection = "directory",
  teacherId = null,
  studentSection = "dashboard",
  studentId = null,
  parentSection = "directory",
  guardianId = null,
}: {
  schoolSlug: string;
  initialModule: AcademicsHubModule;
  routeSubPath: string;
  academicSection?: AcademicNavSection;
  teacherSection?: TeacherNavSection;
  teacherId?: string | null;
  studentSection?: StudentNavSection;
  studentId?: string | null;
  parentSection?: ParentNavSection;
  guardianId?: string | null;
}) {
  const access = await resolvePortalRouteAccess({
    schoolSlug,
    portal: "admin",
    requiredModule: initialModule,
    callbackPath: `/${schoolSlug}/${routeSubPath}`,
  });

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return <TenantServiceUnavailableView schoolSlug={schoolSlug} message={access.message} />;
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

  const canReadAcademics = hasPermission(permActor, "academics:read");
  const canReadTeachers = hasPermission(permActor, "teachers:read");
  const canReadStudents = hasPermission(permActor, "students:read");
  const canReadParents = hasPermission(permActor, "parents:read");

  const primaryAllowed =
    (initialModule === "academics" && canReadAcademics) ||
    (initialModule === "teachers" && canReadTeachers) ||
    (initialModule === "students" && canReadStudents) ||
    (initialModule === "parents" && canReadParents);

  if (!primaryAllowed) {
    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav={initialModule}>
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {initialModule === "academics"
              ? "Academics Access Restricted"
              : initialModule === "teachers"
                ? "Teachers Access Restricted"
                : initialModule === "students"
                  ? "Students Access Restricted"
                  : "Parents & Guardians Access Restricted"}
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to view this section for{" "}
            {school.name}.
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

  const actorCtx = {
    userId: access.session.user.id,
    userName: access.session.user.name,
    role: access.session.user.role,
    schoolId: access.school.id,
    schoolSlug: access.school.slug,
    schoolName: access.school.name,
  };

  try {
    const academicsPermissions = canReadAcademics
      ? {
          canWrite: hasPermission(permActor, "academics:write"),
          canManageSettings: hasPermission(permActor, "academics:settings"),
        }
      : null;

    const teachersPermissions = canReadTeachers
      ? {
          canWrite: hasPermission(permActor, "teachers:write"),
          canAssign: hasPermission(permActor, "teachers:assign"),
          canPortal: hasPermission(permActor, "teachers:portal"),
          canExport: hasPermission(permActor, "teachers:export"),
        }
      : null;

    const studentsPermissions = canReadStudents
      ? {
          canCreate: hasPermission(permActor, "students:write"),
          canEdit: hasPermission(permActor, "students:write"),
          canMarkAttendance: hasPermission(permActor, "attendance:write"),
          canPromote: hasPermission(permActor, "students:promote"),
          canTransfer: hasPermission(permActor, "students:transfer"),
          canExport: hasPermission(permActor, "students:export"),
          canManageSettings: hasPermission(permActor, "students:settings"),
        }
      : null;

    const parentsPermissions = canReadParents
      ? {
          canWrite: hasPermission(permActor, "parents:write"),
          canLink: hasPermission(permActor, "parents:link"),
          canPortal: hasPermission(permActor, "parents:portal"),
          canCommunicate: hasPermission(permActor, "parents:communicate"),
          canExport: hasPermission(permActor, "parents:export"),
        }
      : null;

    // Load only the requested module during SSR (3-4x faster initial render);
    // peer Academics Hub modules lazy-load via cached JSON API on hover/click inside the client shell.
    const academicsSnapshot =
      initialModule === "academics" && canReadAcademics
        ? await academicsService.getWorkspace(actorCtx)
        : null;
    const teacherDash =
      initialModule === "teachers" && canReadTeachers
        ? await teacherService.getDashboardData(actorCtx)
        : null;
    const studentDash =
      initialModule === "students" && canReadStudents
        ? await studentService.getDashboardData(actorCtx)
        : null;
    const parentDash =
      initialModule === "parents" && canReadParents
        ? await parentService.getDashboardData(actorCtx)
        : null;

    return (
      <SchoolAcademicsHubClient
        school={school}
        user={user}
        entitlements={access.entitlements}
        initialModule={initialModule}
        modulePermissions={{
          academics: academicsPermissions,
          teachers: teachersPermissions,
          students: studentsPermissions,
          parents: parentsPermissions,
        }}
        initialSections={{
          academicSection,
          teacherSection,
          teacherId,
          studentSection,
          studentId,
          parentSection,
          guardianId,
        }}
        academicsData={
          academicsSnapshot && academicsPermissions
            ? {
                snapshot: academicsSnapshot,
                initialSection: academicSection,
                permissions: academicsPermissions,
              }
            : null
        }
        teachersData={
          teacherDash && teachersPermissions
            ? {
                snapshot: teacherDash.snapshot,
                analytics: teacherDash.analytics,
                initialSection: teacherSection,
                initialTeacherId: teacherId,
                permissions: teachersPermissions,
              }
            : null
        }
        studentsData={
          studentDash && studentsPermissions
            ? {
                snapshot: studentDash.snapshot,
                analytics: studentDash.analytics,
                initialSection: studentSection,
                initialStudentId: studentId,
                permissions: studentsPermissions,
              }
            : null
        }
        parentsData={
          parentDash && parentsPermissions
            ? {
                snapshot: parentDash.snapshot,
                analytics: parentDash.analytics,
                initialSection: parentSection,
                initialGuardianId: guardianId,
                permissions: parentsPermissions,
              }
            : null
        }
      />
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Academic workspace unavailable.";
    logger.error(
      { schoolId: access.school.id, error: message },
      "[renderSchoolAcademicsHubPage] Failed to load workspace",
    );
    captureException(err, {
      schoolId: access.school.id,
      userId: access.session.user.id,
      tags: { area: "renderSchoolAcademicsHubPage" },
    });

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav={initialModule}>
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Unable to Load Workspace
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            {err instanceof ServiceUnavailableError ? err.message : message}
          </p>
        </div>
      </SchoolWorkspaceShell>
    );
  }
}
