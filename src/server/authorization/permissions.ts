import "server-only";
import { AuthorizationError } from "@/lib/errors";

export type Role =
  | "PLATFORM_SUPER_ADMIN"
  | "SCHOOL_ADMIN"
  | "PRINCIPAL"
  | "TEACHER"
  | "ACCOUNTANT"
  | "STAFF"
  | "DRIVER"
  | "STUDENT"
  | "GUARDIAN"
  | "PARENT";

export type Permission =
  | "schools:manage"
  | "users:read"
  | "users:write"
  | "students:read"
  | "students:write"
  | "students:promote"
  | "students:transfer"
  | "students:export"
  | "students:settings"
  | "parents:read"
  | "parents:write"
  | "parents:link"
  | "parents:portal"
  | "parents:communicate"
  | "parents:export"
  | "academics:read"
  | "academics:write"
  | "academics:settings"
  | "teachers:read"
  | "teachers:write"
  | "teachers:assign"
  | "teachers:portal"
  | "teachers:export"
  | "staff:read"
  | "staff:write"
  | "staff:portal"
  | "staff:attendance:write"
  | "staff:leave:approve"
  | "staff:payroll:read"
  | "staff:payroll:write"
  | "staff:payroll:approve"
  | "staff:export"
  | "staff:tasks:write"
  | "staff:reviews:write"
  | "staff:exit"
  | "admissions:read"
  | "admissions:write"
  | "admissions:verify"
  | "admissions:export"
  | "admissions:settings"
  | "attendance:read"
  | "attendance:write"
  | "attendance:settings"
  | "attendance:calendar:write"
  | "fees:read"
  | "fees:write"
  | "exams:read"
  | "exams:write"
  | "notices:read"
  | "notices:write"
  | "resources:read"
  | "resources:write"
  | "leaderboard:read"
  | "leaderboard:write"
  | "leaderboard:settings"
  | "documents:read"
  | "documents:write"
  | "certificates:read"
  | "certificates:write"
  | "library:read"
  | "library:write"
  | "transport:read"
  | "transport:write"
  | "settings:read"
  | "settings:write"
  | "reports:view"
  | "audit:view";

const ADMIN_PERMISSIONS: readonly Permission[] = [
  "users:read",
  "users:write",
  "students:read",
  "students:write",
  "students:promote",
  "students:transfer",
  "students:export",
  "students:settings",
  "parents:read",
  "parents:write",
  "parents:link",
  "parents:portal",
  "parents:communicate",
  "parents:export",
  "academics:read",
  "academics:write",
  "academics:settings",
  "teachers:read",
  "teachers:write",
  "teachers:assign",
  "teachers:portal",
  "teachers:export",
  "staff:read",
  "staff:write",
  "staff:portal",
  "staff:attendance:write",
  "staff:leave:approve",
  "staff:payroll:read",
  "staff:payroll:write",
  "staff:payroll:approve",
  "staff:export",
  "staff:tasks:write",
  "staff:reviews:write",
  "staff:exit",
  "admissions:read",
  "admissions:write",
  "admissions:verify",
  "admissions:export",
  "admissions:settings",
  "attendance:read",
  "attendance:write",
  "attendance:settings",
  "attendance:calendar:write",
  "fees:read",
  "fees:write",
  "exams:read",
  "exams:write",
  "notices:read",
  "notices:write",
  "resources:read",
  "resources:write",
  "leaderboard:read",
  "leaderboard:write",
  "leaderboard:settings",
  "documents:read",
  "documents:write",
  "certificates:read",
  "certificates:write",
  "library:read",
  "library:write",
  "transport:read",
  "transport:write",
  "settings:read",
  "settings:write",
  "reports:view",
  "audit:view",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  PLATFORM_SUPER_ADMIN: ["schools:manage", ...ADMIN_PERMISSIONS],
  SCHOOL_ADMIN: ADMIN_PERMISSIONS,
  PRINCIPAL: ADMIN_PERMISSIONS,
  TEACHER: [
    "students:read",
    "parents:read",
    "parents:communicate",
    "academics:read",
    "teachers:read",
    "staff:read",
    "attendance:read",
    "attendance:write",
    "exams:read",
    "exams:write",
    "notices:read",
    "resources:read",
    "resources:write",
    "leaderboard:read",
    "leaderboard:write",
    "documents:read",
    "certificates:read",
    "library:read",
    "transport:read",
    "reports:view",
  ],
  ACCOUNTANT: [
    "students:read",
    "parents:read",
    "parents:export",
    "academics:read",
    "teachers:read",
    "staff:read",
    "staff:payroll:read",
    "staff:payroll:write",
    "staff:export",
    "fees:read",
    "fees:write",
    "notices:read",
    "resources:read",
    "leaderboard:read",
    "documents:read",
    "certificates:read",
    "library:read",
    "transport:read",
    "reports:view",
  ],
  STAFF: [
    "students:read",
    "parents:read",
    "parents:write",
    "parents:link",
    "parents:communicate",
    "academics:read",
    "academics:write",
    "teachers:read",
    "teachers:write",
    "teachers:assign",
    "staff:read",
    "staff:write",
    "staff:attendance:write",
    "staff:tasks:write",
    "staff:export",
    "admissions:read",
    "admissions:write",
    "admissions:verify",
    "attendance:read",
    "fees:read",
    "fees:write",
    "notices:read",
    "notices:write",
    "resources:read",
    "resources:write",
    "leaderboard:read",
    "documents:read",
    "documents:write",
    "certificates:read",
    "certificates:write",
    "library:read",
    "library:write",
    "transport:read",
    "transport:write",
    "settings:read",
    "reports:view",
  ],
  DRIVER: ["notices:read", "transport:read"],
  STUDENT: ["attendance:read", "exams:read", "fees:read", "notices:read", "resources:read", "leaderboard:read", "documents:read", "certificates:read", "library:read", "transport:read"],
  GUARDIAN: ["parents:read", "attendance:read", "exams:read", "fees:read", "notices:read", "resources:read", "leaderboard:read", "documents:read", "certificates:read", "library:read", "transport:read"],
  PARENT: ["parents:read", "attendance:read", "exams:read", "fees:read", "notices:read", "resources:read", "leaderboard:read", "documents:read", "certificates:read", "library:read", "transport:read"],
};

export const ALL_SCHOOL_PERMISSIONS: readonly Permission[] = [
  ...ADMIN_PERMISSIONS,
];

export type ConfigurableRole =
  | "PRINCIPAL"
  | "TEACHER"
  | "ACCOUNTANT"
  | "STAFF"
  | "STUDENT"
  | "GUARDIAN"
  | "PARENT";

export const CONFIGURABLE_ROLES: readonly ConfigurableRole[] = [
  "PRINCIPAL",
  "TEACHER",
  "ACCOUNTANT",
  "STAFF",
  "STUDENT",
  "GUARDIAN",
  "PARENT",
];

const PRIVILEGED_FORBIDDEN_FOR_STUDENTS_PARENTS = new Set<Permission>([
  "schools:manage",
  "users:read",
  "users:write",
  "settings:read",
  "settings:write",
  "audit:view",
  "fees:write",
  "students:write",
  "students:promote",
  "students:transfer",
  "teachers:write",
  "teachers:assign",
  "staff:write",
  "staff:payroll:read",
  "staff:payroll:write",
  "staff:payroll:approve",
  "admissions:write",
  "admissions:verify",
  "notices:write",
  "resources:write",
  "documents:write",
  "certificates:write",
  "library:write",
  "transport:write",
  "exams:write",
  "attendance:write",
  "attendance:settings",
  "attendance:calendar:write",
]);

export function sanitizePermissionsForRole(
  role: string,
  requested: readonly Permission[],
): Permission[] {
  const validSet = new Set<Permission>(ALL_SCHOOL_PERMISSIONS);
  const upper = role.toUpperCase();
  const isPortalLearner = upper === "STUDENT" || upper === "GUARDIAN" || upper === "PARENT";
  return Array.from(
    new Set(
      requested.filter(
        (p) =>
          validSet.has(p) &&
          (!isPortalLearner || !PRIVILEGED_FORBIDDEN_FOR_STUDENTS_PARENTS.has(p)),
      ),
    ),
  );
}

const globalForRoleOverrides = globalThis as unknown as {
  __scholonixSchoolRoleOverrides?: Record<string, Partial<Record<ConfigurableRole, Permission[]>>>;
};

export function setSchoolRoleOverridesCache(
  schoolId: string,
  overrides: Partial<Record<ConfigurableRole, Permission[]>>,
): void {
  if (!globalForRoleOverrides.__scholonixSchoolRoleOverrides) {
    globalForRoleOverrides.__scholonixSchoolRoleOverrides = {};
  }
  globalForRoleOverrides.__scholonixSchoolRoleOverrides[schoolId] = overrides;
}

export function getEffectivePermissionsForSchoolRole(
  schoolId: string | null | undefined,
  role: Role | string,
): readonly Permission[] {
  const upper = String(role || "").toUpperCase() as Role;
  if (upper === "PLATFORM_SUPER_ADMIN") {
    return ["schools:manage", ...ADMIN_PERMISSIONS];
  }
  if (upper === "SCHOOL_ADMIN") {
    return ADMIN_PERMISSIONS;
  }
  if (schoolId && CONFIGURABLE_ROLES.includes(upper as ConfigurableRole)) {
    const custom =
      globalForRoleOverrides.__scholonixSchoolRoleOverrides?.[schoolId]?.[
        upper as ConfigurableRole
      ];
    if (Array.isArray(custom)) {
      return sanitizePermissionsForRole(upper, custom);
    }
  }
  return ROLE_PERMISSIONS[upper] ?? [];
}

export interface AuthUser {
  id: string;
  role: Role | string;
  schoolId?: string | null;
  isSuperAdmin?: boolean;
}

/**
 * Checks whether an authenticated user has the specified permission
 * (respecting per-school configurable role permission overrides).
 */
export function hasPermission(user: AuthUser, permission: Permission): boolean {
  if (user.isSuperAdmin || user.role === "PLATFORM_SUPER_ADMIN") {
    return true;
  }
  const permissions = getEffectivePermissionsForSchoolRole(user.schoolId, user.role);
  return permissions.includes(permission);
}

/**
 * Asserts that the authenticated user possesses the required permission.
 * Throws AuthorizationError if permission is denied.
 */
export function authorize(user: AuthUser, permission: Permission): void {
  if (!hasPermission(user, permission)) {
    throw new AuthorizationError(`Action requires '${permission}' permission.`);
  }
}
