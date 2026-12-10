import { z } from "zod";

const phoneRegex = /^(\+91[\-\s]?)?[0]?(91)?[6789]\d{9}$/;
const pinCodeRegex = /^[1-9][0-9]{5}$/;
const udiseCodeRegex = /^\d{11}$/;

export const SCHOOL_CLASS_LEVELS = [
  "Play Group",
  "Nursery",
  "LKG",
  "UKG",
  "Class I",
  "Class II",
  "Class III",
  "Class IV",
  "Class V",
  "Class VI",
  "Class VII",
  "Class VIII",
  "Class IX",
  "Class X",
  "Class XI",
  "Class XII",
] as const;

export type SchoolClassLevel = (typeof SCHOOL_CLASS_LEVELS)[number];

export const REGISTRATION_DOCUMENT_TYPES = [
  "GOVT_REGISTRATION_CERTIFICATE",
  "UDISE_CERTIFICATE",
  "AFFILIATION_CERTIFICATE",
  "TRUST_SOCIETY_DEED",
  "OTHER",
] as const;

export type RegistrationDocumentType = (typeof REGISTRATION_DOCUMENT_TYPES)[number];

export const schoolRegistrationDocumentSchema = z.object({
  documentType: z.enum(REGISTRATION_DOCUMENT_TYPES),
  documentLabel: z.string().trim().min(2).max(160),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
  storageKey: z
    .string()
    .trim()
    .min(10)
    .max(500)
    .refine(
      (key) =>
        key.startsWith("schools/registration-pending/") &&
        !key.includes("..") &&
        !key.includes("\\"),
      { message: "Invalid registration document storage reference." },
    ),
  storageProvider: z.enum(["imagekit", "r2", "local", "memory"]),
  fileUrl: z.string().trim().max(1000).optional().nullable(),
});

export type SchoolRegistrationDocumentInput = z.infer<typeof schoolRegistrationDocumentSchema>;

export const institutionDetailsSchema = z.object({
  name: z
    .string()
    .min(2, "School / Institution name must be at least 2 characters")
    .max(200, "School name is too long"),
  category: z
    .string()
    .min(1, "Please select a school type or category")
    .default("Co-Educational School"),
  affiliationBoard: z.string().optional().default("CBSE"),
  starterClass: z.enum(SCHOOL_CLASS_LEVELS).optional(),
  highestClass: z.enum(SCHOOL_CLASS_LEVELS).optional(),
  govtRegistrationNo: z
    .string()
    .trim()
    .min(3, "Government Registration No is required (minimum 3 characters)")
    .max(80, "Government Registration No cannot exceed 80 characters"),
  udiseCode: z
    .string()
    .trim()
    .refine((val) => udiseCodeRegex.test(val.replace(/\s+/g, "")), {
      message: "U-DISE Code is required and must be an 11-digit numeric code (e.g. 09100100101)",
    }),
  contactPhone: z
    .string()
    .min(10, "Please enter a valid contact phone number")
    .refine((val) => phoneRegex.test(val.replace(/\s+/g, "")), {
      message: "Please enter a valid 10-digit Indian mobile or landline number",
    }),
  website: z
    .string()
    .trim()
    .url("Please enter a valid website URL (e.g. https://www.school.edu.in)")
    .optional()
    .or(z.literal("")),
  addressLine: z.string().min(3, "Address line is required"),
  locality: z.string().optional().default(""),
  city: z.string().min(2, "City is required"),
  state: z.string().min(2, "State is required"),
  pinCode: z.string().refine((val) => pinCodeRegex.test(val.trim()), {
    message: "Please enter a valid 6-digit Indian PIN code",
  }),
  country: z.string().default("India"),
  logoUrl: z.string().optional().nullable(),
  registrationDocuments: z.array(schoolRegistrationDocumentSchema).max(6).optional(),
}).refine(
  (val) =>
    SCHOOL_CLASS_LEVELS.indexOf(val.highestClass ?? "Class XII") >=
    SCHOOL_CLASS_LEVELS.indexOf(val.starterClass ?? "Nursery"),
  {
    message: "Highest class must be the same or higher than Starter class",
    path: ["highestClass"],
  },
);

export const administratorDetailsSchema = z
  .object({
    adminName: z
      .string()
      .min(2, "Administrator name must be at least 2 characters")
      .max(100),
    adminPhone: z
      .string()
      .min(10, "Valid 10-digit mobile number required")
      .refine((val) => phoneRegex.test(val.replace(/\s+/g, "")), {
        message: "Please enter a valid 10-digit Indian mobile number",
      }),
    adminEmail: z
      .string()
      .min(5, "Email address is required")
      .email("Please enter a valid email address"),
    designation: z.string().optional().default("Principal"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const completeRegistrationSchema = z.object({
  institution: institutionDetailsSchema,
  administrator: administratorDetailsSchema,
  plan: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .optional()
    .default("professional"),
  billingCycle: z.enum(["monthly", "yearly"]).optional().default("monthly"),
  couponCode: z.string().trim().max(40).nullable().optional(),
  registrationSessionId: z.string().max(128).nullable().optional(),
  emailVerificationToken: z.string().nullable().optional(),
  mobileVerificationToken: z.string().nullable().optional(),
  emailOtpCode: z.string().length(6).nullable().optional(),
  mobileOtpCode: z.string().length(6).nullable().optional(),
  otpCode: z.string().length(6).nullable().optional(), // Legacy compat
});

export type InstitutionDetailsInput = z.infer<typeof institutionDetailsSchema>;
export type AdministratorDetailsInput = z.infer<typeof administratorDetailsSchema>;
export type CompleteRegistrationInput = z.infer<typeof completeRegistrationSchema>;
