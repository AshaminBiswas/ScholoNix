import { z } from "zod";

export const appSettingsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_PREFERENCES"),
    theme: z.enum(["light", "dark", "system"]).optional(),
    language: z.enum(["en", "hi", "bn", "ar"]).optional(),
    textSize: z.enum(["small", "medium", "large"]).optional(),
    autoDownload: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_NOTIFICATIONS"),
    push: z.boolean().optional(),
    attendance: z.boolean().optional(),
    schedule: z.boolean().optional(),
    assignments: z.boolean().optional(),
    exams: z.boolean().optional(),
    students: z.boolean().optional(),
    announcements: z.boolean().optional(),
    messages: z.boolean().optional(),
    leave: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_2FA"),
    enabled: z.boolean(),
    method: z.enum(["SMS OTP", "Email OTP", "Authenticator App"]).optional(),
  }),
  z.object({
    action: z.literal("REVOKE_DEVICE"),
    deviceId: z.string().trim().min(1).max(80),
  }),
  z.object({
    action: z.literal("CHANGE_PASSWORD"),
    currentPassword: z.string().min(4, "Current password is required").max(128),
    newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
  }),
  z.object({
    action: z.literal("CLEAR_CACHE"),
  }),
  z.object({
    action: z.literal("SUBMIT_RATING"),
    rating: z.coerce.number().int().min(1).max(5),
    feedback: z.string().trim().max(1000).optional().default(""),
  }),
]);

export type AppSettingsActionInput = z.infer<typeof appSettingsActionSchema>;
