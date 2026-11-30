import "server-only";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import {
  computeTeacherAnalytics,
  filterAndSortTeachers,
} from "@/modules/teachers/analytics";
import type {
  TeacherDashboardAnalytics,
  TeacherFilterParams,
  TeacherGuardianLinkRecord,
  TeacherRecord,
  TeacherStudentLinkRecord,
  TeacherWorkspaceSnapshot,
} from "@/modules/teachers/types";
import type {
  AssignTeacherAllocationsInput,
  CreateTeacherInput,
  TeacherLinkStudentParentInput,
  TeacherPortalActionInput,
  TeacherUnlinkInput,
  UpdateTeacherInput,
} from "@/modules/teachers/schemas";
import { teacherRepository } from "./teacher-repository";

export interface TeacherActorContext {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isPlatformRole(role: string): boolean {
  return (
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "OPERATIONS" ||
    role === "BILLING_MANAGER" ||
    role === "SUPPORT_AGENT"
  );
}

export const teacherService = {
  async getDashboardData(
    actor: TeacherActorContext,
    filters?: TeacherFilterParams,
  ): Promise<{
    snapshot: TeacherWorkspaceSnapshot;
    analytics: TeacherDashboardAnalytics;
    filteredTeachers: TeacherRecord[];
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:read",
    );
    const snapshot = await teacherRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    const analytics = computeTeacherAnalytics(snapshot.teachers);
    const filteredTeachers = filterAndSortTeachers(snapshot.teachers, filters);

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        totalTeachers: snapshot.teachers.length,
      },
      "Teachers workspace loaded",
    );

    return { snapshot, analytics, filteredTeachers };
  },

  async getTeacherDetail(actor: TeacherActorContext, teacherId: string): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:read",
    );
    return teacherRepository.getTeacherById(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
  },

  async createTeacher(
    actor: TeacherActorContext,
    input: CreateTeacherInput,
  ): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:write",
    );
    const teacher = await teacherRepository.createTeacher(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_CREATED",
      entityType: "teachers",
      entityId: teacher.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        employeeCode: teacher.employeeCode,
        fullName: teacher.fullName,
        department: teacher.department,
      },
    });

    return teacher;
  },

  async updateTeacher(
    actor: TeacherActorContext,
    teacherId: string,
    input: UpdateTeacherInput,
  ): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:write",
    );
    const teacher = await teacherRepository.updateTeacher(actor.schoolId, teacherId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.status === "ARCHIVED" ? "TEACHER_ARCHIVED" : "TEACHER_UPDATED",
      entityType: "teachers",
      entityId: teacher.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { status: teacher.status, department: teacher.department },
    });

    return teacher;
  },

  async assignAllocations(
    actor: TeacherActorContext,
    teacherId: string,
    input: AssignTeacherAllocationsInput,
  ): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:assign",
    );
    const teacher = await teacherRepository.assignAllocations(actor.schoolId, teacherId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_ASSIGNED",
      entityType: "teachers",
      entityId: teacher.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { allocationsCount: teacher.allocations.length },
    });

    return teacher;
  },

  async updatePortalAccess(
    actor: TeacherActorContext,
    teacherId: string,
    action: TeacherPortalActionInput["action"],
  ): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:portal",
    );
    const teacher = await teacherRepository.updatePortalAccess(actor.schoolId, teacherId, action, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_PORTAL_UPDATED",
      entityType: "teachers",
      entityId: teacher.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { action, portalStatus: teacher.portalStatus },
    });

    return teacher;
  },

  async getTeacherLinks(
    actor: TeacherActorContext,
    teacherId: string,
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:read",
    );
    return teacherRepository.getTeacherLinks(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
  },

  async linkTeacherToStudentAndParent(
    actor: TeacherActorContext,
    teacherId: string,
    input: TeacherLinkStudentParentInput,
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:assign",
    );
    const links = await teacherRepository.linkTeacherToStudentAndParent(
      actor.schoolId,
      teacherId,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_STUDENT_PARENT_LINKED",
      entityType: "teacher_student_links",
      entityId: teacherId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        studentId: input.studentId ?? null,
        guardianId: input.guardianId ?? null,
        relationType: input.relationType,
      },
    });

    return links;
  },

  async unlinkTeacherLink(
    actor: TeacherActorContext,
    teacherId: string,
    input: TeacherUnlinkInput,
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:assign",
    );
    const links = await teacherRepository.unlinkTeacherLink(
      actor.schoolId,
      teacherId,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_STUDENT_PARENT_UNLINKED",
      entityType: input.linkType === "student" ? "teacher_student_links" : "teacher_guardian_links",
      entityId: input.linkId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { teacherId, linkType: input.linkType },
    });

    return links;
  },

  async assertExportAuthorized(actor: TeacherActorContext, exportedCount: number): Promise<void> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:export",
    );
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_EXPORTED",
      entityType: "teachers",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { exportedCount },
    });
  },
};
