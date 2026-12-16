import { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type {
  CalculatedStudentExamResult,
  ExamAuditChangeRecord,
  ExamMarkEntryRecord,
  ExamRecord,
  ExamSettingsConfig,
  ExamStatus,
  ExamTimetablePaperRecord,
  ExamType,
  ExamTypeDefinitionRecord,
  GradingScaleBand,
  GradingScaleConfig,
  RoundingMode,
} from "@/modules/exams/types";

export interface TenantExamsModuleState {
  exams: ExamRecord[];
  papers: ExamTimetablePaperRecord[];
  marks: ExamMarkEntryRecord[];
  gradingScale: GradingScaleConfig;
  examSettings: ExamSettingsConfig;
  examTypes: ExamTypeDefinitionRecord[];
  recentChanges: ExamAuditChangeRecord[];
  publishedSnapshots: Record<string, CalculatedStudentExamResult[]>;
}

export const DEFAULT_EXAM_TYPES: ExamTypeDefinitionRecord[] = [
  {
    id: "type-unit-test",
    name: "Unit Test",
    description: "Short assessment for a topic or unit",
    weightage: null,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "type-term-exam",
    name: "Term Examination",
    description: "Mid-term or term-wise examination",
    weightage: null,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: "type-annual-exam",
    name: "Annual Examination",
    description: "Final examination of the academic year",
    weightage: null,
    isActive: true,
    sortOrder: 3,
  },
];

export const DEFAULT_EXAM_SETTINGS: ExamSettingsConfig = {
  allowTeacherMarksEntry: true,
  requireApprovalBeforePublish: true,
  lockMarksAfterPublish: true,
  showRankOnReportCard: true,
  showClassAverage: true,
  notifyParentsOnPublish: true,
};

export function defaultExamsState(): TenantExamsModuleState {
  return {
    exams: [],
    papers: [],
    marks: [],
    gradingScale: createDefaultGradingScale(),
    examSettings: { ...DEFAULT_EXAM_SETTINGS },
    examTypes: DEFAULT_EXAM_TYPES.map((t) => ({ ...t })),
    recentChanges: [],
    publishedSnapshots: {},
  };
}

export function normalizeExamsState(
  raw: Partial<TenantExamsModuleState> | null | undefined,
): TenantExamsModuleState {
  const base = defaultExamsState();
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
    examSettings:
      raw.examSettings && typeof raw.examSettings === "object"
        ? { ...DEFAULT_EXAM_SETTINGS, ...raw.examSettings }
        : base.examSettings,
    examTypes:
      Array.isArray(raw.examTypes) && raw.examTypes.length > 0
        ? raw.examTypes
        : base.examTypes,
    recentChanges: Array.isArray(raw.recentChanges) ? raw.recentChanges.slice(0, 120) : [],
    publishedSnapshots:
      raw.publishedSnapshots && typeof raw.publishedSnapshots === "object"
        ? raw.publishedSnapshots
        : {},
  };
}

const EXAMS_STATE_CACHE_KEY = "exams:state:v1";

const globalForExams = globalThis as unknown as {
  __scholonixExamsStore?: Record<string, TenantExamsModuleState>;
  __scholonixExamTablesReady?: { ready: boolean; checkedAtMs: number };
};

function getMemoryState(schoolId: string): TenantExamsModuleState {
  if (!globalForExams.__scholonixExamsStore) {
    globalForExams.__scholonixExamsStore = {};
  }
  if (!globalForExams.__scholonixExamsStore[schoolId]) {
    globalForExams.__scholonixExamsStore[schoolId] = defaultExamsState();
  }
  return globalForExams.__scholonixExamsStore[schoolId]!;
}

async function canUseNormalizedExamTables(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  const cached = globalForExams.__scholonixExamTablesReady;
  if (cached && Date.now() - cached.checkedAtMs < 60_000) {
    return cached.ready;
  }
  if (!(await authRepository.canUsePrismaForPlatform())) return false;
  try {
    const rows = await db.$queryRaw<
      Array<{
        exams_tbl: string | null;
        papers_tbl: string | null;
        marks_tbl: string | null;
        scale_tbl: string | null;
        settings_tbl: string | null;
        types_tbl: string | null;
        logs_tbl: string | null;
      }>
    >`
      SELECT
        to_regclass('public.exams')::text AS exams_tbl,
        to_regclass('public.exam_timetable_papers')::text AS papers_tbl,
        to_regclass('public.exam_mark_entries')::text AS marks_tbl,
        to_regclass('public.exam_grading_scales')::text AS scale_tbl,
        to_regclass('public.exam_settings')::text AS settings_tbl,
        to_regclass('public.exam_type_definitions')::text AS types_tbl,
        to_regclass('public.exam_audit_logs')::text AS logs_tbl
    `;
    const r = rows[0];
    const ready = Boolean(
      r?.exams_tbl &&
        r?.papers_tbl &&
        r?.marks_tbl &&
        r?.scale_tbl &&
        r?.settings_tbl &&
        r?.types_tbl &&
        r?.logs_tbl,
    );
    globalForExams.__scholonixExamTablesReady = { ready, checkedAtMs: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

async function readStateInTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
): Promise<TenantExamsModuleState> {
  const [examRows, paperRows, markRows, scaleRow, settingRow, typeRows, logRows] = await Promise.all([
    tx.exam.findMany({ where: { schoolId }, orderBy: { startDate: "desc" } }),
    tx.examTimetablePaper.findMany({
      where: { schoolId },
      orderBy: [{ examDate: "asc" }, { sortOrder: "asc" }],
    }),
    tx.examMarkEntry.findMany({ where: { schoolId } }),
    tx.examGradingScale.findUnique({ where: { schoolId } }),
    tx.examSetting.findUnique({ where: { schoolId } }),
    tx.examTypeDefinition.findMany({
      where: { schoolId },
      orderBy: { sortOrder: "asc" },
    }),
    tx.examAuditLog.findMany({
      where: { schoolId },
      orderBy: { changedAt: "desc" },
      take: 120,
    }),
  ]);

  const baseScale = createDefaultGradingScale();
  const parsedBands = Array.isArray(scaleRow?.bandsJson)
    ? (scaleRow.bandsJson as unknown as GradingScaleBand[])
    : baseScale.bands;

  // Read any legacy published snapshots from admissionSetting.extendedConfig if needed
  const admissionSetting = await tx.admissionSetting.findUnique({
    where: { schoolId },
    select: { extendedConfig: true },
  });
  const extObj =
    admissionSetting?.extendedConfig && typeof admissionSetting.extendedConfig === "object"
      ? (admissionSetting.extendedConfig as Record<string, unknown>)
      : null;
  const legacyV1 = extObj?.examsModuleV1 as Partial<TenantExamsModuleState> | undefined;

  return {
    exams: examRows.map((e) => ({
      id: e.id,
      schoolId: e.schoolId,
      title: e.title,
      examType: (e.examType as ExamType) || "TERM_EXAM",
      academicYear: e.academicYear,
      term: e.term,
      classScope: e.classScope,
      startDate: e.startDate,
      endDate: e.endDate,
      description: e.description,
      status: e.status as ExamStatus,
      publishedAt: e.publishedAt ? e.publishedAt.toISOString() : null,
      publishedByName: e.publishedByName,
      createdByName: e.createdByName,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    })),
    papers: paperRows.map((p) => ({
      id: p.id,
      examId: p.examId,
      className: p.className,
      sectionName: p.sectionName,
      subjectName: p.subjectName,
      examDate: p.examDate,
      startTime: p.startTime,
      endTime: p.endTime,
      roomName: p.roomName,
      invigilatorName: p.invigilatorName,
      maxMarks: p.maxMarks,
      passingMarks: p.passingMarks,
      sortOrder: p.sortOrder,
    })),
    marks: markRows.map((m) => ({
      id: m.id,
      examId: m.examId,
      paperId: m.paperId,
      studentId: m.studentId,
      studentName: m.studentName,
      admissionNumber: m.admissionNumber,
      className: m.className,
      sectionName: m.sectionName,
      subjectName: m.subjectName,
      maxMarks: m.maxMarks,
      passingMarks: m.passingMarks,
      marksObtained: m.marksObtained,
      isAbsent: m.isAbsent,
      remarks: m.remarks,
      updatedByName: m.updatedByName,
      updatedAt: m.updatedAt.toISOString(),
    })),
    gradingScale: scaleRow
      ? {
          roundingMode: scaleRow.roundingMode as RoundingMode,
          overallPassPercentage: scaleRow.overallPassPercentage,
          bands: parsedBands.length >= 2 ? parsedBands : baseScale.bands,
          ...(scaleRow.configJson &&
          typeof scaleRow.configJson === "object" &&
          !Array.isArray(scaleRow.configJson) &&
          Object.keys(scaleRow.configJson as Record<string, unknown>).length > 0
            ? { settings: scaleRow.configJson as unknown as GradingScaleConfig["settings"] }
            : {}),
          updatedAt: scaleRow.updatedAt.toISOString(),
          updatedByName: scaleRow.updatedByName,
        }
      : baseScale,
    examSettings: settingRow
      ? {
          allowTeacherMarksEntry: settingRow.allowTeacherMarksEntry,
          requireApprovalBeforePublish: settingRow.requireApprovalBeforePublish,
          lockMarksAfterPublish: settingRow.lockMarksAfterPublish,
          showRankOnReportCard: settingRow.showRankOnReportCard,
          showClassAverage: settingRow.showClassAverage,
          notifyParentsOnPublish: settingRow.notifyParentsOnPublish,
          ...(settingRow.extendedConfig &&
          typeof settingRow.extendedConfig === "object" &&
          !Array.isArray(settingRow.extendedConfig) &&
          Object.keys(settingRow.extendedConfig as Record<string, unknown>).length > 0
            ? {
                extended: settingRow.extendedConfig as unknown as ExamSettingsConfig["extended"],
              }
            : {}),
        }
      : { ...DEFAULT_EXAM_SETTINGS },
    examTypes:
      typeRows.length > 0
        ? typeRows.map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            weightage: t.weightage,
            isActive: t.isActive,
            sortOrder: t.sortOrder,
          }))
        : DEFAULT_EXAM_TYPES.map((t) => ({ ...t })),
    recentChanges: logRows.map((l) => ({
      id: l.id,
      examId: l.examId,
      paperId: l.paperId,
      subjectName: l.subjectName,
      studentId: l.studentId,
      studentName: l.studentName,
      previousMarks: l.previousMarks,
      nextMarks: l.nextMarks,
      previousAbsent: l.previousAbsent,
      nextAbsent: l.nextAbsent,
      changedByName: l.changedByName,
      changedAt: l.changedAt.toISOString(),
      reason: l.reason,
    })),
    publishedSnapshots:
      legacyV1?.publishedSnapshots && typeof legacyV1.publishedSnapshots === "object"
        ? legacyV1.publishedSnapshots
        : {},
  };
}

export const examsRepository = {
  async getState(schoolId: string): Promise<TenantExamsModuleState> {
    if (await canUseNormalizedExamTables()) {
      const cached = await tenantCache.get<TenantExamsModuleState>(schoolId, EXAMS_STATE_CACHE_KEY);
      if (cached && cached.examSettings) {
        return cached;
      }
      return singleFlightCache(`exams_state:${schoolId}`, async () => {
        const state = await db.$transaction(async (tx: Prisma.TransactionClient) => {
          await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          return readStateInTx(tx, schoolId);
        });
        await tenantCache
          .set(schoolId, EXAMS_STATE_CACHE_KEY, state, withCacheTtlJitter(15))
          .catch(() => {});
        return state;
      });
    }
    return normalizeExamsState(getMemoryState(schoolId));
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantExamsModuleState) => TenantExamsModuleState,
  ): Promise<TenantExamsModuleState> {
    if (await canUseNormalizedExamTables()) {
      const saved = await db.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const current = await readStateInTx(tx, schoolId);
        const next = normalizeExamsState(updater(current));

        // 1. Sync Exams
        const nextExamIds = next.exams.map((e) => e.id);
        await tx.exam.deleteMany({
          where: {
            schoolId,
            ...(nextExamIds.length > 0 ? { id: { notIn: nextExamIds } } : {}),
          },
        });
        for (const ex of next.exams) {
          await tx.exam.upsert({
            where: { id: ex.id },
            create: {
              id: ex.id,
              schoolId,
              title: ex.title,
              examType: ex.examType ?? "TERM_EXAM",
              academicYear: ex.academicYear,
              term: ex.term,
              classScope: ex.classScope,
              startDate: ex.startDate,
              endDate: ex.endDate,
              description: ex.description,
              status: ex.status,
              publishedAt: ex.publishedAt ? new Date(ex.publishedAt) : null,
              publishedByName: ex.publishedByName,
              createdByName: ex.createdByName,
            },
            update: {
              title: ex.title,
              examType: ex.examType ?? "TERM_EXAM",
              academicYear: ex.academicYear,
              term: ex.term,
              classScope: ex.classScope,
              startDate: ex.startDate,
              endDate: ex.endDate,
              description: ex.description,
              status: ex.status,
              publishedAt: ex.publishedAt ? new Date(ex.publishedAt) : null,
              publishedByName: ex.publishedByName,
            },
          });
        }

        // 2. Sync Timetable Papers
        const nextPaperIds = next.papers.map((p) => p.id);
        await tx.examTimetablePaper.deleteMany({
          where: {
            schoolId,
            ...(nextPaperIds.length > 0 ? { id: { notIn: nextPaperIds } } : {}),
          },
        });
        for (const p of next.papers) {
          await tx.examTimetablePaper.upsert({
            where: { id: p.id },
            create: {
              id: p.id,
              schoolId,
              examId: p.examId,
              className: p.className,
              sectionName: p.sectionName,
              subjectName: p.subjectName,
              examDate: p.examDate,
              startTime: p.startTime,
              endTime: p.endTime,
              roomName: p.roomName,
              invigilatorName: p.invigilatorName ?? null,
              maxMarks: p.maxMarks,
              passingMarks: p.passingMarks,
              sortOrder: p.sortOrder,
            },
            update: {
              className: p.className,
              sectionName: p.sectionName,
              subjectName: p.subjectName,
              examDate: p.examDate,
              startTime: p.startTime,
              endTime: p.endTime,
              roomName: p.roomName,
              invigilatorName: p.invigilatorName ?? null,
              maxMarks: p.maxMarks,
              passingMarks: p.passingMarks,
              sortOrder: p.sortOrder,
            },
          });
        }

        // 3. Sync Mark Entries
        const nextMarkIds = next.marks.map((m) => m.id);
        await tx.examMarkEntry.deleteMany({
          where: {
            schoolId,
            ...(nextMarkIds.length > 0 ? { id: { notIn: nextMarkIds } } : {}),
          },
        });
        for (const m of next.marks) {
          await tx.examMarkEntry.upsert({
            where: {
              schoolId_paperId_studentId: {
                schoolId,
                paperId: m.paperId,
                studentId: m.studentId,
              },
            },
            create: {
              id: m.id,
              schoolId,
              examId: m.examId,
              paperId: m.paperId,
              studentId: m.studentId,
              studentName: m.studentName,
              admissionNumber: m.admissionNumber,
              className: m.className,
              sectionName: m.sectionName,
              subjectName: m.subjectName,
              maxMarks: m.maxMarks,
              passingMarks: m.passingMarks,
              marksObtained: m.marksObtained,
              isAbsent: m.isAbsent,
              remarks: m.remarks,
              updatedByName: m.updatedByName,
            },
            update: {
              marksObtained: m.marksObtained,
              isAbsent: m.isAbsent,
              remarks: m.remarks,
              updatedByName: m.updatedByName,
            },
          });
        }

        // 4. Sync Grading Scale
        await tx.examGradingScale.upsert({
          where: { schoolId },
          create: {
            schoolId,
            roundingMode: next.gradingScale.roundingMode,
            overallPassPercentage: next.gradingScale.overallPassPercentage,
            bandsJson: next.gradingScale.bands as unknown as Prisma.InputJsonValue,
            configJson: (next.gradingScale.settings ?? {}) as unknown as Prisma.InputJsonValue,
            updatedByName: next.gradingScale.updatedByName,
          },
          update: {
            roundingMode: next.gradingScale.roundingMode,
            overallPassPercentage: next.gradingScale.overallPassPercentage,
            bandsJson: next.gradingScale.bands as unknown as Prisma.InputJsonValue,
            configJson: (next.gradingScale.settings ?? {}) as unknown as Prisma.InputJsonValue,
            updatedByName: next.gradingScale.updatedByName,
          },
        });

        // 5. Sync Exam Settings
        await tx.examSetting.upsert({
          where: { schoolId },
          create: {
            schoolId,
            allowTeacherMarksEntry: next.examSettings.allowTeacherMarksEntry,
            requireApprovalBeforePublish: next.examSettings.requireApprovalBeforePublish,
            lockMarksAfterPublish: next.examSettings.lockMarksAfterPublish,
            showRankOnReportCard: next.examSettings.showRankOnReportCard,
            showClassAverage: next.examSettings.showClassAverage,
            notifyParentsOnPublish: next.examSettings.notifyParentsOnPublish,
            extendedConfig: (next.examSettings.extended ?? {}) as unknown as Prisma.InputJsonValue,
          },
          update: {
            allowTeacherMarksEntry: next.examSettings.allowTeacherMarksEntry,
            requireApprovalBeforePublish: next.examSettings.requireApprovalBeforePublish,
            lockMarksAfterPublish: next.examSettings.lockMarksAfterPublish,
            showRankOnReportCard: next.examSettings.showRankOnReportCard,
            showClassAverage: next.examSettings.showClassAverage,
            notifyParentsOnPublish: next.examSettings.notifyParentsOnPublish,
            extendedConfig: (next.examSettings.extended ?? {}) as unknown as Prisma.InputJsonValue,
          },
        });

        // 5b. Sync Exam Type Definitions
        await tx.examTypeDefinition.deleteMany({ where: { schoolId } });
        if (next.examTypes.length > 0) {
          await tx.examTypeDefinition.createMany({
            data: next.examTypes.map((t, idx) => ({
              schoolId,
              name: t.name,
              description: t.description,
              weightage: t.weightage,
              isActive: t.isActive,
              sortOrder: t.sortOrder ?? idx + 1,
            })),
          });
        }

        // 6. Insert any new Audit Log entries
        const existingLogIds = new Set(current.recentChanges.map((l) => l.id));
        const newLogs = next.recentChanges.filter((l) => !existingLogIds.has(l.id));
        if (newLogs.length > 0) {
          await tx.examAuditLog.createMany({
            data: newLogs.map((l) => ({
              id: l.id,
              schoolId,
              examId: l.examId,
              paperId: l.paperId,
              subjectName: l.subjectName,
              studentId: l.studentId,
              studentName: l.studentName,
              previousMarks: l.previousMarks,
              nextMarks: l.nextMarks,
              previousAbsent: l.previousAbsent,
              nextAbsent: l.nextAbsent,
              changedByName: l.changedByName,
              reason: l.reason,
              changedAt: new Date(l.changedAt),
            })),
            skipDuplicates: true,
          });
        }

        return next;
      });
      await tenantCache.del(schoolId, EXAMS_STATE_CACHE_KEY).catch(() => {});
      return saved;
    }

    const mem = getMemoryState(schoolId);
    const next = normalizeExamsState(updater(mem));
    globalForExams.__scholonixExamsStore![schoolId] = next;
    return next;
  },
};
