import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const assessmentTypeSchema = z.enum(["UNIT_TEST", "ASSIGNMENT", "QUIZ", "WORKSHEET"]);
export const assessmentStatusSchema = z.enum(["NOT_ASSIGNED", "IN_PROGRESS", "EVALUATED"]);
export const assessmentSubmissionStatusSchema = z.enum(["SUBMITTED", "LATE", "PENDING"]);
export const storageProviderSchema = z.enum(["imagekit", "r2", "local", "memory"]);

export const assessmentsQuerySchema = z.object({
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  subjectName: z.string().trim().max(100).optional(),
  type: z.enum(["ALL", "UNIT_TEST", "ASSIGNMENT", "QUIZ", "WORKSHEET"]).default("ALL"),
  submissionStatus: z.enum(["ALL", "SUBMITTED", "LATE", "PENDING"]).default("ALL"),
  assessmentId: z.string().trim().max(120).optional(),
  search: z.string().trim().max(160).optional(),
  studentId: z.string().trim().max(120).optional(),
});

export const assessmentsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_ASSESSMENT"),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    title: z.string().trim().min(2).max(180),
    type: assessmentTypeSchema.default("UNIT_TEST"),
    totalMarks: z.number().int().min(1).max(500).default(20),
    passingMarks: z.number().int().min(0).max(500).optional(),
    dueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    instructions: z.string().trim().max(1500).optional().nullable(),
    assignNow: z.boolean().default(true),
    attachmentProvider: storageProviderSchema.optional().nullable(),
    attachmentStorageKey: z.string().trim().max(400).optional().nullable(),
    attachmentUrl: z.string().trim().max(1500).optional().nullable(),
    attachmentFileId: z.string().trim().max(160).optional().nullable(),
    attachmentFileName: z.string().trim().max(240).optional().nullable(),
  }),
  z.object({
    action: z.literal("ASSIGN_ASSESSMENT"),
    assessmentId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("DELETE_ASSESSMENT"),
    assessmentId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("SAVE_SUBMISSIONS"),
    assessmentId: z.string().trim().min(1).max(120),
    entries: z
      .array(
        z.object({
          studentId: z.string().trim().min(1).max(120),
          marksObtained: z.number().finite().min(0).max(500).nullable(),
          remarks: z.string().trim().max(400).optional().nullable(),
          status: assessmentSubmissionStatusSchema.optional(),
        }),
      )
      .min(1)
      .max(500),
  }),
  z.object({
    action: z.literal("SUBMIT_STUDENT_WORK"),
    assessmentId: z.string().trim().min(1).max(120),
    remarks: z.string().trim().max(400).optional().nullable(),
    attachmentProvider: storageProviderSchema.optional().nullable(),
    attachmentStorageKey: z.string().trim().max(400).optional().nullable(),
    attachmentUrl: z.string().trim().max(1500).optional().nullable(),
    attachmentFileId: z.string().trim().max(160).optional().nullable(),
    attachmentFileName: z.string().trim().max(240).optional().nullable(),
  }),
]);

export type AssessmentsQuery = z.infer<typeof assessmentsQuerySchema>;
export type AssessmentsAction = z.infer<typeof assessmentsActionSchema>;
