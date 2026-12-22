import "server-only";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { StudentNotesAction, StudentNotesQuery } from "@/modules/student-notes/schemas";
import type {
  StudentNoteDTO,
  StudentNoteShareScope,
  StudentNotesWorkspaceResponse,
} from "@/modules/student-notes/types";
import { parentRepository } from "@/server/school/parent-repository";
import {
  studentNotesRepository,
  type StoredReadReceipt,
  type StoredStudentNote,
} from "@/server/school/student-notes-repository";
import { studentNotesStorage } from "@/server/school/student-notes-storage";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface StudentNotesActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

const DEFAULT_ACADEMIC_YEARS = ["2026-2027", "2025-2026"];

function normalizeClassKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^class\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function normalizeYear(value?: string | null): string {
  if (!value) return "";
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim();
}

function formatClassLabel(className: string, sectionName: string): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function isSchoolAdminActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "SCHOOL_ADMIN" || r === "PRINCIPAL" || r === "PLATFORM_SUPER_ADMIN";
}

function isStudentOrParentActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "STUDENT" || r === "PARENT" || r === "GUARDIAN";
}

function defaultShareLabel(scope: StudentNoteShareScope): string {
  if (scope === "CLASSES") return "2 Classes";
  if (scope === "SELECTED") return "Selected";
  if (scope === "PRIVATE") return "Private";
  return "Public";
}

function hydrateNote(
  note: StoredStudentNote,
  receipts: StoredReadReceipt[],
  classStudentCount: number,
  myStudentId: string | null,
): StudentNoteDTO {
  const noteReceipts = receipts.filter((r) => r.noteId === note.id);
  const downloadUrl = note.storageKey
    ? `/api/school/student-notes/asset?key=${encodeURIComponent(note.storageKey)}&provider=${encodeURIComponent(note.storageProvider || "memory")}&download=1`
    : note.fileUrl;
  return {
    ...note,
    sizeLabel: `${note.pageCount} ${note.format === "PPT" ? "Slides" : "Pages"}`,
    shareLabel: note.shareLabel || defaultShareLabel(note.shareScope),
    readCount: noteReceipts.length,
    totalStudents: Math.max(classStudentCount, noteReceipts.length),
    isReadByMe: myStudentId ? noteReceipts.some((r) => r.studentId === myStudentId) : false,
    downloadUrl,
  };
}

async function resolveTeacherScope(actor: StudentNotesActorContext) {
  if (isSchoolAdminActor(actor.role)) {
    return {
      classKeys: new Set<string>(),
      classes: [] as Array<{ className: string; sectionName: string; label: string }>,
      subjects: new Set<string>(),
    };
  }
  const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
  const matched = (snap?.teachers ?? []).find(
    (t) =>
      (t.userId && t.userId === actor.userId) ||
      (emailLower && t.email?.trim().toLowerCase() === emailLower) ||
      (phoneDigits && t.phone?.replace(/\D/g, "") === phoneDigits),
  );
  if (!matched) return { classKeys: new Set<string>(), classes: [], subjects: new Set<string>() };

  const classKeys = new Set<string>();
  const classesMap = new Map<string, { className: string; sectionName: string; label: string }>();
  const subjects = new Set<string>();
  for (const s of matched.subjects ?? []) {
    if (s?.trim()) subjects.add(s.trim());
  }
  for (const alloc of matched.allocations ?? []) {
    const cName = alloc.className?.trim() || "";
    const sec = alloc.sectionName?.trim() || "A";
    if (cName) {
      classKeys.add(`${normalizeClassKey(cName)}::${sec.toLowerCase()}`);
      classKeys.add(normalizeClassKey(cName));
      const key = `${cName}::${sec}`;
      if (!classesMap.has(key)) {
        classesMap.set(key, {
          className: cName,
          sectionName: sec,
          label: formatClassLabel(cName, sec),
        });
      }
    }
    if (alloc.subjectName?.trim() && alloc.subjectName.toLowerCase() !== "class teacher") {
      subjects.add(alloc.subjectName.trim());
    }
  }
  return { classKeys, classes: Array.from(classesMap.values()), subjects };
}

function assertTeacherClassAccess(
  role: string,
  classKeys: Set<string>,
  className: string,
  sectionName: string,
) {
  if (isSchoolAdminActor(role) || classKeys.size === 0) return;
  const exact = `${normalizeClassKey(className)}::${(sectionName || "A").toLowerCase()}`;
  const loose = normalizeClassKey(className);
  if (!classKeys.has(exact) && !classKeys.has(loose)) {
    throw new AuthorizationError(
      `Forbidden: You are not assigned to ${formatClassLabel(className, sectionName)}.`,
    );
  }
}

export const studentNotesService = {
  async getWorkspace(
    actor: StudentNotesActorContext,
    query: StudentNotesQuery,
  ): Promise<StudentNotesWorkspaceResponse> {
    const isAdmin = isSchoolAdminActor(actor.role);
    const isLearner = isStudentOrParentActor(actor.role);
    const storage = studentNotesStorage.getStorageInfo();

    const [raw, studentSnap, teacherScope, parentSnap] = await Promise.all([
      studentNotesRepository.listAllRaw(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
      isLearner ? Promise.resolve(null) : resolveTeacherScope(actor),
      isLearner && actor.role.toUpperCase() !== "STUDENT"
        ? parentRepository.getSnapshot(actor.schoolId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const allStudents = studentSnap?.students ?? [];
    const countStudentsForNote = (n: StoredStudentNote) => {
      const ck = normalizeClassKey(n.className);
      const sec = n.sectionName.trim().toLowerCase();
      return allStudents.filter(
        (st) =>
          normalizeClassKey(st.currentGrade || "") === ck &&
          (!sec || sec === "all" || (st.currentSection || "").trim().toLowerCase() === sec),
      ).length;
    };

    // Student & Parent path: strictly PUBLISHED/ASSIGNED notes for enrolled class
    if (isLearner) {
      const emailLower = actor.userEmail?.trim().toLowerCase() || "";
      const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
      const isParent = actor.role.toUpperCase() !== "STUDENT";

      let targetStudents = allStudents.filter(
        (st) =>
          (query.studentId && st.id === query.studentId) ||
          (emailLower && st.email?.trim().toLowerCase() === emailLower) ||
          (phoneDigits && st.phone?.replace(/\D/g, "") === phoneDigits) ||
          st.id === actor.userId,
      );
      if (isParent) {
        const guardian = (parentSnap?.guardians ?? []).find(
          (g) =>
            g.userId === actor.userId ||
            (emailLower && g.email?.trim().toLowerCase() === emailLower) ||
            (phoneDigits && g.phone?.replace(/\D/g, "") === phoneDigits),
        );
        const wardIds = new Set((guardian?.wards ?? []).map((w) => w.studentId));
        targetStudents = allStudents.filter(
          (st) =>
            (query.studentId && st.id === query.studentId && (wardIds.size === 0 || wardIds.has(st.id))) ||
            wardIds.has(st.id) ||
            (emailLower && st.guardianEmail?.trim().toLowerCase() === emailLower) ||
            (phoneDigits && st.guardianPhone?.replace(/\D/g, "") === phoneDigits),
        );
      }

      const primaryStudent = targetStudents[0] ?? null;
      const studentFeed = raw.notes
        .filter((n) => n.status === "PUBLISHED" || n.status === "ASSIGNED")
        .filter((n) => !isParent || n.parentsEnabled)
        .filter((n) => {
          if (targetStudents.length === 0) return false;
          const ck = normalizeClassKey(n.className);
          const sec = n.sectionName.trim().toLowerCase();
          return targetStudents.some(
            (st) =>
              normalizeClassKey(st.currentGrade || "") === ck &&
              (!sec || sec === "all" || (st.currentSection || "").trim().toLowerCase() === sec),
          );
        })
        .map((n) => hydrateNote(n, raw.receipts, 1, primaryStudent?.id ?? null));

      return {
        canManage: false,
        storage,
        filters: {
          academicYear: query.academicYear || "2026-2027",
          className: primaryStudent?.currentGrade || "ALL",
          sectionName: primaryStudent?.currentSection || "ALL",
          subjectName: query.subjectName || "ALL",
          format: query.format,
          status: query.status,
          search: query.search ?? "",
        },
        filterOptions: {
          academicYears: DEFAULT_ACADEMIC_YEARS,
          classes: [],
          subjects: Array.from(new Set(studentFeed.map((n) => n.subjectName))).sort(),
        },
        stats: {
          totalNotes: studentFeed.length,
          publishedCount: studentFeed.filter((n) => n.status === "PUBLISHED").length,
          assignedCount: studentFeed.filter((n) => n.status === "ASSIGNED").length,
          totalDownloads: 0,
        },
        myNotes: [],
        sharedNotes: [],
        assignedNotes: [],
        archivedNotes: [],
        studentFeed,
      };
    }

    const scope = teacherScope!;
    const visibleNotes = raw.notes.filter((n) => {
      if (isAdmin) return true;
      if (n.createdByUserId === actor.userId) return true;
      if (scope.classKeys.size === 0) return true;
      const exact = `${normalizeClassKey(n.className)}::${n.sectionName.toLowerCase()}`;
      return scope.classKeys.has(exact) || scope.classKeys.has(normalizeClassKey(n.className));
    });

    const yearNorm = normalizeYear(query.academicYear);
    const classNorm =
      query.className && query.className !== "ALL" ? normalizeClassKey(query.className) : "";
    const secNorm =
      query.sectionName && query.sectionName !== "ALL"
        ? query.sectionName.trim().toLowerCase()
        : "";
    const subjNorm =
      query.subjectName && query.subjectName !== "ALL"
        ? query.subjectName.trim().toLowerCase()
        : "";

    const scopedNotes = visibleNotes.filter((n) => {
      if (yearNorm && normalizeYear(n.academicYear) !== yearNorm) return false;
      if (classNorm && normalizeClassKey(n.className) !== classNorm) return false;
      if (secNorm && n.sectionName.trim().toLowerCase() !== secNorm) return false;
      if (subjNorm && n.subjectName.trim().toLowerCase() !== subjNorm) return false;
      return true;
    });

    const searchLower = query.search?.trim().toLowerCase() || "";
    const activeNotes = scopedNotes.filter((n) => n.status !== "ARCHIVED");
    const myNotes = activeNotes
      .filter((n) => query.format === "ALL" || n.format === query.format)
      .filter((n) => query.status === "ALL" || n.status === query.status)
      .filter((n) => {
        if (!searchLower) return true;
        return `${n.title} ${n.chapter} ${n.subjectName} ${n.format}`
          .toLowerCase()
          .includes(searchLower);
      })
      .map((n) => hydrateNote(n, raw.receipts, countStudentsForNote(n), null));

    const sharedNotes = activeNotes
      .filter((n) => n.shareScope !== "PRIVATE" && n.status !== "DRAFT")
      .map((n) => hydrateNote(n, raw.receipts, countStudentsForNote(n), null));

    const assignedNotes = activeNotes
      .filter((n) => n.status === "ASSIGNED")
      .map((n) => hydrateNote(n, raw.receipts, countStudentsForNote(n), null));

    const archivedNotes = scopedNotes
      .filter((n) => n.status === "ARCHIVED")
      .map((n) => hydrateNote(n, raw.receipts, countStudentsForNote(n), null));

    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of scope.classes) classMap.set(`${c.className}::${c.sectionName}`, c);
    for (const n of visibleNotes) {
      const k = `${n.className}::${n.sectionName || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: n.className,
          sectionName: n.sectionName || "A",
          label: formatClassLabel(n.className, n.sectionName || "A"),
        });
      }
    }
    const subjectsSet = new Set<string>([
      ...scope.subjects,
      ...visibleNotes.map((n) => n.subjectName),
    ]);

    return {
      canManage: true,
      storage,
      filters: {
        academicYear: query.academicYear || "2026-2027",
        className: query.className || "ALL",
        sectionName: query.sectionName || "ALL",
        subjectName: query.subjectName || "ALL",
        format: query.format,
        status: query.status,
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears: Array.from(
          new Set([...DEFAULT_ACADEMIC_YEARS, ...visibleNotes.map((n) => n.academicYear)]),
        )
          .sort()
          .reverse(),
        classes: Array.from(classMap.values()),
        subjects: Array.from(subjectsSet).filter(Boolean).sort(),
      },
      stats: {
        totalNotes: activeNotes.length,
        publishedCount: activeNotes.filter((n) => n.status === "PUBLISHED").length,
        assignedCount: activeNotes.filter((n) => n.status === "ASSIGNED").length,
        totalDownloads: scopedNotes.reduce((sum, n) => sum + n.downloadCount, 0),
      },
      myNotes,
      sharedNotes,
      assignedNotes,
      archivedNotes,
      studentFeed: [],
    };
  },

  async applyAction(actor: StudentNotesActorContext, input: StudentNotesAction) {
    if (input.action === "MARK_NOTE_READ") {
      if (!isStudentOrParentActor(actor.role)) {
        throw new AuthorizationError("Forbidden: Only students or parents can mark notes read.");
      }
      const note = await studentNotesRepository.findNoteById(actor.schoolId, input.noteId);
      if (!note || (note.status !== "PUBLISHED" && note.status !== "ASSIGNED")) {
        throw new NotFoundError("Note not found.");
      }
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
      const emailLower = actor.userEmail?.trim().toLowerCase() || "";
      const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
      const matched = (studentSnap?.students ?? []).find(
        (st) =>
          (emailLower && st.email?.trim().toLowerCase() === emailLower) ||
          (phoneDigits && st.phone?.replace(/\D/g, "") === phoneDigits) ||
          (emailLower && st.guardianEmail?.trim().toLowerCase() === emailLower) ||
          (phoneDigits && st.guardianPhone?.replace(/\D/g, "") === phoneDigits) ||
          st.id === actor.userId,
      );
      const receipt = await studentNotesRepository.markRead(
        actor.schoolId,
        note.id,
        matched?.id ?? actor.userId,
      );
      return { statusCode: 200, receipt };
    }

    if (isStudentOrParentActor(actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot modify notes.");
    }
    const scope = await resolveTeacherScope(actor);

    if (input.action === "SAVE_NOTE") {
      assertTeacherClassAccess(actor.role, scope.classKeys, input.className, input.sectionName);
      const { note, created } = await studentNotesRepository.saveNote({
        ...input,
        schoolId: actor.schoolId,
        createdByUserId: actor.userId,
        createdByName: actor.userName,
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: created ? "STUDENT_NOTE_CREATED" : "STUDENT_NOTE_UPDATED",
        entityType: "student_notes",
        entityId: note.id,
        details: { title: note.title, status: note.status, format: note.format },
      });
      logger.info({ schoolId: actor.schoolId, noteId: note.id, created }, "Student note saved");
      return {
        statusCode: created ? 201 : 200,
        note: hydrateNote(note, [], 0, null),
      };
    }

    if (input.action === "SHARE_NOTE") {
      const updated = await studentNotesRepository.updateNoteShare({
        schoolId: actor.schoolId,
        noteId: input.noteId,
        shareScope: input.shareScope,
        shareLabel: input.shareLabel,
        parentsEnabled: input.parentsEnabled,
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "STUDENT_NOTE_SHARED",
        entityType: "student_notes",
        entityId: updated.id,
        details: { shareScope: updated.shareScope, parentsEnabled: updated.parentsEnabled },
      });
      return { statusCode: 200, note: hydrateNote(updated, [], 0, null) };
    }

    if (input.action === "ARCHIVE_NOTE") {
      const updated = await studentNotesRepository.updateNoteStatus(
        actor.schoolId,
        input.noteId,
        "ARCHIVED",
      );
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "STUDENT_NOTE_ARCHIVED",
        entityType: "student_notes",
        entityId: updated.id,
      });
      return { statusCode: 200, note: hydrateNote(updated, [], 0, null) };
    }

    if (input.action === "RESTORE_NOTE") {
      const updated = await studentNotesRepository.updateNoteStatus(
        actor.schoolId,
        input.noteId,
        "PUBLISHED",
      );
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "STUDENT_NOTE_RESTORED",
        entityType: "student_notes",
        entityId: updated.id,
      });
      return { statusCode: 200, note: hydrateNote(updated, [], 0, null) };
    }

    // DELETE_NOTE
    const removed = await studentNotesRepository.deleteNote(actor.schoolId, input.noteId);
    if (removed.storageKey) {
      await studentNotesStorage
        .deleteNoteFile({
          schoolId: actor.schoolId,
          storageKey: removed.storageKey,
          provider: removed.storageProvider,
        })
        .catch(() => undefined);
    }
    logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STUDENT_NOTE_DELETED",
      entityType: "student_notes",
      entityId: removed.id,
    });
    return { statusCode: 200, deleted: true };
  },
};
