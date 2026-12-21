import { z } from "zod";

export const examSubmissionStatusSchema = z.enum(["SUBMITTED", "PENDING", "NOT_ATTEMPTED"]);
export const examSubmissionSourceSchema = z.enum(["mock", "paper"]);
export const examSubmissionExportFormatSchema = z.enum([
  "pdf",
  "excel",
  "student",
  "class",
  "answers",
]);

export const examSubmissionsQuerySchema = z.object({
  examId: z.string().trim().max(120).optional(),
  examSource: examSubmissionSourceSchema.optional(),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "SUBMITTED", "PENDING", "NOT_ATTEMPTED"]).default("all"),
  sectionName: z.string().trim().max(40).optional(),
  dateFilter: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const examSubmissionAnswerSchema = z.object({
  questionId: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(1).max(800),
  questionType: z.string().trim().min(1).max(40).default("SHORT"),
  responseText: z.string().trim().max(4000).default(""),
  maxMarks: z.number().finite().min(0).max(500),
  obtainedMarks: z.number().finite().min(0).max(500).nullable().optional(),
  isCorrect: z.boolean().nullable().optional(),
});

export const examSubmissionMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SEND_REMINDER"),
    examId: z.string().trim().min(1).max(120),
    examSource: examSubmissionSourceSchema,
    studentId: z.string().trim().min(1).max(120),
    message: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("BULK_SEND_REMINDERS"),
    examId: z.string().trim().min(1).max(120),
    examSource: examSubmissionSourceSchema,
    studentIds: z.array(z.string().trim().min(1)).max(300).optional(),
    statuses: z.array(z.enum(["PENDING", "NOT_ATTEMPTED"])).max(2).optional(),
    message: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_SUBMISSION_STATUS"),
    examId: z.string().trim().min(1).max(120),
    examSource: examSubmissionSourceSchema,
    studentId: z.string().trim().min(1).max(120),
    status: examSubmissionStatusSchema,
    questionsAttempted: z.number().int().min(0).max(500).optional(),
    timeSpentMinutes: z.number().int().min(0).max(1440).optional(),
    teacherFeedback: z.string().trim().max(600).optional().nullable(),
  }),
  z.object({
    action: z.literal("SUBMIT_STUDENT_EXAM"),
    examId: z.string().trim().min(1).max(120),
    examSource: examSubmissionSourceSchema,
    studentId: z.string().trim().min(1).max(120),
    timeSpentMinutes: z.number().int().min(0).max(1440).default(0),
    answers: z.array(examSubmissionAnswerSchema).max(200).default([]),
  }),
]);
