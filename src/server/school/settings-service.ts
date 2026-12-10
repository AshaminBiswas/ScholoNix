import "server-only";
import { randomBytes } from "crypto";
import {
  ALL_SCHOOL_PERMISSIONS,
  authorize,
  hasPermission,
  type Permission,
} from "@/server/authorization/permissions";
import { rolePermissionsStore } from "@/server/authorization/role-permissions-store";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import { examsService } from "@/server/school/exams-service";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  getRecentInMemoryAuditEntries,
  logAuditEvent,
} from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { hashPassword } from "@/server/security/crypto";
import { DEFAULT_WORKING_DAYS_CONFIG } from "@/modules/academics/calendar-utils";
import type {
  SchoolSettingsWorkspaceSnapshot,
  SecurityAuditSummaryItem,
} from "@/modules/settings/types";
import type { SettingsActionInput } from "@/modules/settings/schemas";
import {
  isMinorStudentRestricted,
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";
import { settingsStore } from "./settings-store";

export interface SettingsActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

export async function listRecentTenantAuditEvents(
  schoolId: string,
  filters?: { action?: string; entityType?: string; limit?: number },
): Promise<SecurityAuditSummaryItem[]> {
  const limit = Math.min(Math.max(filters?.limit ?? 20, 1), 100);
  const actionFilter = filters?.action?.trim().toUpperCase() || "";
  const entityFilter = filters?.entityType?.trim().toLowerCase() || "";

  if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
    try {
      const rows = await db.auditLog.findMany({
        where: {
          schoolId,
          ...(actionFilter ? { action: { contains: actionFilter, mode: "insensitive" } } : {}),
          ...(entityFilter ? { entityType: { contains: entityFilter, mode: "insensitive" } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          actorId: true,
          ipAddress: true,
          createdAt: true,
        },
      });
      return rows.map((r) => ({
        id: r.id,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId ?? "system",
        actorId: r.actorId ?? null,
        ipAddress: r.ipAddress ?? null,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fallback to in-memory ring buffer below
    }
  }

  return getRecentInMemoryAuditEntries()
    .filter((entry) => {
      if (entry.schoolId !== schoolId) return false;
      if (actionFilter && !entry.action.toUpperCase().includes(actionFilter)) return false;
      if (entityFilter && !entry.entityType.toLowerCase().includes(entityFilter)) return false;
      return true;
    })
    .slice(0, limit)
    .map((entry) => ({
      id: entry.id,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      actorId: entry.actorId,
      ipAddress: entry.ipAddress,
      createdAt: entry.createdAt,
    }));
}

export const settingsService = {
  async queryAuditTrail(
    actor: SettingsActorContext,
    filters?: { action?: string; entityType?: string; limit?: number },
  ): Promise<SecurityAuditSummaryItem[]> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "audit:view",
    );
    return listRecentTenantAuditEvents(actor.schoolId, filters);
  },

  async getWorkspace(actor: SettingsActorContext): Promise<SchoolSettingsWorkspaceSnapshot> {
    const authActor = { id: actor.userId, role: actor.role, schoolId: actor.schoolId };
    authorize(authActor, "settings:read");

    const canEditSettings = hasPermission(authActor, "settings:write");
    const canManageUsersAndRbac =
      hasPermission(authActor, "users:write") && hasPermission(authActor, "settings:write");
    const canViewAudit = hasPermission(authActor, "audit:view");
    const canReadUsers = hasPermission(authActor, "users:read");

    const [
      school,
      structure,
      academicDefaults,
      examsWs,
      auditEvents,
      rolePermissionsMatrix,
      schoolUsers,
    ] = await Promise.all([
      authRepository.findSchoolById(actor.schoolId),
      academicStructureStore.getState(actor.schoolId).catch(() => null),
      settingsStore.getAcademicDefaults(actor.schoolId),
      examsService.getWorkspace(actor),
      canViewAudit ? listRecentTenantAuditEvents(actor.schoolId) : Promise.resolve([]),
      canManageUsersAndRbac ? rolePermissionsStore.getMatrixView(actor.schoolId) : Promise.resolve([]),
      canReadUsers
        ? platformRepository.listSchoolUsers(actor.schoolId).catch(() => [])
        : Promise.resolve([]),
    ]);

    if (!school) {
      throw new NotFoundError("School tenant");
    }

    logger.info(
      { schoolId: actor.schoolId, actorId: actor.userId },
      "School settings workspace loaded",
    );

    return {
      schoolId: school.id,
      schoolSlug: school.slug,
      viewerRole: actor.role,
      canEditSettings,
      canManageUsersAndRbac,
      canViewAudit,
      schoolProfile: {
        id: school.id,
        name: school.name,
        slug: school.slug,
        code: school.code || "",
        category: school.category || "Co-Educational School",
        affiliationBoard: school.affiliationBoard || "CBSE",
        govtRegistrationNo: school.govtRegistrationNo ?? null,
        udiseCode: school.udiseCode ?? null,
        contactPhone: school.contactPhone ?? "",
        contactEmail: school.contactEmail ?? null,
        website: school.website ?? null,
        addressLine: school.addressLine ?? "",
        city: school.city ?? "",
        state: school.state ?? "",
        pinCode: school.pinCode ?? "",
        country: school.country || "India",
        logoUrl: school.logoUrl ?? null,
      },
      academicDefaults: {
        currentAcademicYear: academicDefaults.currentAcademicYear,
        attendanceGraceMinutes: academicDefaults.attendanceGraceMinutes,
        minimumAttendancePct: academicDefaults.minimumAttendancePct,
        workingDaysConfig: structure?.workingDaysConfig ?? { ...DEFAULT_WORKING_DAYS_CONFIG },
      },
      gradingScale: examsWs.gradingScale,
      rolePermissionsMatrix,
      availablePermissions: [...ALL_SCHOOL_PERMISSIONS],
      schoolUsers: schoolUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        emailVerified: u.emailVerified,
        phoneVerified: u.phoneVerified,
        createdAt: u.createdAt,
      })),
      securityPosture: {
        tenantIsolation: "PostgreSQL RLS (app.current_school_id) + API Tenant Middleware",
        sessionCookiePolicy: "HttpOnly · SameSite=Lax · Signed Session Token",
        rbacEnforced: true,
        auditTrailEnabled: true,
        recentAuditEvents: auditEvents,
      },
    };
  },

  async applyAction(
    actor: SettingsActorContext,
    input: SettingsActionInput,
  ): Promise<{
    snapshot: SchoolSettingsWorkspaceSnapshot;
    temporaryPassword?: string;
    resetUserName?: string;
  }> {
    const authActor = { id: actor.userId, role: actor.role, schoolId: actor.schoolId };
    authorize(authActor, "settings:write");

    if (input.action === "UPDATE_SCHOOL_PROFILE") {
      const updated = await authRepository.updateSchoolRecord(actor.schoolId, {
        name: input.name,
        category: input.category,
        affiliationBoard: input.affiliationBoard,
        govtRegistrationNo: input.govtRegistrationNo?.trim() || null,
        udiseCode: input.udiseCode?.trim() || null,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail?.trim() || null,
        website: input.website?.trim() || null,
        addressLine: input.addressLine,
        city: input.city,
        state: input.state,
        pinCode: input.pinCode,
        country: input.country,
        logoUrl: input.logoUrl?.trim() || null,
      });

      if (!updated) {
        throw new NotFoundError("School tenant");
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "SCHOOL_PROFILE_SETTINGS_UPDATED",
        entityType: "school",
        entityId: actor.schoolId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          name: updated.name,
          affiliationBoard: updated.affiliationBoard,
          city: updated.city,
          hasLogo: Boolean(updated.logoUrl),
        },
      });

      const snapshot = await this.getWorkspace({ ...actor, schoolName: updated.name });
      return { snapshot };
    }

    if (input.action === "UPDATE_ACADEMIC_DEFAULTS") {
      await Promise.all([
        settingsStore.saveAcademicDefaults(actor.schoolId, {
          currentAcademicYear: input.currentAcademicYear,
          attendanceGraceMinutes: input.attendanceGraceMinutes,
          minimumAttendancePct: input.minimumAttendancePct,
        }),
        academicStructureStore.saveWorkingDaysConfig(actor.schoolId, {
          workingWeekdays: input.workingWeekdays,
          alternateSaturdaysOff: input.alternateSaturdaysOff,
          periodsPerDay: input.periodsPerDay,
          periodDurationMinutes: input.periodDurationMinutes,
          schoolStartTime: input.schoolStartTime,
        }),
      ]);

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ACADEMIC_DEFAULT_SETTINGS_UPDATED",
        entityType: "school_settings",
        entityId: actor.schoolId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          currentAcademicYear: input.currentAcademicYear,
          minimumAttendancePct: input.minimumAttendancePct,
          periodsPerDay: input.periodsPerDay,
        },
      });

      const snapshot = await this.getWorkspace(actor);
      return { snapshot };
    }

    if (input.action === "UPDATE_GRADING_SCALE") {
      await examsService.applyAction(actor, {
        action: "UPDATE_GRADING_SCALE",
        roundingMode: input.roundingMode,
        overallPassPercentage: input.overallPassPercentage,
        bands: input.bands,
      });

      const snapshot = await this.getWorkspace(actor);
      return { snapshot };
    }

    if (input.action === "UPDATE_ROLE_PERMISSIONS") {
      authorize(authActor, "users:write");
      await rolePermissionsStore.saveRolePermissions(
        actor.schoolId,
        input.role,
        input.permissions as Permission[],
      );

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ROLE_PERMISSIONS_UPDATED",
        entityType: "rbac_matrix",
        entityId: input.role,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { targetRole: input.role, permissionsCount: input.permissions.length },
      });

      const snapshot = await this.getWorkspace(actor);
      return { snapshot };
    }

    if (input.action === "RESET_ROLE_PERMISSIONS") {
      authorize(authActor, "users:write");
      await rolePermissionsStore.resetToDefaults(actor.schoolId);

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ROLE_PERMISSIONS_RESET",
        entityType: "rbac_matrix",
        entityId: actor.schoolId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      const snapshot = await this.getWorkspace(actor);
      return { snapshot };
    }

    if (input.action === "CREATE_SCHOOL_USER") {
      authorize(authActor, "users:write");

      if (input.role === "STUDENT") {
        if (input.dateOfBirth && isMinorStudentRestricted(input.dateOfBirth)) {
          throw new ValidationError(MINOR_PORTAL_RESTRICTION_MESSAGE);
        }
        if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
          const cleanEmail = input.email?.trim().toLowerCase() || "";
          const cleanPhone = input.phone.trim();
          const matchedStudent = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
            return tx.student.findFirst({
              where: {
                schoolId: actor.schoolId,
                OR: [
                  ...(cleanPhone ? [{ phone: cleanPhone }] : []),
                  ...(cleanEmail ? [{ email: cleanEmail }] : []),
                ],
              },
              select: { dateOfBirth: true, currentGrade: true },
            });
          });
          if (
            matchedStudent &&
            isStudentPortalRestricted({
              dateOfBirth: matchedStudent.dateOfBirth,
              grade: matchedStudent.currentGrade,
            })
          ) {
            throw new ValidationError(MINOR_PORTAL_RESTRICTION_MESSAGE);
          }
        }
      }

      const created = await platformRepository.createSchoolUser(actor.schoolId, {
        name: input.name,
        email: input.email?.trim() || undefined,
        phone: input.phone.trim(),
        password: input.password,
        role: input.role,
        status: "ACTIVE",
        emailVerified: Boolean(input.email?.trim()),
        phoneVerified: true,
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "USER_ACCOUNT_CREATED",
        entityType: "User",
        entityId: created.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { role: created.role, status: created.status },
      });

      const snapshot = await this.getWorkspace(actor);
      return { snapshot };
    }

    if (input.action === "RESET_USER_PASSWORD") {
      authorize(authActor, "users:write");
      if (
        actor.role !== "SCHOOL_ADMIN" &&
        !["PLATFORM_ADMIN", "SUPER_ADMIN"].includes(actor.role)
      ) {
        throw new ValidationError("Only the School Super Admin can reset user passwords.");
      }

      const targetUser = await authRepository.findUserById(input.userId);
      if (!targetUser || targetUser.schoolId !== actor.schoolId) {
        throw new NotFoundError("School user");
      }

      const temporaryPassword =
        input.newPassword?.trim() || `Snx@${randomBytes(4).toString("hex")}`;
      const passwordHash = await hashPassword(temporaryPassword);
      await authRepository.updateUserPassword(targetUser.id, passwordHash);
      await authRepository.revokeAllUserSessions(targetUser.id);

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "SCHOOL_ADMIN_PASSWORD_RESET",
        entityType: "User",
        entityId: targetUser.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          targetRole: targetUser.role,
          targetName: targetUser.name,
        },
      });

      const snapshot = await this.getWorkspace(actor);
      return {
        snapshot,
        temporaryPassword,
        resetUserName: targetUser.name,
      };
    }

    // UPDATE_SCHOOL_USER (role / status lifecycle / session revocation)
    authorize(authActor, "users:write");
    if (input.userId === actor.userId) {
      if (input.status === "SUSPENDED" || input.status === "INACTIVE") {
        throw new ValidationError("You cannot suspend or deactivate your own active admin account.");
      }
      if (input.role && input.role !== "SCHOOL_ADMIN") {
        throw new ValidationError("You cannot downgrade your own administrative role.");
      }
    }

    if (input.role === "STUDENT" && process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const targetStudent = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
        return tx.student.findFirst({
          where: { schoolId: actor.schoolId, userId: input.userId },
          select: { dateOfBirth: true, currentGrade: true },
        });
      });
      if (
        targetStudent &&
        isStudentPortalRestricted({
          dateOfBirth: targetStudent.dateOfBirth,
          grade: targetStudent.currentGrade,
        })
      ) {
        throw new ValidationError(MINOR_PORTAL_RESTRICTION_MESSAGE);
      }
    }

    const updated = await platformRepository.updateSchoolUser(actor.schoolId, input.userId, {
      name: input.name,
      role: input.role,
      status: input.status,
      revokeSessions: input.revokeSessions,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action:
        input.revokeSessions && !input.role && !input.status
          ? "USER_SESSIONS_REVOKED"
          : input.status && !input.role
            ? "USER_ACCOUNT_STATUS_CHANGED"
            : "USER_ACCOUNT_UPDATED",
      entityType: "User",
      entityId: updated.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        role: updated.role,
        status: updated.status,
        revokeSessions: Boolean(input.revokeSessions),
      },
    });

    const snapshot = await this.getWorkspace(actor);
    return { snapshot };
  },
};
