import { z } from "zod";

export const performanceReportTypeSchema = z.enum([
  "CLASS_SUMMARY",
  "STUDENT_PROGRESS",
  "AT_RISK",
]);
export const performanceFormatSchema = z.enum(["PDF", "CSV"]);

export const performanceQuerySchema = z.object({
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  subjectName: z.string().trim().max(100).optional(),
  band: z.enum(["all", "above75", "mid", "below60"]).default("all"),
  sort: z.enum(["rank", "lowest"]).default("rank"),
  search: z.string().trim().max(120).optional(),
  trendRange: z.enum(["5", "4", "term"]).default("5"),
  studentId: z.string().trim().max(120).optional(),
});

export const performanceActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("EXPORT_REPORT"),
    reportType: performanceReportTypeSchema,
    format: performanceFormatSchema.default("PDF"),
    academicYear: z.string().trim().max(32).optional(),
    className: z.string().trim().max(60).optional(),
    sectionName: z.string().trim().max(20).optional(),
    subjectName: z.string().trim().max(100).optional(),
  }),
]);

export type PerformanceQuery = z.infer<typeof performanceQuerySchema>;
export type PerformanceAction = z.infer<typeof performanceActionSchema>;
