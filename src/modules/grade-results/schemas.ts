import { z } from "zod";

export const gradeResultsQuerySchema = z.object({
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  examId: z.string().trim().max(120).optional(),
  subjectName: z.string().trim().max(100).optional(),
  paperId: z.string().trim().max(120).optional(),
  search: z.string().trim().max(160).optional(),
  studentId: z.string().trim().max(120).optional(),
});

const gradeBandSchema = z.object({
  id: z.string().trim().min(1).max(60),
  grade: z.string().trim().min(1).max(10),
  minPercentage: z.number().finite().min(0).max(100),
  maxPercentage: z.number().finite().min(0).max(100),
  gradePoint: z.number().finite().min(0).max(10),
  remark: z.string().trim().max(120).default(""),
  isPassing: z.boolean().default(true),
});

export const gradeResultsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_GRADING_SCALE"),
    roundingMode: z.enum(["NONE", "NEAREST", "FLOOR", "CEIL"]).default("NEAREST"),
    overallPassPercentage: z.number().finite().min(1).max(100),
    bands: z.array(gradeBandSchema).min(1).max(15),
  }),
  z.object({
    action: z.literal("SAVE_MARKS"),
    examId: z.string().trim().min(1).max(120),
    paperId: z.string().trim().min(1).max(120),
    reason: z.string().trim().max(240).optional().nullable(),
    entries: z
      .array(
        z.object({
          studentId: z.string().trim().min(1).max(120),
          marksObtained: z.number().finite().min(0).max(1000).nullable(),
          isAbsent: z.boolean().default(false),
          remarks: z.string().trim().max(240).optional().nullable(),
        }),
      )
      .min(1)
      .max(500),
  }),
  z.object({
    action: z.literal("PUBLISH_RESULTS"),
    examId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("EXPORT_REPORT"),
    examId: z.string().trim().min(1).max(120),
    className: z.string().trim().max(60).optional(),
    sectionName: z.string().trim().max(20).optional(),
    format: z.enum(["PDF", "CSV"]).default("PDF"),
  }),
]);

export type GradeResultsQuery = z.infer<typeof gradeResultsQuerySchema>;
export type GradeResultsAction = z.infer<typeof gradeResultsActionSchema>;
