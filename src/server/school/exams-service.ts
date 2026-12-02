/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { academicsRepository } from "@/server/school/academics-repository";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import { studentRepository } from "@/server/school/student-repository";
import { studentDossierRepository } from "@/server/school/student-dossier-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  calculateExamResultsForExam,
  createDefaultGradingScale,
  validateGradingBands,
} from "@/modules/exams/calculator";
import type {
  CalculatedStudentExamResult,
  ExamAuditChangeRecord,
  ExamMarkEntryRecord,
  ExamRecord,
  ExamTimetablePaperRecord,
  ExamsClassOption,
  ExamsRosterStudentOption,
  ExamsWorkspaceSnapshot,
  GradingScaleConfig,
  StudentPublishedHistoryItem,
} from "@/modules/exams/types";
import type { ExamActionInput } from "@/modules/exams/schemas";

export interface ExamsActorContext {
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

interface TenantExamsModuleState {
  exams: ExamRecord[];
  papers: ExamTimetablePaperRecord[];
  marks: ExamMarkEntryRecord[];
  gradingScale: GradingScaleConfig;
  recentChanges: ExamAuditChangeRecord[];
  publishedSnapshots: Record<string, CalculatedStudentExamResult[]>;
}

const globalForExams = globalThis as unknown as {
  __scholonixExamsStore?: Record<string, TenantExamsModuleState>;
};

function defaultState(): TenantExamsModuleState {
  return {
    exams: [],
    papers: [],
    marks: [],
    gradingScale: createDefaultGradingScale(),
    recentChanges: [],
    publishedSnapshots: {},
  };
}

function normalizeState(raw: Partial<TenantExamsModuleState> | null | undefined): TenantExamsModuleState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    exams: Array.isArray(raw.exams) ? raw.exams : [],
    papers: Array.isArray(raw.papers) ? raw.papers : [],
    marks: Array.isArray(raw.marks) ? raw.marks : [],
    gradingScale:
      raw.gradingScale &&
      typeof raw.gradingScale === "object" &&
      Array.isArray(raw.gradingScale.bands) &&
      raw.gradingScale.bands.length >= 2
        ? raw.gradingScale
        : base.gradingScale,
    recentChanges: Array.isArray(raw.recentChanges) ? raw.recentChanges.slice(0, 120) : [],
    publishedSnapshots:
      raw.publishedSnapshots && typeof raw.publishedSnapshots === "object"
        ? raw.publishedSnapshots
        : {},
  };
}

function getMemoryState(schoolId: string): TenantExamsModuleState {
  if (!globalForExams.__scholonixExamsStore) {
    globalForExams.__scholonixExamsStore = {};
  }
  if (!globalForExams.__scholonixExamsStore[schoolId]) {
    globalForExams.__scholonixExamsStore[schoolId] = defaultState();
  }
  return globalForExams.__scholonixExamsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

const examsStore = {
  async getState(schoolId: string): Promise<TenantExamsModuleState> {
    if (await canUseDb()) {
      try {
        const res = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const setting = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { extendedConfig: true },
          });
          const ext =
            setting?.extendedConfig && typeof setting.extendedConfig === "object"
              ? (setting.extendedConfig as Record<string, unknown>)
              : null;
          return ext?.examsModuleV1 as Partial<TenantExamsModuleState> | undefined;
        });
        return normalizeState(res);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantExamsModuleState) => TenantExamsModuleState,
  ): Promise<TenantExamsModuleState> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.examsModuleV1 as Partial<TenantExamsModuleState> | undefined,
          );
          const next = updater(current);
          existingExt.examsModuleV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        });
      } catch {
        // Fallback to ephemeral test/memory store if DB table unavailable
      }
    }

    const mem = getMemoryState(schoolId);
    const next = updater(mem);
    globalForExams.__scholonixExamsStore![schoolId] = next;
    return next;
  },
};

function isLeadershipRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return upper === "PLATFORM_SUPER_ADMIN" || upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL";
}

function isStudentOrGuardianRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return upper === "STUDENT" || upper === "PARENT" || upper === "GUARDIAN";
}

function isPlatformRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SUPER_ADMIN" ||
    upper === "OPERATIONS" ||
    upper === "BILLING_MANAGER" ||
    upper === "SUPPORT_AGENT"
  );
}

async function resolveAccessibleStudentIdsForPortalActor(params: {
  schoolId: string;
  actor: ExamsActorContext;
}): Promise<Set<string> | null> {
  const upperRole = String(params.actor.role || "").toUpperCase();
  if (!isStudentOrGuardianRole(upperRole)) {
    return null; // null means staff/teacher/admin access to full school scope
  }

  const studentSnap = await studentRepository.getSnapshot(params.schoolId);
  let actorEmail = (params.actor.userEmail ?? "").trim().toLowerCase();
  let actorPhone = "";
  if (!actorEmail) {
    const userRow = await authRepository.findUserById(params.actor.userId).catch(() => null);
    if (userRow?.email) actorEmail = userRow.email.trim().toLowerCase();
    if (userRow?.phone) actorPhone = userRow.phone.trim();
  }
  const ids = new Set<string>();

  if (upperRole === "STUDENT") {
    for (const s of studentSnap.students) {
      if (
        (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.phone && s.phone.trim() === actorPhone)
      ) {
        ids.add(s.id);
      }
    }
    return ids;
  }

  // PARENT or GUARDIAN
  const parentSnap = await parentRepository.getSnapshot(params.schoolId);
  for (const guardian of parentSnap.guardians) {
    const emailMatches =
      actorEmail && guardian.email && guardian.email.trim().toLowerCase() === actorEmail;
    const phoneMatches =
      actorPhone && guardian.phone && guardian.phone.trim() === actorPhone;
    const userMatches = guardian.userId && guardian.userId === params.actor.userId;
    if (emailMatches || phoneMatches || userMatches) {
      for (const ward of guardian.wards) {
        ids.add(ward.studentId);
      }
    }
  }
  for (const s of studentSnap.students) {
    if (
      (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
      (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
    ) {
      ids.add(s.id);
    }
  }
  return ids;
}

function buildClassOptions(params: {
  academicClasses: Awaited<ReturnType<typeof academicsRepository.getSnapshot>>["classes"];
  students: ExamsRosterStudentOption[];
}): ExamsClassOption[] {
  const map = new Map<string, { sections: Set<string>; subjects: Set<string> }>();

  for (const cls of params.academicClasses) {
    const entry = map.get(cls.name) ?? { sections: new Set(), subjects: new Set() };
    for (const sec of cls.sections) entry.sections.add(sec.name);
    for (const sub of cls.subjects) {
      if (sub.isActive) entry.subjects.add(sub.subjectName);
    }
    map.set(cls.name, entry);
  }

  for (const st of params.students) {
    const entry = map.get(st.className) ?? { sections: new Set(), subjects: new Set() };
    if (st.sectionName) entry.sections.add(st.sectionName);
    map.set(st.className, entry);
  }

  const defaultSubjects = ["Mathematics", "English", "Science", "Social Studies", "Hindi"];
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([className, data]) => ({
      className,
      sections: data.sections.size > 0 ? Array.from(data.sections).sort() : ["A"],
      subjects:
        data.subjects.size > 0
          ? Array.from(data.subjects).sort()
          : defaultSubjects,
    }));
}

function buildStudentHistory(params: {
  state: TenantExamsModuleState;
  studentId: string | null;
}): StudentPublishedHistoryItem[] {
  if (!params.studentId) return [];
  const publishedExams = params.state.exams
    .filter((ex) => ex.status === "PUBLISHED")
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  const history: StudentPublishedHistoryItem[] = [];
  for (const exam of publishedExams) {
    const snapshotList = params.state.publishedSnapshots[exam.id] ?? [];
    const match = snapshotList.find((r) => r.studentId === params.studentId);
    if (!match) continue;
    history.push({
      examId: exam.id,
      examTitle: exam.title,
      academicYear: exam.academicYear,
      term: exam.term,
      publishedAt: exam.publishedAt ?? exam.updatedAt,
      totalMaxMarks: match.totalMaxMarks,
      totalObtainedMarks: match.totalObtainedMarks,
      percentage: match.percentage,
      grade: match.grade,
      overallStatus: match.overallStatus,
      classRank: match.classRank,
      subjects: match.subjects,
    });
  }
  return history;
}

export const examsService = {
  async getWorkspace(
    actor: ExamsActorContext,
    options?: { studentId?: string | null },
  ): Promise<ExamsWorkspaceSnapshot> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "exams:read");

    const asPlatformAdmin = isPlatformRole(actor.role);
    const [state, studentSnap, academicSnap, structure, ownedIds] = await Promise.all([
      examsStore.getState(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
      academicsRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
      academicStructureStore.getState(actor.schoolId),
      resolveAccessibleStudentIdsForPortalActor({ schoolId: actor.schoolId, actor }),
    ]);

    const rosterStudents: ExamsRosterStudentOption[] = studentSnap.students
      .filter((s) => s.status === "ACTIVE" || !ownedIds)
      .filter((s) => (!ownedIds ? true : ownedIds.has(s.id)))
      .map((s) => ({
        id: s.id,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        className: s.currentGrade,
        sectionName: s.currentSection || "A",
        academicYear: s.currentAcademicYear,
      }))
      .sort((a, b) => a.studentName.localeCompare(b.studentName));

    const visibleExams = ownedIds
      ? state.exams.filter((ex) => ex.status === "PUBLISHED")
      : state.exams;
    const visibleExamIds = new Set(visibleExams.map((e) => e.id));

    const visiblePapers = state.papers.filter((p) => visibleExamIds.has(p.examId));
    const visibleMarks = state.marks.filter(
      (m) => visibleExamIds.has(m.examId) && (!ownedIds || ownedIds.has(m.studentId)),
    );

    const calculatedResultsByExam: Record<string, CalculatedStudentExamResult[]> = {};
    for (const exam of visibleExams) {
      if (exam.status === "PUBLISHED" && state.publishedSnapshots[exam.id]) {
        const snapRows = state.publishedSnapshots[exam.id]!;
        calculatedResultsByExam[exam.id] = ownedIds
          ? snapRows.filter((r) => ownedIds.has(r.studentId))
          : snapRows;
      } else {
        calculatedResultsByExam[exam.id] = calculateExamResultsForExam({
          examId: exam.id,
          papers: visiblePapers,
          marks: visibleMarks,
          students: rosterStudents,
          gradingScale: state.gradingScale,
        });
      }
    }

    const requestedStudentId = options?.studentId?.trim() || null;
    const selectedStudentId = ownedIds
      ? requestedStudentId && ownedIds.has(requestedStudentId)
        ? requestedStudentId
        : rosterStudents[0]?.id ?? null
      : requestedStudentId && rosterStudents.some((s) => s.id === requestedStudentId)
        ? requestedStudentId
        : rosterStudents[0]?.id ?? null;

    const terms =
      structure.terms.length > 0
        ? structure.terms.map((t) => t.name)
        : ["Term 1", "Mid-Term", "Term 2", "Final Term"];

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      currentAcademicYear:
        academicSnap.sessions.find((s) => s.isCurrent)?.name ||
        studentSnap.academicYears[0] ||
        "2026 – 2027",
      terms,
      classes: buildClassOptions({
        academicClasses: academicSnap.classes,
        students: rosterStudents,
      }),
      students: rosterStudents,
      exams: [...visibleExams].sort((a, b) => b.startDate.localeCompare(a.startDate)),
      papers: visiblePapers,
      marks: visibleMarks,
      gradingScale: state.gradingScale,
      recentChanges: ownedIds ? [] : state.recentChanges.slice(0, 30),
      calculatedResultsByExam,
      studentHistory: buildStudentHistory({ state, studentId: selectedStudentId }),
      selectedStudentId,
    };
  },

  async applyAction(
    actor: ExamsActorContext,
    input: ExamActionInput,
  ): Promise<{ examId?: string; publishedCount?: number; savedMarksCount?: number }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "exams:write");

    if (input.action !== "SAVE_SUBJECT_MARKS" && !isLeadershipRole(actor.role)) {
      throw new AuthorizationError(
        "Only School Administrators or Principals can manage exams, grading scales, or publish results.",
      );
    }

    const nowIso = new Date().toISOString();

    if (input.action === "CREATE_EXAM") {
      const id = randomUUID();
      await examsStore.saveState(actor.schoolId, (state) => {
        const duplicate = state.exams.some(
          (ex) =>
            ex.title.toLowerCase() === input.title.toLowerCase() &&
            ex.academicYear === input.academicYear,
        );
        if (duplicate) {
          throw new ConflictError(`An exam titled "${input.title}" already exists for ${input.academicYear}.`);
        }
        const exam: ExamRecord = {
          id,
          schoolId: actor.schoolId,
          title: input.title,
          academicYear: input.academicYear,
          term: input.term,
          classScope: input.classScope || "ALL",
          startDate: input.startDate,
          endDate: input.endDate,
          description: input.description ?? null,
          status: "DRAFT",
          publishedAt: null,
          publishedByName: null,
          createdByName: actor.userName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...state, exams: [exam, ...state.exams] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.created",
        entityType: "exam",
        entityId: id,
        details: { actorRole: actor.role, title: input.title, term: input.term, academicYear: input.academicYear },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { examId: id };
    }

    if (input.action === "DELETE_EXAM") {
      await examsStore.saveState(actor.schoolId, (state) => {
        const target = state.exams.find((e) => e.id === input.examId);
        if (!target) throw new NotFoundError("Exam not found.");
        if (target.status === "PUBLISHED") {
          throw new ConflictError("Published exams cannot be deleted. Reopen the exam first if necessary.");
        }
        const nextSnapshots = { ...state.publishedSnapshots };
        delete nextSnapshots[input.examId];
        return {
          ...state,
          exams: state.exams.filter((e) => e.id !== input.examId),
          papers: state.papers.filter((p) => p.examId !== input.examId),
          marks: state.marks.filter((m) => m.examId !== input.examId),
          publishedSnapshots: nextSnapshots,
        };
      });
      return { examId: input.examId };
    }

    if (input.action === "UPSERT_TIMETABLE_PAPER") {
      await examsStore.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        if (exam.status === "PUBLISHED") {
          throw new ConflictError("Cannot modify timetable of a published exam.");
        }

        const sectionNormalized = input.sectionName.trim() || "ALL";
        const conflict = state.papers.find(
          (p) =>
            p.examId === input.examId &&
            p.id !== input.id &&
            p.className.toLowerCase() === input.className.toLowerCase() &&
            p.sectionName.toLowerCase() === sectionNormalized.toLowerCase() &&
            p.subjectName.toLowerCase() === input.subjectName.toLowerCase(),
        );
        if (conflict) {
          throw new ConflictError(
            `${input.subjectName} is already scheduled for ${input.className} (${sectionNormalized}).`,
          );
        }

        const paperId = input.id || randomUUID();
        const existingIdx = state.papers.findIndex((p) => p.id === paperId && p.examId === input.examId);
        const paper: ExamTimetablePaperRecord = {
          id: paperId,
          examId: input.examId,
          className: input.className,
          sectionName: sectionNormalized,
          subjectName: input.subjectName,
          examDate: input.examDate,
          startTime: input.startTime,
          endTime: input.endTime,
          roomName: input.roomName ?? null,
          maxMarks: input.maxMarks,
          passingMarks: input.passingMarks,
          sortOrder: existingIdx >= 0 ? state.papers[existingIdx]!.sortOrder : state.papers.length + 1,
        };

        const nextPapers = [...state.papers];
        if (existingIdx >= 0) nextPapers[existingIdx] = paper;
        else nextPapers.push(paper);

        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id
            ? {
                ...ex,
                status: ex.status === "DRAFT" ? ("SCHEDULED" as const) : ex.status,
                updatedAt: nowIso,
              }
            : ex,
        );

        return { ...state, exams: nextExams, papers: nextPapers };
      });
      return { examId: input.examId };
    }

    if (input.action === "DELETE_TIMETABLE_PAPER") {
      await examsStore.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        if (exam.status === "PUBLISHED") {
          throw new ConflictError("Cannot remove timetable papers from a published exam.");
        }
        return {
          ...state,
          papers: state.papers.filter((p) => !(p.id === input.paperId && p.examId === input.examId)),
          marks: state.marks.filter((m) => !(m.paperId === input.paperId && m.examId === input.examId)),
        };
      });
      return { examId: input.examId };
    }

    if (input.action === "UPDATE_GRADING_SCALE") {
      const bandErr = validateGradingBands(input.bands);
      if (bandErr) throw new ValidationError(bandErr);

      const sortedBands = [...input.bands].sort((a, b) => b.minPercentage - a.minPercentage);
      await examsStore.saveState(actor.schoolId, (state) => ({
        ...state,
        gradingScale: {
          roundingMode: input.roundingMode,
          overallPassPercentage: input.overallPassPercentage,
          bands: sortedBands,
          updatedAt: nowIso,
          updatedByName: actor.userName,
        },
      }));

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.grading_scale_updated",
        entityType: "grading_scale",
        details: { actorRole: actor.role, roundingMode: input.roundingMode, overallPassPercentage: input.overallPassPercentage },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "SAVE_SUBJECT_MARKS") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const studentMap = new Map(studentSnap.students.map((s) => [s.id, s]));

      let savedMarksCount = 0;
      await examsStore.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        if (exam.status === "PUBLISHED") {
          throw new ConflictError(
            "Exam results are already published and locked. Ask a School Admin to reopen the exam first.",
          );
        }

        const paper = state.papers.find(
          (p) => p.id === input.paperId && p.examId === input.examId,
        );
        if (!paper) throw new NotFoundError("Exam paper not found in timetable.");

        const nextMarks = [...state.marks];
        const newChanges: ExamAuditChangeRecord[] = [];

        for (const item of input.entries) {
          const student = studentMap.get(item.studentId);
          if (!student) {
            throw new NotFoundError(`Student ${item.studentId} does not belong to this school.`);
          }
          if (student.currentGrade.trim().toLowerCase() !== paper.className.trim().toLowerCase()) {
            throw new ValidationError(
              `${student.studentName} belongs to ${student.currentGrade}, not ${paper.className}.`,
            );
          }
          if (!item.isAbsent) {
            const obtained = Number(item.marksObtained);
            if (!Number.isFinite(obtained) || obtained < 0) {
              throw new ValidationError(`Marks for ${student.studentName} cannot be negative.`);
            }
            if (obtained > paper.maxMarks) {
              throw new ValidationError(
                `Marks (${obtained}) for ${student.studentName} cannot exceed max marks (${paper.maxMarks}).`,
              );
            }
          }

          const idx = nextMarks.findIndex(
            (m) => m.examId === exam.id && m.paperId === paper.id && m.studentId === student.id,
          );
          const prev = idx >= 0 ? nextMarks[idx]! : null;
          const normalizedMarks = item.isAbsent ? null : Number(item.marksObtained);

          const record: ExamMarkEntryRecord = {
            id: prev?.id ?? randomUUID(),
            examId: exam.id,
            paperId: paper.id,
            studentId: student.id,
            studentName: student.studentName,
            admissionNumber: student.admissionNumber,
            className: student.currentGrade,
            sectionName: student.currentSection || "A",
            subjectName: paper.subjectName,
            maxMarks: paper.maxMarks,
            passingMarks: paper.passingMarks,
            marksObtained: normalizedMarks,
            isAbsent: Boolean(item.isAbsent),
            remarks: item.remarks ?? null,
            updatedByName: actor.userName,
            updatedAt: nowIso,
          };

          if (idx >= 0) nextMarks[idx] = record;
          else nextMarks.push(record);

          if (
            !prev ||
            prev.marksObtained !== record.marksObtained ||
            prev.isAbsent !== record.isAbsent
          ) {
            newChanges.push({
              id: randomUUID(),
              examId: exam.id,
              paperId: paper.id,
              subjectName: paper.subjectName,
              studentId: student.id,
              studentName: student.studentName,
              previousMarks: prev?.marksObtained ?? null,
              nextMarks: record.marksObtained,
              previousAbsent: prev?.isAbsent ?? false,
              nextAbsent: record.isAbsent,
              changedByName: actor.userName,
              changedAt: nowIso,
              reason: input.reason ?? null,
            });
          }

          savedMarksCount += 1;
        }

        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id ? { ...ex, updatedAt: nowIso } : ex,
        );

        return {
          ...state,
          exams: nextExams,
          marks: nextMarks,
          recentChanges: [...newChanges, ...state.recentChanges].slice(0, 120),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.marks_saved",
        entityType: "exam_paper",
        entityId: input.paperId,
        details: { actorRole: actor.role, examId: input.examId, savedMarksCount },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { examId: input.examId, savedMarksCount };
    }

    if (input.action === "PUBLISH_EXAM") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const rosterStudents: ExamsRosterStudentOption[] = studentSnap.students.map((s) => ({
        id: s.id,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        className: s.currentGrade,
        sectionName: s.currentSection || "A",
        academicYear: s.currentAcademicYear,
      }));

      let publishedExamTitle = "";
      let publishedAcademicYear = "";
      let publishedTerm = "";
      let snapshotRows: CalculatedStudentExamResult[] = [];

      await examsStore.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");

        const examPapers = state.papers.filter((p) => p.examId === exam.id);
        if (examPapers.length === 0) {
          throw new ValidationError("Add at least one subject paper to the exam timetable before publishing.");
        }
        const examMarks = state.marks.filter((m) => m.examId === exam.id);
        if (examMarks.length === 0) {
          throw new ValidationError("Enter marks for at least one student before publishing results.");
        }

        snapshotRows = calculateExamResultsForExam({
          examId: exam.id,
          papers: examPapers,
          marks: examMarks,
          students: rosterStudents,
          gradingScale: state.gradingScale,
        }).filter((row) => row.evaluatedCount > 0);

        if (snapshotRows.length === 0) {
          throw new ValidationError("No evaluated student marks found to publish.");
        }

        publishedExamTitle = exam.title;
        publishedAcademicYear = exam.academicYear;
        publishedTerm = `${exam.term} · ${exam.title}`;

        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id
            ? {
                ...ex,
                status: "PUBLISHED" as const,
                publishedAt: nowIso,
                publishedByName: actor.userName,
                updatedAt: nowIso,
              }
            : ex,
        );

        return {
          ...state,
          exams: nextExams,
          publishedSnapshots: {
            ...state.publishedSnapshots,
            [exam.id]: snapshotRows,
          },
        };
      });

      // Sync evaluated published subject results to Student 360° Dossier / Portals
      for (const studentRow of snapshotRows) {
        for (const subj of studentRow.subjects) {
          if (subj.status === "PENDING") continue;
          try {
            await studentDossierRepository.applyAction(
              actor.schoolId,
              studentRow.studentId,
              { userId: actor.userId, userName: actor.userName, role: actor.role },
              {
                action: "UPSERT_ACADEMIC_MARK",
                academicYear: publishedAcademicYear,
                term: publishedTerm,
                subject: subj.subjectName,
                maxMarks: subj.maxMarks,
                marksObtained: subj.isAbsent ? 0 : Number(subj.marksObtained ?? 0),
                grade: subj.grade,
                classRank: studentRow.classRank,
                remarks: subj.isAbsent ? "Absent during exam" : subj.remarks ?? `Published (${publishedExamTitle})`,
              },
            );
          } catch (syncErr) {
            logger.warn({ err: syncErr, studentId: studentRow.studentId }, "Dossier exam sync warning");
          }
        }
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.published",
        entityType: "exam",
        entityId: input.examId,
        details: { actorRole: actor.role, title: publishedExamTitle, publishedStudents: snapshotRows.length },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { examId: input.examId, publishedCount: snapshotRows.length };
    }

    if (input.action === "REOPEN_EXAM") {
      await examsStore.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        if (exam.status !== "PUBLISHED") {
          throw new ConflictError("Only published exams can be reopened.");
        }
        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id
            ? {
                ...ex,
                status: "SCHEDULED" as const,
                publishedAt: null,
                publishedByName: null,
                updatedAt: nowIso,
              }
            : ex,
        );
        return {
          ...state,
          exams: nextExams,
          recentChanges: [
            {
              id: randomUUID(),
              examId: exam.id,
              paperId: "EXAM_STATUS",
              subjectName: exam.title,
              studentId: "ALL",
              studentName: "Exam Result Publication",
              previousMarks: null,
              nextMarks: null,
              previousAbsent: false,
              nextAbsent: false,
              changedByName: actor.userName,
              changedAt: nowIso,
              reason: input.reason,
            },
            ...state.recentChanges,
          ].slice(0, 120),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.reopened",
        entityType: "exam",
        entityId: input.examId,
        details: { actorRole: actor.role, reason: input.reason },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { examId: input.examId };
    }

    return {};
  },

  async getReportCardData(params: {
    actor: ExamsActorContext;
    examId?: string | null;
    term?: string | null;
    studentId: string;
    allowDraftPreview?: boolean;
  }): Promise<{
    schoolName: string;
    exam: ExamRecord;
    result: CalculatedStudentExamResult;
    gradingScale: GradingScaleConfig;
  }> {
    authorize(
      { id: params.actor.userId, role: params.actor.role, schoolId: params.actor.schoolId },
      "exams:read",
    );

    const ownedIds = await resolveAccessibleStudentIdsForPortalActor({
      schoolId: params.actor.schoolId,
      actor: params.actor,
    });
    if (ownedIds && !ownedIds.has(params.studentId)) {
      throw new AuthorizationError("Forbidden: You may only download report cards for your linked student profile.");
    }

    const [state, studentSnap] = await Promise.all([
      examsStore.getState(params.actor.schoolId),
      studentRepository.getSnapshot(params.actor.schoolId, {
        asPlatformAdmin: isPlatformRole(params.actor.role),
      }),
    ]);

    let exam: ExamRecord | undefined;
    if (params.examId) {
      exam = state.exams.find((e) => e.id === params.examId);
    } else if (params.term) {
      const normalizedTerm = params.term.trim().toLowerCase();
      exam = state.exams
        .filter((e) => e.status === "PUBLISHED")
        .find(
          (e) =>
            normalizedTerm.includes(e.title.toLowerCase()) ||
            normalizedTerm.includes(e.term.toLowerCase()),
        );
    }
    if (!exam) {
      exam = state.exams.find((e) => e.status === "PUBLISHED");
    }
    if (!exam) {
      throw new NotFoundError("Examination record not found.");
    }

    if (exam.status !== "PUBLISHED" && (ownedIds !== null || !params.allowDraftPreview)) {
      throw new AuthorizationError("Report card download is only available after exam results are published.");
    }

    let result: CalculatedStudentExamResult | undefined;
    if (exam.status === "PUBLISHED" && state.publishedSnapshots[exam.id]) {
      result = state.publishedSnapshots[exam.id]!.find((r) => r.studentId === params.studentId);
    }

    if (!result) {
      const student = studentSnap.students.find((s) => s.id === params.studentId);
      if (!student) throw new NotFoundError("Student not found in school tenant.");
      const calculated = calculateExamResultsForExam({
        examId: exam.id,
        papers: state.papers,
        marks: state.marks,
        students: [
          {
            id: student.id,
            studentName: student.studentName,
            admissionNumber: student.admissionNumber,
            className: student.currentGrade,
            sectionName: student.currentSection || "A",
            academicYear: student.currentAcademicYear,
          },
        ],
        gradingScale: state.gradingScale,
      });
      result = calculated[0];
    }

    if (!result) {
      throw new NotFoundError("No scheduled papers or marks found for this student in this exam.");
    }

    return {
      schoolName: params.actor.schoolName,
      exam,
      result,
      gradingScale: state.gradingScale,
    };
  },
};
