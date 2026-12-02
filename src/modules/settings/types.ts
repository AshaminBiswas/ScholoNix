import type { AcademicWorkingDaysConfig } from "@/modules/academics/calendar-utils";
import type { GradingScaleConfig } from "@/modules/exams/types";

export interface SchoolProfileSettings {
  id: string;
  name: string;
  slug: string;
  code: string;
  category: string;
  affiliationBoard: string;
  govtRegistrationNo: string | null;
  udiseCode: string | null;
  contactPhone: string;
  contactEmail: string | null;
  website: string | null;
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
  logoUrl: string | null;
}

export interface AcademicDefaultSettings {
  currentAcademicYear: string;
  attendanceGraceMinutes: number;
  minimumAttendancePct: number;
  workingDaysConfig: AcademicWorkingDaysConfig;
}

export interface SecurityAuditSummaryItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface RolePermissionMatrixEntry {
  role: string;
  permissions: string[];
  defaultPermissions: string[];
  isCustomized: boolean;
}

export interface SchoolAccountLifecycleUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

export interface SchoolSettingsWorkspaceSnapshot {
  schoolId: string;
  schoolSlug: string;
  viewerRole: string;
  canEditSettings: boolean;
  canManageUsersAndRbac: boolean;
  canViewAudit: boolean;
  schoolProfile: SchoolProfileSettings;
  academicDefaults: AcademicDefaultSettings;
  gradingScale: GradingScaleConfig;
  rolePermissionsMatrix: RolePermissionMatrixEntry[];
  availablePermissions: string[];
  schoolUsers: SchoolAccountLifecycleUser[];
  securityPosture: {
    tenantIsolation: string;
    sessionCookiePolicy: string;
    rbacEnforced: boolean;
    auditTrailEnabled: boolean;
    recentAuditEvents: SecurityAuditSummaryItem[];
  };
}
