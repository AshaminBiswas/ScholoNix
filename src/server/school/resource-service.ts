import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { academicsRepository } from "@/server/school/academics-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import {
  groupResourcesIntoFolders,
  isResourceVisibleToStudentOrParent,
} from "@/modules/resources/resource-utils";
import type {
  StudyResourceRecord,
  StudyResourcesWorkspaceSnapshot,
} from "@/modules/resources/types";
import type { ResourceActionInput } from "@/modules/resources/schemas";
import { resourceStore } from "./resource-store";
import { assertTenantScopedResourceKey, resourceStorage } from "./resource-storage";

export interface ResourceActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isResourceLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF"
  );
}

async function resolveAssignedClassesForActor(
  actor: ResourceActorContext,
): Promise<Array<{ className: string; sectionName?: string | null }>> {
  const upper = actor.role.toUpperCase();
  if (isResourceLeadership(upper)) return [];

  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upper === "TEACHER") {
    const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
    const teacher = snap?.teachers.find(
      (t) =>
        t.userId === actor.userId ||
        (actorEmail && t.email && t.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && t.phone && t.phone.trim() === actorPhone),
    );
    return (teacher?.allocations ?? []).map((a) => ({
      className: a.className,
      sectionName: a.sectionName || "A",
    }));
  }

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const stu = snap?.students.find(
      (s) =>
        (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.phone && s.phone.trim() === actorPhone),
    );
    return stu ? [{ className: stu.currentGrade, sectionName: stu.currentSection || "A" }] : [];
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    if (guardian && guardian.wards.length > 0) {
      return guardian.wards.map((w) => ({
        className: w.currentGrade,
        sectionName: w.currentSection || "A",
      }));
    }
    return (studentSnap?.students ?? [])
      .filter(
        (s) =>
          (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
          (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone),
      )
      .map((s) => ({ className: s.currentGrade, sectionName: s.currentSection || "A" }));
  }

  return [];
}

function assertTeacherCanTargetClass(params: {
  role: string;
  assignedClasses: Array<{ className: string; sectionName?: string | null }>;
  targetClassName: string;
}): void {
  if (params.role.toUpperCase() !== "TEACHER") return;
  if (params.assignedClasses.length === 0) return;

  const targetLower = params.targetClassName.trim().toLowerCase();
  const allowed = params.assignedClasses.some(
    (c) => c.className.trim().toLowerCase() === targetLower,
  );
  if (!allowed) {
    throw new AuthorizationError(
      `Forbidden: You can only upload or manage study materials for your assigned classes (${Array.from(
        new Set(params.assignedClasses.map((c) => c.className)),
      ).join(", ")}).`,
    );
  }
}

export const resourceService = {
  async getResourcesForPortalViewer(params: {
    schoolId: string;
    assignedClasses: Array<{ className: string; sectionName?: string | null }>;
  }): Promise<StudyResourceRecord[]> {
    const state = await resourceStore.getState(params.schoolId);
    return state.resources
      .filter((res) =>
        isResourceVisibleToStudentOrParent({
          resource: res,
          assignedClasses: params.assignedClasses,
        }),
      )
      .slice(0, 20);
  },

  async getWorkspace(actor: ResourceActorContext): Promise<StudyResourcesWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "resources:read",
    );

    const canManageAll = isResourceLeadership(actor.role);
    const canUpload =
      hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "resources:write") &&
      (canManageAll || actor.role.toUpperCase() === "TEACHER");

    const [state, acadSnap, assignedClasses] = await Promise.all([
      resourceStore.getState(actor.schoolId),
      academicsRepository.getSnapshot(actor.schoolId).catch(() => null),
      resolveAssignedClassesForActor(actor),
    ]);

    const upperRole = actor.role.toUpperCase();
    const visibleResources = state.resources.filter((res) => {
      if (canManageAll) return true;
      if (upperRole === "TEACHER") {
        if (res.status !== "ACTIVE") return false;
        if (res.uploadedByUserId === actor.userId) return true;
        if (assignedClasses.length === 0) return true;
        return assignedClasses.some(
          (c) => c.className.trim().toLowerCase() === res.className.trim().toLowerCase(),
        );
      }
      return isResourceVisibleToStudentOrParent({
        resource: res,
        assignedClasses,
      });
    });

    const folders = groupResourcesIntoFolders(visibleResources);

    const availableClasses =
      acadSnap && acadSnap.classes.length > 0
        ? acadSnap.classes.map((c) => ({
            name: c.name,
            sections: c.sections.length > 0 ? c.sections.map((s) => s.name) : ["A", "B"],
          }))
        : [
            { name: "Class I", sections: ["A", "B"] },
            { name: "Class II", sections: ["A", "B"] },
            { name: "Class III", sections: ["A", "B"] },
            { name: "Class IV", sections: ["A", "B"] },
            { name: "Class V", sections: ["A", "B"] },
            { name: "Class VI", sections: ["A", "B"] },
            { name: "Class VII", sections: ["A", "B"] },
            { name: "Class VIII", sections: ["A", "B"] },
            { name: "Class IX", sections: ["A", "B"] },
            { name: "Class X", sections: ["A", "B"] },
          ];

    const availableSubjects =
      acadSnap && acadSnap.subjects.length > 0
        ? acadSnap.subjects.map((s) => s.name)
        : [
            "Mathematics",
            "Science",
            "Physics",
            "Chemistry",
            "English",
            "Social Studies",
            "Computer Science",
          ];

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        resourcesCount: visibleResources.length,
      },
      "Study resources workspace loaded",
    );

    const active = visibleResources.filter((r) => r.status === "ACTIVE");

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canUpload,
      canManageAll,
      viewerUserId: actor.userId,
      availableClasses,
      availableSubjects,
      summary: {
        totalResources: active.length,
        pdfCount: active.filter((r) => r.resourceType === "PDF").length,
        notesCount: active.filter((r) => r.resourceType === "NOTES").length,
        worksheetCount: active.filter((r) => r.resourceType === "WORKSHEET").length,
        presentationCount: active.filter((r) => r.resourceType === "PRESENTATION").length,
        folderCount: folders.length,
        totalDownloads: active.reduce((sum, r) => sum + r.downloadCount, 0),
      },
      folders,
      resources: visibleResources,
    };
  },

  async applyAction(
    actor: ResourceActorContext,
    input: ResourceActionInput,
  ): Promise<{ resource?: StudyResourceRecord; deletedId?: string }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "resources:write",
    );

    const isLeadership = isResourceLeadership(actor.role);
    const assignedClasses = await resolveAssignedClassesForActor(actor);
    const nowIso = new Date().toISOString();

    if (input.action === "CREATE_RESOURCE") {
      assertTeacherCanTargetClass({
        role: actor.role,
        assignedClasses,
        targetClassName: input.className,
      });

      if (input.storageKey) {
        assertTenantScopedResourceKey(actor.schoolId, input.storageKey);
      } else if (!input.noteContent?.trim() && !input.externalUrl?.trim()) {
        throw new ValidationError(
          "Upload a file, enter study notes content, or provide a valid document link.",
        );
      }

      const folderName =
        input.folderName?.trim() || `${input.className.trim()} · ${input.subjectName.trim()}`;

      const record: StudyResourceRecord = {
        id: randomUUID(),
        schoolId: actor.schoolId,
        title: input.title,
        description: input.description?.trim() || null,
        resourceType: input.resourceType,
        className: input.className,
        sectionName: input.sectionName || "ALL",
        subjectName: input.subjectName,
        folderName,
        storageKey: input.storageKey?.trim() || null,
        fileName: input.fileName?.trim() || null,
        fileExtension: input.fileExtension?.trim() || (input.noteContent ? "txt" : null),
        mimeType: input.mimeType?.trim() || (input.noteContent ? "text/plain" : null),
        fileSizeBytes:
          input.fileSizeBytes ??
          (input.noteContent ? Buffer.byteLength(input.noteContent, "utf8") : null),
        noteContent: input.noteContent?.trim() || null,
        externalUrl: input.externalUrl?.trim() || null,
        uploadedByUserId: actor.userId,
        uploadedByName: actor.userName,
        uploadedByRole: actor.role,
        status: "ACTIVE",
        downloadCount: 0,
        uploadedAt: nowIso,
        updatedAt: nowIso,
      };

      await resourceStore.saveState(actor.schoolId, (state) => ({
        ...state,
        resources: [record, ...state.resources],
      }));

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "STUDY_RESOURCE_CREATED",
        entityType: "study_resources",
        entityId: record.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          title: record.title,
          resourceType: record.resourceType,
          className: record.className,
          subjectName: record.subjectName,
        },
      });

      return { resource: record };
    }

    if (input.action === "UPDATE_RESOURCE") {
      assertTeacherCanTargetClass({
        role: actor.role,
        assignedClasses,
        targetClassName: input.className,
      });

      let updated!: StudyResourceRecord;
      await resourceStore.saveState(actor.schoolId, (state) => {
        const idx = state.resources.findIndex((r) => r.id === input.resourceId);
        if (idx < 0) throw new NotFoundError("Study resource not found.");
        const prev = state.resources[idx]!;
        if (!isLeadership && prev.uploadedByUserId !== actor.userId) {
          throw new AuthorizationError("Forbidden: Teachers can only edit their own uploaded resources.");
        }
        updated = {
          ...prev,
          title: input.title,
          description: input.description?.trim() || null,
          resourceType: input.resourceType,
          className: input.className,
          sectionName: input.sectionName || "ALL",
          subjectName: input.subjectName,
          folderName:
            input.folderName?.trim() || `${input.className.trim()} · ${input.subjectName.trim()}`,
          updatedAt: nowIso,
        };
        const nextList = [...state.resources];
        nextList[idx] = updated;
        return { ...state, resources: nextList };
      });

      return { resource: updated };
    }

    if (input.action === "ARCHIVE_RESOURCE") {
      let archived!: StudyResourceRecord;
      await resourceStore.saveState(actor.schoolId, (state) => {
        const idx = state.resources.findIndex((r) => r.id === input.resourceId);
        if (idx < 0) throw new NotFoundError("Study resource not found.");
        const prev = state.resources[idx]!;
        if (!isLeadership && prev.uploadedByUserId !== actor.userId) {
          throw new AuthorizationError("Forbidden: Teachers can only archive their own uploaded resources.");
        }
        archived = { ...prev, status: "ARCHIVED", updatedAt: nowIso };
        const nextList = [...state.resources];
        nextList[idx] = archived;
        return { ...state, resources: nextList };
      });
      return { resource: archived };
    }

    // DELETE_RESOURCE
    let storageKeyToDelete: string | null = null;
    await resourceStore.saveState(actor.schoolId, (state) => {
      const idx = state.resources.findIndex((r) => r.id === input.resourceId);
      if (idx < 0) throw new NotFoundError("Study resource not found.");
      const prev = state.resources[idx]!;
      if (!isLeadership && prev.uploadedByUserId !== actor.userId) {
        throw new AuthorizationError("Forbidden: Teachers can only delete their own uploaded resources.");
      }
      storageKeyToDelete = prev.storageKey;
      return {
        ...state,
        resources: state.resources.filter((r) => r.id !== input.resourceId),
      };
    });

    if (storageKeyToDelete) {
      await resourceStorage.deleteStudyFile({
        schoolId: actor.schoolId,
        storageKey: storageKeyToDelete,
      });
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STUDY_RESOURCE_DELETED",
      entityType: "study_resources",
      entityId: input.resourceId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return { deletedId: input.resourceId };
  },

  async resolveDownload(
    actor: ResourceActorContext,
    resourceId: string,
  ): Promise<
    | {
        kind: "buffer";
        buffer: Buffer;
        fileName: string;
        mimeType: string;
      }
    | {
        kind: "redirect";
        externalUrl: string;
      }
  > {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "resources:read",
    );

    const state = await resourceStore.getState(actor.schoolId);
    const resource = state.resources.find((r) => r.id === resourceId);
    if (!resource) {
      throw new NotFoundError("Study resource not found in this school.");
    }

    const isLeadership = isResourceLeadership(actor.role);
    const upperRole = actor.role.toUpperCase();
    const assignedClasses = await resolveAssignedClassesForActor(actor);

    if (!isLeadership) {
      if (resource.status !== "ACTIVE") {
        throw new AuthorizationError("Forbidden: This study resource has been archived.");
      }
      if (upperRole !== "TEACHER") {
        const visible = isResourceVisibleToStudentOrParent({
          resource,
          assignedClasses,
        });
        if (!visible) {
          throw new AuthorizationError(
            `Forbidden: Resource is restricted to ${resource.className}${
              resource.sectionName !== "ALL" ? ` - ${resource.sectionName}` : ""
            }.`,
          );
        }
      }
    }

    await resourceStore.saveState(actor.schoolId, (cur) => ({
      ...cur,
      resources: cur.resources.map((r) =>
        r.id === resourceId ? { ...r, downloadCount: r.downloadCount + 1 } : r,
      ),
    }));

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STUDY_RESOURCE_DOWNLOADED",
      entityType: "study_resources",
      entityId: resourceId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { title: resource.title, role: actor.role },
    });

    if (resource.storageKey) {
      const obj = await resourceStorage.readStudyFile({
        schoolId: actor.schoolId,
        storageKey: resource.storageKey,
      });
      return {
        kind: "buffer",
        buffer: obj.buffer,
        fileName: resource.fileName || obj.fileName,
        mimeType: resource.mimeType || obj.mimeType,
      };
    }

    if (resource.noteContent) {
      const safeTitle = resource.title.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 60) || "notes";
      return {
        kind: "buffer",
        buffer: Buffer.from(
          `${resource.title}\nSubject: ${resource.subjectName} (${resource.className})\nUploaded By: ${resource.uploadedByName}\nDate: ${resource.uploadedAt.slice(0, 10)}\n\n${resource.noteContent}\n`,
          "utf8",
        ),
        fileName: `${safeTitle}.txt`,
        mimeType: "text/plain; charset=utf-8",
      };
    }

    if (resource.externalUrl) {
      return { kind: "redirect", externalUrl: resource.externalUrl };
    }

    throw new NotFoundError("No downloadable file or note content attached to this resource.");
  },
};
