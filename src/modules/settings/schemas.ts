import { z } from "zod";
import { TIMETABLE_DAYS } from "@/modules/academics/calendar-utils";
import {
  isSafeHttpOrRelativeUrl,
  sanitizedOptionalText,
  sanitizedText,
} from "@/lib/validators/input-sanitizer";

const SAFE_LOGO_OR_URL = z
  .string()
  .trim()
  .max(600)
  .refine((val) => isSafeHttpOrRelativeUrl(val), {
    message: "URL must be a valid https://, http://, or single-slash relative path.",
  })
  .optional()
  .nullable();

const weekdaySet = new Set<string>(TIMETABLE_DAYS);

export const settingsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_SCHOOL_PROFILE"),
    name: sanitizedText(180, { min: 2, message: "School name is required." }),
    category: sanitizedText(100, { min: 2 }),
    affiliationBoard: sanitizedText(100, { min: 2 }),
    govtRegistrationNo: sanitizedOptionalText(80),
    udiseCode: sanitizedOptionalText(20),
    contactPhone: sanitizedText(20, { min: 6, message: "Valid contact phone required." }),
    contactEmail: z
      .string()
      .trim()
      .email("Valid contact email required.")
      .or(z.literal(""))
      .optional()
      .nullable(),
    website: SAFE_LOGO_OR_URL,
    addressLine: sanitizedText(255, { min: 3, message: "Address line is required." }),
    city: sanitizedText(100, { min: 2, message: "City is required." }),
    state: sanitizedText(100, { min: 2, message: "State is required." }),
    pinCode: sanitizedText(20, { min: 3, message: "PIN / Postal code required." }),
    country: sanitizedText(100, { min: 2 }).default("India"),
    logoUrl: SAFE_LOGO_OR_URL,
  }),
  z.object({
    action: z.literal("UPDATE_ACADEMIC_DEFAULTS"),
    currentAcademicYear: sanitizedText(32, { min: 4, message: "Academic year required." }),
    attendanceGraceMinutes: z.coerce.number().int().min(0).max(60),
    minimumAttendancePct: z.coerce.number().min(35).max(100),
    workingWeekdays: z
      .array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]))
      .min(1, "Select at least 1 working weekday.")
      .refine((arr) => arr.every((d) => weekdaySet.has(d) || d === "SUN")),
    alternateSaturdaysOff: z.boolean().default(false),
    periodsPerDay: z.coerce.number().int().min(1).max(12),
    periodDurationMinutes: z.coerce.number().int().min(20).max(90),
    schoolStartTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM (e.g. 08:00)"),
  }),
  z.object({
    action: z.literal("UPDATE_GRADING_SCALE"),
    roundingMode: z.enum(["NONE", "NEAREST", "FLOOR", "CEIL"]),
    overallPassPercentage: z.coerce.number().min(1).max(90),
    bands: z
      .array(
        z.object({
          id: z.string().trim().min(1),
          grade: z.string().trim().min(1).max(12),
          minPercentage: z.coerce.number().min(0).max(100),
          maxPercentage: z.coerce.number().min(0).max(100),
          gradePoint: z.coerce.number().min(0).max(10),
          remark: z.string().trim().min(1).max(80),
          isPassing: z.boolean(),
        }),
      )
      .min(2)
      .max(12),
  }),
  z.object({
    action: z.literal("UPDATE_ROLE_PERMISSIONS"),
    role: z.enum(["PRINCIPAL", "TEACHER", "ACCOUNTANT", "STAFF", "STUDENT", "GUARDIAN", "PARENT"]),
    permissions: z.array(z.string().trim().min(1)).max(100),
  }),
  z.object({
    action: z.literal("RESET_ROLE_PERMISSIONS"),
  }),
  z.object({
    action: z.literal("CREATE_SCHOOL_USER"),
    name: z.string().trim().min(2, "Full name is required.").max(120),
    email: z.string().trim().email("Valid email required.").optional().nullable(),
    phone: z.string().trim().min(7, "Valid phone number is required.").max(20),
    role: z.enum([
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
      "STUDENT",
      "PARENT",
    ]),
    dateOfBirth: z.string().trim().max(32).optional().nullable(),
    password: z
      .string()
      .min(8, "Initial password must be at least 8 characters.")
      .regex(/[A-Z]/, "Must contain at least one uppercase letter.")
      .regex(/[a-z]/, "Must contain at least one lowercase letter.")
      .regex(/[0-9]/, "Must contain at least one number."),
  }),
  z.object({
    action: z.literal("UPDATE_SCHOOL_USER"),
    userId: z.string().trim().min(1),
    name: sanitizedText(120, { min: 2 }).optional(),
    role: z
      .enum(["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER", "ACCOUNTANT", "STAFF", "STUDENT", "PARENT"])
      .optional(),
    status: z.enum(["ACTIVE", "SUSPENDED", "INACTIVE"]).optional(),
    revokeSessions: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("RESET_USER_PASSWORD"),
    userId: z.string().trim().min(1),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .optional(),
  }),
]);

export type SettingsActionInput = z.infer<typeof settingsActionSchema>;
