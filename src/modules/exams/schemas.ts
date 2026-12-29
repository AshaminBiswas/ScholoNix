import { z } from "zod";
import { REPORT_CARD_THEME_IDS } from "./report-card-themes";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^\d{2}:\d{2}$/;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
const scheduledPublishRegex = /^\d{4}-\d{2}-\d{2}(T[\d:.+-]+Z?)?$/;

export const reportCardCustomizationSchema = z.object({
  presetId: z.string().trim().min(1).max(64).optional(),
  presetName: z.string().trim().min(1).max(80).optional(),
  themeId: z.enum(REPORT_CARD_THEME_IDS),
  primaryHex: z.string().regex(hexColorRegex, "Primary color must be a valid #RRGGBB hex code."),
  secondaryHex: z.string().regex(hexColorRegex, "Secondary color must be a valid #RRGGBB hex code."),
  accentHex: z.string().regex(hexColorRegex, "Accent color must be a valid #RRGGBB hex code."),
  borderStyle: z.enum([
    "double-frame",
    "ornate",
    "minimal",
    "left-stripe",
    "bold-frame",
    "corner-accent",
    "hairline",
    "none",
  ]),
  headerStyle: z.enum([
    "banner",
    "centered-crest",
    "split-modern",
    "editorial",
    "ribbon",
    "certificate",
  ]),
  fontStyle: z.enum(["sans", "serif"]),
  motto: z.string().trim().max(140).default(""),
  watermarkText: z.string().trim().max(32).default(""),
  footerNote: z.string().trim().max(180).default("This is a computer-generated official academic report card."),
  signatureLeftLabel: z.string().trim().min(1).max(40).default("Class Teacher"),
  signatureCenterLabel: z.string().trim().min(1).max(40).default("Controller of Exams"),
  signatureRightLabel: z.string().trim().min(1).max(40).default("Principal"),
  showSchoolLogo: z.boolean().default(true),
  showSchoolAddress: z.boolean().default(true),
  showSchoolContact: z.boolean().default(true),
  showRank: z.boolean().default(true),
  showAttendance: z.boolean().default(true),
  showGradeScale: z.boolean().default(true),
  showRemarks: z.boolean().default(true),
  showClassAverage: z.boolean().default(true),
  showQrVerification: z.boolean().default(true),
  showSignatures: z.boolean().default(true),
  compactSinglePage: z.boolean().default(true),
});

export const reportCardThemeMutationSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("ACTIVATE_SCHOOL_THEME"),
    config: reportCardCustomizationSchema,
    regeneratePublished: z.boolean().optional().default(true),
  }),
  z.object({
    mode: z.literal("SAVE_TEACHER_PRESET"),
    config: reportCardCustomizationSchema.extend({
      presetName: z.string().trim().min(2, "Give your custom preset a name.").max(80),
    }),
  }),
  z.object({
    mode: z.literal("DELETE_CUSTOM_PRESET"),
    presetId: z.string().trim().min(1).max(64),
  }),
]);

export type ReportCardThemeMutationInput = z.infer<typeof reportCardThemeMutationSchema>;

const createExamBaseSchema = z.object({
  action: z.literal("CREATE_EXAM"),
  title: z.string().trim().min(2, "Exam title must be at least 2 characters.").max(120),
  examType: z.enum(["UNIT_TEST", "TERM_EXAM", "FINAL_EXAM", "PRACTICAL"]).default("TERM_EXAM"),
  academicYear: z.string().trim().min(4).max(32),
  term: z.string().trim().min(1, "Term is required.").max(64),
  classScope: z.string().trim().min(1).max(64).default("ALL"),
  startDate: z.string().regex(dateRegex, "Start date must be YYYY-MM-DD."),
  endDate: z.string().regex(dateRegex, "End date must be YYYY-MM-DD."),
  scheduledPublishAt: z.string().regex(scheduledPublishRegex, "Publish date must be YYYY-MM-DD or ISO date-time.").optional().nullable(),
  description: z.string().trim().max(400).optional().nullable(),
});

export const createExamSchema = createExamBaseSchema.refine(
  (val) => val.endDate >= val.startDate,
  { message: "End date must be on or after start date.", path: ["endDate"] },
);

export const deleteExamSchema = z.object({
  action: z.literal("DELETE_EXAM"),
  examId: z.string().trim().min(1),
});

const upsertTimetablePaperBaseSchema = z.object({
  action: z.literal("UPSERT_TIMETABLE_PAPER"),
  id: z.string().trim().optional(),
  examId: z.string().trim().min(1),
  className: z.string().trim().min(1, "Class is required.").max(64),
  sectionName: z.string().trim().min(1).max(32).default("ALL"),
  subjectName: z.string().trim().min(1, "Subject is required.").max(80),
  examDate: z.string().regex(dateRegex, "Exam date must be YYYY-MM-DD."),
  startTime: z.string().regex(timeRegex, "Start time must be HH:mm."),
  endTime: z.string().regex(timeRegex, "End time must be HH:mm."),
  roomName: z.string().trim().max(64).optional().nullable(),
  invigilatorName: z.string().trim().max(150).optional().nullable(),
  maxMarks: z.number().finite().positive("Max marks must be positive.").max(1000),
  passingMarks: z.number().finite().min(0, "Passing marks cannot be negative."),
});

export const upsertTimetablePaperSchema = upsertTimetablePaperBaseSchema
  .refine((val) => val.endTime > val.startTime, {
    message: "End time must be after start time.",
    path: ["endTime"],
  })
  .refine((val) => val.passingMarks <= val.maxMarks, {
    message: "Passing marks cannot exceed max marks.",
    path: ["passingMarks"],
  });

export const deleteTimetablePaperSchema = z.object({
  action: z.literal("DELETE_TIMETABLE_PAPER"),
  examId: z.string().trim().min(1),
  paperId: z.string().trim().min(1),
});

export const markEntryItemSchema = z
  .object({
    studentId: z.string().trim().min(1),
    marksObtained: z.number().finite().min(0, "Marks cannot be negative.").nullable(),
    isAbsent: z.boolean().default(false),
    remarks: z.string().trim().max(240).optional().nullable(),
  })
  .refine((item) => item.isAbsent || item.marksObtained !== null, {
    message: "Provide marks obtained or mark the student as absent.",
    path: ["marksObtained"],
  });

export const saveSubjectMarksSchema = z.object({
  action: z.literal("SAVE_SUBJECT_MARKS"),
  examId: z.string().trim().min(1),
  paperId: z.string().trim().min(1),
  reason: z.string().trim().max(240).optional().nullable(),
  entries: z.array(markEntryItemSchema).min(1, "At least one student mark entry is required.").max(300),
});

export const deleteSubjectMarkSchema = z.object({
  action: z.literal("DELETE_SUBJECT_MARK"),
  examId: z.string().trim().min(1),
  paperId: z.string().trim().min(1),
  studentId: z.string().trim().min(1),
  reason: z.string().trim().max(240).optional().nullable(),
});

export const gradingScaleBandSchema = z
  .object({
    id: z.string().trim().min(1),
    grade: z.string().trim().min(1).max(8),
    minPercentage: z.number().finite().min(0).max(100),
    maxPercentage: z.number().finite().min(0).max(100),
    gradePoint: z.number().finite().min(0).max(10),
    remark: z.string().trim().min(1).max(60),
    isPassing: z.boolean(),
  })
  .refine((b) => b.maxPercentage >= b.minPercentage, {
    message: "Max percentage must be greater than or equal to min percentage.",
    path: ["maxPercentage"],
  });

export const gradingScaleSettingsSchema = z.object({
  gradingMethod: z.enum(["PERCENTAGE", "GPA", "LETTER"]).default("PERCENTAGE"),
  defaultTotalMarks: z.number().finite().positive().max(1000).default(100),
  passGrade: z.string().trim().min(1).max(20).default("D+"),
  failGrade: z.string().trim().min(1).max(20).default("F"),
  autoCalculatePercentage: z.boolean().default(true),
  autoAssignGrade: z.boolean().default(true),
  calculateGpa: z.boolean().default(true),
  includeInOverallResult: z.boolean().default(true),
});

const updateGradingScaleBaseSchema = z.object({
  action: z.literal("UPDATE_GRADING_SCALE"),
  roundingMode: z.enum(["NONE", "NEAREST", "FLOOR", "CEIL"]),
  overallPassPercentage: z.number().finite().min(1).max(100),
  bands: z.array(gradingScaleBandSchema).min(2, "Provide at least 2 grade bands.").max(12),
  settings: gradingScaleSettingsSchema.optional(),
});

function validateGradingBands(
  val: { bands: Array<{ grade: string; minPercentage: number; maxPercentage: number }> },
  ctx: z.RefinementCtx,
) {
  const seen = new Set<string>();
  for (let i = 0; i < val.bands.length; i++) {
    const b = val.bands[i]!;
    const norm = b.grade.trim().toLowerCase();
    if (seen.has(norm)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Duplicate grade label "${b.grade}" in grading scale.`,
        path: ["bands", i, "grade"],
      });
    }
    seen.add(norm);
    for (let j = i + 1; j < val.bands.length; j++) {
      const other = val.bands[j]!;
      const overlaps = !(
        b.maxPercentage < other.minPercentage || b.minPercentage > other.maxPercentage
      );
      if (overlaps) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Grade band "${b.grade}" (${b.minPercentage}-${b.maxPercentage}%) overlaps with "${other.grade}" (${other.minPercentage}-${other.maxPercentage}%).`,
          path: ["bands", j, "minPercentage"],
        });
      }
    }
  }
}

export const updateGradingScaleSchema = updateGradingScaleBaseSchema.superRefine(
  validateGradingBands,
);

export const publishExamSchema = z.object({
  action: z.literal("PUBLISH_EXAM"),
  examId: z.string().trim().min(1),
  scheduledPublishAt: z
    .string()
    .regex(scheduledPublishRegex, "Publish date must be YYYY-MM-DD or ISO date-time.")
    .optional()
    .nullable(),
});

export const reopenExamSchema = z.object({
  action: z.literal("REOPEN_EXAM"),
  examId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "Reason is required to reopen published exam marks.").max(240),
});

export const examCustomResultRuleSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(320),
  enabled: z.boolean().default(true),
  createdAt: z.string().trim().min(1).max(64),
});

export const examResultRulesSchema = z.object({
  overallMinPct: z.number().finite().min(0).max(100).default(33),
  subjectMinPct: z.number().finite().min(0).max(100).default(33),
  subjectWisePassing: z.boolean().default(true),
  graceMarksEnabled: z.boolean().default(false),
  maxGraceMarks: z.number().finite().min(0).max(20).default(5),
  graceEligibility: z.enum(["MAX_1_SUBJECT", "MAX_2_SUBJECTS"]).default("MAX_2_SUBJECTS"),
  attendanceEligibilityEnabled: z.boolean().default(true),
  minAttendancePct: z.number().finite().min(0).max(100).default(75),
  absentHandling: z.enum(["MARK_AB_ZERO", "EXCLUDE_FROM_TOTAL"]).default("MARK_AB_ZERO"),
  optionalSubjectExclusion: z.boolean().default(true),
  teacherVerificationRequired: z.boolean().default(true),
  adminApprovalRequired: z.boolean().default(true),
  customRules: z.array(examCustomResultRuleSchema).max(30).default([]),
});

export const examReportCardTemplateSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  schoolName: z.string().trim().min(1).max(160).default(""),
  schoolAddress: z.string().trim().max(240).default(""),
  description: z.string().trim().max(320).default(""),
  includeRankAndAttendance: z.boolean().default(true),
  includeRemarks: z.boolean().default(true),
  includeSignatures: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  status: z.enum(["Active", "Inactive"]).default("Active"),
  updatedAt: z.string().trim().min(1).max(64),
});

export const examTypeDefinitionSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().max(8).optional().nullable(),
  category: z.enum(["Formative", "Summative", "Practical", "Annual"]).optional(),
  durationMinutes: z.number().finite().int().min(10).max(600).optional().nullable(),
  description: z.string().trim().max(240).optional().nullable().default(null),
  weightage: z.number().finite().min(0).max(100).optional().nullable().default(null),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(1).max(100).default(1),
});

const updateExamSettingsBaseSchema = z.object({
  action: z.literal("UPDATE_EXAM_SETTINGS"),
  allowTeacherMarksEntry: z.boolean().default(true),
  requireApprovalBeforePublish: z.boolean().default(true),
  lockMarksAfterPublish: z.boolean().default(true),
  showRankOnReportCard: z.boolean().default(true),
  showClassAverage: z.boolean().default(true),
  notifyParentsOnPublish: z.boolean().default(true),
  extended: z.record(z.unknown()).optional(),
  examTypes: z.array(examTypeDefinitionSchema).max(20).optional(),
  resultRules: examResultRulesSchema.optional(),
  reportCardTemplates: z.array(examReportCardTemplateSchema).max(20).optional(),
});

function validateExamSettingsRules(
  val: {
    examTypes?: Array<{ name: string; code?: string | null }>;
    reportCardTemplates?: Array<{ isDefault: boolean }>;
  },
  ctx: z.RefinementCtx,
) {
  if (val.examTypes) {
    const names = new Set<string>();
    const codes = new Set<string>();
    for (let i = 0; i < val.examTypes.length; i++) {
      const et = val.examTypes[i]!;
      const normName = et.name.trim().toLowerCase();
      if (names.has(normName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate exam type name "${et.name}".`,
          path: ["examTypes", i, "name"],
        });
      }
      names.add(normName);
      if (et.code && et.code.trim()) {
        const normCode = et.code.trim().toUpperCase();
        if (codes.has(normCode)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate exam type code "${normCode}".`,
            path: ["examTypes", i, "code"],
          });
        }
        codes.add(normCode);
      }
    }
  }
  if (val.reportCardTemplates && val.reportCardTemplates.length > 0) {
    const defaultCount = val.reportCardTemplates.filter((t) => t.isDefault).length;
    if (defaultCount !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Exactly one report card template must be marked as default.",
        path: ["reportCardTemplates"],
      });
    }
  }
}

export const updateExamSettingsSchema = updateExamSettingsBaseSchema.superRefine(
  validateExamSettingsRules,
);

export const updateExamBaseSchema = z.object({
  action: z.literal("UPDATE_EXAM"),
  examId: z.string().trim().min(1),
  title: z.string().trim().min(2, "Exam title must be at least 2 characters.").max(120),
  examType: z.enum(["UNIT_TEST", "TERM_EXAM", "FINAL_EXAM", "PRACTICAL"]).default("TERM_EXAM"),
  academicYear: z.string().trim().min(4).max(32),
  term: z.string().trim().min(1, "Term is required.").max(64),
  classScope: z.string().trim().min(1).max(64).default("ALL"),
  startDate: z.string().regex(dateRegex, "Start date must be YYYY-MM-DD."),
  endDate: z.string().regex(dateRegex, "End date must be YYYY-MM-DD."),
  scheduledPublishAt: z.string().regex(scheduledPublishRegex, "Publish date must be YYYY-MM-DD or ISO date-time.").optional().nullable(),
  description: z.string().trim().max(400).optional().nullable(),
});

export const publishTimetableSchema = z.object({
  action: z.literal("PUBLISH_TIMETABLE"),
  examId: z.string().trim().min(1),
});

export const copyTimetableSchema = z.object({
  action: z.literal("COPY_TIMETABLE"),
  sourceExamId: z.string().trim().min(1),
  sourceClassName: z.string().trim().min(1).max(64),
  targetExamId: z.string().trim().min(1),
  targetClassName: z.string().trim().min(1).max(64),
  targetSectionName: z.string().trim().min(1).max(32).default("ALL"),
});

const examActionUnion = z.discriminatedUnion("action", [
  createExamBaseSchema,
  updateExamBaseSchema,
  deleteExamSchema,
  upsertTimetablePaperBaseSchema,
  deleteTimetablePaperSchema,
  publishTimetableSchema,
  copyTimetableSchema,
  saveSubjectMarksSchema,
  deleteSubjectMarkSchema,
  updateGradingScaleBaseSchema,
  publishExamSchema,
  reopenExamSchema,
  updateExamSettingsBaseSchema,
]);

export const examActionSchema = examActionUnion.superRefine((val, ctx) => {
  if ((val.action === "CREATE_EXAM" || val.action === "UPDATE_EXAM") && val.endDate < val.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "End date must be on or after start date.",
      path: ["endDate"],
    });
  }
  if (val.action === "UPSERT_TIMETABLE_PAPER") {
    if (val.endTime <= val.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be after start time.",
        path: ["endTime"],
      });
    }
    if (val.passingMarks > val.maxMarks) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Passing marks cannot exceed max marks.",
        path: ["passingMarks"],
      });
    }
  }
  if (val.action === "UPDATE_GRADING_SCALE") {
    validateGradingBands(val, ctx);
  }
  if (val.action === "UPDATE_EXAM_SETTINGS") {
    validateExamSettingsRules(val, ctx);
  }
});

export type ExamActionInput = z.infer<typeof examActionSchema>;
