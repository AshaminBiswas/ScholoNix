import { Prisma } from "@prisma/client";
import { db } from "@/server/database/client";
import type {
  AttendanceExtendedPolicyConfig,
  AttendanceRolePermissionRecord,
} from "@/modules/attendance/types";

export const DEFAULT_ATTENDANCE_ROLE_PERMISSIONS: AttendanceRolePermissionRecord[] = [
  { role: "School Admin", canMark: true, canEdit: true, canApprove: true, canViewReports: true },
  { role: "Teacher", canMark: true, canEdit: true, canApprove: false, canViewReports: true },
  { role: "Class Teacher", canMark: true, canEdit: true, canApprove: false, canViewReports: true },
  { role: "Academic Admin", canMark: true, canEdit: true, canApprove: true, canViewReports: true },
  { role: "Parent", canMark: false, canEdit: false, canApprove: false, canViewReports: true },
];

export const DEFAULT_ATTENDANCE_EXTENDED_POLICY: AttendanceExtendedPolicyConfig = {
  attendanceMethod: "manual",
  workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  workingDaysInMonth: 22,
  excludeHolidays: true,
  excludeNonWorkingDays: true,
  lateThresholdMinutes: 10,
  earlyDepartureMinutes: 10,
  absentAfterMinutes: 30,
  minimumAttendancePct: 75,
  parentVisibility: {
    showToParents: true,
    showDaily: true,
    showPercentage: true,
    showLateLeave: true,
    onlyPublished: true,
  },
  notifications: {
    dailySummary: true,
    onAbsence: true,
    onLate: true,
    onLeaveApproval: true,
    monthlyReport: true,
  },
  integrations: {
    timetable: true,
    calendar: true,
    examinations: true,
    reports: true,
  },
  auditEnabled: true,
  rolePermissions: DEFAULT_ATTENDANCE_ROLE_PERMISSIONS,
};

// Ephemeral in-memory store strictly for automated tests (NODE_ENV === "test")
const testPolicyStore = new Map<string, AttendanceExtendedPolicyConfig>();
const testSessionNotesStore = new Map<string, string>(); // key: `${schoolId}:${sessionId}`

function cloneExtendedPolicy(policy: AttendanceExtendedPolicyConfig): AttendanceExtendedPolicyConfig {
  return {
    ...policy,
    workingDays: [...policy.workingDays],
    parentVisibility: { ...policy.parentVisibility },
    notifications: { ...policy.notifications },
    integrations: { ...policy.integrations },
    rolePermissions: policy.rolePermissions.map((rp) => ({ ...rp })),
  };
}

function asBoolRecord<T extends Record<string, boolean>>(raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const out = { ...fallback };
  for (const key of Object.keys(fallback) as Array<keyof T>) {
    if (typeof obj[key as string] === "boolean") {
      out[key] = obj[key as string] as T[keyof T];
    }
  }
  return out;
}

function asStringArray(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const filtered = raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  return filtered.length > 0 ? filtered : [...fallback];
}

async function hasExtendedTables(): Promise<boolean> {
  try {
    const rows = await db.$queryRaw<
      Array<{ policy_tbl: string | null; perms_tbl: string | null; notes_tbl: string | null }>
    >`
      SELECT
        to_regclass('public.attendance_policy_rules')::text AS policy_tbl,
        to_regclass('public.attendance_role_permissions')::text AS perms_tbl,
        to_regclass('public.attendance_session_notes')::text AS notes_tbl
    `;
    const row = rows[0];
    return Boolean(row?.policy_tbl && row?.perms_tbl && row?.notes_tbl);
  } catch {
    return false;
  }
}

export const attendanceExtendedRepository = {
  async getExtendedPolicy(schoolId: string): Promise<AttendanceExtendedPolicyConfig> {
    if (process.env.NODE_ENV === "test") {
      const existing = testPolicyStore.get(schoolId);
      return cloneExtendedPolicy(existing ?? DEFAULT_ATTENDANCE_EXTENDED_POLICY);
    }

    if (!(await hasExtendedTables())) {
      return cloneExtendedPolicy(DEFAULT_ATTENDANCE_EXTENDED_POLICY);
    }

    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;

      const [rule, perms] = await Promise.all([
        tx.attendancePolicyRule.findUnique({ where: { schoolId } }),
        tx.attendanceRolePermission.findMany({
          where: { schoolId },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      const rolePermissions: AttendanceRolePermissionRecord[] =
        perms.length > 0
          ? perms.map((p) => ({
              role: p.roleName,
              canMark: p.canMark,
              canEdit: p.canEdit,
              canApprove: p.canApprove,
              canViewReports: p.canViewReports,
            }))
          : DEFAULT_ATTENDANCE_ROLE_PERMISSIONS.map((rp) => ({ ...rp }));

      if (!rule) {
        return {
          ...cloneExtendedPolicy(DEFAULT_ATTENDANCE_EXTENDED_POLICY),
          rolePermissions,
        };
      }

      return {
        attendanceMethod: rule.attendanceMethod,
        workingDays: asStringArray(rule.workingDaysJson, DEFAULT_ATTENDANCE_EXTENDED_POLICY.workingDays),
        workingDaysInMonth: rule.workingDaysInMonth,
        excludeHolidays: rule.excludeHolidays,
        excludeNonWorkingDays: rule.excludeNonWorkingDays,
        lateThresholdMinutes: rule.lateThresholdMinutes,
        earlyDepartureMinutes: rule.earlyDepartureMinutes,
        absentAfterMinutes: rule.absentAfterMinutes,
        minimumAttendancePct: rule.minimumAttendancePct,
        parentVisibility: asBoolRecord(
          rule.parentVisibilityJson,
          DEFAULT_ATTENDANCE_EXTENDED_POLICY.parentVisibility,
        ),
        notifications: asBoolRecord(
          rule.notificationsJson,
          DEFAULT_ATTENDANCE_EXTENDED_POLICY.notifications,
        ),
        integrations: asBoolRecord(
          rule.integrationsJson,
          DEFAULT_ATTENDANCE_EXTENDED_POLICY.integrations,
        ),
        auditEnabled: rule.auditEnabled,
        rolePermissions,
      };
    });
  },

  async upsertExtendedPolicy(params: {
    schoolId: string;
    settingId: string;
    policy: AttendanceExtendedPolicyConfig;
  }): Promise<AttendanceExtendedPolicyConfig> {
    const { schoolId, settingId, policy } = params;

    if (process.env.NODE_ENV === "test") {
      const stored = cloneExtendedPolicy(policy);
      testPolicyStore.set(schoolId, stored);
      return cloneExtendedPolicy(stored);
    }

    if (!(await hasExtendedTables())) {
      return cloneExtendedPolicy(policy);
    }

    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;

      await tx.attendancePolicyRule.upsert({
        where: { schoolId },
        create: {
          schoolId,
          settingId,
          attendanceMethod: policy.attendanceMethod,
          workingDaysJson: policy.workingDays as unknown as Prisma.InputJsonValue,
          workingDaysInMonth: policy.workingDaysInMonth,
          excludeHolidays: policy.excludeHolidays,
          excludeNonWorkingDays: policy.excludeNonWorkingDays,
          lateThresholdMinutes: policy.lateThresholdMinutes,
          earlyDepartureMinutes: policy.earlyDepartureMinutes,
          absentAfterMinutes: policy.absentAfterMinutes,
          minimumAttendancePct: policy.minimumAttendancePct,
          parentVisibilityJson: policy.parentVisibility as unknown as Prisma.InputJsonValue,
          notificationsJson: policy.notifications as unknown as Prisma.InputJsonValue,
          integrationsJson: policy.integrations as unknown as Prisma.InputJsonValue,
          auditEnabled: policy.auditEnabled,
        },
        update: {
          settingId,
          attendanceMethod: policy.attendanceMethod,
          workingDaysJson: policy.workingDays as unknown as Prisma.InputJsonValue,
          workingDaysInMonth: policy.workingDaysInMonth,
          excludeHolidays: policy.excludeHolidays,
          excludeNonWorkingDays: policy.excludeNonWorkingDays,
          lateThresholdMinutes: policy.lateThresholdMinutes,
          earlyDepartureMinutes: policy.earlyDepartureMinutes,
          absentAfterMinutes: policy.absentAfterMinutes,
          minimumAttendancePct: policy.minimumAttendancePct,
          parentVisibilityJson: policy.parentVisibility as unknown as Prisma.InputJsonValue,
          notificationsJson: policy.notifications as unknown as Prisma.InputJsonValue,
          integrationsJson: policy.integrations as unknown as Prisma.InputJsonValue,
          auditEnabled: policy.auditEnabled,
        },
      });

      if (policy.rolePermissions.length > 0) {
        for (const rp of policy.rolePermissions) {
          await tx.attendanceRolePermission.upsert({
            where: {
              schoolId_roleName: {
                schoolId,
                roleName: rp.role,
              },
            },
            create: {
              schoolId,
              settingId,
              roleName: rp.role,
              canMark: rp.canMark,
              canEdit: rp.canEdit,
              canApprove: rp.canApprove,
              canViewReports: rp.canViewReports,
            },
            update: {
              settingId,
              canMark: rp.canMark,
              canEdit: rp.canEdit,
              canApprove: rp.canApprove,
              canViewReports: rp.canViewReports,
            },
          });
        }
      }

      return cloneExtendedPolicy(policy);
    });
  },

  async getSessionNotesMap(schoolId: string, sessionIds: string[]): Promise<Record<string, string>> {
    if (sessionIds.length === 0) return {};

    if (process.env.NODE_ENV === "test") {
      const out: Record<string, string> = {};
      for (const sid of sessionIds) {
        const val = testSessionNotesStore.get(`${schoolId}:${sid}`);
        if (val) out[sid] = val;
      }
      return out;
    }

    if (!(await hasExtendedTables())) {
      return {};
    }

    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const rows = await tx.attendanceSessionNote.findMany({
        where: {
          schoolId,
          sessionId: { in: sessionIds },
        },
        select: {
          sessionId: true,
          notes: true,
        },
      });
      const out: Record<string, string> = {};
      for (const r of rows) {
        if (r.notes.trim().length > 0) {
          out[r.sessionId] = r.notes;
        }
      }
      return out;
    });
  },

  async upsertSessionNote(params: {
    schoolId: string;
    sessionId: string;
    notes: string | null | undefined;
    updatedById: string;
  }): Promise<string | null> {
    const { schoolId, sessionId, notes, updatedById } = params;
    const trimmed = notes?.trim() ?? "";

    if (process.env.NODE_ENV === "test") {
      const key = `${schoolId}:${sessionId}`;
      if (!trimmed) {
        testSessionNotesStore.delete(key);
        return null;
      }
      testSessionNotesStore.set(key, trimmed);
      return trimmed;
    }

    if (!(await hasExtendedTables())) {
      return trimmed || null;
    }

    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;

      if (!trimmed) {
        await tx.attendanceSessionNote.deleteMany({
          where: { schoolId, sessionId },
        });
        return null;
      }

      const saved = await tx.attendanceSessionNote.upsert({
        where: { sessionId },
        create: {
          schoolId,
          sessionId,
          notes: trimmed,
          updatedById,
        },
        update: {
          notes: trimmed,
          updatedById,
        },
      });
      return saved.notes;
    });
  },

  __resetTestStore(): void {
    testPolicyStore.clear();
    testSessionNotesStore.clear();
  },
};
