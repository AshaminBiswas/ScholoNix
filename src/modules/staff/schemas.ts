import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

export const STAFF_CATEGORIES = [
  "TEACHING",
  "ADMIN",
  "FINANCE",
  "OPERATIONS",
  "TRANSPORT",
  "LIBRARY",
  "LAB",
  "MEDICAL",
  "SUPPORT",
] as const;

export const createStaffSchema = z.object({
  employeeCode: OPT_TEXT(40),
  fullName: CLEAN_TEXT(200),
  phone: CLEAN_TEXT(30),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  staffCategory: z.enum(STAFF_CATEGORIES).default("OPERATIONS"),
  department: z.string().trim().min(1).max(80).default("Administration"),
  designation: z.string().trim().min(1).max(100).default("Staff"),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT"]).default("FULL_TIME"),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).default(0),
  joiningDate: OPT_TEXT(25),
  shiftId: z.string().uuid().optional().nullable(),
  emergencyContactName: OPT_TEXT(150),
  emergencyContactPhone: OPT_TEXT(30),
  bankName: OPT_TEXT(120),
  bankAccountMasked: OPT_TEXT(40),
  ifscCode: OPT_TEXT(20),
  panMasked: OPT_TEXT(20),
  notes: OPT_TEXT(1000),
});

export const updateStaffSchema = z.object({
  fullName: CLEAN_TEXT(200).optional(),
  phone: CLEAN_TEXT(30).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  staffCategory: z.enum(STAFF_CATEGORIES).optional(),
  department: z.string().trim().min(1).max(80).optional(),
  designation: z.string().trim().min(1).max(100).optional(),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT"]).optional(),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).optional(),
  joiningDate: OPT_TEXT(25),
  shiftId: z.string().uuid().optional().nullable(),
  emergencyContactName: OPT_TEXT(150),
  emergencyContactPhone: OPT_TEXT(30),
  bankName: OPT_TEXT(120),
  bankAccountMasked: OPT_TEXT(40),
  ifscCode: OPT_TEXT(20),
  panMasked: OPT_TEXT(20),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE", "ARCHIVED"]).optional(),
  notes: OPT_TEXT(1000),
});

export const bulkImportStaffSchema = z.object({
  rows: z.array(createStaffSchema).min(1).max(200),
});

export const staffPortalActionSchema = z.object({
  action: z.enum(["INVITE", "ACTIVATE", "SUSPEND"]).default("INVITE"),
  portalRole: z
    .enum(["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER", "ACCOUNTANT", "STAFF"])
    .optional(),
});

export const upsertShiftSchema = z.object({
  id: z.string().uuid().optional(),
  name: CLEAN_TEXT(80),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM format").default("08:00"),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM format").default("15:30"),
  graceMinutes: z.number().int().min(0).max(120).default(15),
  workingDaysMask: z.string().trim().min(7).max(7).default("1111110"),
  isDefault: z.boolean().default(false),
});

export const bulkAttendanceSchema = z.object({
  attendanceDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  entries: z
    .array(
      z.object({
        staffId: z.string().uuid(),
        status: z.enum(["PRESENT", "ABSENT", "HALF_DAY", "LATE", "ON_LEAVE", "HOLIDAY"]),
        checkInTime: OPT_TEXT(15),
        checkOutTime: OPT_TEXT(15),
        remarks: OPT_TEXT(300),
      }),
    )
    .min(1)
    .max(500),
});

export const createLeaveRequestSchema = z.object({
  staffId: z.string().uuid(),
  leaveTypeCode: CLEAN_TEXT(20).default("CL"),
  fromDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  toDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  halfDaysCount: z.number().int().min(1).max(120),
  reason: CLEAN_TEXT(1000),
});

export const leaveDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "CANCELLED"]),
  reviewRemarks: OPT_TEXT(400),
});

export const upsertSalarySchema = z.object({
  effectiveFrom: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  basicPaise: z.number().int().min(0).max(500_000_000),
  hraPaise: z.number().int().min(0).max(500_000_000).default(0),
  allowancesPaise: z.number().int().min(0).max(500_000_000).default(0),
  deductionsPaise: z.number().int().min(0).max(500_000_000).default(0),
  notes: OPT_TEXT(300),
});

export const createPayrollRunSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  workingDays: z.number().int().min(1).max(31).default(26),
  idempotencyKey: CLEAN_TEXT(100),
  notes: OPT_TEXT(1000),
});

export const payrollActionSchema = z.object({
  action: z.enum(["APPROVE", "MARK_PAID"]),
  paymentRef: OPT_TEXT(120),
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type BulkImportStaffInput = z.infer<typeof bulkImportStaffSchema>;
export type StaffPortalActionInput = z.infer<typeof staffPortalActionSchema>;
export type UpsertShiftInput = z.infer<typeof upsertShiftSchema>;
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;
export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type LeaveDecisionInput = z.infer<typeof leaveDecisionSchema>;
export type UpsertSalaryInput = z.infer<typeof upsertSalarySchema>;
export type CreatePayrollRunInput = z.infer<typeof createPayrollRunSchema>;
export type PayrollActionInput = z.infer<typeof payrollActionSchema>;
