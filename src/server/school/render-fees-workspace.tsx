import Link from "next/link";
import { DatabaseZap, ShieldAlert } from "lucide-react";
import { resolveTenantRouteAccess } from "@/server/school/resolve-tenant-route";
import { feesService } from "@/server/school/fees-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { hasPermission } from "@/server/authorization/permissions";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { buildSchoolRoute, buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { FeesManagementWorkspace } from "@/modules/fees/components/fees-management-workspace";
import type { FeesWorkspaceTab } from "@/modules/fees/components/fees-plan-micro-strip";

const VALID_FEES_TABS = new Set<FeesWorkspaceTab>([
  "dashboard",
  "heads",
  "categories",
  "structures",
  "assignment",
  "assign",
  "collect",
  "receipts",
  "dues",
  "concessions",
  "ledgers",
  "activity",
  "reports",
  "settings",
]);

function normalizeFeesTab(raw?: string | null): FeesWorkspaceTab {
  if (!raw) return "dashboard";
  const lower = raw.trim().toLowerCase() as FeesWorkspaceTab;
  return VALID_FEES_TABS.has(lower) ? lower : "dashboard";
}

export async function renderSchoolFeesWorkspacePage({
  schoolSlug,
  initialTab,
}: {
  schoolSlug: string;
  initialTab?: string;
}) {
  const access = await resolveTenantRouteAccess(schoolSlug, `/${schoolSlug}/fees`);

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

  if (!hasPermission(permActor, "fees:read")) {
    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="fees">
        <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Fee Management Access Restricted
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            Your current role ({user.displayRole}) does not have permission to access financial ledgers for{" "}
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

  try {
    const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(
      access.school,
    );
    if (!entitlements.modules.feeLedgers) {
      return (
        <TenantFeatureLockedView
          schoolName={access.school.name}
          schoolSlug={access.school.slug}
          planName={entitlements.planName}
          moduleLabel="Fee Management – Core"
          moduleKey="feeLedgers"
          userRole={access.session.user.role}
        />
      );
    }

    const snapshot = await feesService.getWorkspace({
      userId: access.session.user.id,
      userName: access.session.user.name,
      userEmail: access.session.user.email,
      role: access.session.user.role,
      schoolId: access.school.id,
      schoolSlug: access.school.slug,
      schoolName: access.school.name,
    });

    const canWrite =
      hasPermission(permActor, "fees:write") &&
      access.session.user.role.toUpperCase() !== "TEACHER";

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="fees" entitlements={entitlements}>
        <FeesManagementWorkspace
          initialWorkspace={snapshot}
          canWrite={canWrite}
          planTier={entitlements.planName}
          initialTab={normalizeFeesTab(initialTab)}
        />
      </SchoolWorkspaceShell>
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Fee management workspace unavailable.";
    logger.error(
      { schoolId: access.school.id, error: message },
      "[renderSchoolFeesWorkspacePage] Failed to load fees workspace",
    );
    captureException(err, {
      schoolId: access.school.id,
      userId: access.session.user.id,
      tags: { area: "renderSchoolFeesWorkspacePage" },
    });

    return (
      <SchoolWorkspaceShell school={school} user={user} activeNav="fees">
        <div className="mx-auto max-w-lg rounded-[22px] border border-amber-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-amber-800/70 dark:bg-[#0F172A]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <DatabaseZap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Unable to Load Fee Management
          </h1>
          <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
            {err instanceof ServiceUnavailableError ? err.message : message}
          </p>
        </div>
      </SchoolWorkspaceShell>
    );
  }
}
