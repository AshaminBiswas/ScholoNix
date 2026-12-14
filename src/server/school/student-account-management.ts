import "server-only";
import { createHash, randomBytes } from "crypto";
import {
  AuthorizationError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { sessionService } from "@/server/auth/session-service";
import { hashPassword, normalizePhone } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";
import { sendTransactionalEmail, isValidEmailAddress } from "@/server/notifications/email-service";
import { sendNotificationSms } from "@/server/notifications/sms-service";
import {
  buildAccountSmsMessage,
  buildParentAccountEmail,
  buildStudentAccountEmail,
} from "@/server/notifications/account-templates";
import {
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";

export type AccountTargetRole = "STUDENT" | "PARENT";

export interface AccountManagementActor {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface StudentAccountSummary {
  exists: boolean;
  userId: string | null;
  loginId: string | null;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "NOT_CREATED";
  email: string | null;
  phone: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  passwordStatus: "TEMPORARY" | "UPDATED";
  mustChangePassword: boolean;
  firstLoginPasswordChanged: boolean;
  activeSessionsCount: number;
  restricted: boolean;
  restrictionReason: string | null;
}

export interface ParentLinkedChildSummary {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  grade: string;
  section: string;
  relation: string;
  isPrimary: boolean;
}

export interface ParentAccountSummary {
  exists: boolean;
  guardianId: string | null;
  userId: string | null;
  guardianName: string | null;
  relationship: string | null;
  loginId: string | null;
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "NOT_CREATED";
  createdAt: string | null;
  lastLoginAt: string | null;
  passwordStatus: "TEMPORARY" | "UPDATED";
  mustChangePassword: boolean;
  firstLoginPasswordChanged: boolean;
  activeSessionsCount: number;
  linkedStudents: ParentLinkedChildSummary[];
}

export interface AccountAuditEntry {
  id: string;
  createdAt: string;
  action: string;
  accountType: "Student" | "Parent" | "Both";
  performedBy: string;
  deliveryStatus: string;
  ipAddress: string | null;
  userAgent: string | null;
  result: "Success" | "Failed";
}

export interface StudentAccountManagementPayload {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  grade: string;
  section: string;
  schoolName: string;
  schoolSlug: string;
  studentAccount: StudentAccountSummary;
  parentAccount: ParentAccountSummary;
  auditHistory: AccountAuditEntry[];
  availableStudentsToLink: Array<{
    id: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
  }>;
}

export interface AccountActionResult {
  success: boolean;
  message: string;
  delivery: {
    emailSent: boolean;
    smsSent: boolean;
    emailTarget: string | null;
    smsTarget: string | null;
    summary: string;
  };
  data: StudentAccountManagementPayload;
}

function getAppBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.NEXTAUTH_URL ||
    "https://scholonix.com";
  return configured.replace(/\/+$/, "");
}

export function generateSecureTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "@#$%&*!";
  const all = upper + lower + digits + special;
  const bytes = randomBytes(14);
  const chars = [
    upper[bytes[0]! % upper.length]!,
    lower[bytes[1]! % lower.length]!,
    digits[bytes[2]! % digits.length]!,
    special[bytes[3]! % special.length]!,
  ];
  for (let i = 4; i < 12; i += 1) {
    chars.push(all[bytes[i]! % all.length]!);
  }
  // Fisher-Yates shuffle using remaining random bytes
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[i % bytes.length]! % (i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }
  return chars.join("");
}

export function isStrongPassword(password: string): { valid: boolean; reason?: string } {
  if (password.length < 8) {
    return { valid: false, reason: "Password must be at least 8 characters long." };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: "Password must include at least one uppercase letter." };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: "Password must include at least one lowercase letter." };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: "Password must include at least one number." };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: "Password must include at least one special character." };
  }
  return { valid: true };
}

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function mapUserStatus(
  status?: string | null,
  exists?: boolean,
): "ACTIVE" | "INACTIVE" | "PENDING" | "NOT_CREATED" {
  if (!exists) return "NOT_CREATED";
  const upper = (status || "").toUpperCase();
  if (upper === "ACTIVE") return "ACTIVE";
  if (upper === "SUSPENDED" || upper === "INACTIVE") return "INACTIVE";
  return "PENDING";
}

async function generateUniqueLoginId(
  role: AccountTargetRole,
  schoolCodeOrSlug: string,
): Promise<string> {
  const prefix = role === "STUDENT" ? "SNX-S" : "SNX-P";
  const schoolTag = schoolCodeOrSlug
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = randomBytes(3).toString("hex").toUpperCase();
    const candidate = `${prefix}-${schoolTag}-${suffix}`;
    const existing = await db.user.findUnique({
      where: { loginId: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${prefix}-${schoolTag}-${Date.now().toString(36).toUpperCase()}`;
}

async function createSingleUseActivationToken(userId: string): Promise<{
  rawToken: string;
  expiresAt: Date;
}> {
  const rawToken = randomBytes(32).toString("hex");
  const resetTokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

  await db.passwordResetRequest.create({
    data: {
      userId,
      resetTokenHash,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

/**
 * Enforces strict RBAC for Student & Parent Account Management:
 * - Super Admin (PLATFORM_SUPER_ADMIN), SCHOOL_ADMIN, PRINCIPAL: full access.
 * - TEACHER: allowed if explicitly authorized OR if assigned as Class Teacher for the student's class/section.
 * - All other roles (STUDENT, PARENT, STAFF, ACCOUNTANT, DRIVER): denied.
 */
export async function assertAccountManagementAccess(
  actor: AccountManagementActor,
  studentId: string,
): Promise<{
  grade: string;
  section: string;
}> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    const role = actor.role.toUpperCase();
    if (["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(role)) {
      return { grade: "Class 8", section: "A" };
    }
    throw new AuthorizationError(
      "Only Super Admin, authorized Teachers, or the assigned Class Teacher can manage Student & Parent accounts.",
    );
  }

  const student = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
    return tx.student.findFirst({
      where: { id: studentId, schoolId: actor.schoolId },
      select: { id: true, currentGrade: true, currentSection: true },
    });
  });

  if (!student) {
    throw new NotFoundError(`Student ${studentId} was not found.`);
  }

  const role = actor.role.toUpperCase();
  if (["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL"].includes(role)) {
    return { grade: student.currentGrade, section: student.currentSection };
  }

  if (role === "TEACHER") {
    const teacher = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
      return tx.teacherProfile.findFirst({
        where: { schoolId: actor.schoolId, userId: actor.userId, status: "ACTIVE" },
        select: {
          id: true,
          assignedClassesJson: true,
          notes: true,
          studentLinks: {
            where: { isActive: true, isClassTeacher: true },
            select: { studentId: true, className: true, sectionName: true },
          },
        },
      });
    });

    if (teacher) {
      const targetGrade = student.currentGrade.trim().toLowerCase();
      const targetSection = student.currentSection.trim().toLowerCase();

      const hasExplicitPerm = (teacher.notes || "")
        .toLowerCase()
        .includes("[perm:account_management]");

      const isDirectClassTeacher = teacher.studentLinks.some((link) => {
        if (link.studentId === studentId) return true;
        const gMatch = (link.className || "").trim().toLowerCase() === targetGrade;
        const sMatch =
          !link.sectionName ||
          link.sectionName.trim().toLowerCase() === targetSection;
        return gMatch && sMatch;
      });

      const assignedList = Array.isArray(teacher.assignedClassesJson)
        ? (teacher.assignedClassesJson as Array<Record<string, unknown>>)
        : [];
      const isAssignedClassTeacher = assignedList.some((entry) => {
        const g = String(entry.className ?? entry.grade ?? "").trim().toLowerCase();
        const s = String(entry.sectionName ?? entry.section ?? "").trim().toLowerCase();
        const isCt = Boolean(entry.isClassTeacher ?? true);
        return isCt && g === targetGrade && (!s || s === targetSection);
      });

      if (hasExplicitPerm || isDirectClassTeacher || isAssignedClassTeacher) {
        return { grade: student.currentGrade, section: student.currentSection };
      }
    }

    throw new AuthorizationError(
      "Class Teacher access is restricted to students in your assigned class and section.",
    );
  }

  throw new AuthorizationError(
    "Only Super Admin, authorized Teachers, or the assigned Class Teacher can manage Student & Parent accounts.",
  );
}

async function dispatchAccountNotifications(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  targetRole: "Student" | "Parent";
  recipientName: string;
  loginId: string;
  linkedStudentNames?: string[];
  emailTarget: string | null;
  phoneTarget: string | null;
  temporaryPassword?: string | null;
  activationToken: string;
}): Promise<{
  emailSent: boolean;
  smsSent: boolean;
  emailTarget: string | null;
  smsTarget: string | null;
  summary: string;
}> {
  const baseUrl = getAppBaseUrl();
  const loginUrl = `${baseUrl}/${encodeURIComponent(params.schoolSlug)}/login`;
  const activationUrl = `${baseUrl}/${encodeURIComponent(params.schoolSlug)}/login?activateToken=${encodeURIComponent(params.activationToken)}&loginId=${encodeURIComponent(params.loginId)}`;

  let emailSent = false;
  let smsSent = false;

  if (params.emailTarget && isValidEmailAddress(params.emailTarget)) {
    try {
      const tpl =
        params.targetRole === "Student"
          ? buildStudentAccountEmail({
              studentName: params.recipientName,
              studentLoginId: params.loginId,
              schoolName: params.schoolName,
              loginUrl,
              activationUrl,
              temporaryPassword: params.temporaryPassword,
              supportEmail: params.supportEmail,
              supportPhone: params.supportPhone,
            })
          : buildParentAccountEmail({
              parentName: params.recipientName,
              linkedStudentNames: params.linkedStudentNames ?? [],
              parentLoginId: params.loginId,
              schoolName: params.schoolName,
              loginUrl,
              activationUrl,
              temporaryPassword: params.temporaryPassword,
              supportEmail: params.supportEmail,
              supportPhone: params.supportPhone,
            });
      const res = await sendTransactionalEmail({
        to: params.emailTarget,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
      });
      emailSent = Boolean(res.success);
    } catch {
      emailSent = false;
    }
  }

  if (params.phoneTarget && params.phoneTarget.trim().length >= 8) {
    try {
      const smsMsg = buildAccountSmsMessage({
        schoolName: params.schoolName,
        recipientRole: params.targetRole,
        loginId: params.loginId,
        temporaryPassword: params.temporaryPassword,
        activationUrl,
      });
      const smsRes = await sendNotificationSms({
        phone: params.phoneTarget,
        message: smsMsg,
      });
      smsSent = Boolean(smsRes.success);
    } catch {
      smsSent = false;
    }
  }

  const parts: string[] = [];
  if (emailSent) parts.push(`Email sent to ${params.emailTarget}`);
  else if (params.emailTarget) parts.push(`Email failed (${params.emailTarget})`);
  if (smsSent) parts.push(`SMS sent to ${params.phoneTarget}`);
  else if (params.phoneTarget) parts.push(`SMS failed (${params.phoneTarget})`);
  if (parts.length === 0) parts.push("No valid email or mobile number on file for delivery");

  return {
    emailSent,
    smsSent,
    emailTarget: params.emailTarget,
    smsTarget: params.phoneTarget,
    summary: parts.join(" · "),
  };
}

export async function getStudentAccountManagementSummary(
  actor: AccountManagementActor,
  studentId: string,
): Promise<StudentAccountManagementPayload> {
  await assertAccountManagementAccess(actor, studentId);

  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return {
      studentId,
      studentName: "Demo Student",
      admissionNumber: "ADM-2026-001",
      grade: "Class 9",
      section: "A",
      schoolName: "ScholoNix Demo School",
      schoolSlug: "demo-school",
      studentAccount: {
        exists: false,
        userId: null,
        loginId: null,
        status: "NOT_CREATED",
        email: null,
        phone: null,
        createdAt: null,
        lastLoginAt: null,
        passwordStatus: "TEMPORARY",
        mustChangePassword: true,
        firstLoginPasswordChanged: false,
        activeSessionsCount: 0,
        restricted: false,
        restrictionReason: null,
      },
      parentAccount: {
        exists: false,
        guardianId: null,
        userId: null,
        guardianName: "Guardian",
        relationship: "Parent",
        loginId: null,
        email: null,
        phone: null,
        phoneVerified: false,
        status: "NOT_CREATED",
        createdAt: null,
        lastLoginAt: null,
        passwordStatus: "TEMPORARY",
        mustChangePassword: true,
        firstLoginPasswordChanged: false,
        activeSessionsCount: 0,
        linkedStudents: [],
      },
      auditHistory: [],
      availableStudentsToLink: [],
    };
  }

  const now = new Date();
  const data = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
    const [school, student, allSchoolStudents] = await Promise.all([
      tx.school.findUnique({
        where: { id: actor.schoolId },
        select: { id: true, name: true, slug: true, contactEmail: true, contactPhone: true },
      }),
      tx.student.findFirst({
        where: { id: studentId, schoolId: actor.schoolId },
        select: {
          id: true,
          studentName: true,
          admissionNumber: true,
          currentGrade: true,
          currentSection: true,
          dateOfBirth: true,
          phone: true,
          email: true,
          guardianName: true,
          guardianRelation: true,
          guardianPhone: true,
          guardianEmail: true,
          userId: true,
          guardianLinks: {
            orderBy: { isPrimary: "desc" },
            take: 1,
            select: {
              relation: true,
              guardian: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  email: true,
                  phoneVerified: true,
                  userId: true,
                  portalStatus: true,
                  studentLinks: {
                    select: {
                      relation: true,
                      isPrimary: true,
                      student: {
                        select: {
                          id: true,
                          studentName: true,
                          admissionNumber: true,
                          currentGrade: true,
                          currentSection: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      tx.student.findMany({
        where: { schoolId: actor.schoolId, status: "ACTIVE" },
        take: 100,
        orderBy: { studentName: "asc" },
        select: {
          id: true,
          studentName: true,
          admissionNumber: true,
          currentGrade: true,
          currentSection: true,
        },
      }),
    ]);

    if (!student || !school) return null;

    const primaryLink = student.guardianLinks[0] ?? null;
    const guardian = primaryLink?.guardian ?? null;

    const [studentUser, studentSessions, parentUser, parentSessions, auditRows] = await Promise.all([
      student.userId
        ? tx.user.findUnique({
            where: { id: student.userId },
            select: {
              id: true,
              loginId: true,
              status: true,
              email: true,
              phone: true,
              createdAt: true,
              lastLoginAt: true,
              passwordStatus: true,
              mustChangePassword: true,
            },
          })
        : null,
      student.userId
        ? tx.userSession.count({
            where: { userId: student.userId, revokedAt: null, expiresAt: { gt: now } },
          })
        : 0,
      guardian?.userId
        ? tx.user.findUnique({
            where: { id: guardian.userId },
            select: {
              id: true,
              loginId: true,
              status: true,
              email: true,
              phone: true,
              phoneVerified: true,
              createdAt: true,
              lastLoginAt: true,
              passwordStatus: true,
              mustChangePassword: true,
            },
          })
        : null,
      guardian?.userId
        ? tx.userSession.count({
            where: { userId: guardian.userId, revokedAt: null, expiresAt: { gt: now } },
          })
        : 0,
      tx.auditLog.findMany({
        where: {
          schoolId: actor.schoolId,
          entityId: {
            in: [student.id, ...(guardian?.id ? [guardian.id] : [])],
          },
          action: {
            in: [
              "ACCOUNT_CREATED",
              "CREDENTIALS_SENT",
              "ACTIVATION_RESENT",
              "PASSWORD_RESET",
              "FORCE_PASSWORD_RESET",
              "PASSWORD_CHANGED",
              "ACCOUNT_ACTIVATED",
              "ACCOUNT_DEACTIVATED",
              "SESSIONS_REVOKED",
              "PARENT_WARD_LINKED",
              "PARENT_WARD_UNLINKED",
            ],
          },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          user: { select: { name: true } },
        },
      }),
    ]);

    return {
      school,
      student,
      guardian,
      primaryLink,
      studentUser,
      studentSessions,
      parentUser,
      parentSessions,
      auditRows,
      allSchoolStudents,
    };
  });

  if (!data) {
    throw new NotFoundError(`Student ${studentId} was not found.`);
  }

  const {
    school,
    student,
    guardian,
    primaryLink,
    studentUser,
    studentSessions,
    parentUser,
    parentSessions,
    auditRows,
    allSchoolStudents,
  } = data;

  const restricted = isStudentPortalRestricted({
    dateOfBirth: student.dateOfBirth,
    grade: student.currentGrade,
  });

  const linkedStudentIds = new Set(
    (guardian?.studentLinks ?? []).map((l) => l.student.id),
  );

  const studentPwdStatus =
    studentUser?.passwordStatus === "TEMPORARY" || studentUser?.mustChangePassword
      ? "TEMPORARY"
      : "UPDATED";
  const parentPwdStatus =
    parentUser?.passwordStatus === "TEMPORARY" || parentUser?.mustChangePassword
      ? "TEMPORARY"
      : "UPDATED";

  return {
    studentId: student.id,
    studentName: student.studentName,
    admissionNumber: student.admissionNumber,
    grade: student.currentGrade,
    section: student.currentSection,
    schoolName: school.name,
    schoolSlug: school.slug,
    studentAccount: {
      exists: Boolean(studentUser),
      userId: studentUser?.id ?? null,
      loginId: studentUser?.loginId ?? null,
      status: mapUserStatus(studentUser?.status, Boolean(studentUser)),
      email: studentUser?.email ?? student.email ?? null,
      phone: studentUser?.phone ?? student.phone ?? null,
      createdAt: studentUser?.createdAt.toISOString() ?? null,
      lastLoginAt: studentUser?.lastLoginAt?.toISOString() ?? null,
      passwordStatus: studentPwdStatus,
      mustChangePassword: Boolean(studentUser?.mustChangePassword),
      firstLoginPasswordChanged: Boolean(studentUser && !studentUser.mustChangePassword),
      activeSessionsCount: studentSessions,
      restricted,
      restrictionReason: restricted ? MINOR_PORTAL_RESTRICTION_MESSAGE : null,
    },
    parentAccount: {
      exists: Boolean(parentUser),
      guardianId: guardian?.id ?? null,
      userId: parentUser?.id ?? null,
      guardianName: guardian?.fullName ?? student.guardianName ?? null,
      relationship: primaryLink?.relation ?? student.guardianRelation ?? "Parent",
      loginId: parentUser?.loginId ?? null,
      email: parentUser?.email ?? guardian?.email ?? student.guardianEmail ?? null,
      phone: parentUser?.phone ?? guardian?.phone ?? student.guardianPhone ?? null,
      phoneVerified: Boolean(parentUser?.phoneVerified ?? guardian?.phoneVerified),
      status: mapUserStatus(parentUser?.status, Boolean(parentUser)),
      createdAt: parentUser?.createdAt.toISOString() ?? null,
      lastLoginAt: parentUser?.lastLoginAt?.toISOString() ?? null,
      passwordStatus: parentPwdStatus,
      mustChangePassword: Boolean(parentUser?.mustChangePassword),
      firstLoginPasswordChanged: Boolean(parentUser && !parentUser.mustChangePassword),
      activeSessionsCount: parentSessions,
      linkedStudents: (guardian?.studentLinks ?? []).map((l) => ({
        studentId: l.student.id,
        studentName: l.student.studentName,
        admissionNumber: l.student.admissionNumber,
        grade: l.student.currentGrade,
        section: l.student.currentSection,
        relation: l.relation,
        isPrimary: l.isPrimary,
      })),
    },
    auditHistory: auditRows.map((row) => {
      const meta = (row.metadata as Record<string, unknown> | null) ?? {};
      const acctRaw = String(meta.accountType ?? (row.entityId === guardian?.id ? "Parent" : "Student"));
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        action: row.action,
        accountType:
          acctRaw === "Parent" ? "Parent" : acctRaw === "Both" ? "Both" : "Student",
        performedBy: String(meta.performedByName ?? row.user?.name ?? "System"),
        deliveryStatus: String(meta.deliveryStatus ?? "—"),
        ipAddress: row.ipAddress ?? null,
        userAgent: row.userAgent ?? null,
        result: meta.result === "Failed" ? "Failed" : "Success",
      };
    }),
    availableStudentsToLink: allSchoolStudents
      .filter((s) => !linkedStudentIds.has(s.id))
      .map((s) => ({
        id: s.id,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        grade: s.currentGrade,
        section: s.currentSection,
      })),
  };
}

/**
 * Automatically creates Student + Parent accounts during Student Admission,
 * generates unique login IDs + single-use activation links & temporary credentials,
 * links existing parent accounts for siblings without duplicates, and dispatches
 * branded Email + SMS notifications to the parent.
 */
export async function autoProvisionAccountsOnAdmission(params: {
  schoolId: string;
  studentId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{
  studentLoginId: string | null;
  parentLoginId: string | null;
  createdStudentAccount: boolean;
  createdParentAccount: boolean;
  deliverySummary: string;
}> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return {
      studentLoginId: "SNX-S-DEMO-0001",
      parentLoginId: "SNX-P-DEMO-0001",
      createdStudentAccount: true,
      createdParentAccount: true,
      deliverySummary: "Simulated in test environment",
    };
  }

  const school = await db.school.findUnique({
    where: { id: params.schoolId },
    select: {
      id: true,
      name: true,
      slug: true,
      uniqueId: true,
      contactEmail: true,
      contactPhone: true,
    },
  });
  if (!school) {
    throw new NotFoundError("School not found.");
  }

  const student = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${params.schoolId}, true)`;
    return tx.student.findFirst({
      where: { id: params.studentId, schoolId: params.schoolId },
      select: {
        id: true,
        studentName: true,
        admissionNumber: true,
        currentGrade: true,
        currentSection: true,
        dateOfBirth: true,
        phone: true,
        email: true,
        guardianName: true,
        guardianRelation: true,
        guardianPhone: true,
        guardianEmail: true,
        userId: true,
        guardianLinks: {
          orderBy: { isPrimary: "desc" },
          take: 1,
          select: {
            guardian: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                email: true,
                userId: true,
              },
            },
          },
        },
      },
    });
  });

  if (!student) {
    throw new NotFoundError(`Student ${params.studentId} was not found.`);
  }

  const schoolTagSource = school.uniqueId || school.slug;
  const restricted = isStudentPortalRestricted({
    dateOfBirth: student.dateOfBirth,
    grade: student.currentGrade,
  });

  let parentLoginId: string | null = null;
  let studentLoginId: string | null = null;
  let createdParentAccount = false;
  let createdStudentAccount = false;
  let parentTempPassword: string | null = null;
  let studentTempPassword: string | null = null;
  let parentUserId: string | null = null;
  let studentUserId: string | null = null;
  let guardianId: string | null = student.guardianLinks[0]?.guardian.id ?? null;

  // 1. Parent Account (reuse existing parent account across multiple children!)
  const rawParentPhone =
    student.guardianLinks[0]?.guardian.phone || student.guardianPhone || "";
  const rawParentEmail =
    student.guardianLinks[0]?.guardian.email || student.guardianEmail || null;
  const normalizedParentPhone = rawParentPhone ? normalizePhone(rawParentPhone) : "";
  const parentName =
    student.guardianLinks[0]?.guardian.fullName || student.guardianName || "Parent / Guardian";

  if (normalizedParentPhone || rawParentEmail) {
    const existingParentUser = await db.user.findFirst({
      where: {
        schoolId: params.schoolId,
        OR: [
          ...(student.guardianLinks[0]?.guardian.userId
            ? [{ id: student.guardianLinks[0].guardian.userId }]
            : []),
          ...(normalizedParentPhone ? [{ phone: normalizedParentPhone }] : []),
          ...(rawParentEmail
            ? [{ email: { equals: rawParentEmail.trim().toLowerCase(), mode: "insensitive" as const } }]
            : []),
        ],
      },
      select: { id: true, loginId: true },
    });

    if (existingParentUser) {
      parentUserId = existingParentUser.id;
      if (!existingParentUser.loginId) {
        parentLoginId = await generateUniqueLoginId("PARENT", schoolTagSource);
        await db.user.update({
          where: { id: existingParentUser.id },
          data: { loginId: parentLoginId },
        });
      } else {
        parentLoginId = existingParentUser.loginId;
      }
    } else if (normalizedParentPhone) {
      parentLoginId = await generateUniqueLoginId("PARENT", schoolTagSource);
      parentTempPassword = generateSecureTemporaryPassword();
      const parentHash = await hashPassword(parentTempPassword);
      const createdParent = await db.user.create({
        data: {
          schoolId: params.schoolId,
          name: parentName,
          email: rawParentEmail?.trim().toLowerCase() || null,
          phone: normalizedParentPhone,
          passwordHash: parentHash,
          role: "PARENT",
          status: "ACTIVE",
          phoneVerified: true,
          emailVerified: Boolean(rawParentEmail),
          loginId: parentLoginId,
          mustChangePassword: true,
          passwordStatus: "TEMPORARY",
          tempPasswordExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
        },
        select: { id: true },
      });
      parentUserId = createdParent.id;
      createdParentAccount = true;
    }

    if (parentUserId) {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${params.schoolId}, true)`;
        if (!guardianId) {
          const existingGuardian = await tx.guardian.findFirst({
            where: {
              schoolId: params.schoolId,
              OR: [
                { userId: parentUserId! },
                ...(normalizedParentPhone ? [{ phone: normalizedParentPhone }] : []),
              ],
            },
            select: { id: true },
          });
          if (existingGuardian) {
            guardianId = existingGuardian.id;
          } else {
            const createdGuardian = await tx.guardian.create({
              data: {
                schoolId: params.schoolId,
                fullName: parentName,
                phone: normalizedParentPhone || rawParentPhone,
                normalizedPhone: normalizedParentPhone || null,
                email: rawParentEmail?.trim().toLowerCase() || null,
                userId: parentUserId,
                portalStatus: "ACTIVE",
                status: "ACTIVE",
              },
              select: { id: true },
            });
            guardianId = createdGuardian.id;
          }
        }

        if (guardianId) {
          await tx.guardian.update({
            where: { id: guardianId },
            data: { userId: parentUserId, portalStatus: "ACTIVE" },
          });
          const existingLink = await tx.studentGuardianLink.findFirst({
            where: {
              schoolId: params.schoolId,
              studentId: student.id,
              guardianId,
            },
            select: { id: true },
          });
          if (!existingLink) {
            await tx.studentGuardianLink.create({
              data: {
                schoolId: params.schoolId,
                studentId: student.id,
                guardianId,
                relation: student.guardianRelation || "Parent",
                isPrimary: true,
              },
            });
          }
        }
      });
    }
  }

  // 2. Student Account (when not minor-restricted, create separate Student auth identity)
  if (!restricted) {
    const rawStudentPhone = student.phone || normalizedParentPhone;
    const syntheticStudentPhone = rawStudentPhone
      ? normalizePhone(`${rawStudentPhone.replace(/\D/g, "")}`)
      : "";
    // Ensure student has a unique phone slot if sharing parent's phone
    const existingStudentUser = student.userId
      ? await db.user.findUnique({
          where: { id: student.userId },
          select: { id: true, loginId: true },
        })
      : null;

    if (existingStudentUser) {
      studentUserId = existingStudentUser.id;
      if (!existingStudentUser.loginId) {
        studentLoginId = await generateUniqueLoginId("STUDENT", schoolTagSource);
        await db.user.update({
          where: { id: existingStudentUser.id },
          data: { loginId: studentLoginId },
        });
      } else {
        studentLoginId = existingStudentUser.loginId;
      }
    } else {
      studentLoginId = await generateUniqueLoginId("STUDENT", schoolTagSource);
      studentTempPassword = generateSecureTemporaryPassword();
      const studentHash = await hashPassword(studentTempPassword);
      // Avoid unique constraint collision on (phone, schoolId) if parent already uses the same phone
      let studentPhoneForUser = syntheticStudentPhone || `9${randomBytes(4).readUInt32BE(0).toString().slice(0, 9).padEnd(9, "0")}`;
      const phoneConflict = await db.user.findFirst({
        where: { schoolId: params.schoolId, phone: studentPhoneForUser },
        select: { id: true },
      });
      if (phoneConflict) {
        studentPhoneForUser = `S${student.admissionNumber.replace(/[^A-Za-z0-9]/g, "").slice(-10)}`.slice(0, 19);
      }

      const createdStudent = await db.user.create({
        data: {
          schoolId: params.schoolId,
          name: student.studentName,
          email: student.email?.trim().toLowerCase() || null,
          phone: studentPhoneForUser,
          passwordHash: studentHash,
          role: "STUDENT",
          status: "ACTIVE",
          phoneVerified: Boolean(student.phone),
          emailVerified: Boolean(student.email),
          loginId: studentLoginId,
          mustChangePassword: true,
          passwordStatus: "TEMPORARY",
          tempPasswordExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
        },
        select: { id: true },
      });
      studentUserId = createdStudent.id;
      createdStudentAccount = true;

      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${params.schoolId}, true)`;
        await tx.student.update({
          where: { id: student.id },
          data: { userId: studentUserId },
        });
      });
    }
  }

  // 3. Dispatch branded Email + SMS notifications for newly created accounts
  const deliverySummaries: string[] = [];

  if (createdParentAccount && parentUserId && parentLoginId) {
    const { rawToken } = await createSingleUseActivationToken(parentUserId);
    const parentDelivery = await dispatchAccountNotifications({
      schoolId: school.id,
      schoolName: school.name,
      schoolSlug: school.slug,
      supportEmail: school.contactEmail,
      supportPhone: school.contactPhone,
      targetRole: "Parent",
      recipientName: parentName,
      loginId: parentLoginId,
      linkedStudentNames: [student.studentName],
      emailTarget: rawParentEmail,
      phoneTarget: normalizedParentPhone || null,
      temporaryPassword: parentTempPassword,
      activationToken: rawToken,
    });
    deliverySummaries.push(`Parent: ${parentDelivery.summary}`);
    await logAuditEvent({
      schoolId: params.schoolId,
      actorId: params.actorUserId ?? undefined,
      action: "ACCOUNT_CREATED",
      entityType: "Guardian",
      entityId: guardianId || student.id,
      details: {
        accountType: "Parent",
        performedByName: params.actorName || "Admission Auto-Provision",
        deliveryStatus: parentDelivery.summary,
        loginId: parentLoginId,
        result: "Success",
      },
      ipAddress: params.ipAddress ?? undefined,
      userAgent: params.userAgent ?? undefined,
    });
  }

  if (createdStudentAccount && studentUserId && studentLoginId) {
    const { rawToken } = await createSingleUseActivationToken(studentUserId);
    const studentDelivery = await dispatchAccountNotifications({
      schoolId: school.id,
      schoolName: school.name,
      schoolSlug: school.slug,
      supportEmail: school.contactEmail,
      supportPhone: school.contactPhone,
      targetRole: "Student",
      recipientName: student.studentName,
      loginId: studentLoginId,
      emailTarget: student.email || rawParentEmail,
      phoneTarget: student.phone || normalizedParentPhone || null,
      temporaryPassword: studentTempPassword,
      activationToken: rawToken,
    });
    deliverySummaries.push(`Student: ${studentDelivery.summary}`);
    await logAuditEvent({
      schoolId: params.schoolId,
      actorId: params.actorUserId ?? undefined,
      action: "ACCOUNT_CREATED",
      entityType: "Student",
      entityId: student.id,
      details: {
        accountType: "Student",
        performedByName: params.actorName || "Admission Auto-Provision",
        deliveryStatus: studentDelivery.summary,
        loginId: studentLoginId,
        result: "Success",
      },
      ipAddress: params.ipAddress ?? undefined,
      userAgent: params.userAgent ?? undefined,
    });
  }

  return {
    studentLoginId,
    parentLoginId,
    createdStudentAccount,
    createdParentAccount,
    deliverySummary: deliverySummaries.join(" | ") || "Existing accounts linked.",
  };
}

export async function executeAccountManagementAction(
  actor: AccountManagementActor,
  studentId: string,
  input: {
    action:
      | "CREATE_STUDENT_ACCOUNT"
      | "CREATE_PARENT_ACCOUNT"
      | "ACTIVATE_ACCOUNT"
      | "DEACTIVATE_ACCOUNT"
      | "RESEND_ACTIVATION"
      | "RESET_PASSWORD"
      | "FORCE_PASSWORD_RESET"
      | "REVOKE_SESSIONS"
      | "LINK_CHILD"
      | "UNLINK_CHILD";
    targetRole: AccountTargetRole;
    targetStudentId?: string;
    relationship?: string;
  },
): Promise<AccountActionResult> {
  await assertAccountManagementAccess(actor, studentId);

  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    const payload = await getStudentAccountManagementSummary(actor, studentId);
    return {
      success: true,
      message: `${input.action} completed.`,
      delivery: {
        emailSent: true,
        smsSent: true,
        emailTarget: null,
        smsTarget: null,
        summary: "Simulated in test mode",
      },
      data: payload,
    };
  }

  const school = await db.school.findUnique({
    where: { id: actor.schoolId },
    select: {
      id: true,
      name: true,
      slug: true,
      uniqueId: true,
      contactEmail: true,
      contactPhone: true,
    },
  });
  if (!school) throw new NotFoundError("School not found.");

  const summaryBefore = await getStudentAccountManagementSummary(actor, studentId);

  let delivery = {
    emailSent: false,
    smsSent: false,
    emailTarget: null as string | null,
    smsTarget: null as string | null,
    summary: "No notification dispatched",
  };
  let message = "Account updated.";
  let auditAction = input.action as string;
  const entityId =
    input.targetRole === "PARENT" && summaryBefore.parentAccount.guardianId
      ? summaryBefore.parentAccount.guardianId
      : studentId;

  if (
    input.action === "CREATE_STUDENT_ACCOUNT" ||
    input.action === "CREATE_PARENT_ACCOUNT"
  ) {
    const res = await autoProvisionAccountsOnAdmission({
      schoolId: actor.schoolId,
      studentId,
      actorUserId: actor.userId,
      actorName: actor.userName,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
    delivery.summary = res.deliverySummary;
    message = res.deliverySummary;
    const data = await getStudentAccountManagementSummary(actor, studentId);
    return { success: true, message, delivery, data };
  }

  const targetUserId =
    input.targetRole === "STUDENT"
      ? summaryBefore.studentAccount.userId
      : summaryBefore.parentAccount.userId;

  if (!targetUserId && input.action !== "LINK_CHILD" && input.action !== "UNLINK_CHILD") {
    throw new ValidationError(`No ${input.targetRole.toLowerCase()} account exists yet.`);
  }

  if (input.action === "ACTIVATE_ACCOUNT" && targetUserId) {
    const res = await db.user.updateMany({
      where: { id: targetUserId, schoolId: school.id },
      data: { status: "ACTIVE" },
    });
    if (res.count === 0) throw new NotFoundError("Account user not found in school tenant.");
    auditAction = "ACCOUNT_ACTIVATED";
    message = `${input.targetRole === "STUDENT" ? "Student" : "Parent"} account activated.`;
  } else if (input.action === "DEACTIVATE_ACCOUNT" && targetUserId) {
    const activeSessions = await db.userSession.findMany({
      where: { userId: targetUserId, revokedAt: null },
      select: { tokenHash: true },
    });
    const [upd] = await db.$transaction([
      db.user.updateMany({
        where: { id: targetUserId, schoolId: school.id },
        data: { status: "SUSPENDED" },
      }),
      db.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
        data: { revokedAt: new Date() },
      }),
    ]);
    if (upd.count === 0) throw new NotFoundError("Account user not found in school tenant.");
    await Promise.all([
      sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
      sessionService.invalidateUserSessionsCache(targetUserId),
    ]);
    auditAction = "ACCOUNT_DEACTIVATED";
    message = `${input.targetRole === "STUDENT" ? "Student" : "Parent"} account deactivated and active sessions revoked.`;
  } else if (input.action === "REVOKE_SESSIONS" && targetUserId) {
    const activeSessions = await db.userSession.findMany({
      where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
      select: { tokenHash: true },
    });
    await db.userSession.updateMany({
      where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
      data: { revokedAt: new Date() },
    });
    await Promise.all([
      sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
      sessionService.invalidateUserSessionsCache(targetUserId),
    ]);
    auditAction = "SESSIONS_REVOKED";
    message = "All active sessions revoked.";
  } else if (input.action === "FORCE_PASSWORD_RESET" && targetUserId) {
    const activeSessions = await db.userSession.findMany({
      where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
      select: { tokenHash: true },
    });
    const [upd] = await db.$transaction([
      db.user.updateMany({
        where: { id: targetUserId, schoolId: school.id },
        data: { mustChangePassword: true, passwordStatus: "TEMPORARY" },
      }),
      db.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
        data: { revokedAt: new Date() },
      }),
    ]);
    if (upd.count === 0) throw new NotFoundError("Account user not found in school tenant.");
    await Promise.all([
      sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
      sessionService.invalidateUserSessionsCache(targetUserId),
    ]);
    auditAction = "FORCE_PASSWORD_RESET";
    message = "User will be required to change password on next login.";
  } else if (
    (input.action === "RESET_PASSWORD" || input.action === "RESEND_ACTIVATION") &&
    targetUserId
  ) {
    const userRow = await db.user.findFirst({
      where: { id: targetUserId, schoolId: school.id },
      select: { id: true, name: true, email: true, phone: true, loginId: true },
    });
    if (!userRow) throw new NotFoundError("Account user not found.");

    const loginId =
      userRow.loginId ||
      (await generateUniqueLoginId(input.targetRole, school.uniqueId || school.slug));
    const tempPassword = generateSecureTemporaryPassword();
    const tempHash = await hashPassword(tempPassword);
    const activeSessions = await db.userSession.findMany({
      where: { userId: targetUserId, revokedAt: null, user: { schoolId: school.id } },
      select: { tokenHash: true },
    });

    await db.$transaction([
      db.user.update({
        where: { id: targetUserId },
        data: {
          loginId,
          passwordHash: tempHash,
          mustChangePassword: true,
          passwordStatus: "TEMPORARY",
          tempPasswordExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
          status: "ACTIVE",
        },
      }),
      db.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await Promise.all([
      sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
      sessionService.invalidateUserSessionsCache(targetUserId),
    ]);

    const { rawToken } = await createSingleUseActivationToken(targetUserId);
    delivery = await dispatchAccountNotifications({
      schoolId: school.id,
      schoolName: school.name,
      schoolSlug: school.slug,
      supportEmail: school.contactEmail,
      supportPhone: school.contactPhone,
      targetRole: input.targetRole === "STUDENT" ? "Student" : "Parent",
      recipientName: userRow.name,
      loginId,
      linkedStudentNames: summaryBefore.parentAccount.linkedStudents.map((s) => s.studentName),
      emailTarget:
        userRow.email ||
        summaryBefore.parentAccount.email ||
        summaryBefore.studentAccount.email,
      phoneTarget: userRow.phone,
      temporaryPassword: tempPassword,
      activationToken: rawToken,
    });
    auditAction =
      input.action === "RESET_PASSWORD" ? "PASSWORD_RESET" : "ACTIVATION_RESENT";
    message = `${
      input.action === "RESET_PASSWORD" ? "Password reset" : "Activation link resent"
    }. ${delivery.summary}`;
  } else if (input.action === "LINK_CHILD") {
    const guardianId = summaryBefore.parentAccount.guardianId;
    if (!guardianId || !input.targetStudentId) {
      throw new ValidationError("Guardian account and target student are required.");
    }
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
      const existing = await tx.studentGuardianLink.findFirst({
        where: {
          schoolId: actor.schoolId,
          guardianId,
          studentId: input.targetStudentId,
        },
      });
      if (!existing) {
        await tx.studentGuardianLink.create({
          data: {
            schoolId: actor.schoolId,
            guardianId,
            studentId: input.targetStudentId!,
            relation: input.relationship || "Parent",
            isPrimary: false,
          },
        });
      }
    });
    auditAction = "PARENT_WARD_LINKED";
    message = "Authorized child linked to parent account.";
  } else if (input.action === "UNLINK_CHILD") {
    const guardianId = summaryBefore.parentAccount.guardianId;
    if (!guardianId || !input.targetStudentId) {
      throw new ValidationError("Guardian account and target student are required.");
    }
    if (input.targetStudentId === studentId) {
      throw new ValidationError("Cannot unlink the primary student from their own profile.");
    }
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${actor.schoolId}, true)`;
      await tx.studentGuardianLink.deleteMany({
        where: {
          schoolId: actor.schoolId,
          guardianId,
          studentId: input.targetStudentId!,
        },
      });
    });
    auditAction = "PARENT_WARD_UNLINKED";
    message = "Child unlinked from parent account.";
  }

  await logAuditEvent({
    schoolId: actor.schoolId,
    actorId: actor.userId,
    action: auditAction,
    entityType: input.targetRole === "PARENT" ? "Guardian" : "Student",
    entityId,
    details: {
      accountType: input.targetRole === "PARENT" ? "Parent" : "Student",
      performedByName: actor.userName,
      deliveryStatus: delivery.summary,
      result: "Success",
    },
    ipAddress: actor.ipAddress ?? undefined,
    userAgent: actor.userAgent ?? undefined,
  });

  const data = await getStudentAccountManagementSummary(actor, studentId);
  return { success: true, message, delivery, data };
}
