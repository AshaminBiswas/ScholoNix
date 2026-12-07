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

export const STAFF_LIFECYCLE_STATUSES = [
  "ACTIVE",
  "ON_LEAVE",
  "INACTIVE",
  "RESIGNED",
  "TERMINATED",
  "RETIRED",
  "ARCHIVED",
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
  branchId: z.string().uuid().optional().nullable(),
  shiftId: z.string().uuid().optional().nullable(),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).default(0),
  joiningDate: OPT_TEXT(25),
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
  branchId: z.string().uuid().optional().nullable(),
  shiftId: z.string().uuid().optional().nullable(),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).optional(),
  joiningDate: OPT_TEXT(25),
  emergencyContactName: OPT_TEXT(150),
  emergencyContactPhone: OPT_TEXT(30),
  bankName: OPT_TEXT(120),
  bankAccountMasked: OPT_TEXT(40),
  ifscCode: OPT_TEXT(20),
  panMasked: OPT_TEXT(20),
  status: z.enum(STAFF_LIFECYCLE_STATUSES).optional(),
  notes: OPT_TEXT(1000),
});

export const bulkImportStaffSchema = z.object({
  rows: z.array(createStaffSchema).min(1).max(500),
});

export const staffPortalActionSchema = z.object({
  action: z.enum(["INVITE", "ACTIVATE", "SUSPEND"]).default("INVITE"),
  portalRole: z
    .enum(["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER", "ACCOUNTANT", "STAFF"])
    .optional(),
  password: z.string().min(8).max(128).optional(),
});

export const upsertBranchSchema = z.object({
  id: z.string().uuid().optional(),
  name: CLEAN_TEXT(150),
  code: CLEAN_TEXT(40),
  city: OPT_TEXT(100),
  isMain: z.boolean().default(false),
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

export const issueQrSessionSchema = z.object({
  branchId: z.string().uuid().optional().nullable(),
  ttlSeconds: z.number().int().min(30).max(3600).default(120),
});

export const scanQrAttendanceSchema = z.object({
  qrPayload: CLEAN_TEXT(1200),
  staffId: z.string().uuid(),
  eventType: z.enum(["CHECK_IN", "CHECK_OUT"]).default("CHECK_IN"),
  idempotencyKey: CLEAN_TEXT(120).optional(),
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

export const createTrainingRecordSchema = z.object({
  staffId: z.string().uuid(),
  recordType: z.enum(["FDP", "WORKSHOP", "CERTIFICATION", "PUBLICATION"]).default("FDP"),
  title: CLEAN_TEXT(250),
  organizer: CLEAN_TEXT(180),
  completedAt: OPT_TEXT(25),
  hoursOrCount: z.number().int().min(0).max(1000).default(8),
  referenceUrl: z.string().trim().url().max(500).optional().or(z.literal("")).nullable(),
});

export const createTaskSchema = z.object({
  staffId: z.string().uuid(),
  title: CLEAN_TEXT(200),
  description: OPT_TEXT(1000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueDate: OPT_TEXT(25),
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]),
});

export const createPerformanceReviewSchema = z.object({
  staffId: z.string().uuid(),
  reviewPeriod: CLEAN_TEXT(60),
  rating: z.number().int().min(1).max(5).default(4),
  goals: OPT_TEXT(1500),
  feedback: OPT_TEXT(1500),
});

export const processStaffExitSchema = z.object({
  newStatus: z.enum(["RESIGNED", "TERMINATED", "RETIRED", "ARCHIVED"]).default("RESIGNED"),
  exitDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  reason: CLEAN_TEXT(400),
  clearanceDone: z.boolean().default(true),
});

export const upsertDepartmentRecordSchema = z.object({
  id: z.string().trim().optional(),
  departmentName: CLEAN_TEXT(80),
  designations: z
    .array(CLEAN_TEXT(80))
    .min(1, "Provide at least one designation for this department.")
    .max(30),
  headOfDepartment: OPT_TEXT(120),
  description: OPT_TEXT(300),
});

export type UpsertDepartmentRecordInput = z.infer<typeof upsertDepartmentRecordSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type BulkImportStaffInput = z.infer<typeof bulkImportStaffSchema>;
export type StaffPortalActionInput = z.infer<typeof staffPortalActionSchema>;
export type UpsertBranchInput = z.infer<typeof upsertBranchSchema>;
export type UpsertShiftInput = z.infer<typeof upsertShiftSchema>;
export type IssueQrSessionInput = z.infer<typeof issueQrSessionSchema>;
export type ScanQrAttendanceInput = z.infer<typeof scanQrAttendanceSchema>;
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;
export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type LeaveDecisionInput = z.infer<typeof leaveDecisionSchema>;
export type UpsertSalaryInput = z.infer<typeof upsertSalarySchema>;
export type CreatePayrollRunInput = z.infer<typeof createPayrollRunSchema>;
export type PayrollActionInput = z.infer<typeof payrollActionSchema>;
export type CreateTrainingRecordInput = z.infer<typeof createTrainingRecordSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type CreatePerformanceReviewInput = z.infer<typeof createPerformanceReviewSchema>;
export type ProcessStaffExitInput = z.infer<typeof processStaffExitSchema>;
