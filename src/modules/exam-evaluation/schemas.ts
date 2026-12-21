import { z } from "zod";

export const evaluationQuerySchema = z.object({
  examId: z.string().trim().max(120).optional(),
  examSource: z.enum(["mock", "paper"]).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "EVALUATED", "PENDING", "NOT_ATTEMPTED"]).default("all"),
  result: z.enum(["all", "PASSED", "FAILED"]).default("all"),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(40).optional(),
  sortBy: z.enum(["roll", "name", "status", "marks"]).default("roll"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const evaluationExportFormatSchema = z.enum(["pdf", "excel", "summary", "pending"]);

export const evaluationMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SAVE_EVALUATION_DRAFT"),
    examId: z.string().trim().min(1).max(120),
    examSource: z.enum(["mock", "paper"]),
    studentId: z.string().trim().min(1).max(120),
    questionMarks: z.record(z.string(), z.number().finite().min(0).max(500)).default({}),
    totalMarksObtained: z.number().finite().min(0).max(2000).optional(),
    teacherFeedback: z.string().trim().max(600).default(""),
  }),
  z.object({
    action: z.literal("SUBMIT_EVALUATION"),
    examId: z.string().trim().min(1).max(120),
    examSource: z.enum(["mock", "paper"]),
    studentId: z.string().trim().min(1).max(120),
    questionMarks: z.record(z.string(), z.number().finite().min(0).max(500)).default({}),
    totalMarksObtained: z.number().finite().min(0).max(2000),
    isAbsent: z.boolean().default(false),
    teacherFeedback: z.string().trim().max(600).default(""),
  }),
  z.object({
    action: z.literal("BULK_MARK_REVIEWED"),
    examId: z.string().trim().min(1).max(120),
    examSource: z.enum(["mock", "paper"]),
    studentIds: z.array(z.string().trim().min(1)).min(1).max(300),
  }),
  z.object({
    action: z.literal("PUBLISH_RESULTS"),
    examId: z.string().trim().min(1).max(120),
    examSource: z.enum(["mock", "paper"]),
    allowWithPending: z.boolean().default(false),
  }),
]);
