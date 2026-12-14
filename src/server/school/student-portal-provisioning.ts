import { randomBytes } from "crypto";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  isValidEmailAddress,
  sendTransactionalEmail,
} from "@/server/notifications/email-service";
import { hashPassword } from "@/server/security/crypto";
import {
  hasPersonalStudentContact,
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
  PERSONAL_CONTACT_REQUIRED_MESSAGE,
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
  emailedParent: boolean;
  emailedStudent: boolean;
}

function generatePortalTempPassword(): string {
  return `Snx@${randomBytes(4).toString("hex")}`;
}

async function sendPortalCredentialsEmail(params: {
  to: string | null | undefined;
  recipientName: string;
  roleLabel: "Parent" | "Student";
  schoolName: string;
  schoolCode: string;
  loginId: string;
  password: string;
  studentName: string;
  grade: string;
}): Promise<boolean> {
  const to = (params.to ?? "").trim().toLowerCase();
  if (!to || !isValidEmailAddress(to)) {
    return false;
  }

  try {
    const subject = `${params.schoolName} — Your ${params.roleLabel} App Login Credentials`;
    const text = [
      `Hello ${params.recipientName},`,
      "",
      `Your ${params.roleLabel} App account for ${params.studentName} (${params.grade}) at ${params.schoolName} is ready.`,
      "",
      `School ID: ${params.schoolCode}`,
      `User ID / Login: ${params.loginId}`,
      `Password: ${params.password}`,
      "",
      "Please sign in using the School ID, User ID, and Password above, and change your password after your first login.",
      "",
      `Regards,`,
      params.schoolName,
    ].join("\n");

    const res = await sendTransactionalEmail({
      to,
      subject,
      text,
    });
    return Boolean(res.success);
  } catch (err) {
    logger.warn(
      { err, roleLabel: params.roleLabel, schoolCode: params.schoolCode },
      "Failed to send portal credentials email",
    );
    return false;
  }
}

export async function getStudentPortalStatus(
  schoolId: string,
  studentId: string,
): Promise<StudentPortalStatusSummary> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    const { studentRepository } = await import("@/server/school/student-repository");
    const student = await studentRepository.getStudentById(schoolId, studentId).catch(() => null);
    const grade = student?.currentGrade ?? "Class 8";
    const restricted = isStudentPortalRestricted({
      dateOfBirth: student?.dateOfBirth ?? null,
      grade,
    });
    return {
      studentId,
      studentName: student?.studentName ?? "Student",
      grade,
      section: student?.currentSection ?? "A",
      admissionNumber: student?.admissionNumber ?? "ADM-001",
      schoolCode: "SNX-DEMO",
      studentUserLinked: Boolean(student?.userId),
      studentUserId: student?.userId ?? null,
      studentUserStatus: student?.userId ? "ACTIVE" : null,
      studentPhone: student?.phone ?? null,
      studentEmail: student?.email ?? null,
      studentPortalRestricted: restricted,
      restrictionReason: restricted ? MINOR_PORTAL_RESTRICTION_MESSAGE : null,
      parentUserLinked: false,
      guardianId: null,
      guardianName: student?.guardianName ?? null,
      guardianPhone: student?.guardianPhone ?? null,
      guardianEmail: student?.guardianEmail ?? null,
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
    const hasPersonalContact = hasPersonalStudentContact({
      studentEmail: options.studentEmail ?? status.studentEmail,
      studentPhone: options.studentPhone ?? status.studentPhone,
      guardianEmail: options.guardianEmail ?? status.guardianEmail,
      guardianPhone: options.guardianPhone ?? status.guardianPhone,
    });
    const canProvisionStudent = !status.studentPortalRestricted && hasPersonalContact;
    let studentPortalSkippedReason: string | null = null;
    if (options.target !== "PARENT" && !canProvisionStudent) {
      studentPortalSkippedReason = status.studentPortalRestricted
        ? MINOR_PORTAL_RESTRICTION_MESSAGE
        : PERSONAL_CONTACT_REQUIRED_MESSAGE;
      if (options.target === "STUDENT") {
        throw new ValidationError(studentPortalSkippedReason);
      }
    }
    const plainPassword = options.password?.trim() || generatePortalTempPassword();
    const guardianEmailForMail = (options.guardianEmail ?? status.guardianEmail ?? "").trim().toLowerCase();
    const guardianLoginId =
      guardianEmailForMail || (options.guardianPhone ?? status.guardianPhone ?? "").trim();
    const studentEmailForMail = (options.studentEmail ?? status.studentEmail ?? "").trim().toLowerCase();
    const studentLoginId =
      studentEmailForMail || (options.studentPhone ?? status.studentPhone ?? "").trim();

    const emailedParent =
      options.target !== "STUDENT" && guardianLoginId
        ? await sendPortalCredentialsEmail({
            to: guardianEmailForMail,
            recipientName: options.guardianName?.trim() || status.guardianName || "Parent",
            roleLabel: "Parent",
            schoolName: "ScholoNix School",
            schoolCode: status.schoolCode || schoolId,
            loginId: guardianLoginId,
            password: plainPassword,
            studentName: status.studentName,
            grade: status.grade,
          })
        : false;

    const emailedStudent =
      options.target !== "PARENT" && canProvisionStudent && studentLoginId
        ? await sendPortalCredentialsEmail({
            to: studentEmailForMail,
            recipientName: status.studentName,
            roleLabel: "Student",
            schoolName: "ScholoNix School",
            schoolCode: status.schoolCode || schoolId,
            loginId: studentLoginId,
            password: plainPassword,
            studentName: status.studentName,
            grade: status.grade,
          })
        : false;

    return {
      status,
      createdParentAccount: options.target !== "STUDENT",
      createdStudentAccount: options.target !== "PARENT" && canProvisionStudent,
      studentPortalSkippedReason,
      emailedParent,
      emailedStudent,
    };
  }

  const plainPassword = options.password?.trim() || generatePortalTempPassword();
  const customPasswordHash = await hashPassword(plainPassword);
  const userStatus = "ACTIVE" as const;

  let createdParentAccount = false;
  let createdStudentAccount = false;
  let studentPortalSkippedReason: string | null = null;
  let schoolName = "ScholoNix School";
  let schoolCode = schoolId;
  let studentNameForMail = "Student";
  let studentGradeForMail = "";
  const mailTargets: {
    parent: { to: string; name: string; loginId: string } | null;
    student: { to: string; name: string; loginId: string } | null;
  } = {
    parent: null,
    student: null,
  };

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

    const school = await tx.school.findUnique({
      where: { id: schoolId },
      select: { id: true, name: true, code: true, slug: true, status: true },
    });
    if (!school || String(school.status) === "SUSPENDED" || String(school.status) === "CANCELLED") {
      throw new ValidationError("School verification failed: active school link is required.");
    }
    schoolName = school.name;
    schoolCode = school.code || school.slug || school.id;
    studentNameForMail = student.studentName;
    studentGradeForMail = student.currentGrade ?? "";

    const restricted = isStudentPortalRestricted({
      dateOfBirth: student.dateOfBirth,
      grade: student.currentGrade,
    });

    const sPhone = (options.studentPhone ?? student.phone ?? "").trim();
    const sEmail = (options.studentEmail ?? student.email ?? "").trim().toLowerCase();
    const gPhone = (options.guardianPhone ?? student.guardianPhone ?? "").trim();
    const gEmail = (options.guardianEmail ?? student.guardianEmail ?? "").trim().toLowerCase();
    const hasPersonalContact = hasPersonalStudentContact({
      studentEmail: sEmail,
      studentPhone: sPhone,
      guardianEmail: gEmail,
      guardianPhone: gPhone,
    });

    // 1. Provision Student Portal Account (only Class IX+ AND personal email + phone)
    if (options.target === "STUDENT" || options.target === "BOTH") {
      if (restricted) {
        if (options.target === "STUDENT") {
          throw new ValidationError(MINOR_PORTAL_RESTRICTION_MESSAGE);
        }
        studentPortalSkippedReason = MINOR_PORTAL_RESTRICTION_MESSAGE;
      } else if (!hasPersonalContact) {
        if (options.target === "STUDENT") {
          throw new ValidationError(PERSONAL_CONTACT_REQUIRED_MESSAGE);
        }
        studentPortalSkippedReason = PERSONAL_CONTACT_REQUIRED_MESSAGE;
      } else if (!student.userId) {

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
        if (sEmail) {
          mailTargets.student = {
            to: sEmail,
            name: student.studentName,
            loginId: sEmail || sPhone,
          };
        }
      } else if (customPasswordHash) {
        await tx.user.update({
          where: { id: student.userId },
          data: { passwordHash: customPasswordHash, status: "ACTIVE" },
        });
        if (sEmail) {
          mailTargets.student = {
            to: sEmail,
            name: student.studentName,
            loginId: sEmail || sPhone,
          };
        }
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

      if (gEmail) {
        mailTargets.parent = {
          to: gEmail,
          name: gName,
          loginId: gEmail || gPhone,
        };
      }
    }
  });

  const emailedParent = mailTargets.parent
    ? await sendPortalCredentialsEmail({
        to: mailTargets.parent.to,
        recipientName: mailTargets.parent.name,
        roleLabel: "Parent",
        schoolName,
        schoolCode,
        loginId: mailTargets.parent.loginId,
        password: plainPassword,
        studentName: studentNameForMail,
        grade: studentGradeForMail,
      })
    : false;

  const emailedStudent = mailTargets.student
    ? await sendPortalCredentialsEmail({
        to: mailTargets.student.to,
        recipientName: mailTargets.student.name,
        roleLabel: "Student",
        schoolName,
        schoolCode,
        loginId: mailTargets.student.loginId,
        password: plainPassword,
        studentName: studentNameForMail,
        grade: studentGradeForMail,
      })
    : false;

  const status = await getStudentPortalStatus(schoolId, studentId);
  return {
    status,
    createdParentAccount,
    createdStudentAccount,
    studentPortalSkippedReason,
    emailedParent,
    emailedStudent,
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
