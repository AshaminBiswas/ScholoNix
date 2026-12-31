import { z } from "zod";
import {
  isSafeAvatarOrLogoUrl,
  sanitizedOptionalText,
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";
import { updateAdmissionsSettingsSchema } from "@/modules/school/admissions/schemas";

export const saasPlanTierSchema = z
  .union([
    z.enum(["ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"]),
    z.enum(["STARTER", "essential", "professional", "enterprise", "custom", "starter"]),
  ])
  .transform((value) => {
    const upper = value.toUpperCase();
    return (upper === "STARTER" ? "ESSENTIAL" : upper) as
      | "ESSENTIAL"
      | "PROFESSIONAL"
      | "ENTERPRISE"
      | "CUSTOM";
  });

const optionalEmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address")
  .optional()
  .nullable()
  .or(z.literal(""));

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(""));

export const platformModuleFlagsSchema = z
  .object({
    admissions: z.boolean().default(true),
    enquiries: z.boolean().default(true),
    admittedStudents: z.boolean().default(true),
    feeLedgers: z.boolean().default(true),
    customFields: z.boolean().default(true),
    crmIntegration: z.boolean().default(true),
    reportsExport: z.boolean().default(true),
    smsAlerts: z.boolean().default(true),
    academics: z.boolean().optional(),
    students: z.boolean().optional(),
    parents: z.boolean().optional(),
    teachers: z.boolean().optional(),
    staff: z.boolean().optional(),
    attendance: z.boolean().optional(),
    examsResults: z.boolean().optional(),
    communications: z.boolean().optional(),
    portalAdmin: z.boolean().optional(),
    portalTeacher: z.boolean().optional(),
    portalParent: z.boolean().optional(),
    portalStudent: z.boolean().optional(),
    multiBranch: z.boolean().optional(),
    apiAccess: z.boolean().optional(),
  })
  .catchall(z.boolean());

export const provisionSchoolSchema = z.object({
  name: z.string().trim().min(3, "School name is required").max(255),
  code: z.string().trim().min(2, "School code is required").max(50).optional().or(z.literal("")),
  category: z.string().trim().min(2).max(100).default("Co-Educational School"),
  affiliationBoard: z.string().trim().max(100).default("CBSE"),
  contactPhone: z.string().trim().min(7, "Contact phone is required").max(20),
  contactEmail: optionalEmailSchema,
  website: z.string().trim().max(255).optional().or(z.literal("")),
  addressLine: z.string().trim().max(255).default(""),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z.string().trim().min(2, "State is required").max(100),
  pinCode: z.string().trim().max(20).default(""),
  country: z.string().trim().max(100).default("India"),
  status: z.enum(["TRIAL", "ACTIVE", "SUSPENDED", "INACTIVE"]).default("ACTIVE"),
  plan: saasPlanTierSchema.default("ESSENTIAL"),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  trialDays: z.coerce.number().int().min(0).max(365).default(14),
  adminName: z.string().trim().min(2, "Primary admin name is required").max(120),
  adminEmail: z.string().trim().email("Valid primary admin email is required"),
  adminPhone: z.string().trim().min(7, "Primary admin phone is required").max(20),
  adminPassword: z
    .string()
    .min(8, "Initial password must be at least 8 characters")
    .max(128),
  adminRole: z.enum(["SCHOOL_ADMIN", "PRINCIPAL"]).default("PRINCIPAL"),
});

export const updatePlatformSchoolSchema = z.object({
  name: z.string().trim().min(3).max(255).optional(),
  code: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().max(100).optional(),
  affiliationBoard: z.string().trim().max(100).optional().nullable(),
  contactPhone: z.string().trim().min(7).max(20).optional(),
  contactEmail: optionalEmailSchema,
  website: z.string().trim().max(255).optional().nullable(),
  addressLine: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pinCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
  status: z.enum(["TRIAL", "ACTIVE", "SUSPENDED", "INACTIVE"]).optional(),
  plan: saasPlanTierSchema.optional(),
  planCode: z.string().trim().max(60).optional().nullable(),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).optional(),
  subscriptionStatus: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED"]).optional(),
  maxStudentsLimit: z.coerce.number().int().min(10).max(1_000_000).optional(),
  maxStaffLimit: z.coerce.number().int().min(1).max(100_000).optional(),
  maxTeachersLimit: z.coerce.number().int().min(1).max(100_000).optional(),
  maxBranchesLimit: z.coerce.number().int().min(1).max(10_000).optional(),
  maxStorageMb: z.coerce.number().int().min(128).max(10_000_000).optional(),
  enabledModules: platformModuleFlagsSchema.optional(),
  featureOverrides: z.record(z.string(), z.boolean()).optional().nullable(),
  suspendedReason: z.string().trim().max(1000).optional().nullable(),
  internalNotes: z.string().trim().max(2000).optional().nullable(),
  trialEndsAt: optionalDateSchema,
  onboardingDone: z.boolean().optional(),
});

export const createPlatformSchoolUserSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: optionalEmailSchema,
  phone: z.string().trim().min(7, "Phone is required").max(20),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  role: z
    .enum([
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
      "PARENT",
      "STUDENT",
    ])
    .default("STAFF"),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).default("ACTIVE"),
  emailVerified: z.boolean().default(true),
  phoneVerified: z.boolean().default(true),
});

export const updatePlatformSchoolUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z
    .enum([
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
      "PARENT",
      "STUDENT",
    ])
    .optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "PENDING_VERIFICATION", "SUSPENDED"]).optional(),
  emailVerified: z.boolean().optional(),
  phoneVerified: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export const platformSchoolDataPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_admission_settings"),
    settings: updateAdmissionsSettingsSchema,
  }),
  z.object({
    action: z.literal("update_application_status"),
    applicationId: z.string().uuid("Invalid application ID"),
    status: z.enum(["UNDER_REVIEW", "DOCUMENTS_PENDING", "SHORTLISTED", "ADMITTED", "REJECTED"]),
  }),
  z.object({
    action: z.literal("update_enquiry_status"),
    enquiryId: z.string().uuid("Invalid enquiry ID"),
    status: z.enum(["NEW", "CONTACTED", "FOLLOW_UP", "CONVERTED", "CLOSED"]),
  }),
]);

export const createPlatformInvoiceSchema = z.object({
  schoolId: z.string().uuid("Invalid school ID"),
  idempotencyKey: z.string().trim().min(8).max(80),
  plan: saasPlanTierSchema,
  billingCycle: z.enum(["MONTHLY", "YEARLY"]),
  amountRupees: z.coerce.number().min(0).max(100_000_000),
  periodStart: z.string().trim().min(8),
  periodEnd: z.string().trim().min(8),
  status: z.enum(["PENDING", "PAID", "OVERDUE", "VOID"]).default("PENDING"),
  paymentMode: z.string().trim().max(40).optional().or(z.literal("")),
  paymentReference: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const updatePlatformInvoiceSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID"),
  status: z.enum(["PENDING", "PAID", "OVERDUE", "VOID"]),
  paymentMode: z.string().trim().max(40).optional().or(z.literal("")),
  paymentReference: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateSupportTicketSchema = z.object({
  ticketId: z.string().uuid("Invalid ticket ID"),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  resolutionNotes: z.string().trim().max(2000).optional().nullable(),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(200),
  message: z.string().trim().min(5, "Message is required").max(2000),
  severity: z.enum(["INFO", "WARNING", "MAINTENANCE"]).default("INFO"),
  targetPlan: saasPlanTierSchema.optional().nullable(),
  targetSchoolId: z.string().uuid().optional().nullable().or(z.literal("")),
  isActive: z.boolean().default(true),
  endsAt: optionalDateSchema,
});

export const updateAnnouncementSchema = z.object({
  announcementId: z.string().uuid("Invalid announcement ID"),
  isActive: z.boolean().optional(),
  title: z.string().trim().min(3).max(200).optional(),
  message: z.string().trim().min(5).max(2000).optional(),
  severity: z.enum(["INFO", "WARNING", "MAINTENANCE"]).optional(),
});

export const platformAdminLoginSchema = z.object({
  email: z.string().trim().email("Valid company admin email is required"),
  password: z.string().min(1, "Password is required").max(128),
});

export const createPlatformAdminSchema = z.object({
  name: z.string().trim().min(2, "Admin name is required").max(120),
  email: z.string().trim().email("Valid company email is required"),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  password: z.string().min(10, "Password must be at least 10 characters").max(128),
  role: z
    .enum(["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"])
    .default("OPERATIONS"),
  department: z.string().trim().max(100).optional().or(z.literal("")),
});

export const updatePlatformAdminSchema = z.object({
  adminId: z.string().uuid("Invalid platform admin ID"),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  role: z
    .enum(["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER", "SUPPORT_AGENT"])
    .optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "INACTIVE"]).optional(),
  department: z.string().trim().max(100).optional().nullable(),
  newPassword: z.string().min(10).max(128).optional(),
  forcePasswordReset: z.boolean().optional(),
  resetMfa: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
});

const strongAdminPasswordSchema = z
  .string()
  .min(12, "New password must be at least 12 characters")
  .max(128)
  .regex(/[A-Z]/, "New password must contain at least one uppercase letter")
  .regex(/[a-z]/, "New password must contain at least one lowercase letter")
  .regex(/[0-9]/, "New password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "New password must contain at least one special character");

export const platformChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(128),
    newPassword: strongAdminPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password").max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from your current temporary password",
    path: ["newPassword"],
  });

export const platformTotpConfirmSchema = z.object({
  secret: z
    .string()
    .trim()
    .regex(/^[A-Z2-7]{16,64}$/i, "Invalid authenticator setup secret"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
});

export const platformMfaVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Enter your 6-digit authenticator code or recovery code")
    .max(32),
});

export const platformPasskeyChallengeSchema = z.object({
  purpose: z.enum(["register", "authenticate"]),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
});

export const platformPasskeyRegisterSchema = z.object({
  challengeToken: z.string().min(10, "Missing challenge token"),
  credentialId: z.string().min(8, "Invalid passkey credential ID").max(512),
  publicKeySpki: z.string().min(20, "Missing SPKI public key").max(4096),
  algorithm: z.number().int().default(-7),
  deviceName: z.string().trim().min(2).max(120).default("Security Key / Device Passkey"),
  clientDataJSON: z.string().min(10, "Missing clientDataJSON"),
});

export const platformPasskeyVerifySchema = z.object({
  challengeToken: z.string().min(10, "Missing challenge token"),
  credentialId: z.string().min(8, "Invalid passkey credential ID").max(512),
  clientDataJSON: z.string().min(10, "Missing clientDataJSON"),
  authenticatorData: z.string().min(10, "Missing authenticatorData"),
  signature: z.string().min(10, "Missing signature"),
});

export const platformContactOtpSendSchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  phone: z
    .string()
    .trim()
    .min(10, "Enter a valid mobile number with country code or 10 digits")
    .max(20)
    .optional()
    .or(z.literal("")),
});

export const platformContactOtpVerifySchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

export const platformEmployeeProfileDataSchema = z
  .object({
    dateOfBirth: z.string().trim().max(32).optional(),
    gender: z.string().trim().max(40).optional(),
    maritalStatus: z.string().trim().max(40).optional(),
    bloodGroup: z.string().trim().max(16).optional(),
    personalEmail: z.string().trim().max(255).optional(),
    employmentType: z.string().trim().max(50).optional(),
    address: z
      .object({
        line1: z.string().trim().max(300).optional(),
        city: z.string().trim().max(100).optional(),
        state: z.string().trim().max(100).optional(),
        pinCode: z.string().trim().max(20).optional(),
      })
      .optional(),
    emergencyContact: z
      .object({
        name: z.string().trim().max(120).optional(),
        relationship: z.string().trim().max(60).optional(),
        phone: z.string().trim().max(30).optional(),
      })
      .optional(),
    qualifications: z
      .array(
        z.object({
          qualification: z.string().trim().min(1).max(150),
          institution: z.string().trim().min(1).max(200),
          boardOrCouncil: z.string().trim().max(120).optional(),
          passingYear: z.string().trim().min(2).max(16),
          percentageOrCgpa: z.string().trim().min(1).max(30),
        }),
      )
      .max(20)
      .optional(),
    experiences: z
      .array(
        z.object({
          company: z.string().trim().min(1).max(180),
          jobTitle: z.string().trim().min(1).max(150),
          employmentType: z.string().trim().max(50).optional(),
          fromDate: z.string().trim().min(4).max(32),
          toDate: z.string().trim().min(4).max(32),
          durationLabel: z.string().trim().max(60).optional(),
        }),
      )
      .max(20)
      .optional(),
    noWorkExperience: z.boolean().optional(),
    academic: z
      .object({
        highestQualification: z.string().trim().max(120).optional(),
        specialization: z.string().trim().max(120).optional(),
        institution: z.string().trim().max(180).optional(),
        passingYear: z.string().trim().max(10).optional(),
        gradeOrCgpa: z.string().trim().max(30).optional(),
        totalExperienceYears: z.string().trim().max(20).optional(),
        previousCompany: z.string().trim().max(160).optional(),
        previousRole: z.string().trim().max(120).optional(),
        skills: z.string().trim().max(300).optional(),
      })
      .optional(),
    employment: z
      .object({
        employeeCode: z.string().trim().max(30).optional(),
        shift: z.string().trim().max(60).optional(),
        jobGrade: z.string().trim().max(60).optional(),
        payrollGroup: z.string().trim().max(80).optional(),
        salaryType: z.string().trim().max(60).optional(),
        salaryAmount: z.string().trim().max(40).optional(),
        currency: z.string().trim().max(24).optional(),
        payFrequency: z.string().trim().max(40).optional(),
        probationApplicable: z.boolean().optional(),
        probationMonths: z.string().trim().max(30).optional(),
        probationEndDate: z.string().trim().max(32).optional(),
        isContractEmployee: z.boolean().optional(),
        contractStartDate: z.string().trim().max(32).optional(),
        contractEndDate: z.string().trim().max(32).optional(),
        noticePeriodDays: z.string().trim().max(20).optional(),
        monthlyCtc: z.string().trim().max(40).optional(),
      })
      .optional(),
    bankAccount: z
      .object({
        accountHolderName: z.string().trim().max(150).optional(),
        bankName: z.string().trim().max(120).optional(),
        accountNumberLast4: z.string().trim().max(8).optional(),
        accountNumber: z.string().trim().max(40).optional(),
        ifscCode: z.string().trim().max(24).optional(),
        accountType: z.string().trim().max(40).optional(),
      })
      .optional(),
    access: z
      .object({
        grantSystemAccess: z.boolean().optional(),
        portalRole: z.string().trim().max(60).optional(),
        rolePreset: z.string().trim().max(60).optional(),
        loginEmail: z.string().trim().max(255).optional(),
        loginUsername: z.string().trim().max(100).optional(),
        sendCredentialsEmail: z.boolean().optional(),
        permissions: z.array(z.string().trim().max(60)).max(25).optional(),
        requireTwoFactor: z.boolean().optional(),
      })
      .optional(),
    notifications: z
      .object({
        email: z.boolean().optional(),
        inApp: z.boolean().optional(),
        sms: z.boolean().optional(),
      })
      .optional(),
    workSchedule: z
      .object({
        schedule: z.string().trim().max(80).optional(),
        shift: z.string().trim().max(80).optional(),
        weeklyOff: z.string().trim().max(60).optional(),
        workingHoursStart: z.string().trim().max(16).optional(),
        workingHoursEnd: z.string().trim().max(16).optional(),
        timeZone: z.string().trim().max(100).optional(),
      })
      .optional(),
    documents: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          title: sanitizedText(160, { min: 1 }),
          category: sanitizedText(80, { min: 1 }),
          fileName: z
            .string()
            .trim()
            .min(1)
            .max(200)
            .refine((val) => validateAndSanitizeFilename(val).ok, {
              message: "Invalid or potentially unsafe employee document filename.",
            }),
          sizeLabel: sanitizedText(40, { min: 0 }).optional(),
          uploadedAt: z.string().trim().min(4).max(40),
          verified: z.boolean().optional(),
          notes: sanitizedText(400, { min: 0, allowNewlines: true }).optional(),
        }),
      )
      .max(30)
      .optional(),
  })
  .optional();

const SAFE_EMPLOYEE_AVATAR = z
  .string()
  .max(400_000)
  .refine((val) => isSafeAvatarOrLogoUrl(val), {
    message: "Invalid or unsupported avatar image format (PNG, JPG, WEBP, or HTTPS URL only).",
  })
  .optional()
  .nullable()
  .or(z.literal(""));

export const createPlatformEmployeeSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .max(30)
    .optional()
    .or(z.literal("")),
  fullName: sanitizedText(255, { min: 2, message: "Full name is required" }),
  email: z.string().trim().toLowerCase().email("Valid company email is required").max(255),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  department: sanitizedText(100, { min: 2, message: "Department is required" }),
  designation: sanitizedText(120, { min: 2, message: "Designation is required" }),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
  workLocation: sanitizedText(120, { min: 0 }).optional().or(z.literal("")),
  joinedAt: z.string().trim().max(32).optional().or(z.literal("")),
  reportingToId: z.string().uuid().optional().nullable().or(z.literal("")),
  avatarUrl: SAFE_EMPLOYEE_AVATAR,
  profileData: platformEmployeeProfileDataSchema.nullable(),
  notes: sanitizedText(1000, { min: 0, allowNewlines: true }).optional().or(z.literal("")),
});

export const updatePlatformEmployeeSchema = z.object({
  id: z.string().uuid(),
  employeeCode: z.string().trim().min(2).max(30).optional(),
  fullName: sanitizedText(255, { min: 2 }).optional(),
  email: z.string().trim().toLowerCase().email().max(255).optional(),
  phone: z.string().trim().max(30).optional().nullable().or(z.literal("")),
  department: sanitizedText(100, { min: 2 }).optional(),
  designation: sanitizedText(120, { min: 2 }).optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).optional(),
  workLocation: sanitizedOptionalText(120).or(z.literal("")),
  joinedAt: z.string().trim().max(32).optional().nullable().or(z.literal("")),
  reportingToId: z.string().uuid().optional().nullable().or(z.literal("")),
  avatarUrl: SAFE_EMPLOYEE_AVATAR,
  profileData: platformEmployeeProfileDataSchema.nullable(),
  notes: sanitizedOptionalText(1000, { allowNewlines: true }).or(z.literal("")),
});

export const createPlatformPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-_]{1,58}$/, "Plan code must be 2–60 lowercase letters, numbers, or hyphens"),
  name: z.string().trim().min(2, "Plan name is required").max(120),
  tagline: z.string().trim().min(4, "Plan tagline is required").max(255),
  basePlanTier: saasPlanTierSchema.default("PROFESSIONAL"),
  monthlyRupees: z.coerce.number().min(0).max(10_000_000).default(0),
  yearlyRupees: z.coerce.number().min(0).max(100_000_000).default(0),
  isCustomPricing: z.boolean().default(false),
  customPriceLabel: z.string().trim().max(60).optional().nullable().or(z.literal("")),
  maxStudents: z.coerce.number().int().min(10).max(1_000_000).default(500),
  maxStaff: z.coerce.number().int().min(1).max(100_000).default(50),
  maxTeachers: z.coerce.number().int().min(1).max(100_000).default(35),
  maxBranches: z.coerce.number().int().min(1).max(10_000).default(1),
  maxStorageMb: z.coerce.number().int().min(128).max(10_000_000).default(2048),
  badgeText: z.string().trim().max(40).optional().nullable().or(z.literal("")),
  isMostPopular: z.boolean().default(false),
  isActive: z.boolean().default(true),
  showOnWebsite: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(10),
  features: z.array(z.string().trim().min(1).max(160)).min(1, "Add at least one feature").max(20),
  moduleEntitlements: z.record(z.string(), z.boolean()).optional(),
  portalEntitlements: z.record(z.string(), z.boolean()).optional(),
});

export const updatePlatformPlanSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().min(4).max(255).optional(),
  basePlanTier: saasPlanTierSchema.optional(),
  monthlyRupees: z.coerce.number().min(0).max(10_000_000).optional(),
  yearlyRupees: z.coerce.number().min(0).max(100_000_000).optional(),
  isCustomPricing: z.boolean().optional(),
  customPriceLabel: z.string().trim().max(60).optional().nullable().or(z.literal("")),
  maxStudents: z.coerce.number().int().min(10).max(1_000_000).optional(),
  maxStaff: z.coerce.number().int().min(1).max(100_000).optional(),
  maxTeachers: z.coerce.number().int().min(1).max(100_000).optional(),
  maxBranches: z.coerce.number().int().min(1).max(10_000).optional(),
  maxStorageMb: z.coerce.number().int().min(128).max(10_000_000).optional(),
  badgeText: z.string().trim().max(40).optional().nullable().or(z.literal("")),
  isMostPopular: z.boolean().optional(),
  isActive: z.boolean().optional(),
  showOnWebsite: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  features: z.array(z.string().trim().min(1).max(160)).min(1).max(20).optional(),
  moduleEntitlements: z.record(z.string(), z.boolean()).optional(),
  portalEntitlements: z.record(z.string(), z.boolean()).optional(),
});

export const createPlatformCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,40}$/, "Coupon code must be 3–40 uppercase alphanumeric characters"),
  title: z.string().trim().min(2, "Offer title is required").max(140),
  description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  discountType: z.enum(["PERCENT", "FLAT_PAISE"]).default("PERCENT"),
  discountValue: z.coerce.number().int().min(1).max(10_000_000),
  applicablePlanCodes: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  maxRedemptions: z.coerce.number().int().min(1).max(1_000_000).optional().nullable(),
  startsAt: z.string().trim().optional().nullable().or(z.literal("")),
  expiresAt: z.string().trim().optional().nullable().or(z.literal("")),
  isActive: z.boolean().default(true),
  campaignId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const updatePlatformCouponSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  discountType: z.enum(["PERCENT", "FLAT_PAISE"]).optional(),
  discountValue: z.coerce.number().int().min(1).max(10_000_000).optional(),
  applicablePlanCodes: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  maxRedemptions: z.coerce.number().int().min(1).max(1_000_000).optional().nullable(),
  startsAt: z.string().trim().optional().nullable().or(z.literal("")),
  expiresAt: z.string().trim().optional().nullable().or(z.literal("")),
  isActive: z.boolean().optional(),
  campaignId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const createPlatformCampaignSchema = z.object({
  name: z.string().trim().min(2, "Campaign name is required").max(140),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-_]{1,78}$/, "Slug must be 2–80 lowercase letters, numbers, or hyphens"),
  campaignType: z
    .enum(["SEASONAL", "PROMOTIONAL", "DISCOUNT", "LIMITED_TIME", "REFERRAL"])
    .default("SEASONAL"),
  offerHeadline: z.string().trim().min(3, "Offer details headline is required").max(220),
  description: z.string().trim().max(1000).optional().nullable().or(z.literal("")),
  discountType: z.enum(["PERCENT", "FLAT_PAISE"]).default("PERCENT"),
  discountValue: z.coerce.number().int().min(1).max(10_000_000),
  promoCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,40}$/, "Promo code must be 3–40 uppercase alphanumeric characters")
    .optional()
    .nullable()
    .or(z.literal("")),
  applicablePlanCodes: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  startsAt: z.string().trim().optional().nullable().or(z.literal("")),
  endsAt: z.string().trim().optional().nullable().or(z.literal("")),
  showBannerOnWebsite: z.boolean().default(true),
  isActive: z.boolean().default(true),
  autoCreateCoupon: z.boolean().default(true),
});

export const updatePlatformCampaignSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(140).optional(),
  campaignType: z
    .enum(["SEASONAL", "PROMOTIONAL", "DISCOUNT", "LIMITED_TIME", "REFERRAL"])
    .optional(),
  offerHeadline: z.string().trim().min(3).max(220).optional(),
  description: z.string().trim().max(1000).optional().nullable().or(z.literal("")),
  discountType: z.enum(["PERCENT", "FLAT_PAISE"]).optional(),
  discountValue: z.coerce.number().int().min(1).max(10_000_000).optional(),
  promoCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,40}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  applicablePlanCodes: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  startsAt: z.string().trim().optional().nullable().or(z.literal("")),
  endsAt: z.string().trim().optional().nullable().or(z.literal("")),
  showBannerOnWebsite: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updatePlatformRedemptionSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["REDEEMED", "PENDING", "REVERSED"]),
});

export const landingPricingConfigSchema = z.object({
  badgeText: z.string().trim().min(1).max(40),
  heading: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().min(2).max(300),
  pricePrefix: z.string().trim().min(1).max(40),
  startingPriceOverrideRupees: z.coerce.number().int().min(0).max(10_000_000).nullable().optional(),
  priceSuffix: z.string().trim().min(1).max(30),
  highlights: z.array(z.string().trim().min(1).max(100)).min(1).max(8),
  ctaLabel: z.string().trim().min(1).max(60),
  ctaHref: z.string().trim().min(1).max(120),
});

export const websiteConfigSchema = z.object({
  showLoginOnWebsite: z.boolean().default(false),
  showRegisterOnWebsite: z.boolean().default(false),
  websiteTheme: z.enum([
    "scholonix-royal",
    "ocean-indigo",
    "emerald-campus",
    "crimson-heritage",
    "sunset-amber",
    "midnight-teal",
    "rose-berry",
    "graphite-slate",
    "aurora-cobalt",
    "forest-sage",
    "plum-noir",
    "saffron-india",
  ]).default("scholonix-royal"),
});

export const updatePlatformPlanSettingsSchema = z.object({
  defaultTrialDays: z.coerce.number().int().min(0).max(365).optional(),
  yearlyDiscountPercent: z.coerce.number().int().min(0).max(80).optional(),
  currencyCode: z.string().trim().min(2).max(10).optional(),
  currencySymbol: z.string().trim().min(1).max(8).optional(),
  gstTaxPercent: z.coerce.number().int().min(0).max(50).optional(),
  showPricingOnWebsite: z.boolean().optional(),
  allowTrialWithoutCard: z.boolean().optional(),
  landingPricingConfig: landingPricingConfigSchema.optional(),
  websiteConfig: websiteConfigSchema.optional(),
});

export const updatePlanFeatureEntitlementsSchema = z.object({
  action: z.literal("update_plan_entitlements"),
  planId: z.string().uuid(),
  maxStudents: z.coerce.number().int().min(10).max(1_000_000).optional(),
  maxStaff: z.coerce.number().int().min(1).max(100_000).optional(),
  maxTeachers: z.coerce.number().int().min(1).max(100_000).optional(),
  maxBranches: z.coerce.number().int().min(1).max(10_000).optional(),
  maxStorageMb: z.coerce.number().int().min(128).max(10_000_000).optional(),
  moduleEntitlements: z.record(z.string(), z.boolean()),
});

export const updateSchoolFeatureEntitlementsSchema = z.object({
  action: z.literal("update_school_entitlements"),
  schoolId: z.string().uuid(),
  plan: saasPlanTierSchema.optional(),
  planCode: z.string().trim().max(60).optional().nullable(),
  maxStudentsLimit: z.coerce.number().int().min(10).max(1_000_000).optional(),
  maxStaffLimit: z.coerce.number().int().min(1).max(100_000).optional(),
  maxTeachersLimit: z.coerce.number().int().min(1).max(100_000).optional(),
  maxBranchesLimit: z.coerce.number().int().min(1).max(10_000).optional(),
  maxStorageMb: z.coerce.number().int().min(128).max(10_000_000).optional(),
  featureOverrides: z.record(z.string(), z.boolean()),
  notes: z.string().trim().max(300).optional().nullable(),
});

export type ProvisionSchoolInput = z.input<typeof provisionSchoolSchema>;
export type UpdatePlatformSchoolInput = z.infer<typeof updatePlatformSchoolSchema>;
export type CreatePlatformSchoolUserInput = z.input<typeof createPlatformSchoolUserSchema>;
export type UpdatePlatformSchoolUserInput = z.infer<typeof updatePlatformSchoolUserSchema>;
export type PlatformSchoolDataPatchInput = z.infer<typeof platformSchoolDataPatchSchema>;
export type CreatePlatformInvoiceInput = z.input<typeof createPlatformInvoiceSchema>;
export type UpdatePlatformInvoiceInput = z.infer<typeof updatePlatformInvoiceSchema>;
export type UpdateSupportTicketInput = z.infer<typeof updateSupportTicketSchema>;
export type CreateAnnouncementInput = z.input<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;
export type PlatformAdminLoginInput = z.infer<typeof platformAdminLoginSchema>;
export type CreatePlatformAdminInput = z.input<typeof createPlatformAdminSchema>;
export type UpdatePlatformAdminInput = z.infer<typeof updatePlatformAdminSchema>;
export type PlatformChangePasswordInput = z.infer<typeof platformChangePasswordSchema>;
export type PlatformTotpConfirmInput = z.infer<typeof platformTotpConfirmSchema>;
export type PlatformMfaVerifyInput = z.infer<typeof platformMfaVerifySchema>;
export type PlatformPasskeyChallengeInput = z.infer<typeof platformPasskeyChallengeSchema>;
export type PlatformPasskeyRegisterInput = z.infer<typeof platformPasskeyRegisterSchema>;
export type PlatformPasskeyVerifyInput = z.infer<typeof platformPasskeyVerifySchema>;
export type PlatformContactOtpSendInput = z.infer<typeof platformContactOtpSendSchema>;
export type PlatformContactOtpVerifyInput = z.infer<typeof platformContactOtpVerifySchema>;
export type CreatePlatformEmployeeInput = z.input<typeof createPlatformEmployeeSchema>;
export type UpdatePlatformEmployeeInput = z.infer<typeof updatePlatformEmployeeSchema>;
