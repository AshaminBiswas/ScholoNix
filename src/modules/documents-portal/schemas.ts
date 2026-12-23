import { z } from "zod";

export const documentsPortalQuerySchema = z.object({
  tab: z.enum(["all", "my", "shared", "starred", "recent"]).optional().default("all"),
  search: z.string().trim().max(120).optional().default(""),
  folderId: z.string().trim().max(80).optional().default(""),
  fileType: z
    .enum(["all", "PDF", "DOCX", "XLSX", "PPTX", "IMAGE"])
    .optional()
    .default("all"),
  access: z.enum(["all", "Private", "Shared"]).optional().default("all"),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const documentsPortalAdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_FOLDER"),
    name: z.string().trim().min(2).max(60),
    iconKey: z
      .enum(["school", "groups", "assignment", "campaign", "verified_user", "folder"])
      .optional()
      .default("folder"),
    tone: z
      .enum(["warning", "blue", "lavender", "success", "pink"])
      .optional()
      .default("lavender"),
  }),
  z.object({
    action: z.literal("CREATE_DOCUMENT"),
    name: z.string().trim().min(2).max(160),
    folderId: z.string().trim().min(1).max(80),
    type: z
      .enum(["PDF", "DOCX", "XLSX", "PPTX", "IMAGE", "TXT", "OTHER"])
      .optional()
      .default("PDF"),
    shared: z.boolean().optional().default(true),
    permission: z
      .enum(["Private", "View Only", "Download", "Edit"])
      .optional()
      .default("Download"),
    audienceRoles: z
      .array(z.enum(["TEACHER", "STUDENT", "PARENT", "STAFF", "ALL"]))
      .optional()
      .default(["TEACHER", "STUDENT", "PARENT"]),
    description: z.string().trim().max(600).optional().default(""),
    version: z.string().trim().max(24).optional().default("v1.0"),
    starred: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal("UPDATE_DOCUMENT"),
    documentId: z.string().trim().min(1),
    name: z.string().trim().min(2).max(160).optional(),
    folderId: z.string().trim().min(1).max(80).optional(),
    shared: z.boolean().optional(),
    permission: z.enum(["Private", "View Only", "Download", "Edit"]).optional(),
    starred: z.boolean().optional(),
    description: z.string().trim().max(600).optional(),
    version: z.string().trim().max(24).optional(),
  }),
  z.object({
    action: z.literal("DELETE_DOCUMENT"),
    documentId: z.string().trim().min(1),
  }),
]);

export const documentsPortalUploadMetaSchema = z.object({
  folderId: z.string().trim().min(1).max(80),
  name: z.string().trim().max(160).optional(),
  description: z.string().trim().max(600).optional(),
  permission: z
    .enum(["Private", "View Only", "Download", "Edit"])
    .optional()
    .default("Download"),
  shared: z.union([z.literal("true"), z.literal("false"), z.boolean()]).optional().default(true),
  audienceRoles: z.string().trim().max(160).optional(),
});

export type DocumentsPortalQueryInput = z.infer<typeof documentsPortalQuerySchema>;
export type DocumentsPortalAdminActionInput = z.infer<typeof documentsPortalAdminActionSchema>;
