import "server-only";
import { ConflictError, RateLimitExceededError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository, type UserRecord } from "@/server/auth/auth-repository";
import { otpService, type OtpChannel } from "@/server/auth/otp-service";
import { sessionService } from "@/server/auth/session-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { maskEmail, maskPhone, normalizePhone } from "@/server/security/crypto";

export interface UserContactVerificationState {
  userId: string;
  name?: string;
  role: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  requiresEmailVerification: boolean;
  requiresPhoneVerification: boolean;
  requiresVerification: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmailValue(raw: string): string {
  return raw.trim().toLowerCase();
}

async function resolveLinkedTeacherContacts(params: {
  schoolId?: string | null;
  userId: string;
  email?: string | null;
  phone?: string | null;
}): Promise<{ teacherId: string; email: string | null; phone: string | null } | null> {
  if (!params.schoolId) return null;
  try {
    const snap = await teacherRepository.getSnapshot(params.schoolId, {
      asPlatformAdmin: true,
    });
    const cleanEmail = params.email?.trim().toLowerCase() || "";
    const cleanPhone = params.phone ? normalizePhone(params.phone) : "";
    const matched = snap.teachers.find(
      (t) =>
        t.userId === params.userId ||
        (cleanEmail && t.email?.trim().toLowerCase() === cleanEmail) ||
        (cleanPhone && t.phone && normalizePhone(t.phone) === cleanPhone),
    );
    if (!matched) return null;
    return {
      teacherId: matched.id,
      email: matched.email?.trim() || null,
      phone: matched.phone?.trim() || null,
    };
  } catch {
    return null;
  }
}

async function syncTeacherContactRecord(params: {
  schoolId: string;
  teacherId: string;
  userId: string;
  channel: OtpChannel;
  verifiedValue: string;
}): Promise<void> {
  try {
    const patch =
      params.channel === "EMAIL"
        ? { email: params.verifiedValue }
        : { phone: params.verifiedValue };
    await teacherRepository
      .updateTeacher(params.schoolId, params.teacherId, patch, {
        asPlatformAdmin: true,
      })
      .catch(() => null);

    if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      await db.teacherProfile
        .updateMany({
          where: { id: params.teacherId, schoolId: params.schoolId },
          data:
            params.channel === "EMAIL"
              ? { email: params.verifiedValue, userId: params.userId }
              : {
                  phone: params.verifiedValue,
                  normalizedPhone: params.verifiedValue.replace(/[^0-9+]/g, "") || null,
                  userId: params.userId,
                },
        })
        .catch(() => {});
    }
  } catch {
    // User record is already updated; TeacherProfile sync is best-effort
  }
}

function buildStateFromValues(params: {
  user: Pick<
    UserRecord,
    "id" | "name" | "role" | "status" | "email" | "phone" | "emailVerified" | "phoneVerified" | "emailVerifiedAt" | "phoneVerifiedAt"
  >;
  teacherEmail?: string | null;
  teacherPhone?: string | null;
}): UserContactVerificationState {
  const email = params.user.email?.trim() || params.teacherEmail?.trim() || null;
  const phone = params.user.phone?.trim() || params.teacherPhone?.trim() || null;
  const emailVerified = Boolean(params.user.emailVerified);
  const phoneVerified = Boolean(params.user.phoneVerified);
  const requiresEmailVerification = !emailVerified;
  const requiresPhoneVerification = !phoneVerified;
  const upperRole = params.user.role.toUpperCase();
  const statusStr = String(params.user.status || "");
  const requiresVerification =
    upperRole === "TEACHER"
      ? requiresEmailVerification || requiresPhoneVerification
      : (statusStr === "PENDING_VERIFICATION" || statusStr === "INVITED") &&
        !emailVerified &&
        !phoneVerified;
  return {
    userId: params.user.id,
    name: params.user.name,
    role: params.user.role,
    email,
    phone,
    emailVerified,
    phoneVerified,
    emailVerifiedAt: params.user.emailVerifiedAt
      ? new Date(params.user.emailVerifiedAt).toISOString()
      : null,
    phoneVerifiedAt: params.user.phoneVerifiedAt
      ? new Date(params.user.phoneVerifiedAt).toISOString()
      : null,
    requiresEmailVerification,
    requiresPhoneVerification,
    requiresVerification,
  };
}

export const contactVerificationService = {
  async resolveStateForUser(user: UserRecord): Promise<UserContactVerificationState> {
    const fresh = (await authRepository.findUserById(user.id)) ?? user;
    const teacherContacts = await resolveLinkedTeacherContacts({
      schoolId: fresh.schoolId,
      userId: fresh.id,
      email: fresh.email,
      phone: fresh.phone,
    });
    return buildStateFromValues({
      user: fresh,
      teacherEmail: teacherContacts?.email,
      teacherPhone: teacherContacts?.phone,
    });
  },

  async resolveStateForTeacherActor(params: {
    userId: string;
    schoolId: string;
    role: string;
    fallbackEmail?: string | null;
    fallbackPhone?: string | null;
    isPreviewMode?: boolean;
  }): Promise<UserContactVerificationState | null> {
    if (params.isPreviewMode || params.role.toUpperCase() !== "TEACHER") {
      return null;
    }
    const fresh = await authRepository.findUserById(params.userId);
    const teacherContacts = await resolveLinkedTeacherContacts({
      schoolId: params.schoolId,
      userId: params.userId,
      email: fresh?.email ?? params.fallbackEmail,
      phone: fresh?.phone ?? params.fallbackPhone,
    });

    if (!fresh) {
      return {
        userId: params.userId,
        role: params.role,
        email: params.fallbackEmail?.trim() || teacherContacts?.email || null,
        phone: params.fallbackPhone?.trim() || teacherContacts?.phone || null,
        emailVerified: false,
        phoneVerified: false,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        requiresEmailVerification: true,
        requiresPhoneVerification: true,
        requiresVerification: true,
      };
    }

    return buildStateFromValues({
      user: fresh,
      teacherEmail: teacherContacts?.email ?? params.fallbackEmail,
      teacherPhone: teacherContacts?.phone ?? params.fallbackPhone,
    });
  },

  async sendVerificationOtp(params: {
    user: UserRecord;
    channel: OtpChannel;
    targetValue?: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{
    channel: OtpChannel;
    identifier: string;
    destinationMasked: string;
    cooldownSeconds: number;
    expiresInMinutes: number;
  }> {
    const state = await this.resolveStateForUser(params.user);
    const rawCandidate =
      params.targetValue?.trim() ||
      (params.channel === "EMAIL" ? state.email : state.phone) ||
      "";

    if (!rawCandidate) {
      throw new ValidationError(
        params.channel === "EMAIL"
          ? "Please enter a valid email address to verify."
          : "Please enter a valid mobile number to verify.",
      );
    }

    const identifier =
      params.channel === "EMAIL"
        ? normalizeEmailValue(rawCandidate)
        : normalizePhone(rawCandidate);

    if (params.channel === "EMAIL" && !EMAIL_PATTERN.test(identifier)) {
      throw new ValidationError("Please enter a valid email address.");
    }
    if (params.channel === "SMS" && identifier.replace(/\D/g, "").length < 8) {
      throw new ValidationError("Please enter a valid mobile number with at least 8 digits.");
    }

    if (params.channel === "EMAIL") {
      const existingOwner = await authRepository.findUserByEmail(identifier, params.user.id);
      if (existingOwner) {
        throw new ConflictError("This email address is already linked to another account.");
      }
    } else {
      const existingOwner = await authRepository.findUserByPhone(identifier, params.user.id);
      if (existingOwner) {
        throw new ConflictError("This mobile number is already linked to another account.");
      }
    }

    try {
      const res = await otpService.requestOtp({
        identifier,
        channel: params.channel,
        purpose: "REGISTRATION",
        recipientName: params.user.name,
        registrationSessionId: `verify:${params.user.id}`,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      });

      return {
        channel: params.channel,
        identifier,
        destinationMasked: res.destinationMasked,
        cooldownSeconds: res.cooldownSeconds,
        expiresInMinutes: res.expiresInMinutes,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("Please wait")) {
        throw new RateLimitExceededError(err.message);
      }
      throw err;
    }
  },

  async verifyContactOtp(params: {
    user: UserRecord;
    channel: OtpChannel;
    code: string;
    targetValue?: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ verified: true; state: UserContactVerificationState }> {
    const state = await this.resolveStateForUser(params.user);
    const rawCandidate =
      params.targetValue?.trim() ||
      (params.channel === "EMAIL" ? state.email : state.phone) ||
      "";

    if (!rawCandidate) {
      throw new ValidationError(
        params.channel === "EMAIL"
          ? "Email address is required before verifying OTP."
          : "Mobile number is required before verifying OTP.",
      );
    }

    const identifier =
      params.channel === "EMAIL"
        ? normalizeEmailValue(rawCandidate)
        : normalizePhone(rawCandidate);

    if (params.channel === "EMAIL" && !EMAIL_PATTERN.test(identifier)) {
      throw new ValidationError("Please enter a valid email address.");
    }
    if (params.channel === "SMS" && identifier.replace(/\D/g, "").length < 8) {
      throw new ValidationError("Please enter a valid mobile number.");
    }

    if (params.channel === "EMAIL") {
      const existingOwner = await authRepository.findUserByEmail(identifier, params.user.id);
      if (existingOwner) {
        throw new ConflictError("This email address is already linked to another account.");
      }
    } else {
      const existingOwner = await authRepository.findUserByPhone(identifier, params.user.id);
      if (existingOwner) {
        throw new ConflictError("This mobile number is already linked to another account.");
      }
    }

    const check = await otpService.verifyOtp({
      identifier,
      channel: params.channel,
      purpose: "REGISTRATION",
      code: params.code.trim(),
      registrationSessionId: `verify:${params.user.id}`,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    if (!check.verified) {
      throw new ValidationError(check.message || "Invalid or expired OTP code.", {
        errorCode: check.errorCode,
        remainingAttempts: check.remainingAttempts,
      });
    }

    const updatedUser =
      params.channel === "EMAIL"
        ? await authRepository.updateUserEmailVerification(params.user.id, identifier)
        : await authRepository.updateUserPhoneVerification(params.user.id, identifier, "SMS_OTP");

    const resolvedUser = updatedUser ?? params.user;
    const teacherContacts = await resolveLinkedTeacherContacts({
      schoolId: resolvedUser.schoolId,
      userId: resolvedUser.id,
      email: resolvedUser.email,
      phone: resolvedUser.phone,
    });
    if (teacherContacts && resolvedUser.schoolId) {
      await syncTeacherContactRecord({
        schoolId: resolvedUser.schoolId,
        teacherId: teacherContacts.teacherId,
        userId: resolvedUser.id,
        channel: params.channel,
        verifiedValue: identifier,
      });
      if (
        resolvedUser.role.toUpperCase() === "TEACHER" &&
        resolvedUser.emailVerified &&
        resolvedUser.phoneVerified
      ) {
        await teacherRepository
          .updatePortalAccess(resolvedUser.schoolId, teacherContacts.teacherId, "ACTIVATE", {
            asPlatformAdmin: true,
          })
          .catch(() => null);
      }
    }

    await sessionService.invalidateUserSessionsCache(resolvedUser.id);

    await logAuditEvent({
      schoolId: resolvedUser.schoolId || "system",
      actorId: resolvedUser.id,
      action:
        resolvedUser.role.toUpperCase() === "TEACHER"
          ? "TEACHER_CONTACT_VERIFIED"
          : "USER_CONTACT_VERIFIED",
      entityType: "User",
      entityId: resolvedUser.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      details: {
        channel: params.channel,
        maskedDestination:
          params.channel === "EMAIL" ? maskEmail(identifier) : maskPhone(identifier),
      },
    });

    const nextState = await this.resolveStateForUser(resolvedUser);
    return { verified: true, state: nextState };
  },
};
