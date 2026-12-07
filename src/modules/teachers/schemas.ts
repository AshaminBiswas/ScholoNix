import { z } from "zod";
import { sanitizedOptionalText, sanitizedText } from "@/lib/validators/input-sanitizer";

const CLEAN_TEXT = (max: number) => sanitizedText(max, { min: 1 });
const OPT_TEXT = (max: number) => sanitizedOptionalText(max, { allowNewlines: true });

export const teacherAllocationSchema = z.object({
  className: CLEAN_TEXT(60),
  sectionName: z.string().trim().min(1).max(20).default("A"),
  subjectName: OPT_TEXT(120),
  isClassTeacher: z.boolean().default(false),
  weeklyPeriods: z.number().int().min(1).max(45).default(5),
});

export const teacherProfileDetailsSchema = z.object({
  dateOfBirth: OPT_TEXT(25),
  bloodGroup: OPT_TEXT(10),
  maritalStatus: OPT_TEXT(30),
  nationality: OPT_TEXT(60),
  alternatePhone: OPT_TEXT(30),
  addressLine1: OPT_TEXT(200),
  addressLine2: OPT_TEXT(200),
  city: OPT_TEXT(80),
  state: OPT_TEXT(80),
  pinCode: OPT_TEXT(20),
  country: OPT_TEXT(80),
  employmentType: OPT_TEXT(40),
  workLocation: OPT_TEXT(80),
  specialization: OPT_TEXT(120),
  institution: OPT_TEXT(150),
  yearOfPassing: OPT_TEXT(10),
  percentageOrCgpa: OPT_TEXT(20),
  teachingExperienceYears: z.number().int().min(0).max(60).optional().nullable(),
  previousOrganization: OPT_TEXT(150),
  bankAccountHolder: OPT_TEXT(150),
  bankName: OPT_TEXT(120),
  bankAccountLast4: OPT_TEXT(8),
  ifscCode: OPT_TEXT(20),
  accountType: OPT_TEXT(30),
  documentNames: z.array(z.string().trim().max(150)).max(10).optional(),
  teacherRole: OPT_TEXT(80),
  academicCoordinatorRole: OPT_TEXT(80),
  hodDepartment: OPT_TEXT(80),
  timetableGroup: OPT_TEXT(80),
  assignmentRemarks: OPT_TEXT(500),
  systemRole: OPT_TEXT(80),
  accessScope: OPT_TEXT(80),
  modulePermissions: z.array(z.string().trim().max(60)).max(20).optional(),
  accountExpiry: OPT_TEXT(25),
});

export const teacherWizardBasicStepSchema = z.object({
  fullName: CLEAN_TEXT(200),
  gender: z.enum(["Male", "Female", "Other"], {
    message: "Please select a gender.",
  }),
  dateOfBirth: z.string().trim().min(1, "Date of birth is required.").max(25),
  bloodGroup: z.string().trim().max(10).optional().default(""),
  maritalStatus: z.string().trim().max(30).optional().default(""),
  nationality: z.string().trim().max(60).optional().default(""),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid mobile number (at least 7 digits).")
    .max(30, "Mobile number is too long."),
  email: z.string().trim().email("Enter a valid email address.").max(255),
  alternatePhone: z.string().trim().max(30).optional().default(""),
  addressLine1: z.string().trim().min(1, "Address Line 1 is required.").max(200),
  addressLine2: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().min(1, "City is required.").max(80),
  state: z.string().trim().min(1, "State is required.").max(80),
  pinCode: z
    .string()
    .trim()
    .min(4, "Enter a valid PIN / postal code.")
    .max(20, "PIN code is too long."),
  country: z.string().trim().min(1, "Country is required.").max(80),
});

export const teacherWizardAcademicStepSchema = z.object({
  employeeCode: z.string().trim().min(1, "Employee ID is required.").max(40),
  joiningDate: z.string().trim().min(1, "Date of joining is required.").max(25),
  designation: z.string().trim().min(1, "Designation is required.").max(100),
  employmentType: z.string().trim().min(1, "Employment type is required.").max(40),
  department: z.string().trim().min(1, "Department is required.").max(80),
  workLocation: z.string().trim().max(80).optional().default("Main Campus"),
  qualification: z.string().trim().min(1, "Highest qualification is required.").max(150),
  specialization: z.string().trim().min(1, "Specialization / Subject is required.").max(120),
  institution: z.string().trim().min(1, "Institution / University is required.").max(150),
  yearOfPassing: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Enter a 4-digit passing year (e.g. 2018)."),
  percentageOrCgpa: z.string().trim().max(20).optional().default(""),
  experienceYears: z.coerce.number().int().min(0, "Experience cannot be negative.").max(60),
  teachingExperienceYears: z.coerce.number().int().min(0, "Cannot be negative.").max(60).default(0),
  previousOrganization: z.string().trim().max(150).optional().default(""),
  bankAccountHolder: z.string().trim().min(1, "Account holder name is required.").max(150),
  bankName: z.string().trim().min(1, "Bank name is required.").max(120),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, "Enter a valid 9-18 digit bank account number."),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid 11-character IFSC code (e.g. SBIN0001234)."),
  accountType: z.string().trim().min(1, "Account type is required.").max(30),
  weeklyLoadPeriods: z.coerce
    .number()
    .int()
    .min(1, "Minimum 1 period/week.")
    .max(60, "Maximum 60 periods/week.")
    .default(24),
  notes: z.string().trim().max(500, "Remarks must be 500 characters or fewer.").optional().default(""),
});

export const teacherWizardAssignmentStepSchema = z
  .object({
    teacherRole: z.string().trim().min(1, "Teacher role is required.").max(80),
    assignedClasses: z.array(CLEAN_TEXT(60)).min(1, "Assign at least one class."),
    assignedSections: z.array(CLEAN_TEXT(20)).min(1, "Assign at least one section."),
    subjects: z.array(CLEAN_TEXT(120)).min(1, "Assign at least one subject."),
    isClassTeacher: z.boolean().default(false),
    homeroomClassSection: z.string().trim().max(80).optional().default(""),
    weeklyLoadPeriods: z.coerce
      .number()
      .int()
      .min(1, "Minimum 1 period/week.")
      .max(60, "Maximum 60 periods/week."),
    assignmentRemarks: z
      .string()
      .trim()
      .max(500, "Assignment remarks must be 500 characters or fewer.")
      .optional()
      .default(""),
  })
  .refine(
    (val) => !val.isClassTeacher || Boolean(val.homeroomClassSection.trim()),
    {
      message: "Select a Class & Section when Class Teacher is enabled.",
      path: ["homeroomClassSection"],
    },
  );

export const teacherWizardAccessStepSchema = z
  .object({
    createSystemAccount: z.boolean().default(true),
    loginEmail: z.string().trim().max(255).optional().default(""),
    username: z.string().trim().max(60).optional().default(""),
    password: z.string().max(128).optional().default(""),
    confirmPassword: z.string().max(128).optional().default(""),
    systemRole: z.string().trim().min(1, "System role is required.").max(80),
    accessScope: z.string().trim().min(1, "Access scope is required.").max(80),
    modulePermissions: z
      .array(z.string().trim().max(60))
      .min(1, "Select at least one permission module."),
    accountStatus: z.enum(["Active", "Invited", "Inactive"]),
    accountExpiry: z.string().trim().max(25).optional().default(""),
    confirmed: z
      .boolean()
      .refine((v) => v === true, "Please confirm that the information above is correct."),
  })
  .superRefine((val, ctx) => {
    if (!val.createSystemAccount) return;
    if (!z.string().email().safeParse(val.loginEmail).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid login email.",
        path: ["loginEmail"],
      });
    }
    if (val.username.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Username must be at least 3 characters.",
        path: ["username"],
      });
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(val.password)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Password must be at least 8 characters with letters, numbers, and a special character.",
        path: ["password"],
      });
    }
    if (val.confirmPassword !== val.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Passwords do not match.",
        path: ["confirmPassword"],
      });
    }
  });

export const createTeacherSchema = z.object({
  employeeCode: OPT_TEXT(40),
  fullName: CLEAN_TEXT(200),
  phone: CLEAN_TEXT(30),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  department: z.string().trim().min(1).max(80).default("General"),
  designation: z.string().trim().min(1).max(100).default("Teacher"),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).default(0),
  joiningDate: OPT_TEXT(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).default([]),
  allocations: z.array(teacherAllocationSchema).max(25).default([]),
  weeklyLoadPeriods: z.number().int().min(1).max(60).default(24),
  notes: OPT_TEXT(1000),
  profileDetails: teacherProfileDetailsSchema.optional().nullable(),
});

export const updateTeacherSchema = z.object({
  fullName: CLEAN_TEXT(200).optional(),
  phone: CLEAN_TEXT(30).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  department: z.string().trim().min(1).max(80).optional(),
  designation: z.string().trim().min(1).max(100).optional(),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).optional(),
  joiningDate: OPT_TEXT(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).optional(),
  weeklyLoadPeriods: z.number().int().min(1).max(60).optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE", "ARCHIVED"]).optional(),
  notes: OPT_TEXT(1000),
});

export const assignTeacherAllocationsSchema = z.object({
  allocations: z.array(teacherAllocationSchema).max(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).optional(),
});

export const teacherPortalActionSchema = z.object({
  action: z.enum(["INVITE", "ACTIVATE", "SUSPEND"]).default("INVITE"),
  password: z.string().min(8).max(128).optional(),
});

export const teacherLinkStudentParentSchema = z
  .object({
    studentId: z.string().uuid().optional().nullable(),
    guardianId: z.string().uuid().optional().nullable(),
    className: OPT_TEXT(60),
    sectionName: OPT_TEXT(20),
    subjectName: OPT_TEXT(120),
    relationType: z
      .enum(["CLASS_TEACHER", "SUBJECT_TEACHER", "MENTOR", "COORDINATOR", "ACADEMIC_CONTACT"])
      .default("MENTOR"),
    isClassTeacher: z.boolean().default(false),
    canCommunicate: z.boolean().default(true),
    linkStudentGuardians: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.studentId || v.guardianId), {
    message: "Provide at least a studentId or guardianId to link.",
  });

export const teacherUnlinkSchema = z.object({
  linkType: z.enum(["student", "guardian"]),
  linkId: z.string().uuid(),
});

export type TeacherAllocationInput = z.infer<typeof teacherAllocationSchema>;
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;
export type AssignTeacherAllocationsInput = z.infer<typeof assignTeacherAllocationsSchema>;
export type TeacherPortalActionInput = z.infer<typeof teacherPortalActionSchema>;
export type TeacherLinkStudentParentInput = z.infer<typeof teacherLinkStudentParentSchema>;
export type TeacherUnlinkInput = z.infer<typeof teacherUnlinkSchema>;
