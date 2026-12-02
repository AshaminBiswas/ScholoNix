import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const BADGE_CODES = [
  "ACADEMIC_STAR",
  "PERFECT_ATTENDANCE",
  "MOST_IMPROVED",
  "STEAM_INNOVATOR",
  "SPORTS_CHAMPION",
  "LEADERSHIP",
  "KINDNESS_CITIZEN",
  "ARTS_CREATIVE",
] as const;

export const AVATAR_PRESETS = [
  "STAR",
  "OWL",
  "ROCKET",
  "TROPHY",
  "ATOM",
  "LEAF",
  "PALETTE",
  "MEDAL",
] as const;

const SAFE_AVATAR_URL = z
  .string()
  .trim()
  .max(400)
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("https://") ||
      val.startsWith("http://") ||
      val.startsWith("/"),
    { message: "Approved avatar URL must use https://, http://, or a relative path." },
  )
  .optional()
  .nullable();

export const leaderboardActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("AWARD_RECOGNITION"),
    studentId: z.string().trim().min(1, "Select a student."),
    title: z.string().trim().min(2, "Achievement title must be at least 2 characters.").max(120),
    badgeCode: z.enum(BADGE_CODES),
    badgeTitle: z.string().trim().min(2).max(60).optional(),
    points: z.number().int().min(1, "Points must be between 1 and 500.").max(500),
    reason: z.string().trim().max(300).optional().nullable(),
    awardDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
  }),
  z.object({
    action: z.literal("REVOKE_RECOGNITION"),
    entryId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("UPDATE_PUBLIC_PROFILE"),
    studentId: z.string().trim().min(1),
    publishedDisplayName: z.string().trim().min(2).max(60).optional().nullable(),
    displayApproved: z.boolean().default(true),
    avatarPreset: z.enum(AVATAR_PRESETS).default("STAR"),
    approvedAvatarUrl: SAFE_AVATAR_URL,
    avatarApproved: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("UPDATE_SETTINGS"),
    enabled: z.boolean(),
    visibilityMode: z.enum(["SCHOOL_AND_CLASS", "CLASS_ONLY", "TOP_10_ONLY", "ADMIN_ONLY"]),
    allowParentVisibility: z.boolean(),
    periodType: z.enum(["WEEKLY", "MONTHLY", "TERM", "ANNUAL"]),
    activePeriodLabel: z.string().trim().min(2, "Period label is required.").max(80),
    periodStartDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    periodEndDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional().nullable(),
    maxDisplayCount: z.number().int().min(5).max(100),
  }),
]);

export type LeaderboardActionInput = z.infer<typeof leaderboardActionSchema>;
