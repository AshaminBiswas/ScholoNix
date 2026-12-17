import { z } from "zod";
import type {
  AuthorizedCampusRole,
  EffectiveTenantEntitlements,
  FeatureModuleKey,
  MobileAuthUser,
} from "./types";

export const mobileLoginSchema = z
  .object({
    identifier: z.string().trim().min(3, "Email, phone, or Login ID is required"),
    password: z.string().min(6, "Password must be at least 6 characters").optional(),
    verificationToken: z.string().min(16).optional(),
    channel: z.enum(["EMAIL", "SMS"]).optional(),
    schoolSlug: z.string().trim().min(2).max(100).optional(),
    appSurface: z.enum(["campus", "driver"]).default("campus"),
    acceptedTerms: z.boolean().optional(),
    termsVersion: z.string().trim().min(1).max(40).optional(),
  })
  .refine((data) => Boolean(data.password || data.verificationToken), {
    message: "Either password or OTP verification token is required",
  });

export const switchRoleSchema = z.object({
  role: z.enum(["STUDENT", "PARENT", "TEACHER"]),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(4).max(128).optional(),
  activateToken: z.string().min(16).optional(),
  newPassword: z.string().min(8).max(128),
});

export const submitHomeworkSchema = z.object({
  homeworkId: z.string().trim().min(1),
  fileName: z.string().trim().min(1).max(200).optional(),
  fileSizeLabel: z.string().trim().max(40).optional(),
  remarks: z.string().trim().max(200).optional(),
});

export const mobileFeePaySchema = z.object({
  studentId: z.string().trim().min(1).optional(),
  feeLabels: z.array(z.string().trim().min(1)).min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(["UPI", "CARD", "NET_BANKING"]),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  referenceNo: z.string().trim().min(4).max(80).optional(),
});

export const createLeaveRequestSchema = z.object({
  studentId: z.string().trim().min(1).optional(),
  fromDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  toDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  reason: z.string().trim().min(5).max(500),
});

export const createSupportTicketSchema = z.object({
  action: z.literal("CREATE_TICKET"),
  category: z.string().trim().min(2).max(60),
  subject: z.string().trim().min(3).max(140),
  description: z.string().trim().min(8).max(2000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
});

export const liveBusMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("START_TRIP"),
    routeId: z.string().trim().min(1),
    routeName: z.string().trim().min(1),
    vehicleId: z.string().trim().min(1),
    vehicleCode: z.string().trim().optional().nullable(),
    driverName: z.string().trim().optional(),
    tripMode: z.enum(["PICKUP", "DROP"]).default("PICKUP"),
    lat: z.number().min(-90).max(90).optional().nullable(),
    lng: z.number().min(-180).max(180).optional().nullable(),
    accuracyM: z.number().min(0).max(5000).optional().nullable(),
  }),
  z.object({
    action: z.literal("PAUSE_TRIP"),
    tripId: z.string().trim().min(1),
    reason: z.string().trim().min(3).max(255),
  }),
  z.object({
    action: z.literal("RESUME_TRIP"),
    tripId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("CANCEL_TRIP"),
    tripId: z.string().trim().min(1),
    reason: z.string().trim().min(3).max(255),
  }),
  z.object({
    action: z.literal("END_TRIP"),
    tripId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("INGEST_GPS_PING"),
    tripId: z.string().trim().min(1),
    busId: z.string().trim().optional().nullable(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    speedKmh: z.number().min(0).max(200).optional().nullable(),
    heading: z.number().min(0).max(360).optional().nullable(),
    accuracyM: z.number().min(0).max(5000).optional().nullable(),
    recordedAt: z.string().datetime().optional().nullable(),
    isOfflineSync: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("RECORD_CHECKPOINT"),
    tripId: z.string().trim().min(1),
    studentId: z.string().trim().min(1),
    studentName: z.string().trim().min(1),
    stopName: z.string().trim().min(1),
    checkpointAction: z.enum(["BOARDED", "DROPPED", "ABSENT"]),
  }),
  z.object({
    action: z.literal("TRIGGER_SOS"),
    tripId: z.string().trim().min(1),
    reason: z.string().trim().min(3).max(400),
  }),
]);

export type LiveBusMutationInput = z.infer<typeof liveBusMutationSchema>;
export type MobileLoginInput = z.input<typeof mobileLoginSchema>;

/**
 * Checks whether a given SaaS module key is enabled for the signed-in tenant.
 */
export function isModuleEnabled(
  entitlements: EffectiveTenantEntitlements | null | undefined,
  key: FeatureModuleKey,
): boolean {
  if (!entitlements) return false;
  return entitlements.modules[key] === true;
}

/**
 * Resolves the effective active role inside the Campus App (`PARENT`, `STUDENT`, or `TEACHER`).
 */
export function resolveActiveCampusRole(user: MobileAuthUser | null | undefined): AuthorizedCampusRole | null {
  if (!user) return null;
  const candidate = String(user.activeRole || user.role || "").toUpperCase();
  if (candidate === "PARENT" || candidate === "GUARDIAN") return "PARENT";
  if (candidate === "STUDENT") return "STUDENT";
  if (
    (candidate === "TEACHER" || candidate === "SCHOOL_ADMIN" || candidate === "PRINCIPAL") &&
    (user.authorizedRoles.length === 0 || user.authorizedRoles.includes("TEACHER"))
  ) {
    return "TEACHER";
  }
  return user.authorizedRoles[0] ?? null;
}

export type StaffAppMode = "DRIVER" | "TEACHER";

/**
 * Checks whether the current user is permitted on the unified Teacher & Driver App surface.
 */
export function isDriverSurfaceAuthorized(user: MobileAuthUser | null | undefined): boolean {
  if (!user) return false;
  const upper = user.role.toUpperCase();
  return (
    upper === "DRIVER" ||
    upper === "STAFF" ||
    upper === "TEACHER" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "PLATFORM_SUPER_ADMIN"
  );
}

/**
 * Checks whether the current user is permitted on the Student & Parent Campus App surface.
 */
export function isCampusStudentOrParentAuthorized(
  user: MobileAuthUser | null | undefined,
): boolean {
  if (!user) return false;
  const upperRole = user.role.toUpperCase();
  if (upperRole === "STUDENT" || upperRole === "PARENT" || upperRole === "GUARDIAN") {
    return true;
  }
  return Array.isArray(user.authorizedRoles)
    ? user.authorizedRoles.some((r) => {
        const upper = String(r).toUpperCase();
        return upper === "STUDENT" || upper === "PARENT";
      })
    : false;
}

/**
 * Resolves the active role mode inside the unified Teacher & Driver App.
 * Pure teachers always resolve to `TEACHER`, drivers/transport staff resolve to `DRIVER`,
 * and School Admins / Principals can switch between `TEACHER` and `DRIVER`.
 */
export function resolveActiveStaffAppMode(
  user: MobileAuthUser | null | undefined,
  preferredMode?: StaffAppMode | null,
): StaffAppMode {
  if (!user) return "DRIVER";
  const upper = user.role.toUpperCase();
  if (upper === "TEACHER") return "TEACHER";
  if (upper === "DRIVER" || upper === "STAFF") return "DRIVER";
  if (upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL" || upper === "PLATFORM_SUPER_ADMIN") {
    if (preferredMode === "TEACHER" || preferredMode === "DRIVER") {
      return preferredMode;
    }
    return "TEACHER";
  }
  return "DRIVER";
}

/**
 * Returns whether the signed-in user in the Teacher & Driver App can switch between Teacher and Driver views.
 */
export function canSwitchStaffAppMode(user: MobileAuthUser | null | undefined): boolean {
  if (!user) return false;
  const upper = user.role.toUpperCase();
  return upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL" || upper === "PLATFORM_SUPER_ADMIN";
}

/**
 * Formats integer paise to INR currency display without floating-point drift.
 */
export function formatInrFromPaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = Math.trunc(safe / 100);
  const rem = Math.abs(safe % 100);
  const formattedWhole = rupees.toLocaleString("en-IN");
  return rem === 0 ? `₹${formattedWhole}` : `₹${formattedWhole}.${String(rem).padStart(2, "0")}`;
}

export type LoginMethod = "userid" | "email" | "phone";

export const LOGIN_COUNTRY_CODES = [
  { code: "+91", label: "IN (+91)" },
  { code: "+1", label: "US/CA (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+61", label: "AU (+61)" },
  { code: "+971", label: "UAE (+971)" },
] as const;

export function resolveLoginIdentifier(params: {
  method: LoginMethod;
  userId: string;
  email: string;
  countryCode: string;
  phone: string;
}): { valid: true; identifier: string } | { valid: false; errorKey: string } {
  if (params.method === "userid") {
    const clean = params.userId.trim();
    if (clean.length < 3) {
      return { valid: false, errorKey: "auth.errUserId" };
    }
    return { valid: true, identifier: clean };
  }

  if (params.method === "email") {
    const clean = params.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return { valid: false, errorKey: "auth.errEmail" };
    }
    return { valid: true, identifier: clean };
  }

  const rawPhone = params.phone.trim();
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return { valid: false, errorKey: "auth.errPhone" };
  }
  const combined = rawPhone.startsWith("+") ? `+${digits}` : `${params.countryCode}${digits}`;
  return { valid: true, identifier: combined };
}

export function validateLoginCredential(params: {
  authMode: "password" | "otp";
  password: string;
  otpCode: string;
}): { valid: true } | { valid: false; errorKey: string } {
  if (params.authMode === "password") {
    if (params.password.trim().length < 6) {
      return { valid: false, errorKey: "auth.errPassword" };
    }
    return { valid: true };
  }
  if (!/^\d{6}$/.test(params.otpCode.trim())) {
    return { valid: false, errorKey: "auth.errOtp" };
  }
  return { valid: true };
}

export type RecoveryMethod = "email" | "phone";

export function resolveRecoveryIdentifier(params: {
  method: RecoveryMethod;
  email: string;
  countryCode: string;
  phone: string;
}):
  | { valid: true; identifier: string; channel: "EMAIL" | "SMS" }
  | { valid: false; errorKey: string } {
  const res = resolveLoginIdentifier({
    method: params.method,
    userId: "",
    email: params.email,
    countryCode: params.countryCode,
    phone: params.phone,
  });
  if (!res.valid) return res;
  return {
    valid: true,
    identifier: res.identifier,
    channel: params.method === "email" ? "EMAIL" : "SMS",
  };
}

export type PasswordRequirementKey =
  | "length"
  | "upper"
  | "lower"
  | "number"
  | "special";

export const PASSWORD_REQUIREMENT_KEYS: readonly PasswordRequirementKey[] = [
  "length",
  "upper",
  "lower",
  "number",
  "special",
];

export function evaluatePasswordStrength(password: string): {
  rules: Record<PasswordRequirementKey, boolean>;
  allMet: boolean;
} {
  const rules: Record<PasswordRequirementKey, boolean> = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  return {
    rules,
    allMet: PASSWORD_REQUIREMENT_KEYS.every((k) => rules[k]),
  };
}
