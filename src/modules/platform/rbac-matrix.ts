import type { PlatformAdminRoleValue, PlatformTab } from "./types";

/**
 * Single source of truth for Company Admin (Platform) internal RBAC permissions.
 * Reused by BOTH server API routes (`requirePlatformSuperAdmin(..., { allowedRoles })`)
 * and `CompanyAdminPanel` sidebar/action gating.
 */
export const PLATFORM_ROLE_MATRIX = {
  SCHOOL_PROVISION: ["SUPER_ADMIN", "OPERATIONS"],
  SCHOOL_UPDATE: ["SUPER_ADMIN", "OPERATIONS"],
  SCHOOL_DELETE: ["SUPER_ADMIN"],
  PLAN_MANAGE: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  PLAN_DELETE: ["SUPER_ADMIN"],
  FEATURE_ENGINE_UPDATE: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  FEATURE_ENGINE_PREVIEW: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  BILLING_VIEW: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"],
  BILLING_MUTATE: ["SUPER_ADMIN", "BILLING_MANAGER"],
  ANNOUNCEMENTS_MUTATE: ["SUPER_ADMIN", "OPERATIONS"],
  USERS_MUTATE: ["SUPER_ADMIN", "OPERATIONS"],
  JOBS_RUN: ["SUPER_ADMIN", "OPERATIONS"],
  ADMINS_MANAGE: ["SUPER_ADMIN"],
  EMPLOYEES_MANAGE: ["SUPER_ADMIN", "OPERATIONS"],
  SUPPORT_RESPOND: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"],
  WEBSITE_CMS_VIEW: ["SUPER_ADMIN", "OPERATIONS", "SUPPORT_AGENT"],
  WEBSITE_CMS_MANAGE: ["SUPER_ADMIN", "OPERATIONS"],
  AUDIT_VIEW: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  ANALYTICS_VIEW: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  TASKS_VIEW: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"],
  TASKS_MANAGE: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"],
  TASKS_APPROVE: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
} as const satisfies Record<string, readonly PlatformAdminRoleValue[]>;

export type PlatformRbacAction = keyof typeof PLATFORM_ROLE_MATRIX;

export function allowedRolesFor(action: PlatformRbacAction): PlatformAdminRoleValue[] {
  return [...PLATFORM_ROLE_MATRIX[action]];
}

export function canPlatformRole(
  role: PlatformAdminRoleValue | undefined | null,
  action: PlatformRbacAction,
): boolean {
  const effective: PlatformAdminRoleValue = role ?? "SUPER_ADMIN";
  return (PLATFORM_ROLE_MATRIX[action] as readonly PlatformAdminRoleValue[]).includes(effective);
}

const TAB_ALLOWED_ROLES: Partial<Record<PlatformTab, readonly PlatformAdminRoleValue[]>> = {
  analytics: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  admins: ["SUPER_ADMIN"],
  audit: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
  employees: ["SUPER_ADMIN", "OPERATIONS"],
  recruitment: ["SUPER_ADMIN", "OPERATIONS"],
  attendance: ["SUPER_ADMIN", "OPERATIONS"],
  leaves: ["SUPER_ADMIN", "OPERATIONS"],
  payroll: ["SUPER_ADMIN", "BILLING_MANAGER"],
  expenses: ["SUPER_ADMIN", "BILLING_MANAGER"],
  billing: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"],
  cms: ["SUPER_ADMIN", "OPERATIONS", "SUPPORT_AGENT"],
  settings: ["SUPER_ADMIN", "OPERATIONS"],
};

export function canAccessPlatformTab(
  role: PlatformAdminRoleValue | undefined | null,
  tab: PlatformTab,
): boolean {
  const allowed = TAB_ALLOWED_ROLES[tab];
  if (!allowed) return true;
  const effective: PlatformAdminRoleValue = role ?? "SUPER_ADMIN";
  return allowed.includes(effective);
}
