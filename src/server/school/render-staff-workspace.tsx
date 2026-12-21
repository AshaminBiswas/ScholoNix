import Link from "next/link";
import { DatabaseZap, ShieldAlert } from "lucide-react";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { staffService } from "@/server/school/staff-service";
import { teacherService } from "@/server/school/teacher-service";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { StaffManagementWorkspace } from "@/modules/staff/components/staff-management-workspace";
import { TeachersStaffWorkspace } from "@/modules/staff/components/teachers-staff-workspace";
import type { StaffNavSection } from "@/modules/staff/types";

export async function renderSchoolStaffWorkspacePage({
  schoolSlug,
  section,
  staffId = null,
  initialTab,
}: {
  schoolSlug: string;
  section: StaffNavSection;
  staffId?: string | null;
  initialTab?: string;
}) {
  const subPath =
    section === "directory"
      ? "staff"
      : section === "profile" && staffId
        ? `staff/${staffId}`
        : `staff/${section}`;

  const access = await resolvePortalRouteAccess({
    schoolSlug,
    portal: "admin",
    requiredModule: "staff",
    callbackPath: `/${schoolSlug}/${subPath}`,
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

  const canRead = hasPermission(permActor, "staff:read");
  if (!canRead) {
    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff">
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Staff Directory Access Restricted
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to view staff HR records for{" "}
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

  const staffSubNavMap: Record<
    StaffNavSection,
    | "staff-directory"
    | "staff-attendance"
    | "staff-leaves"
    | "staff-payroll"
    | "staff-departments"
    | "staff-organization"
    | "staff-growth"
    | "staff-profile"
  > = {
    directory: "staff-directory",
    attendance: "staff-attendance",
    leaves: "staff-leaves",
    payroll: "staff-payroll",
    departments: "staff-departments",
    organization: "staff-organization",
    growth: "staff-growth",
    profile: "staff-profile",
  };

  try {
    const canTeacherRead = hasPermission(permActor, "teachers:read");
    const [dash, teacherDash, portalTeacherLeaves] = await Promise.all([
      staffService.getDashboardData(actorCtx),
      section === "directory" && canTeacherRead
        ? teacherService.getDashboardData(actorCtx).catch(() => null)
        : Promise.resolve(null),
      section === "leaves"
        ? portalCoreStore
            .listTeacherLeaveRequests({
              schoolId: access.school.id,
              isLeadership: true,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    return (
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="staff"
        activeSubNav={section === "directory" ? undefined : staffSubNavMap[section]}
      >
        {section === "directory" ? (
          <TeachersStaffWorkspace
            schoolSlug={school.slug}
            schoolName={school.name}
            initialStaffSnapshot={dash.snapshot}
            initialTeacherSnapshot={teacherDash?.snapshot ?? null}
            initialTab={initialTab}
            permissions={{
              canTeacherRead,
              canTeacherWrite: hasPermission(permActor, "teachers:write"),
              canTeacherAssign: hasPermission(permActor, "teachers:assign"),
              canTeacherPortal: hasPermission(permActor, "teachers:portal"),
              canTeacherExport: hasPermission(permActor, "teachers:export"),
              canStaffWrite: hasPermission(permActor, "staff:write"),
              canStaffPortal: hasPermission(permActor, "staff:portal"),
              canStaffExport: hasPermission(permActor, "staff:export"),
            }}
          />
        ) : (
          <StaffManagementWorkspace
            initialSnapshot={dash.snapshot}
            initialAnalytics={dash.analytics}
            initialPortalTeacherLeaves={portalTeacherLeaves}
            initialSection={section}
            initialStaffId={staffId}
            permissions={{
              canWrite: hasPermission(permActor, "staff:write"),
              canPortal: hasPermission(permActor, "staff:portal"),
              canAttendanceWrite: hasPermission(permActor, "staff:attendance:write"),
              canLeaveApprove: hasPermission(permActor, "staff:leave:approve"),
              canPayrollRead: hasPermission(permActor, "staff:payroll:read"),
              canPayrollWrite: hasPermission(permActor, "staff:payroll:write"),
              canPayrollApprove: hasPermission(permActor, "staff:payroll:approve"),
              canExport: hasPermission(permActor, "staff:export"),
              canTasksWrite: hasPermission(permActor, "staff:tasks:write"),
              canReviewsWrite: hasPermission(permActor, "staff:reviews:write"),
              canExit: hasPermission(permActor, "staff:exit"),
            }}
          />
        )}
      </SchoolWorkspaceShell>
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Staff workspace unavailable.";
    logger.error(
      { schoolId: access.school.id, error: message },
      "[renderSchoolStaffWorkspacePage] Failed to load staff workspace",
    );
    captureException(err, {
      schoolId: access.school.id,
      userId: access.session.user.id,
      tags: { area: "renderSchoolStaffWorkspacePage" },
    });

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="staff">
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Unable to Load Staff Management
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            {err instanceof ServiceUnavailableError ? err.message : message}
          </p>
        </div>
      </SchoolWorkspaceShell>
    );
  }
}
