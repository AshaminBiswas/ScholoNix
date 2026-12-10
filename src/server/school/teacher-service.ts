import "server-only";
import { authorize } from "@/server/authorization/permissions";
import { generateTemporaryPassword } from "@/server/security/crypto";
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
import { teacherDirectoryStore } from "./teacher-directory-store";
import { academicStructureStore } from "./academic-structure-store";
import type { UploadTeacherDocumentInput } from "@/modules/teachers/document-schemas";
import type { TeacherDocumentSummary } from "@/modules/teachers/types";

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
    const [teacher, meta, structure] = await Promise.all([
      teacherRepository.getTeacherById(actor.schoolId, teacherId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      }),
      teacherDirectoryStore.getTeacherMetadata(actor.schoolId, teacherId),
      academicStructureStore.getState(actor.schoolId),
    ]);

    const normalizedTeacherName = teacher.fullName.trim().toLowerCase();
    const allocationKeys = new Set(
      teacher.allocations.map(
        (a) =>
          `${a.className.trim().toLowerCase()}::${a.sectionName.trim().toLowerCase()}::${(a.subjectName ?? "").trim().toLowerCase()}`,
      ),
    );
    const timetableSlots = structure.timetable.slots
      .filter((slot) => {
        if (slot.teacherName && slot.teacherName.trim().toLowerCase() === normalizedTeacherName) {
          return true;
        }
        const key = `${slot.className.trim().toLowerCase()}::${slot.sectionName.trim().toLowerCase()}::${slot.subjectName.trim().toLowerCase()}`;
        return allocationKeys.has(key);
      })
      .map((slot) => ({
        id: slot.id,
        className: slot.className,
        sectionName: slot.sectionName,
        dayOfWeek: slot.dayOfWeek,
        periodNumber: slot.periodNumber,
        startTime: slot.startTime,
        endTime: slot.endTime,
        subjectName: slot.subjectName,
        roomNumber: slot.roomNumber,
      }));

    return {
      ...teacher,
      documents: meta.documents,
      employmentDetails: meta.employmentDetails,
      timetableSlots,
    };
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

    if (input.profileDetails) {
      await teacherDirectoryStore.saveEmploymentDetails(actor.schoolId, teacher.id, {
        employmentType: input.profileDetails.employmentType ?? null,
        specialization: input.profileDetails.specialization ?? null,
        institution: input.profileDetails.institution ?? null,
        yearOfPassing: input.profileDetails.yearOfPassing ?? null,
        percentageOrCgpa: input.profileDetails.percentageOrCgpa ?? null,
        workLocation: input.profileDetails.workLocation ?? null,
        previousOrganization: input.profileDetails.previousOrganization ?? null,
        teacherRole: input.profileDetails.teacherRole ?? null,
        hodDepartment: input.profileDetails.hodDepartment ?? null,
        timetableGroup: input.profileDetails.timetableGroup ?? null,
      });
    }

    let finalTeacher = teacher;
    if ((teacher.phone || teacher.email) && teacher.portalStatus !== "ACTIVE") {
      try {
        const autoPassword = generateTemporaryPassword();
        finalTeacher = await teacherRepository.updatePortalAccess(
          actor.schoolId,
          teacher.id,
          "ACTIVATE",
          {
            asPlatformAdmin: isPlatformRole(actor.role),
            password: autoPassword,
          },
        );
      } catch (portalErr) {
        logger.warn(
          { err: portalErr, schoolId: actor.schoolId, teacherId: teacher.id },
          "Auto-provisioning teacher portal account failed",
        );
      }
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_CREATED",
      entityType: "teachers",
      entityId: finalTeacher.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        employeeCode: finalTeacher.employeeCode,
        fullName: finalTeacher.fullName,
        department: finalTeacher.department,
        portalStatus: finalTeacher.portalStatus,
      },
    });

    return finalTeacher;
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
    password?: string,
  ): Promise<TeacherRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:portal",
    );
    const teacher = await teacherRepository.updatePortalAccess(actor.schoolId, teacherId, action, {
      asPlatformAdmin: isPlatformRole(actor.role),
      password,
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

  async listTeacherDocuments(
    actor: TeacherActorContext,
    teacherId: string,
  ): Promise<TeacherDocumentSummary[]> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:read",
    );
    await teacherRepository.getTeacherById(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    return teacherDirectoryStore.listDocuments(actor.schoolId, teacherId);
  },

  async getTeacherDocumentBinary(
    actor: TeacherActorContext,
    teacherId: string,
    documentId: string,
  ) {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:read",
    );
    await teacherRepository.getTeacherById(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    return teacherDirectoryStore.getDocumentBinary(actor.schoolId, teacherId, documentId);
  },

  async uploadTeacherDocument(
    actor: TeacherActorContext,
    teacherId: string,
    input: UploadTeacherDocumentInput,
  ): Promise<TeacherDocumentSummary> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:write",
    );
    await teacherRepository.getTeacherById(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    const doc = await teacherDirectoryStore.uploadDocument({
      schoolId: actor.schoolId,
      teacherId,
      uploadedByName: actor.userName,
      input,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_DOCUMENT_UPLOADED",
      entityType: "teacher_documents",
      entityId: doc.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { teacherId, category: doc.category, fileName: doc.fileName },
    });
    return doc;
  },

  async deleteTeacherDocument(
    actor: TeacherActorContext,
    teacherId: string,
    documentId: string,
  ): Promise<void> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "teachers:write",
    );
    await teacherRepository.getTeacherById(actor.schoolId, teacherId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    await teacherDirectoryStore.deleteDocument(actor.schoolId, teacherId, documentId);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_DOCUMENT_DELETED",
      entityType: "teacher_documents",
      entityId: documentId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { teacherId },
    });
  },
};
