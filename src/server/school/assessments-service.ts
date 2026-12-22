import "server-only";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { AssessmentsAction, AssessmentsQuery } from "@/modules/assessments/schemas";
import type {
  AssessmentAnalyticsDTO,
  AssessmentDTO,
  AssessmentSubmissionDTO,
  AssessmentType,
  AssessmentsWorkspaceResponse,
  StudentAssessmentItemDTO,
} from "@/modules/assessments/types";
import {
  assessmentsRepository,
  type StoredAssessment,
  type StoredAssessmentSubmission,
} from "@/server/school/assessments-repository";
import { assessmentsStorage } from "@/server/school/assessments-storage";
import { parentRepository } from "@/server/school/parent-repository";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface AssessmentsActorContext {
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
const ASSESSMENT_TYPE_ORDER: Array<{ type: AssessmentType; label: string }> = [
  { type: "UNIT_TEST", label: "Unit Tests" },
  { type: "ASSIGNMENT", label: "Class Assignments" },
  { type: "QUIZ", label: "Quizzes" },
  { type: "WORKSHEET", label: "Worksheets" },
];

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

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

interface RosterStudent {
  id: string;
  fullName: string;
  admissionNumber: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  classKey: string;
  sectionLower: string;
}

interface TeacherScopeInfo {
  teacherId: string;
  teacherName: string;
  classKeys: Set<string>;
  classes: Array<{ className: string; sectionName: string; label: string }>;
  subjects: Set<string>;
}

async function resolveTeacherScope(actor: AssessmentsActorContext): Promise<TeacherScopeInfo> {
  if (isSchoolAdminActor(actor.role)) {
    return {
      teacherId: actor.userId,
      teacherName: actor.userName || "School Admin",
      classKeys: new Set(),
      classes: [],
      subjects: new Set(),
    };
  }
  const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
  const teachers = snap?.teachers ?? [];
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
  const matched = teachers.find(
    (t) =>
      (t.userId && t.userId === actor.userId) ||
      (emailLower && t.email && t.email.trim().toLowerCase() === emailLower) ||
      (phoneDigits && t.phone && t.phone.replace(/\D/g, "") === phoneDigits),
  );
  if (!matched) {
    return {
      teacherId: actor.userId,
      teacherName: actor.userName || "Teacher",
      classKeys: new Set(),
      classes: [],
      subjects: new Set(),
    };
  }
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
  return {
    teacherId: matched.id,
    teacherName: matched.fullName || actor.userName || "Teacher",
    classKeys,
    classes: Array.from(classesMap.values()),
    subjects,
  };
}

function assertTeacherClassAccess(
  actorRole: string,
  scope: TeacherScopeInfo,
  className: string,
  sectionName: string,
): void {
  if (isSchoolAdminActor(actorRole)) return;
  if (scope.classKeys.size === 0) return;
  const exact = `${normalizeClassKey(className)}::${(sectionName || "A").toLowerCase()}`;
  const loose = normalizeClassKey(className);
  if (!scope.classKeys.has(exact) && !scope.classKeys.has(loose)) {
    throw new AuthorizationError(
      `Forbidden: You are not assigned to ${formatClassLabel(className, sectionName)}.`,
    );
  }
}

async function loadRosterStudents(schoolId: string): Promise<RosterStudent[]> {
  const snap = await studentRepository.getSnapshot(schoolId).catch(() => null);
  return (snap?.students ?? []).map((st, idx) => {
    const grade = st.currentGrade || "";
    const sec = st.currentSection || "A";
    return {
      id: st.id,
      fullName: st.studentName || "Student",
      admissionNumber: st.admissionNumber || "",
      rollNumber: st.currentRollNumber || String(idx + 1).padStart(2, "0"),
      className: grade,
      sectionName: sec,
      classKey: normalizeClassKey(grade),
      sectionLower: sec.trim().toLowerCase(),
    };
  });
}

async function resolveEnrolledStudentsForActor(
  actor: AssessmentsActorContext,
  studentId?: string,
): Promise<RosterStudent[]> {
  const [studentSnap, parentSnap] = await Promise.all([
    studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    actor.role.toUpperCase() === "STUDENT"
      ? Promise.resolve(null)
      : parentRepository.getSnapshot(actor.schoolId).catch(() => null),
  ]);
  const allStudents = studentSnap?.students ?? [];
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");

  let matched = allStudents;
  if (actor.role.toUpperCase() === "STUDENT") {
    matched = allStudents.filter(
      (st) =>
        (studentId && st.id === studentId) ||
        (emailLower && st.email?.trim().toLowerCase() === emailLower) ||
        (phoneDigits && st.phone?.replace(/\D/g, "") === phoneDigits) ||
        st.id === actor.userId,
    );
  } else {
    const guardian = (parentSnap?.guardians ?? []).find(
      (g) =>
        g.userId === actor.userId ||
        (emailLower && g.email?.trim().toLowerCase() === emailLower) ||
        (phoneDigits && g.phone?.replace(/\D/g, "") === phoneDigits),
    );
    const wardIds = new Set((guardian?.wards ?? []).map((w) => w.studentId));
    matched = allStudents.filter((st) => {
      if (studentId && st.id === studentId && (wardIds.size === 0 || wardIds.has(st.id))) {
        return true;
      }
      if (wardIds.has(st.id)) return true;
      return (
        (emailLower && st.guardianEmail?.trim().toLowerCase() === emailLower) ||
        (phoneDigits && st.guardianPhone?.replace(/\D/g, "") === phoneDigits)
      );
    });
  }

  return matched.map((st, idx) => ({
    id: st.id,
    fullName: st.studentName || "Student",
    admissionNumber: st.admissionNumber || "",
    rollNumber: st.currentRollNumber || String(idx + 1).padStart(2, "0"),
    className: st.currentGrade || "",
    sectionName: st.currentSection || "A",
    classKey: normalizeClassKey(st.currentGrade || ""),
    sectionLower: (st.currentSection || "A").trim().toLowerCase(),
  }));
}

function hydrateAssessmentDTO(
  a: StoredAssessment,
  submissions: StoredAssessmentSubmission[],
  roster: RosterStudent[],
): AssessmentDTO {
  const aClassKey = normalizeClassKey(a.className);
  const aSec = (a.sectionName || "A").trim().toLowerCase();
  const classStudents = roster.filter(
    (st) => st.classKey === aClassKey && (!aSec || aSec === "all" || st.sectionLower === aSec),
  );
  const subs = submissions.filter((s) => s.assessmentId === a.id);
  const submittedCount = subs.filter((s) => s.status === "SUBMITTED" || s.status === "LATE").length;
  const graded = subs.filter((s) => s.marksObtained !== null);
  const averagePct =
    graded.length > 0 && a.totalMarks > 0
      ? Math.round(
          (graded.reduce((sum, s) => sum + Number(s.marksObtained ?? 0), 0) /
            graded.length /
            a.totalMarks) *
            100,
        )
      : null;

  return {
    ...a,
    submittedCount,
    totalStudents: Math.max(classStudents.length, subs.length),
    averagePct,
  };
}

function buildAnalytics(
  scopedAssessments: StoredAssessment[],
  allSubmissions: StoredAssessmentSubmission[],
): AssessmentAnalyticsDTO {
  const scopedById = new Map(scopedAssessments.map((a) => [a.id, a]));
  const scopedSubs = allSubmissions.filter((s) => scopedById.has(s.assessmentId) && s.marksObtained !== null);

  const byType = ASSESSMENT_TYPE_ORDER.map(({ type, label }) => {
    const typeAssessments = scopedAssessments.filter((a) => a.type === type);
    const typeIds = new Set(typeAssessments.map((a) => a.id));
    const typeSubs = scopedSubs.filter((s) => typeIds.has(s.assessmentId));
    const avgPct =
      typeSubs.length > 0
        ? Math.round(
            typeSubs.reduce((sum, s) => {
              const a = scopedById.get(s.assessmentId);
              const max = a && a.totalMarks > 0 ? a.totalMarks : 1;
              return sum + (Number(s.marksObtained ?? 0) / max) * 100;
            }, 0) / typeSubs.length,
          )
        : 0;
    return {
      type,
      label,
      averagePct: avgPct,
      count: typeAssessments.length,
    };
  });

  const studentScores = new Map<
    string,
    { studentName: string; admissionNumber: string; pctSum: number; count: number }
  >();
  for (const s of scopedSubs) {
    const a = scopedById.get(s.assessmentId);
    if (!a || a.totalMarks <= 0) continue;
    const pct = (Number(s.marksObtained ?? 0) / a.totalMarks) * 100;
    const curr = studentScores.get(s.studentId) ?? {
      studentName: s.studentName,
      admissionNumber: s.admissionNumber,
      pctSum: 0,
      count: 0,
    };
    curr.pctSum += pct;
    curr.count += 1;
    studentScores.set(s.studentId, curr);
  }

  const topPerformers = Array.from(studentScores.entries())
    .map(([studentId, info]) => ({
      studentId,
      studentName: info.studentName,
      admissionNumber: info.admissionNumber,
      averagePct: Math.round(info.pctSum / info.count),
      assessmentsCount: info.count,
    }))
    .sort((a, b) => b.averagePct - a.averagePct || a.studentName.localeCompare(b.studentName))
    .slice(0, 8);

  return { byType, topPerformers };
}

export const assessmentsService = {
  async getWorkspace(
    actor: AssessmentsActorContext,
    query: AssessmentsQuery,
  ): Promise<AssessmentsWorkspaceResponse> {
    const isAdmin = isSchoolAdminActor(actor.role);
    const isLearner = isStudentOrParentActor(actor.role);
    const storage = assessmentsStorage.getStorageInfo();

    const [raw, roster, teacherScope] = await Promise.all([
      assessmentsRepository.listAllRaw(actor.schoolId),
      loadRosterStudents(actor.schoolId),
      isLearner ? Promise.resolve(null) : resolveTeacherScope(actor),
    ]);

    // Students & Parents: strictly return ONLY assigned assessments for enrolled class & ONLY their own submission
    if (isLearner) {
      const enrolled = await resolveEnrolledStudentsForActor(actor, query.studentId);
      const primaryStudent = enrolled[0] ?? null;
      const studentAssessments: StudentAssessmentItemDTO[] = raw.assessments
        .filter((a) => a.status !== "NOT_ASSIGNED")
        .filter((a) => {
          if (enrolled.length === 0) return false;
          const aClass = normalizeClassKey(a.className);
          const aSec = (a.sectionName || "A").trim().toLowerCase();
          return enrolled.some(
            (st) => st.classKey === aClass && (!aSec || aSec === "all" || st.sectionLower === aSec),
          );
        })
        .filter((a) => {
          if (query.subjectName && query.subjectName !== "ALL" && a.subjectName.toLowerCase() !== query.subjectName.toLowerCase()) {
            return false;
          }
          if (query.type !== "ALL" && a.type !== query.type) return false;
          return true;
        })
        .map((a) => {
          const dto = hydrateAssessmentDTO(a, raw.submissions, roster);
          const ownSub =
            primaryStudent
              ? raw.submissions.find(
                  (s) => s.assessmentId === a.id && s.studentId === primaryStudent.id,
                ) ?? null
              : raw.submissions.find(
                  (s) =>
                    s.assessmentId === a.id && enrolled.some((st) => st.id === s.studentId),
                ) ?? null;
          return {
            assessment: {
              ...dto,
              // Do not expose peer submission aggregates to individual students
              submittedCount: ownSub && ownSub.status !== "PENDING" ? 1 : 0,
              totalStudents: 1,
            },
            mySubmission: ownSub,
          };
        });

      const subjects = Array.from(
        new Set(studentAssessments.map((item) => item.assessment.subjectName)),
      ).sort();

      return {
        canManage: false,
        storage,
        filters: {
          academicYear: query.academicYear || "2026-2027",
          className: primaryStudent?.className || "ALL",
          sectionName: primaryStudent?.sectionName || "ALL",
          subjectName: query.subjectName || "ALL",
          type: query.type,
          submissionStatus: query.submissionStatus,
          assessmentId: studentAssessments[0]?.assessment.id ?? "",
          search: query.search ?? "",
        },
        filterOptions: {
          academicYears: Array.from(
            new Set([
              ...DEFAULT_ACADEMIC_YEARS,
              ...studentAssessments.map((i) => i.assessment.academicYear),
            ]),
          ),
          classes: [],
          subjects,
        },
        stats: {
          total: studentAssessments.length,
          assigned: studentAssessments.length,
          evaluated: studentAssessments.filter((i) => i.assessment.status === "EVALUATED").length,
          pending: studentAssessments.filter(
            (i) => !i.mySubmission || i.mySubmission.status === "PENDING",
          ).length,
          inProgress: studentAssessments.filter((i) => i.assessment.status === "IN_PROGRESS").length,
          notAssigned: 0,
          completionPct:
            studentAssessments.length > 0
              ? Math.round(
                  (studentAssessments.filter(
                    (i) => i.mySubmission && i.mySubmission.status !== "PENDING",
                  ).length /
                    studentAssessments.length) *
                    100,
                )
              : 0,
        },
        assessments: [],
        submissions: [],
        analytics: { byType: [], topPerformers: [] },
        studentAssessments,
      };
    }

    const scope = teacherScope!;
    const visibleAssessments = raw.assessments.filter((a) => {
      if (isAdmin) return true;
      if (a.createdByUserId === actor.userId) return true;
      if (scope.classKeys.size === 0) return true;
      const exact = `${normalizeClassKey(a.className)}::${a.sectionName.toLowerCase()}`;
      return scope.classKeys.has(exact) || scope.classKeys.has(normalizeClassKey(a.className));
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

    const scopedAssessments = visibleAssessments.filter((a) => {
      if (yearNorm && normalizeYear(a.academicYear) !== yearNorm) return false;
      if (classNorm && normalizeClassKey(a.className) !== classNorm) return false;
      if (secNorm && a.sectionName.trim().toLowerCase() !== secNorm) return false;
      if (subjNorm && a.subjectName.trim().toLowerCase() !== subjNorm) return false;
      return true;
    });

    const total = scopedAssessments.length;
    const evaluated = scopedAssessments.filter((a) => a.status === "EVALUATED").length;
    const inProgress = scopedAssessments.filter((a) => a.status === "IN_PROGRESS").length;
    const notAssigned = scopedAssessments.filter((a) => a.status === "NOT_ASSIGNED").length;
    const assigned = total - notAssigned;
    const completionPct = total > 0 ? Math.round((evaluated / total) * 100) : 0;

    const searchLower = query.search?.trim().toLowerCase() || "";
    const filteredAssessments = scopedAssessments
      .filter((a) => {
        if (query.type !== "ALL" && a.type !== query.type) return false;
        if (searchLower) {
          const hay = `${a.title} ${a.subjectName} ${a.type} ${a.instructions ?? ""}`.toLowerCase();
          if (!hay.includes(searchLower)) return false;
        }
        return true;
      })
      .map((a) => hydrateAssessmentDTO(a, raw.submissions, roster));

    // Submissions tab: hydrate full class roster for selected assessment
    const selectedAssessment =
      (query.assessmentId ? scopedAssessments.find((a) => a.id === query.assessmentId) : null) ??
      scopedAssessments[0] ??
      null;

    const submissions: AssessmentSubmissionDTO[] = [];
    if (selectedAssessment) {
      const targetClassKey = normalizeClassKey(selectedAssessment.className);
      const targetSec = (selectedAssessment.sectionName || "A").trim().toLowerCase();
      const classRoster = roster.filter(
        (st) =>
          st.classKey === targetClassKey &&
          (!targetSec || targetSec === "all" || st.sectionLower === targetSec),
      );
      const existingSubs = raw.submissions.filter((s) => s.assessmentId === selectedAssessment.id);
      const subByStudent = new Map(existingSubs.map((s) => [s.studentId, s]));

      const merged = new Map<string, AssessmentSubmissionDTO>();
      for (const st of classRoster) {
        const existing = subByStudent.get(st.id);
        merged.set(
          st.id,
          existing ?? {
            id: `pending-${selectedAssessment.id}-${st.id}`,
            schoolId: actor.schoolId,
            assessmentId: selectedAssessment.id,
            studentId: st.id,
            studentName: st.fullName,
            admissionNumber: st.admissionNumber,
            rollNumber: st.rollNumber,
            status: "PENDING",
            submittedAt: null,
            marksObtained: null,
            remarks: null,
            attachmentProvider: null,
            attachmentStorageKey: null,
            attachmentUrl: null,
            attachmentFileId: null,
            attachmentFileName: null,
            evaluatedByUserId: null,
            evaluatedAt: null,
            createdAt: selectedAssessment.createdAt,
            updatedAt: selectedAssessment.updatedAt,
          },
        );
      }
      for (const ex of existingSubs) {
        if (!merged.has(ex.studentId)) {
          merged.set(ex.studentId, ex);
        }
      }

      for (const row of merged.values()) {
        if (query.submissionStatus !== "ALL" && row.status !== query.submissionStatus) continue;
        submissions.push(row);
      }
      submissions.sort((a, b) => a.studentName.localeCompare(b.studentName));
    }

    const analytics = buildAnalytics(scopedAssessments, raw.submissions);

    // Filter dropdown options derived from tenant data + teacher allocations
    const yearsSet = new Set<string>([
      ...DEFAULT_ACADEMIC_YEARS,
      ...visibleAssessments.map((a) => a.academicYear),
    ]);
    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of scope.classes) classMap.set(`${c.className}::${c.sectionName}`, c);
    for (const a of visibleAssessments) {
      const k = `${a.className}::${a.sectionName || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: a.className,
          sectionName: a.sectionName || "A",
          label: formatClassLabel(a.className, a.sectionName || "A"),
        });
      }
    }
    for (const st of roster) {
      if (!st.className) continue;
      if (!isAdmin && scope.classKeys.size > 0) {
        const exact = `${st.classKey}::${st.sectionLower}`;
        if (!scope.classKeys.has(exact) && !scope.classKeys.has(st.classKey)) continue;
      }
      const k = `${st.className}::${st.sectionName || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: st.className,
          sectionName: st.sectionName || "A",
          label: formatClassLabel(st.className, st.sectionName || "A"),
        });
      }
    }
    const subjectsSet = new Set<string>([
      ...scope.subjects,
      ...visibleAssessments.map((a) => a.subjectName),
    ]);

    return {
      canManage: true,
      storage,
      filters: {
        academicYear: query.academicYear || "2026-2027",
        className: query.className || "ALL",
        sectionName: query.sectionName || "ALL",
        subjectName: query.subjectName || "ALL",
        type: query.type,
        submissionStatus: query.submissionStatus,
        assessmentId: selectedAssessment?.id ?? "",
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears: Array.from(yearsSet).sort().reverse(),
        classes: Array.from(classMap.values()),
        subjects: Array.from(subjectsSet).filter(Boolean).sort(),
      },
      stats: {
        total,
        assigned,
        evaluated,
        pending: inProgress,
        inProgress,
        notAssigned,
        completionPct,
      },
      assessments: filteredAssessments,
      submissions,
      analytics,
      studentAssessments: [],
    };
  },

  async applyAction(actor: AssessmentsActorContext, input: AssessmentsAction) {
    const isAdmin = isSchoolAdminActor(actor.role);
    const isLearner = isStudentOrParentActor(actor.role);

    if (input.action === "SUBMIT_STUDENT_WORK") {
      if (!isLearner) {
        throw new AuthorizationError("Forbidden: Only students or parents can submit learner work.");
      }
      const assessment = await assessmentsRepository.findAssessmentById(
        actor.schoolId,
        input.assessmentId,
      );
      if (!assessment || assessment.status === "NOT_ASSIGNED") {
        throw new NotFoundError("Assessment not found or not yet assigned.");
      }
      const enrolled = await resolveEnrolledStudentsForActor(actor);
      const aClass = normalizeClassKey(assessment.className);
      const aSec = (assessment.sectionName || "A").trim().toLowerCase();
      const student = enrolled.find(
        (st) => st.classKey === aClass && (!aSec || aSec === "all" || st.sectionLower === aSec),
      );
      if (!student) {
        throw new AuthorizationError("Forbidden: You are not enrolled in this assessment's class.");
      }

      const submissionStatus: "SUBMITTED" | "LATE" =
        todayIsoDate() > assessment.dueDate ? "LATE" : "SUBMITTED";
      const saved = await assessmentsRepository.upsertStudentSubmission({
        schoolId: actor.schoolId,
        assessmentId: assessment.id,
        studentId: student.id,
        studentName: student.fullName,
        admissionNumber: student.admissionNumber,
        rollNumber: student.rollNumber,
        status: submissionStatus,
        remarks: input.remarks ?? null,
        attachmentProvider: input.attachmentProvider ?? null,
        attachmentStorageKey: input.attachmentStorageKey ?? null,
        attachmentUrl: input.attachmentUrl ?? null,
        attachmentFileId: input.attachmentFileId ?? null,
        attachmentFileName: input.attachmentFileName ?? null,
      });

      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ASSESSMENT_STUDENT_SUBMITTED",
        entityType: "assessment_submissions",
        entityId: saved.id,
        details: { assessmentId: assessment.id, studentId: student.id, status: submissionStatus },
      });

      return { statusCode: 200, submission: saved };
    }

    // All remaining actions require Teacher or School Admin
    if (isLearner) {
      throw new AuthorizationError("Forbidden: Students and parents cannot manage assessments.");
    }
    const scope = await resolveTeacherScope(actor);

    if (input.action === "CREATE_ASSESSMENT") {
      assertTeacherClassAccess(actor.role, scope, input.className, input.sectionName);
      const passingMarks =
        input.passingMarks !== undefined
          ? Math.min(input.passingMarks, input.totalMarks)
          : Math.max(1, Math.round(input.totalMarks * 0.4));
      const nowIso = new Date().toISOString();
      const created = await assessmentsRepository.createAssessment({
        schoolId: actor.schoolId,
        academicYear: input.academicYear,
        className: input.className,
        sectionName: input.sectionName,
        subjectName: input.subjectName,
        title: input.title,
        type: input.type,
        totalMarks: input.totalMarks,
        passingMarks,
        dueDate: input.dueDate,
        instructions: input.instructions ?? null,
        status: input.assignNow ? "IN_PROGRESS" : "NOT_ASSIGNED",
        assignedAt: input.assignNow ? nowIso : null,
        attachmentProvider: input.attachmentProvider ?? null,
        attachmentStorageKey: input.attachmentStorageKey ?? null,
        attachmentUrl: input.attachmentUrl ?? null,
        attachmentFileId: input.attachmentFileId ?? null,
        attachmentFileName: input.attachmentFileName ?? null,
        createdByUserId: actor.userId,
        createdByName: scope.teacherName,
      });

      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ASSESSMENT_CREATED",
        entityType: "assessments",
        entityId: created.id,
        details: {
          title: created.title,
          type: created.type,
          status: created.status,
          className: created.className,
          sectionName: created.sectionName,
          subjectName: created.subjectName,
        },
      });
      logger.info(
        { schoolId: actor.schoolId, assessmentId: created.id, status: created.status },
        "Assessment created",
      );

      const roster = await loadRosterStudents(actor.schoolId);
      return {
        statusCode: 201,
        assessment: hydrateAssessmentDTO(created, [], roster),
      };
    }

    if (input.action === "ASSIGN_ASSESSMENT") {
      const existing = await assessmentsRepository.findAssessmentById(
        actor.schoolId,
        input.assessmentId,
      );
      if (!existing) throw new NotFoundError("Assessment not found.");
      assertTeacherClassAccess(actor.role, scope, existing.className, existing.sectionName);
      const updated = await assessmentsRepository.updateAssessmentStatus({
        schoolId: actor.schoolId,
        assessmentId: existing.id,
        status: existing.status === "EVALUATED" ? "EVALUATED" : "IN_PROGRESS",
        assignedAt: existing.assignedAt ?? new Date().toISOString(),
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ASSESSMENT_ASSIGNED",
        entityType: "assessments",
        entityId: updated.id,
      });
      const [allSubs, roster] = await Promise.all([
        assessmentsRepository.listSubmissionsForAssessment(actor.schoolId, updated.id),
        loadRosterStudents(actor.schoolId),
      ]);
      return {
        statusCode: 200,
        assessment: hydrateAssessmentDTO(updated, allSubs, roster),
      };
    }

    if (input.action === "DELETE_ASSESSMENT") {
      const existing = await assessmentsRepository.findAssessmentById(
        actor.schoolId,
        input.assessmentId,
      );
      if (!existing) throw new NotFoundError("Assessment not found.");
      if (!isAdmin && existing.createdByUserId !== actor.userId) {
        assertTeacherClassAccess(actor.role, scope, existing.className, existing.sectionName);
      }
      const { deleted, removedSubmissions } = await assessmentsRepository.deleteAssessment(
        actor.schoolId,
        existing.id,
      );
      if (deleted.attachmentStorageKey) {
        await assessmentsStorage
          .deleteAttachment({
            schoolId: actor.schoolId,
            storageKey: deleted.attachmentStorageKey,
            provider: deleted.attachmentProvider,
          })
          .catch(() => undefined);
      }
      for (const sub of removedSubmissions) {
        if (sub.attachmentStorageKey) {
          await assessmentsStorage
            .deleteAttachment({
              schoolId: actor.schoolId,
              storageKey: sub.attachmentStorageKey,
              provider: sub.attachmentProvider,
            })
            .catch(() => undefined);
        }
      }
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "ASSESSMENT_DELETED",
        entityType: "assessments",
        entityId: existing.id,
      });
      return { statusCode: 200, deleted: true };
    }

    // SAVE_SUBMISSIONS
    const existing = await assessmentsRepository.findAssessmentById(
      actor.schoolId,
      input.assessmentId,
    );
    if (!existing) throw new NotFoundError("Assessment not found.");
    assertTeacherClassAccess(actor.role, scope, existing.className, existing.sectionName);

    const roster = await loadRosterStudents(actor.schoolId);
    const rosterById = new Map(roster.map((st) => [st.id, st]));
    const currentSubs = await assessmentsRepository.listSubmissionsForAssessment(
      actor.schoolId,
      existing.id,
    );
    const currentByStudent = new Map(currentSubs.map((s) => [s.studentId, s]));

    const prepared = input.entries.map((entry) => {
      if (entry.marksObtained !== null && entry.marksObtained > existing.totalMarks) {
        throw new ValidationError(
          `Marks cannot exceed total marks (${existing.totalMarks}) for this assessment.`,
        );
      }
      const st = rosterById.get(entry.studentId);
      const prev = currentByStudent.get(entry.studentId);
      const nextStatus =
        entry.status ??
        (prev?.status && prev.status !== "PENDING"
          ? prev.status
          : entry.marksObtained !== null
            ? "SUBMITTED"
            : "PENDING");
      return {
        studentId: entry.studentId,
        studentName: st?.fullName ?? prev?.studentName ?? "Student",
        admissionNumber: st?.admissionNumber ?? prev?.admissionNumber ?? "",
        rollNumber: st?.rollNumber ?? prev?.rollNumber ?? "",
        status: nextStatus,
        marksObtained: entry.marksObtained,
        remarks: entry.remarks,
      };
    });

    await assessmentsRepository.upsertSubmissions({
      schoolId: actor.schoolId,
      assessmentId: existing.id,
      evaluatedByUserId: actor.userId,
      entries: prepared,
    });

    const refreshedSubs = await assessmentsRepository.listSubmissionsForAssessment(
      actor.schoolId,
      existing.id,
    );
    const submittedRows = refreshedSubs.filter(
      (s) => s.status === "SUBMITTED" || s.status === "LATE",
    );
    const allSubmittedGraded =
      submittedRows.length > 0 && submittedRows.every((s) => s.marksObtained !== null);
    let refreshedAssessment = existing;
    if (allSubmittedGraded && existing.status !== "EVALUATED") {
      refreshedAssessment = await assessmentsRepository.updateAssessmentStatus({
        schoolId: actor.schoolId,
        assessmentId: existing.id,
        status: "EVALUATED",
        assignedAt: existing.assignedAt ?? new Date().toISOString(),
      });
    } else if (existing.status === "NOT_ASSIGNED" && submittedRows.length > 0) {
      refreshedAssessment = await assessmentsRepository.updateAssessmentStatus({
        schoolId: actor.schoolId,
        assessmentId: existing.id,
        status: "IN_PROGRESS",
        assignedAt: existing.assignedAt ?? new Date().toISOString(),
      });
    }

    logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "ASSESSMENT_SUBMISSIONS_SAVED",
      entityType: "assessments",
      entityId: existing.id,
      details: {
        savedCount: prepared.length,
        assessmentStatus: refreshedAssessment.status,
      },
    });

    return {
      statusCode: 200,
      assessment: hydrateAssessmentDTO(refreshedAssessment, refreshedSubs, roster),
      submissions: refreshedSubs,
    };
  },
};
