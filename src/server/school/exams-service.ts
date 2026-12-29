import "server-only";
import { randomUUID } from "crypto";
import { authRepository } from "@/server/auth/auth-repository";
import { academicsRepository } from "@/server/school/academics-repository";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import { studentRepository } from "@/server/school/student-repository";
import { studentDossierRepository } from "@/server/school/student-dossier-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { examsRepository, type TenantExamsModuleState } from "@/server/school/exams-repository";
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
  validateGradingBands,
} from "@/modules/exams/calculator";
import {
  REPORT_CARD_THEME_PRESETS,
  computeReportCardRevisionHash,
  isExamPublishedAndLive,
  resolveEffectiveReportCardTheme,
  type ReportCardCustomizationConfig,
} from "@/modules/exams/report-card-themes";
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
import type {
  ExamActionInput,
  ReportCardThemeMutationInput,
} from "@/modules/exams/schemas";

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

// Persistence is delegated to examsRepository (normalized, RLS-protected PostgreSQL tables + test memory store).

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

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([className, data]) => ({
      className,
      sections: data.sections.size > 0 ? Array.from(data.sections).sort() : [],
      subjects: Array.from(data.subjects).sort(),
    }));
}

function enrichExamWithSchedule(
  exam: ExamRecord,
  state: TenantExamsModuleState,
): ExamRecord {
  const map = state.examSettings.extended?.scheduledPublishAtMap;
  const scheduled = map && typeof map[exam.id] === "string" ? map[exam.id]! : exam.scheduledPublishAt ?? null;
  return { ...exam, scheduledPublishAt: scheduled };
}

function resolveActiveThemeFromState(
  state: TenantExamsModuleState,
): ReportCardCustomizationConfig {
  return resolveEffectiveReportCardTheme(state.examSettings.extended?.activeReportCardTheme ?? null);
}

function computeClassAveragePct(
  rows: CalculatedStudentExamResult[],
  className: string,
  sectionName?: string | null,
): number | null {
  const targetCls = className.trim().toLowerCase();
  const targetSec = sectionName && sectionName !== "ALL" ? sectionName.trim().toLowerCase() : null;
  const matching = rows.filter(
    (r) =>
      r.evaluatedCount > 0 &&
      r.className.trim().toLowerCase() === targetCls &&
      (!targetSec || r.sectionName.trim().toLowerCase() === targetSec),
  );
  if (matching.length === 0) return null;
  const sum = matching.reduce((acc, r) => acc + r.percentage, 0);
  return Math.round((sum / matching.length) * 10) / 10;
}

async function queueReportCardPdfJobs(params: {
  actor: ExamsActorContext;
  examId: string;
  studentIds: string[];
  classSections?: Array<{ className: string; sectionName: string }>;
  trigger: "MARKS_ENTRY" | "EXAM_PUBLISHED" | "THEME_CHANGED";
  versionSeed: string;
}): Promise<void> {
  try {
    const { schoolJobsService } = await import("@/server/jobs/school-jobs");
    const jobActor = {
      userId: params.actor.userId,
      userName: params.actor.userName,
      role: params.actor.role,
      schoolId: params.actor.schoolId,
      schoolSlug: params.actor.schoolSlug,
      schoolName: params.actor.schoolName,
    };

    // Cap per-call enqueue burst to stay fast & bounded; any uncached student renders lazily on first hit
    const limitedStudents = Array.from(new Set(params.studentIds)).slice(0, 60);
    await Promise.allSettled(
      limitedStudents.map((studentId) =>
        schoolJobsService.enqueue(jobActor, {
          jobType: "REPORT_CARD_PDF_GENERATE",
          idempotencyKey: `rc:${params.examId}:${studentId}:${params.versionSeed}`,
          payload: {
            examId: params.examId,
            studentId,
            trigger: params.trigger,
          },
        }),
      ),
    );

    const uniqueClasses = params.classSections ?? [];
    await Promise.allSettled(
      uniqueClasses.slice(0, 20).map((cs) =>
        schoolJobsService.enqueue(jobActor, {
          jobType: "CLASS_REPORT_CARDS_BULK_PDF_GENERATE",
          idempotencyKey: `rc-bulk:${params.examId}:${cs.className}:${cs.sectionName}:${params.versionSeed}`,
          payload: {
            examId: params.examId,
            className: cs.className,
            sectionName: cs.sectionName,
            trigger: params.trigger,
          },
        }),
      ),
    );
  } catch (err) {
    logger.warn(
      { err, schoolId: params.actor.schoolId, examId: params.examId, trigger: params.trigger },
      "[ExamsService] Background report card PDF enqueue warning",
    );
  }
}

function buildStudentHistory(params: {
  state: TenantExamsModuleState;
  studentId: string | null;
}): StudentPublishedHistoryItem[] {
  if (!params.studentId) return [];
  const publishedExams = params.state.exams
    .map((ex) => enrichExamWithSchedule(ex, params.state))
    .filter((ex) => isExamPublishedAndLive(ex))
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
      examsRepository.getState(actor.schoolId),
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

    const enrichedExams = state.exams.map((ex) => enrichExamWithSchedule(ex, state));
    const visibleExams = ownedIds
      ? enrichedExams.filter((ex) => isExamPublishedAndLive(ex))
      : enrichedExams;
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

    const linkedCountByName = new Map<string, number>();
    for (const ex of state.exams) {
      const tKey = (ex.examType || "").trim().toUpperCase();
      if (tKey === "UNIT_TEST") {
        linkedCountByName.set("unit test", (linkedCountByName.get("unit test") ?? 0) + 1);
      } else if (tKey === "TERM_EXAM") {
        linkedCountByName.set("term examination", (linkedCountByName.get("term examination") ?? 0) + 1);
        linkedCountByName.set("mid-term examination", (linkedCountByName.get("mid-term examination") ?? 0) + 1);
        linkedCountByName.set("half-yearly exam", (linkedCountByName.get("half-yearly exam") ?? 0) + 1);
      } else if (tKey === "FINAL_EXAM") {
        linkedCountByName.set("annual examination", (linkedCountByName.get("annual examination") ?? 0) + 1);
        linkedCountByName.set("final annual exam", (linkedCountByName.get("final annual exam") ?? 0) + 1);
      } else if (tKey === "PRACTICAL") {
        linkedCountByName.set("practical lab assessment", (linkedCountByName.get("practical lab assessment") ?? 0) + 1);
        linkedCountByName.set("practical assessment", (linkedCountByName.get("practical assessment") ?? 0) + 1);
      }
      const exactTitle = ex.title.trim().toLowerCase();
      linkedCountByName.set(exactTitle, (linkedCountByName.get(exactTitle) ?? 0) + 1);
    }
    const typeMeta = state.examSettings.extended?.examTypeMeta ?? {};
    const enrichedExamTypes = state.examTypes.map((t) => {
      const normName = t.name.trim().toLowerCase();
      const meta = typeMeta[normName] ?? typeMeta[t.id] ?? {};
      return {
        ...t,
        code: t.code ?? meta.code ?? null,
        category: t.category ?? meta.category,
        durationMinutes: t.durationMinutes ?? meta.durationMinutes ?? null,
        linkedSchedulesCount: linkedCountByName.get(normName) ?? 0,
      };
    });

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
      examSettings: state.examSettings,
      examTypes: enrichedExamTypes,
      recentChanges: ownedIds ? [] : state.recentChanges.slice(0, 30),
      calculatedResultsByExam,
      studentHistory: buildStudentHistory({ state, studentId: selectedStudentId }),
      selectedStudentId,
    };
  },

  async applyAction(
    actor: ExamsActorContext,
    input: ExamActionInput,
  ): Promise<{ examId?: string; publishedCount?: number; savedMarksCount?: number; deleted?: boolean }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "exams:write");

    const isTeacherWritableAction =
      input.action === "SAVE_SUBJECT_MARKS" || input.action === "DELETE_SUBJECT_MARK";

    if (!isTeacherWritableAction && !isLeadershipRole(actor.role)) {
      throw new AuthorizationError(
        "Only School Administrators or Principals can manage exams, grading scales, or publish results.",
      );
    }

    const nowIso = new Date().toISOString();

    if (input.action === "CREATE_EXAM") {
      const id = randomUUID();
      await examsRepository.saveState(actor.schoolId, (state) => {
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
          examType: input.examType,
          academicYear: input.academicYear,
          term: input.term,
          classScope: input.classScope || "ALL",
          startDate: input.startDate,
          endDate: input.endDate,
          scheduledPublishAt: input.scheduledPublishAt ?? null,
          description: input.description ?? null,
          status: "DRAFT",
          publishedAt: null,
          publishedByName: null,
          createdByName: actor.userName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const prevExtended = state.examSettings.extended ?? ({} as NonNullable<typeof state.examSettings.extended>);
        const nextScheduleMap = { ...(prevExtended.scheduledPublishAtMap ?? {}) };
        if (input.scheduledPublishAt) {
          nextScheduleMap[id] = input.scheduledPublishAt;
        }
        return {
          ...state,
          exams: [exam, ...state.exams],
          examSettings: input.scheduledPublishAt
            ? {
                ...state.examSettings,
                extended: { ...prevExtended, scheduledPublishAtMap: nextScheduleMap },
              }
            : state.examSettings,
        };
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
      await examsRepository.saveState(actor.schoolId, (state) => {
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

    if (input.action === "UPDATE_EXAM") {
      await examsRepository.saveState(actor.schoolId, (state) => {
        const target = state.exams.find((e) => e.id === input.examId);
        if (!target) throw new NotFoundError("Exam not found.");
        const duplicate = state.exams.some(
          (ex) =>
            ex.id !== input.examId &&
            ex.title.toLowerCase() === input.title.toLowerCase() &&
            ex.academicYear === input.academicYear,
        );
        if (duplicate) {
          throw new ConflictError(
            `An exam titled "${input.title}" already exists for ${input.academicYear}.`,
          );
        }
        const prevExtended = state.examSettings.extended ?? ({} as NonNullable<typeof state.examSettings.extended>);
        const nextScheduleMap = { ...(prevExtended.scheduledPublishAtMap ?? {}) };
        if (input.scheduledPublishAt !== undefined) {
          if (input.scheduledPublishAt) nextScheduleMap[input.examId] = input.scheduledPublishAt;
          else delete nextScheduleMap[input.examId];
        }
        return {
          ...state,
          exams: state.exams.map((ex) =>
            ex.id === input.examId
              ? {
                  ...ex,
                  title: input.title,
                  examType: input.examType,
                  academicYear: input.academicYear,
                  term: input.term,
                  classScope: input.classScope || "ALL",
                  startDate: input.startDate,
                  endDate: input.endDate,
                  scheduledPublishAt:
                    input.scheduledPublishAt !== undefined
                      ? input.scheduledPublishAt
                      : ex.scheduledPublishAt ?? null,
                  description: input.description ?? null,
                  updatedAt: nowIso,
                }
              : ex,
          ),
          examSettings:
            input.scheduledPublishAt !== undefined
              ? {
                  ...state.examSettings,
                  extended: { ...prevExtended, scheduledPublishAtMap: nextScheduleMap },
                }
              : state.examSettings,
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.updated",
        entityType: "exam",
        entityId: input.examId,
        details: { actorRole: actor.role, title: input.title, examType: input.examType },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { examId: input.examId };
    }

    if (input.action === "UPSERT_TIMETABLE_PAPER") {
      await examsRepository.saveState(actor.schoolId, (state) => {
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
          invigilatorName: input.invigilatorName ?? null,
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
      await examsRepository.saveState(actor.schoolId, (state) => {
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

    if (input.action === "PUBLISH_TIMETABLE") {
      await examsRepository.saveState(actor.schoolId, (state) => {
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        const examPapers = state.papers.filter((p) => p.examId === input.examId);
        if (examPapers.length === 0) {
          throw new ValidationError("Add at least one subject paper before publishing the timetable.");
        }
        return {
          ...state,
          exams: state.exams.map((ex) =>
            ex.id === input.examId
              ? {
                  ...ex,
                  status: ex.status === "DRAFT" ? ("SCHEDULED" as const) : ex.status,
                  updatedAt: nowIso,
                }
              : ex,
          ),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.timetable_published",
        entityType: "exam",
        entityId: input.examId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { examId: input.examId };
    }

    if (input.action === "COPY_TIMETABLE") {
      await examsRepository.saveState(actor.schoolId, (state) => {
        const targetExam = state.exams.find((e) => e.id === input.targetExamId);
        if (!targetExam) throw new NotFoundError("Target exam not found.");
        if (targetExam.status === "PUBLISHED") {
          throw new ConflictError("Cannot copy timetable into a published exam.");
        }
        const sourcePapers = state.papers.filter(
          (p) =>
            p.examId === input.sourceExamId &&
            p.className.toLowerCase() === input.sourceClassName.toLowerCase(),
        );
        if (sourcePapers.length === 0) {
          throw new ValidationError("No papers found in the selected source timetable to copy.");
        }
        const sectionNormalized = input.targetSectionName.trim() || "ALL";
        const newPapers: ExamTimetablePaperRecord[] = [];
        for (const src of sourcePapers) {
          const exists = state.papers.some(
            (p) =>
              p.examId === input.targetExamId &&
              p.className.toLowerCase() === input.targetClassName.toLowerCase() &&
              p.sectionName.toLowerCase() === sectionNormalized.toLowerCase() &&
              p.subjectName.toLowerCase() === src.subjectName.toLowerCase(),
          );
          if (!exists) {
            newPapers.push({
              id: randomUUID(),
              examId: input.targetExamId,
              className: input.targetClassName,
              sectionName: sectionNormalized,
              subjectName: src.subjectName,
              examDate: src.examDate,
              startTime: src.startTime,
              endTime: src.endTime,
              roomName: src.roomName,
              invigilatorName: src.invigilatorName ?? null,
              maxMarks: src.maxMarks,
              passingMarks: src.passingMarks,
              sortOrder: state.papers.length + newPapers.length + 1,
            });
          }
        }
        return {
          ...state,
          papers: [...state.papers, ...newPapers],
          exams: state.exams.map((ex) =>
            ex.id === input.targetExamId && ex.status === "DRAFT"
              ? { ...ex, status: "SCHEDULED" as const, updatedAt: nowIso }
              : ex,
          ),
        };
      });
      return { examId: input.targetExamId };
    }

    if (input.action === "UPDATE_GRADING_SCALE") {
      const bandErr = validateGradingBands(input.bands);
      if (bandErr) throw new ValidationError(bandErr);

      const sortedBands = [...input.bands].sort((a, b) => b.minPercentage - a.minPercentage);
      await examsRepository.saveState(actor.schoolId, (state) => ({
        ...state,
        gradingScale: {
          roundingMode: input.roundingMode,
          overallPassPercentage: input.overallPassPercentage,
          bands: sortedBands,
          ...(input.settings
            ? { settings: input.settings }
            : state.gradingScale.settings
              ? { settings: state.gradingScale.settings }
              : {}),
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
      await examsRepository.saveState(actor.schoolId, (state) => {
        if (
          !isLeadershipRole(actor.role) &&
          state.examSettings &&
          state.examSettings.allowTeacherMarksEntry === false
        ) {
          throw new AuthorizationError(
            "Teacher marks entry is currently disabled by School Administration.",
          );
        }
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

      // Auto-generate updated draft report cards in the background so marksheets stay warm
      const touchedStudentIds = input.entries.map((e) => e.studentId);
      const revSeed = computeReportCardRevisionHash({
        examId: input.examId,
        paperId: input.paperId,
        at: nowIso,
        count: savedMarksCount,
      });
      void queueReportCardPdfJobs({
        actor,
        examId: input.examId,
        studentIds: touchedStudentIds,
        trigger: "MARKS_ENTRY",
        versionSeed: revSeed,
      });

      return { examId: input.examId, savedMarksCount };
    }

    if (input.action === "DELETE_SUBJECT_MARK") {
      let deletedStudentName = "";
      let deletedSubjectName = "";
      let previousMarks: number | null = null;
      let previousAbsent = false;

      await examsRepository.saveState(actor.schoolId, (state) => {
        if (
          !isLeadershipRole(actor.role) &&
          state.examSettings &&
          state.examSettings.allowTeacherMarksEntry === false
        ) {
          throw new AuthorizationError(
            "Teacher marks entry is currently disabled by School Administration.",
          );
        }
        const exam = state.exams.find((e) => e.id === input.examId);
        if (!exam) throw new NotFoundError("Exam not found.");
        if (exam.status === "PUBLISHED") {
          throw new ConflictError(
            "Exam results are already published and locked. Ask a School Admin to reopen the exam first.",
          );
        }

        const idx = state.marks.findIndex(
          (m) =>
            m.examId === input.examId &&
            m.paperId === input.paperId &&
            m.studentId === input.studentId,
        );
        if (idx < 0) {
          throw new NotFoundError("Student mark entry not found for this exam paper.");
        }

        const existing = state.marks[idx]!;
        deletedStudentName = existing.studentName;
        deletedSubjectName = existing.subjectName;
        previousMarks = existing.marksObtained;
        previousAbsent = existing.isAbsent;

        const nextMarks = state.marks.filter((_, i) => i !== idx);
        const auditChange: ExamAuditChangeRecord = {
          id: randomUUID(),
          examId: input.examId,
          paperId: input.paperId,
          subjectName: existing.subjectName,
          studentId: existing.studentId,
          studentName: existing.studentName,
          previousMarks,
          nextMarks: null,
          previousAbsent,
          nextAbsent: false,
          changedByName: actor.userName,
          changedAt: nowIso,
          reason: input.reason?.trim() || "Mark entry deleted",
        };

        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id ? { ...ex, updatedAt: nowIso } : ex,
        );

        return {
          ...state,
          exams: nextExams,
          marks: nextMarks,
          recentChanges: [auditChange, ...state.recentChanges].slice(0, 120),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.mark_deleted",
        entityType: "exam_paper",
        entityId: input.paperId,
        details: {
          actorRole: actor.role,
          examId: input.examId,
          studentId: input.studentId,
          studentName: deletedStudentName,
          subjectName: deletedSubjectName,
          previousMarks,
          previousAbsent,
          reason: input.reason ?? null,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { examId: input.examId, deleted: true };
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

      await examsRepository.saveState(actor.schoolId, (state) => {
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

        const prevExtended = state.examSettings.extended ?? ({} as NonNullable<typeof state.examSettings.extended>);
        const nextScheduleMap = { ...(prevExtended.scheduledPublishAtMap ?? {}) };
        if (input.scheduledPublishAt !== undefined) {
          if (input.scheduledPublishAt) nextScheduleMap[exam.id] = input.scheduledPublishAt;
          else delete nextScheduleMap[exam.id];
        }
        const effectiveScheduledPublishAt =
          input.scheduledPublishAt !== undefined
            ? input.scheduledPublishAt
            : nextScheduleMap[exam.id] ?? null;

        const nextExams = state.exams.map((ex) =>
          ex.id === exam.id
            ? {
                ...ex,
                status: "PUBLISHED" as const,
                scheduledPublishAt: effectiveScheduledPublishAt,
                publishedAt: nowIso,
                publishedByName: actor.userName,
                updatedAt: nowIso,
              }
            : ex,
        );

        return {
          ...state,
          exams: nextExams,
          examSettings: {
            ...state.examSettings,
            extended: { ...prevExtended, scheduledPublishAtMap: nextScheduleMap },
          },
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
        details: {
          actorRole: actor.role,
          title: publishedExamTitle,
          publishedStudents: snapshotRows.length,
          scheduledPublishAt: input.scheduledPublishAt ?? null,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      // Pre-generate every student's published PDF + bulk class packets into private R2/CDN
      const classSet = new Map<string, { className: string; sectionName: string }>();
      for (const row of snapshotRows) {
        const clsKey = `${row.className.toLowerCase()}::${row.sectionName.toLowerCase()}`;
        if (!classSet.has(clsKey)) {
          classSet.set(clsKey, { className: row.className, sectionName: row.sectionName });
        }
        const allKey = `${row.className.toLowerCase()}::ALL`;
        if (!classSet.has(allKey)) {
          classSet.set(allKey, { className: row.className, sectionName: "ALL" });
        }
      }
      const pubRevSeed = computeReportCardRevisionHash({
        examId: input.examId,
        status: "PUBLISHED",
        at: nowIso,
        count: snapshotRows.length,
      });
      await queueReportCardPdfJobs({
        actor,
        examId: input.examId,
        studentIds: snapshotRows.map((r) => r.studentId),
        classSections: Array.from(classSet.values()),
        trigger: "EXAM_PUBLISHED",
        versionSeed: pubRevSeed,
      });

      return { examId: input.examId, publishedCount: snapshotRows.length };
    }

    if (input.action === "REOPEN_EXAM") {
      await examsRepository.saveState(actor.schoolId, (state) => {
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

    if (input.action === "UPDATE_EXAM_SETTINGS") {
      let nextVersion = 1;
      await examsRepository.saveState(actor.schoolId, (state) => {
        const prevExtended = (state.examSettings.extended ?? {}) as Record<string, unknown>;
        const incomingExtended = (input.extended ?? {}) as Record<string, unknown>;
        const mergedExtended: Record<string, unknown> = {
          ...prevExtended,
          ...incomingExtended,
        };

        if (input.examTypes) {
          const nextMeta: Record<
            string,
            { code?: string | null; category?: string; durationMinutes?: number | null }
          > = {
            ...((prevExtended.examTypeMeta as Record<
              string,
              { code?: string | null; category?: string; durationMinutes?: number | null }
            >) ?? {}),
          };
          for (const et of input.examTypes) {
            nextMeta[et.name.trim().toLowerCase()] = {
              code: et.code ? et.code.trim().toUpperCase() : null,
              ...(et.category ? { category: et.category } : {}),
              durationMinutes: et.durationMinutes ?? null,
            };
          }
          mergedExtended.examTypeMeta = nextMeta;
        }

        if (input.resultRules) {
          mergedExtended.resultRules = input.resultRules;
        }

        if (input.reportCardTemplates) {
          mergedExtended.reportCardTemplates = input.reportCardTemplates;
          const def = input.reportCardTemplates.find((tpl) => tpl.isDefault);
          if (def) {
            mergedExtended.reportCardTemplate = def.name;
          }
        }

        const prevVersion =
          typeof prevExtended.settingsVersion === "number" ? prevExtended.settingsVersion : 0;
        nextVersion = prevVersion + 1;
        mergedExtended.settingsVersion = nextVersion;
        mergedExtended.updatedAt = nowIso;

        return {
          ...state,
          examSettings: {
            allowTeacherMarksEntry: input.allowTeacherMarksEntry,
            requireApprovalBeforePublish: input.requireApprovalBeforePublish,
            lockMarksAfterPublish: input.lockMarksAfterPublish,
            showRankOnReportCard: input.showRankOnReportCard,
            showClassAverage: input.showClassAverage,
            notifyParentsOnPublish: input.notifyParentsOnPublish,
            extended: mergedExtended as unknown as NonNullable<
              typeof state.examSettings.extended
            >,
          },
          ...(input.examTypes ? { examTypes: input.examTypes } : {}),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.exams.settings_updated",
        entityType: "exam_settings",
        entityId: actor.schoolId,
        details: {
          actorRole: actor.role,
          settingsVersion: nextVersion,
          updatedExamTypes: Boolean(input.examTypes),
          updatedResultRules: Boolean(input.resultRules),
          updatedReportCardTemplates: Boolean(input.reportCardTemplates),
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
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
    themeConfig: ReportCardCustomizationConfig;
    themeRevision: number;
    classAveragePct: number | null;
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
      examsRepository.getState(params.actor.schoolId),
      studentRepository.getSnapshot(params.actor.schoolId, {
        asPlatformAdmin: isPlatformRole(params.actor.role),
      }),
    ]);

    const enrichedExams = state.exams.map((ex) => enrichExamWithSchedule(ex, state));
    let exam: ExamRecord | undefined;
    if (params.examId) {
      exam = enrichedExams.find((e) => e.id === params.examId);
    } else if (params.term) {
      const normalizedTerm = params.term.trim().toLowerCase();
      exam = enrichedExams
        .filter((e) => isExamPublishedAndLive(e))
        .find(
          (e) =>
            normalizedTerm.includes(e.title.toLowerCase()) ||
            normalizedTerm.includes(e.term.toLowerCase()),
        );
    }
    if (!exam) {
      exam = enrichedExams.find((e) => isExamPublishedAndLive(e));
    }
    if (!exam) {
      throw new NotFoundError("Examination record not found.");
    }

    if (ownedIds !== null) {
      if (!isExamPublishedAndLive(exam)) {
        throw new AuthorizationError(
          exam.status === "PUBLISHED" && exam.scheduledPublishAt
            ? `Results for "${exam.title}" will be available for download on ${exam.scheduledPublishAt}.`
            : "Report card download is only available after exam results are published.",
        );
      }
    } else if (exam.status !== "PUBLISHED" && !params.allowDraftPreview) {
      throw new AuthorizationError("Report card download is only available after exam results are published.");
    }

    const rosterStudents: ExamsRosterStudentOption[] = studentSnap.students.map((s) => ({
      id: s.id,
      studentName: s.studentName,
      admissionNumber: s.admissionNumber,
      className: s.currentGrade,
      sectionName: s.currentSection || "A",
      academicYear: s.currentAcademicYear,
    }));

    let examResultsPool: CalculatedStudentExamResult[];
    if (exam.status === "PUBLISHED" && state.publishedSnapshots[exam.id]) {
      examResultsPool = state.publishedSnapshots[exam.id]!;
    } else {
      examResultsPool = calculateExamResultsForExam({
        examId: exam.id,
        papers: state.papers,
        marks: state.marks,
        students: rosterStudents,
        gradingScale: state.gradingScale,
      });
    }

    let result = examResultsPool.find((r) => r.studentId === params.studentId);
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

    const themeConfig = resolveActiveThemeFromState(state);
    const themeRevision = state.examSettings.extended?.reportCardThemeRevision ?? 1;
    const classAveragePct = computeClassAveragePct(
      examResultsPool,
      result.className,
      result.sectionName,
    );

    return {
      schoolName: params.actor.schoolName,
      exam,
      result,
      gradingScale: state.gradingScale,
      themeConfig,
      themeRevision,
      classAveragePct,
    };
  },

  async getClassReportCardsForBulkPdf(params: {
    actor: ExamsActorContext;
    examId: string;
    className: string;
    sectionName?: string | null;
    allowDraftPreview?: boolean;
  }): Promise<{
    schoolName: string;
    exam: ExamRecord;
    className: string;
    sectionName: string;
    results: CalculatedStudentExamResult[];
    gradingScale: GradingScaleConfig;
    themeConfig: ReportCardCustomizationConfig;
    themeRevision: number;
    classAveragePct: number | null;
  }> {
    authorize(
      { id: params.actor.userId, role: params.actor.role, schoolId: params.actor.schoolId },
      "exams:read",
    );
    if (isStudentOrGuardianRole(params.actor.role)) {
      throw new AuthorizationError("Forbidden: Bulk class report card download is restricted to staff and admins.");
    }

    const [state, studentSnap] = await Promise.all([
      examsRepository.getState(params.actor.schoolId),
      studentRepository.getSnapshot(params.actor.schoolId, {
        asPlatformAdmin: isPlatformRole(params.actor.role),
      }),
    ]);

    const rawExam = state.exams.find((e) => e.id === params.examId);
    if (!rawExam) throw new NotFoundError("Examination record not found.");
    const exam = enrichExamWithSchedule(rawExam, state);

    if (exam.status !== "PUBLISHED" && !params.allowDraftPreview) {
      throw new AuthorizationError("Pass preview=draft to export unpublished class report cards.");
    }

    const rosterStudents: ExamsRosterStudentOption[] = studentSnap.students.map((s) => ({
      id: s.id,
      studentName: s.studentName,
      admissionNumber: s.admissionNumber,
      className: s.currentGrade,
      sectionName: s.currentSection || "A",
      academicYear: s.currentAcademicYear,
    }));

    const fullPool =
      exam.status === "PUBLISHED" && state.publishedSnapshots[exam.id]
        ? state.publishedSnapshots[exam.id]!
        : calculateExamResultsForExam({
            examId: exam.id,
            papers: state.papers,
            marks: state.marks,
            students: rosterStudents,
            gradingScale: state.gradingScale,
          });

    const targetClass = params.className.trim();
    const targetSection = (params.sectionName || "ALL").trim() || "ALL";
    const results = fullPool.filter((r) => {
      if (r.className.trim().toLowerCase() !== targetClass.toLowerCase()) return false;
      if (
        targetSection.toUpperCase() !== "ALL" &&
        r.sectionName.trim().toLowerCase() !== targetSection.toLowerCase()
      ) {
        return false;
      }
      return true;
    });

    if (results.length === 0) {
      throw new NotFoundError(`No student report cards found for ${targetClass}${targetSection !== "ALL" ? ` - ${targetSection}` : ""}.`);
    }

    return {
      schoolName: params.actor.schoolName,
      exam,
      className: targetClass,
      sectionName: targetSection,
      results,
      gradingScale: state.gradingScale,
      themeConfig: resolveActiveThemeFromState(state),
      themeRevision: state.examSettings.extended?.reportCardThemeRevision ?? 1,
      classAveragePct: computeClassAveragePct(fullPool, targetClass, targetSection),
    };
  },

  async getReportCardThemeStudio(actor: ExamsActorContext): Promise<{
    presets: typeof REPORT_CARD_THEME_PRESETS;
    activeTheme: ReportCardCustomizationConfig;
    customThemes: ReportCardCustomizationConfig[];
    themeRevision: number;
    canActivateSchoolTheme: boolean;
    gradingScale: GradingScaleConfig;
  }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "exams:read");
    if (isStudentOrGuardianRole(actor.role)) {
      throw new AuthorizationError("Forbidden: Theme studio is restricted to teachers and school administrators.");
    }
    const state = await examsRepository.getState(actor.schoolId);
    return {
      presets: REPORT_CARD_THEME_PRESETS,
      activeTheme: resolveActiveThemeFromState(state),
      customThemes: state.examSettings.extended?.customReportCardThemes ?? [],
      themeRevision: state.examSettings.extended?.reportCardThemeRevision ?? 1,
      canActivateSchoolTheme: isLeadershipRole(actor.role),
      gradingScale: state.gradingScale,
    };
  },

  async saveReportCardTheme(
    actor: ExamsActorContext,
    input: ReportCardThemeMutationInput,
  ): Promise<{
    activeTheme: ReportCardCustomizationConfig;
    customThemes: ReportCardCustomizationConfig[];
    themeRevision: number;
  }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "exams:write");
    if (isStudentOrGuardianRole(actor.role)) {
      throw new AuthorizationError("Forbidden: Only teachers and school administrators can customize report card themes.");
    }
    if (input.mode === "ACTIVATE_SCHOOL_THEME" && !isLeadershipRole(actor.role)) {
      throw new AuthorizationError("Only School Administrators or Principals can set the active school report card theme.");
    }

    const nowIso = new Date().toISOString();
    let savedActive!: ReportCardCustomizationConfig;
    let savedCustom: ReportCardCustomizationConfig[] = [];
    let nextRevision = 1;
    let publishedExamIds: string[] = [];

    await examsRepository.saveState(actor.schoolId, (state) => {
      const prevExt = state.examSettings.extended ?? ({} as NonNullable<typeof state.examSettings.extended>);
      const existingCustom = Array.isArray(prevExt.customReportCardThemes)
        ? [...prevExt.customReportCardThemes]
        : [];
      const prevRev = typeof prevExt.reportCardThemeRevision === "number" ? prevExt.reportCardThemeRevision : 1;

      if (input.mode === "ACTIVATE_SCHOOL_THEME") {
        nextRevision = prevRev + 1;
        savedActive = resolveEffectiveReportCardTheme({
          ...input.config,
          updatedByName: actor.userName,
          updatedAt: nowIso,
        });
        savedCustom = existingCustom;
        publishedExamIds = input.regeneratePublished
          ? state.exams.filter((e) => e.status === "PUBLISHED").map((e) => e.id)
          : [];
        return {
          ...state,
          examSettings: {
            ...state.examSettings,
            showRankOnReportCard: savedActive.showRank,
            showClassAverage: savedActive.showClassAverage,
            extended: {
              ...prevExt,
              activeReportCardTheme: savedActive,
              reportCardThemeRevision: nextRevision,
              updatedAt: nowIso,
            },
          },
        };
      }

      if (input.mode === "SAVE_TEACHER_PRESET") {
        const presetId = input.config.presetId?.trim() || `custom-${randomUUID().slice(0, 8)}`;
        const entry = resolveEffectiveReportCardTheme({
          ...input.config,
          presetId,
          presetName: input.config.presetName,
          updatedByName: actor.userName,
          updatedAt: nowIso,
        });
        const idx = existingCustom.findIndex((p) => p.presetId === presetId);
        if (idx >= 0) existingCustom[idx] = entry;
        else existingCustom.unshift(entry);
        savedCustom = existingCustom.slice(0, 24);
        savedActive = resolveActiveThemeFromState(state);
        nextRevision = prevRev;
        return {
          ...state,
          examSettings: {
            ...state.examSettings,
            extended: {
              ...prevExt,
              customReportCardThemes: savedCustom,
              updatedAt: nowIso,
            },
          },
        };
      }

      // DELETE_CUSTOM_PRESET
      savedCustom = existingCustom.filter((p) => p.presetId !== input.presetId);
      savedActive = resolveActiveThemeFromState(state);
      nextRevision = prevRev;
      return {
        ...state,
        examSettings: {
          ...state.examSettings,
          extended: {
            ...prevExt,
            customReportCardThemes: savedCustom,
            updatedAt: nowIso,
          },
        },
      };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action:
        input.mode === "ACTIVATE_SCHOOL_THEME"
          ? "school.exams.report_card_theme_activated"
          : input.mode === "SAVE_TEACHER_PRESET"
            ? "school.exams.report_card_preset_saved"
            : "school.exams.report_card_preset_deleted",
      entityType: "exam_settings",
      entityId: actor.schoolId,
      details: {
        actorRole: actor.role,
        mode: input.mode,
        themeId: input.mode === "DELETE_CUSTOM_PRESET" ? null : input.config.themeId,
        themeRevision: nextRevision,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    // When Admin switches active theme, pre-warm latest published exam report cards on R2
    if (input.mode === "ACTIVATE_SCHOOL_THEME" && publishedExamIds.length > 0) {
      const state = await examsRepository.getState(actor.schoolId);
      for (const examId of publishedExamIds.slice(0, 3)) {
        const snap = state.publishedSnapshots[examId] ?? [];
        if (snap.length === 0) continue;
        void queueReportCardPdfJobs({
          actor,
          examId,
          studentIds: snap.map((s) => s.studentId),
          trigger: "THEME_CHANGED",
          versionSeed: `rev${nextRevision}`,
        });
      }
    }

    return {
      activeTheme: savedActive,
      customThemes: savedCustom,
      themeRevision: nextRevision,
    };
  },
};
