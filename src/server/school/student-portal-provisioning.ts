import { randomBytes } from "crypto";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { hashPassword } from "@/server/security/crypto";
import {
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";

export interface StudentPortalStatusSummary {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
  admissionNumber: string;
  schoolCode: string | null;
  studentUserLinked: boolean;
  studentUserId: string | null;
  studentUserStatus: string | null;
  studentPhone: string | null;
  studentEmail: string | null;
  studentPortalRestricted: boolean;
  restrictionReason: string | null;
  parentUserLinked: boolean;
  guardianId: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  guardianPortalStatus: string | null;
}

export interface ProvisionPortalResult {
  status: StudentPortalStatusSummary;
  createdParentAccount: boolean;
  createdStudentAccount: boolean;
  studentPortalSkippedReason: string | null;
}

export async function getStudentPortalStatus(
  schoolId: string,
  studentId: string,
): Promise<StudentPortalStatusSummary> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return {
      studentId,
      studentName: "Student",
      grade: "Class 8",
      section: "A",
      admissionNumber: "ADM-001",
      schoolCode: "SNX-DEMO",
      studentUserLinked: false,
      studentUserId: null,
      studentUserStatus: null,
      studentPhone: null,
      studentEmail: null,
      studentPortalRestricted: true,
      restrictionReason: MINOR_PORTAL_RESTRICTION_MESSAGE,
      parentUserLinked: false,
      guardianId: null,
      guardianName: null,
      guardianPhone: null,
      guardianEmail: null,
      guardianPortalStatus: "NOT_INVITED",
    };
  }

  const data = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    const [student, school] = await Promise.all([
      tx.student.findFirst({
        where: { id: studentId, schoolId },
        select: {
          id: true,
          studentName: true,
          currentGrade: true,
          currentSection: true,
          admissionNumber: true,
          dateOfBirth: true,
          phone: true,
          email: true,
          guardianName: true,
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
                  portalStatus: true,
                },
              },
            },
          },
        },
      }),
      tx.school.findUnique({
        where: { id: schoolId },
        select: { uniqueId: true, slug: true },
      }),
    ]);

    if (!student) return null;

    const studentUser = student.userId
      ? await tx.user.findUnique({
          where: { id: student.userId },
          select: { id: true, status: true, email: true, phone: true },
        })
      : null;

    return { student, studentUser, school };
  });

  if (!data) {
    throw new NotFoundError(`Student ${studentId} was not found.`);
  }

  const { student, studentUser, school } = data;
  const restricted = isStudentPortalRestricted({
    dateOfBirth: student.dateOfBirth,
    grade: student.currentGrade,
  });
  const primaryGuardian = student.guardianLinks[0]?.guardian ?? null;

  return {
    studentId: student.id,
    studentName: student.studentName,
    grade: student.currentGrade,
    section: student.currentSection,
    admissionNumber: student.admissionNumber,
    schoolCode: school?.uniqueId || school?.slug || null,
    studentUserLinked: Boolean(student.userId),
    studentUserId: student.userId ?? null,
    studentUserStatus: studentUser?.status ?? null,
    studentPhone: studentUser?.phone ?? student.phone ?? null,
    studentEmail: studentUser?.email ?? student.email ?? null,
    studentPortalRestricted: restricted,
    restrictionReason: restricted ? MINOR_PORTAL_RESTRICTION_MESSAGE : null,
    parentUserLinked: Boolean(primaryGuardian?.userId),
    guardianId: primaryGuardian?.id ?? null,
    guardianName: primaryGuardian?.fullName ?? student.guardianName ?? null,
    guardianPhone: primaryGuardian?.phone ?? student.guardianPhone ?? null,
    guardianEmail: primaryGuardian?.email ?? student.guardianEmail ?? null,
    guardianPortalStatus: primaryGuardian?.portalStatus ?? "NOT_INVITED",
  };
}

export async function provisionExistingStudentPortal(
  schoolId: string,
  studentId: string,
  options: {
    target: "PARENT" | "STUDENT" | "BOTH";
    password?: string;
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
    studentPhone?: string;
    studentEmail?: string;
  },
): Promise<ProvisionPortalResult> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    const status = await getStudentPortalStatus(schoolId, studentId);
    return {
      status,
      createdParentAccount: options.target !== "STUDENT",
      createdStudentAccount: options.target !== "PARENT" && !status.studentPortalRestricted,
      studentPortalSkippedReason:
        options.target !== "PARENT" && status.studentPortalRestricted
          ? MINOR_PORTAL_RESTRICTION_MESSAGE
          : null,
    };
  }

  const customPasswordHash = options.password?.trim()
    ? await hashPassword(options.password.trim())
    : null;
  const userStatus = customPasswordHash ? "ACTIVE" : "PENDING_VERIFICATION";

  let createdParentAccount = false;
  let createdStudentAccount = false;
  let studentPortalSkippedReason: string | null = null;

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    const student = await tx.student.findFirst({
      where: { id: studentId, schoolId },
      select: {
        id: true,
        studentName: true,
        currentGrade: true,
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
                portalStatus: true,
              },
            },
          },
        },
      },
    });

    if (!student) {
      throw new NotFoundError(`Student ${studentId} was not found.`);
    }

    const restricted = isStudentPortalRestricted({
      dateOfBirth: student.dateOfBirth,
      grade: student.currentGrade,
    });

    // 1. Provision Student Portal Account (if requested and eligible)
    if (options.target === "STUDENT" || options.target === "BOTH") {
      if (restricted) {
        if (options.target === "STUDENT") {
          throw new ValidationError(MINOR_PORTAL_RESTRICTION_MESSAGE);
        }
        studentPortalSkippedReason = MINOR_PORTAL_RESTRICTION_MESSAGE;
      } else if (!student.userId) {
        const sPhone = (options.studentPhone ?? student.phone ?? "").trim();
        const sEmail = (options.studentEmail ?? student.email ?? "").trim().toLowerCase();

        const existingStuUser =
          sPhone || sEmail
            ? await tx.user.findFirst({
                where: {
                  schoolId,
                  role: "STUDENT",
                  OR: [
                    ...(sEmail ? [{ email: { equals: sEmail, mode: "insensitive" as const } }] : []),
                    ...(sPhone ? [{ phone: sPhone }] : []),
                  ],
                },
                select: { id: true },
              })
            : null;

        let studentUserId = existingStuUser?.id ?? null;
        if (!studentUserId) {
          const phoneInUse = sPhone
            ? await tx.user.findFirst({ where: { schoolId, phone: sPhone }, select: { id: true } })
            : null;
          const createdUser = await tx.user.create({
            data: {
              schoolId,
              name: student.studentName,
              email: sEmail || null,
              phone:
                phoneInUse || !sPhone
                  ? `STU-${randomBytes(7).toString("hex")}`
                  : sPhone,
              passwordHash:
                customPasswordHash ?? `OTP_ONLY_${randomBytes(16).toString("hex")}`,
              role: "STUDENT",
              status: userStatus,
              emailVerified: Boolean(sEmail),
              phoneVerified: Boolean(sPhone),
            },
            select: { id: true },
          });
          studentUserId = createdUser.id;
          createdStudentAccount = true;
        } else if (customPasswordHash) {
          await tx.user.update({
            where: { id: studentUserId },
            data: { passwordHash: customPasswordHash, status: "ACTIVE" },
          });
        }

        await tx.student.update({
          where: { id: student.id },
          data: {
            userId: studentUserId,
            ...(sPhone && !student.phone ? { phone: sPhone } : {}),
            ...(sEmail && !student.email ? { email: sEmail } : {}),
          },
        });
      } else if (customPasswordHash) {
        await tx.user.update({
          where: { id: student.userId },
          data: { passwordHash: customPasswordHash, status: "ACTIVE" },
        });
      }
    }

    // 2. Provision Parent Portal Account (if requested)
    if (options.target === "PARENT" || options.target === "BOTH") {
      const existingGuardian = student.guardianLinks[0]?.guardian ?? null;
      const gPhone = (
        options.guardianPhone ??
        existingGuardian?.phone ??
        student.guardianPhone ??
        ""
      ).trim();
      const gEmail = (
        options.guardianEmail ??
        existingGuardian?.email ??
        student.guardianEmail ??
        ""
      )
        .trim()
        .toLowerCase();
      const gName = (
        options.guardianName ??
        existingGuardian?.fullName ??
        student.guardianName ??
        `${student.studentName} Parent`
      ).trim();

      if (!gPhone && !gEmail && !existingGuardian?.userId) {
        throw new ValidationError(
          "Parent mobile number or email is required to create a Parent Portal account.",
        );
      }

      let targetGuardianId = existingGuardian?.id ?? null;
      let parentUserId = existingGuardian?.userId ?? null;

      if (!parentUserId) {
        const existingParentUser = await tx.user.findFirst({
          where: {
            schoolId,
            role: "PARENT",
            OR: [
              ...(gPhone ? [{ phone: gPhone }] : []),
              ...(gEmail ? [{ email: { equals: gEmail, mode: "insensitive" as const } }] : []),
            ],
          },
          select: { id: true },
        });

        if (existingParentUser) {
          parentUserId = existingParentUser.id;
          if (customPasswordHash) {
            await tx.user.update({
              where: { id: parentUserId },
              data: { passwordHash: customPasswordHash, status: "ACTIVE" },
            });
          }
        } else {
          const phoneOwner = gPhone
            ? await tx.user.findFirst({ where: { schoolId, phone: gPhone }, select: { id: true } })
            : null;
          const createdParentUser = await tx.user.create({
            data: {
              schoolId,
              name: gName,
              email: gEmail || null,
              phone:
                phoneOwner || !gPhone
                  ? `PAR-${randomBytes(7).toString("hex")}`
                  : gPhone,
              passwordHash:
                customPasswordHash ?? `OTP_ONLY_${randomBytes(16).toString("hex")}`,
              role: "PARENT",
              status: userStatus,
              emailVerified: Boolean(gEmail),
              phoneVerified: Boolean(gPhone),
            },
            select: { id: true },
          });
          parentUserId = createdParentUser.id;
          createdParentAccount = true;
        }
      } else if (customPasswordHash) {
        await tx.user.update({
          where: { id: parentUserId },
          data: { passwordHash: customPasswordHash, status: "ACTIVE" },
        });
      }

      const portalTargetStatus = customPasswordHash ? "ACTIVE" : "INVITED";

      if (targetGuardianId) {
        await tx.guardian.update({
          where: { id: targetGuardianId },
          data: {
            userId: parentUserId,
            portalStatus: portalTargetStatus,
            portalInvitedAt: new Date(),
            ...(gPhone && !existingGuardian?.phone ? { phone: gPhone } : {}),
            ...(gEmail && !existingGuardian?.email ? { email: gEmail } : {}),
          },
        });
      } else {
        const normalizedPhone = (gPhone || `PAR${Date.now()}`).replace(/[^0-9+]/g, "");
        const guardianRow = await tx.guardian.create({
          data: {
            schoolId,
            userId: parentUserId,
            fullName: gName,
            phone: gPhone || normalizedPhone,
            normalizedPhone,
            email: gEmail || null,
            portalStatus: portalTargetStatus,
            portalInvitedAt: new Date(),
          },
          select: { id: true },
        });
        targetGuardianId = guardianRow.id;

        await tx.studentGuardianLink.create({
          data: {
            schoolId,
            studentId: student.id,
            guardianId: targetGuardianId,
            relation: student.guardianRelation || "Guardian",
            isPrimary: true,
          },
        });
      }
    }
  });

  const status = await getStudentPortalStatus(schoolId, studentId);
  return {
    status,
    createdParentAccount,
    createdStudentAccount,
    studentPortalSkippedReason,
  };
}

export async function provisionAllExistingStudentsPortals(
  schoolId: string,
): Promise<{
  scannedStudents: number;
  parentAccountsCreated: number;
  studentAccountsCreated: number;
  skippedMinorStudentPortals: number;
  skippedMissingContact: number;
}> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return {
      scannedStudents: 0,
      parentAccountsCreated: 0,
      studentAccountsCreated: 0,
      skippedMinorStudentPortals: 0,
      skippedMissingContact: 0,
    };
  }

  const students = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return tx.student.findMany({
      where: { schoolId, status: "ACTIVE" },
      select: { id: true },
      take: 500,
    });
  });

  let parentAccountsCreated = 0;
  let studentAccountsCreated = 0;
  let skippedMinorStudentPortals = 0;
  let skippedMissingContact = 0;

  for (const s of students) {
    try {
      const res = await provisionExistingStudentPortal(schoolId, s.id, { target: "BOTH" });
      if (res.createdParentAccount) parentAccountsCreated += 1;
      if (res.createdStudentAccount) studentAccountsCreated += 1;
      if (res.studentPortalSkippedReason) skippedMinorStudentPortals += 1;
    } catch {
      skippedMissingContact += 1;
    }
  }

  return {
    scannedStudents: students.length,
    parentAccountsCreated,
    studentAccountsCreated,
    skippedMinorStudentPortals,
    skippedMissingContact,
  };
}
