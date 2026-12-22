import { z } from "zod";

export const reportsHubCategorySchema = z.enum([
  "STUDENT_PROGRESS",
  "SUBJECT_WISE",
  "EXAM_RESULT",
  "ATTENDANCE_REGISTER",
  "ATTENDANCE_LOW",
  "ATTENDANCE_TERM",
  "ASSESSMENT",
  "GRADE",
  "HOMEWORK",
  "SYLLABUS",
  "CONSOLIDATED",
  "CUSTOM",
]);

export const reportsHubFormatSchema = z.enum(["PDF", "CSV"]);

export const reportsHubQuerySchema = z.object({
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  subjectName: z.string().trim().max(100).optional(),
  period: z.string().trim().max(40).optional(),
  search: z.string().trim().max(140).optional(),
  studentId: z.string().trim().max(120).optional(),
});

export const reportsHubActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("GENERATE_REPORT"),
    category: reportsHubCategorySchema.default("CUSTOM"),
    title: z.string().trim().min(2).max(180).optional(),
    format: reportsHubFormatSchema.default("PDF"),
    academicYear: z.string().trim().max(32).optional(),
    className: z.string().trim().max(60).optional(),
    sectionName: z.string().trim().max(20).optional(),
    subjectName: z.string().trim().max(100).optional(),
    dateRangeLabel: z.string().trim().max(40).default("This Term"),
  }),
  z.object({
    action: z.literal("DELETE_REPORT"),
    artifactId: z.string().trim().min(1).max(120),
  }),
]);

export type ReportsHubQuery = z.infer<typeof reportsHubQuerySchema>;
export type ReportsHubAction = z.infer<typeof reportsHubActionSchema>;
