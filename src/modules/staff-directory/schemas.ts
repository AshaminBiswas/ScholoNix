import { z } from "zod";

export const staffDirectoryQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  category: z
    .enum(["all", "Teachers", "Academic", "Administrative", "Support Staff"])
    .optional()
    .default("all"),
  department: z.string().trim().max(80).optional().default("all"),
  designation: z.string().trim().max(80).optional().default("all"),
  empStatus: z.enum(["all", "Active", "On Leave", "Inactive"]).optional().default("all"),
  empType: z
    .enum(["all", "Full Time", "Part Time", "Contract", "Temporary"])
    .optional()
    .default("all"),
  gender: z.enum(["all", "Male", "Female", "Other"]).optional().default("all"),
  sort: z
    .enum(["name-asc", "name-desc", "joined-desc", "joined-asc", "designation", "department"])
    .optional()
    .default("name-asc"),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(5),
});

export const staffDirectoryUploadMetaSchema = z.object({
  staffId: z.string().trim().min(1).max(120),
  kind: z.enum(["avatar", "doc"]).default("doc"),
});

export type StaffDirectoryQueryInput = z.infer<typeof staffDirectoryQuerySchema>;
