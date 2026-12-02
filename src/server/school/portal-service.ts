import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { logger } from "@/lib/logger";
import { isCalendarEventVisibleToRole } from "@/modules/academics/calendar-utils";
import { academicStructureStore } from "./academic-structure-store";
import type {
  ParentPortalPayload,
  StudentPortalPayload,
  TeacherPortalPayload,
} from "@/modules/school/portals";

export type {
  ParentPortalPayload,
  StudentPortalPayload,
  TeacherPortalPayload,
};

export interface PortalActorContext {
  userId: string;
  userName: string;
  role: string;
  email: string | null;
  phone: string | null;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

function canUseDb(): boolean {
  return process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
}

function isSchoolLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "PLATFORM_SUPER_ADMIN"
  );
}

function emptyFeeSummary(): StudentPortalPayload["feeSummary"] {
  return {
    totalFeePaise: 0,
    concessionPaise: 0,
    paidPaise: 0,
    outstandingPaise: 0,
    recentReceipts: [],
  };
}

function emptyAttendanceSummary(): StudentPortalPayload["attendanceSummary"] {
  return {
    presentDays: 0,
    absentDays: 0,
    leaveDays: 0,
    attendancePct: 100,
    recent: [],
  };
}

async function runTenantPortalTx<T>(
  schoolId: string,
  fn: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

async function loadStudentSubDetails(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  schoolId: string,
  student: {
    id: string;
    applicationId: string | null;
    currentGrade: string;
    currentSection?: string;
    currentAcademicYear: string;
  },
  viewerRole: string,
) {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const [attendanceRows, examRows, homeworkRows, commRows, calendarRows, academicClass, structure] =
    await Promise.all([
      tx.studentAttendanceRecord.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { attendanceDate: "desc" },
        take: 30,
      }),
      tx.studentExamResult.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: [{ academicYear: "desc" }, { term: "desc" }, { subject: "asc" }],
        take: 25,
      }),
      tx.studentHomeworkItem.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { dueDate: "desc" },
        take: 15,
      }),
      tx.studentCommunication.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      tx.schoolCalendarEvent.findMany({
        where: { schoolId, endDate: { gte: todayStart } },
        orderBy: { startDate: "asc" },
        take: 20,
      }),
      tx.academicClass.findFirst({
        where: { schoolId, name: student.currentGrade },
        select: { id: true },
      }),
      academicStructureStore.getState(schoolId),
    ]);

  let subjects: StudentPortalPayload["subjects"] = [];
  if (academicClass) {
    const assignments = await tx.classSubjectAssignment.findMany({
      where: { schoolId, classId: academicClass.id, isActive: true },
      include: { subject: true },
      orderBy: { createdAt: "asc" },
    });
    subjects = assignments.map((a) => ({
      id: a.id,
      code: a.subject.code,
      name: a.subject.name,
      category: a.subject.category,
      teacherName: a.teacherName,
      weeklyPeriods: a.weeklyPeriods,
    }));
  }

  let feeSummary = emptyFeeSummary();
  if (student.applicationId) {
    const [ledger, payments] = await Promise.all([
      tx.admissionFeeLedger.findFirst({
        where: { schoolId, applicationId: student.applicationId },
      }),
      tx.admissionFeePayment.findMany({
        where: { schoolId, applicationId: student.applicationId },
        orderBy: { paymentDate: "desc" },
        take: 10,
      }),
    ]);
    const paidPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
    const totalFeePaise = ledger?.totalFeePaise ?? 0;
    const concessionPaise = ledger?.concessionPaise ?? 0;
    const outstandingPaise = Math.max(0, totalFeePaise - concessionPaise - paidPaise);
    feeSummary = {
      totalFeePaise,
      concessionPaise,
      paidPaise,
      outstandingPaise,
      recentReceipts: payments.map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        feeHead: p.feeHead,
        amountPaise: p.amountPaise,
        paymentDate: p.paymentDate.toISOString(),
        paymentMode: p.paymentMode,
      })),
    };
  }

  const presentDays = attendanceRows.filter((r) => r.status === "PRESENT").length;
  const absentDays = attendanceRows.filter((r) => r.status === "ABSENT").length;
  const lateDays = attendanceRows.filter((r) => r.status === "LATE").length;
  const leaveDays = attendanceRows.filter((r) => r.status === "LEAVE").length;
  const halfDays = attendanceRows.filter((r) => r.status === "HALF_DAY").length;
  const excusedDays = attendanceRows.filter((r) => r.status === "EXCUSED").length;
  const totalMarked =
    presentDays + absentDays + lateDays + leaveDays + halfDays + excusedDays;
  const attendedPoints = presentDays + lateDays + excusedDays + halfDays * 0.5;
  const attendancePct =
    totalMarked > 0 ? Math.round((attendedPoints / totalMarked) * 1000) / 10 : 100;

  const visibleEvents = calendarRows
    .map((ev) => {
      const meta = structure.calendarEventMeta[ev.id];
      return {
        ev,
        venue: meta?.venue ?? null,
        audienceRoles: meta?.audienceRoles ?? ["ALL"],
      };
    })
    .filter(({ ev, audienceRoles }) =>
      isCalendarEventVisibleToRole({
        audienceRoles,
        classScope: ev.classScope,
        viewerRole,
        viewerClassNames: [student.currentGrade],
      }),
    )
    .slice(0, 8);

  const publishedTimetableSlots =
    structure.timetable.status === "PUBLISHED"
      ? structure.timetable.slots
          .filter(
            (slot) =>
              slot.className.toLowerCase() === student.currentGrade.toLowerCase() &&
              (!student.currentSection ||
                slot.sectionName.toLowerCase() === student.currentSection.toLowerCase()),
          )
          .map((slot) => ({
            id: slot.id,
            dayOfWeek: slot.dayOfWeek,
            periodNumber: slot.periodNumber,
            startTime: slot.startTime,
            endTime: slot.endTime,
            subjectName: slot.subjectName,
            teacherName: slot.teacherName,
            roomNumber: slot.roomNumber,
          }))
      : [];

  return {
    attendanceSummary: {
      presentDays,
      absentDays,
      lateDays,
      leaveDays,
      attendancePct,
      publishedToParents: true,
      recent: attendanceRows.slice(0, 15).map((r) => ({
        id: r.id,
        date: r.attendanceDate.toISOString(),
        status: r.status,
        remarks: r.remarks,
      })),
    },
    subjects,
    homework: homeworkRows.map((h) => ({
      id: h.id,
      subject: h.subject,
      title: h.title,
      dueDate: h.dueDate.toISOString(),
      status: h.status,
    })),
    examResults: examRows.map((e) => ({
      id: e.id,
      term: e.term,
      subject: e.subject,
      marksObtained: e.marksObtained,
      maxMarks: e.maxMarks,
      grade: e.grade,
    })),
    feeSummary,
    notices: [
      ...commRows.map((c) => ({
        id: c.id,
        title: c.subject || "School Notice",
        body: c.body,
        date: c.createdAt.toISOString(),
        type: c.channel,
      })),
      ...visibleEvents.map(({ ev, venue }) => ({
        id: ev.id,
        title: ev.title,
        body: ev.description || `${ev.eventType} event`,
        date: ev.startDate.toISOString(),
        type: ev.eventType,
        startTime: ev.startTime ?? null,
        endTime: ev.endTime ?? null,
        venue,
        classScope: ev.classScope ?? null,
      })),
    ],
    upcomingEvents: visibleEvents.map(({ ev, venue }) => ({
      id: ev.id,
      title: ev.title,
      eventType: ev.eventType,
      startDate: ev.startDate.toISOString(),
      startTime: ev.startTime ?? null,
      endTime: ev.endTime ?? null,
      venue,
      description: ev.description ?? null,
      classScope: ev.classScope ?? null,
    })),
    timetableSlots: publishedTimetableSlots,
  };
}

export const portalService = {
  async getStudentPortalData(
    actor: PortalActorContext,
    requestedStudentId?: string | null,
  ): Promise<StudentPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      return {
        linked: false,
        isPreviewMode,
        student: null,
        attendanceSummary: emptyAttendanceSummary(),
        subjects: [],
        homework: [],
        examResults: [],
        feeSummary: emptyFeeSummary(),
        notices: [],
      };
    }

    try {
      return await runTenantPortalTx(actor.schoolId, async (tx) => {
        let student = null;
        let studentOptions: StudentPortalPayload["studentOptions"];

        if (isPreviewMode) {
          const allStudents = await tx.student.findMany({
            where: { schoolId: actor.schoolId },
            orderBy: { studentName: "asc" },
            take: 30,
          });
          studentOptions = allStudents.map((s) => ({
            id: s.id,
            studentName: s.studentName,
            grade: s.currentGrade,
            section: s.currentSection,
          }));
          student =
            (requestedStudentId
              ? allStudents.find((s) => s.id === requestedStudentId)
              : null) ??
            allStudents[0] ??
            null;
        } else {
          // Strict object-level isolation: student can only access their own record
          student = await tx.student.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actor.email ? [{ email: actor.email }] : []),
                ...(actor.phone ? [{ phone: actor.phone }] : []),
              ],
            },
          });
        }

        if (!student) {
          return {
            linked: false,
            isPreviewMode,
            studentOptions,
            student: null,
            attendanceSummary: emptyAttendanceSummary(),
            subjects: [],
            homework: [],
            examResults: [],
            feeSummary: emptyFeeSummary(),
            notices: [],
          };
        }

        const subDetails = await loadStudentSubDetails(
          tx,
          actor.schoolId,
          student,
          isPreviewMode ? "STUDENT" : actor.role,
        );
        return {
          linked: true,
          isPreviewMode,
          studentOptions,
          student: {
            id: student.id,
            admissionNumber: student.admissionNumber,
            studentName: student.studentName,
            currentGrade: student.currentGrade,
            currentSection: student.currentSection,
            currentAcademicYear: student.currentAcademicYear,
            currentRollNumber: student.currentRollNumber,
            status: student.status,
            guardianName: student.guardianName,
            guardianPhone: student.guardianPhone,
          },
          attendanceSummary: subDetails.attendanceSummary,
          subjects: subDetails.subjects,
          homework: subDetails.homework,
          examResults: subDetails.examResults,
          feeSummary: subDetails.feeSummary,
          notices: subDetails.notices,
          timetableSlots: subDetails.timetableSlots,
        };
      });
    } catch (err) {
      logger.warn({ err, schoolId: actor.schoolId }, "Student portal data lookup failed");
      return {
        linked: false,
        isPreviewMode,
        student: null,
        attendanceSummary: emptyAttendanceSummary(),
        subjects: [],
        homework: [],
        examResults: [],
        feeSummary: emptyFeeSummary(),
        notices: [],
      };
    }
  },

  async getParentPortalData(
    actor: PortalActorContext,
    requestedStudentId?: string | null,
  ): Promise<ParentPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      return {
        linked: false,
        isPreviewMode,
        guardian: null,
        children: [],
        selectedChild: null,
        attendanceSummary: emptyAttendanceSummary(),
        examResults: [],
        homework: [],
        feeSummary: emptyFeeSummary(),
        communications: [],
        teachers: [],
      };
    }

    try {
      return await runTenantPortalTx(actor.schoolId, async (tx) => {
        const guardian = isPreviewMode
          ? await tx.guardian.findFirst({
              where: { schoolId: actor.schoolId, status: "ACTIVE" },
              orderBy: { createdAt: "asc" },
            })
          : await tx.guardian.findFirst({
              where: {
                schoolId: actor.schoolId,
                OR: [
                  { userId: actor.userId },
                  ...(actor.email ? [{ email: actor.email }] : []),
                  ...(actor.phone ? [{ phone: actor.phone }] : []),
                ],
              },
            });

        if (!guardian) {
          return {
            linked: false,
            isPreviewMode,
            guardian: null,
            children: [],
            selectedChild: null,
            attendanceSummary: emptyAttendanceSummary(),
            examResults: [],
            homework: [],
            feeSummary: emptyFeeSummary(),
            communications: [],
            teachers: [],
          };
        }

        const links = await tx.studentGuardianLink.findMany({
          where: { schoolId: actor.schoolId, guardianId: guardian.id, isActive: true },
          include: { student: true },
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        });

        const children = links.map((l) => ({
          studentId: l.student.id,
          studentName: l.student.studentName,
          admissionNumber: l.student.admissionNumber,
          grade: l.student.currentGrade,
          section: l.student.currentSection,
          relation: l.relation,
        }));

        // Strictly verify requestedStudentId belongs to this guardian's linked children
        const activeLink =
          (requestedStudentId ? links.find((l) => l.student.id === requestedStudentId) : null) ??
          links[0] ??
          null;

        const [commRows, teacherLinks] = await Promise.all([
          tx.guardianCommunication.findMany({
            where: { schoolId: actor.schoolId, guardianId: guardian.id },
            orderBy: { createdAt: "desc" },
            take: 15,
          }),
          tx.teacherGuardianLink.findMany({
            where: { schoolId: actor.schoolId, guardianId: guardian.id, isActive: true },
            include: { teacher: true },
          }),
        ]);

        if (!activeLink) {
          return {
            linked: true,
            isPreviewMode,
            guardian: {
              id: guardian.id,
              fullName: guardian.fullName,
              phone: guardian.phone,
              email: guardian.email,
            },
            children,
            selectedChild: null,
            attendanceSummary: emptyAttendanceSummary(),
            examResults: [],
            homework: [],
            feeSummary: emptyFeeSummary(),
            communications: commRows.map((c) => ({
              id: c.id,
              senderName: c.senderName,
              subject: c.subject,
              body: c.body,
              channel: c.channel,
              createdAt: c.createdAt.toISOString(),
            })),
            teachers: [],
          };
        }

        const subDetails = await loadStudentSubDetails(
          tx,
          actor.schoolId,
          activeLink.student,
          isPreviewMode ? "PARENT" : actor.role,
        );
        return {
          linked: true,
          isPreviewMode,
          guardian: {
            id: guardian.id,
            fullName: guardian.fullName,
            phone: guardian.phone,
            email: guardian.email,
          },
          children,
          selectedChild: {
            id: activeLink.student.id,
            admissionNumber: activeLink.student.admissionNumber,
            studentName: activeLink.student.studentName,
            currentGrade: activeLink.student.currentGrade,
            currentSection: activeLink.student.currentSection,
            currentAcademicYear: activeLink.student.currentAcademicYear,
            currentRollNumber: activeLink.student.currentRollNumber,
            status: activeLink.student.status,
            guardianName: activeLink.student.guardianName,
            guardianPhone: activeLink.student.guardianPhone,
          },
          attendanceSummary: subDetails.attendanceSummary,
          examResults: subDetails.examResults,
          homework: subDetails.homework,
          feeSummary: subDetails.feeSummary,
          communications: commRows.map((c) => ({
            id: c.id,
            senderName: c.senderName,
            subject: c.subject,
            body: c.body,
            channel: c.channel,
            createdAt: c.createdAt.toISOString(),
          })),
          teachers: teacherLinks.map((tl) => ({
            id: tl.id,
            fullName: tl.teacher.fullName,
            designation: tl.teacher.designation,
            subjectName: tl.relationType,
            canCommunicate: tl.canCommunicate,
          })),
          upcomingEvents: subDetails.upcomingEvents,
          timetableSlots: subDetails.timetableSlots,
        };
      });
    } catch (err) {
      logger.warn({ err, schoolId: actor.schoolId }, "Parent portal data lookup failed");
      return {
        linked: false,
        isPreviewMode,
        guardian: null,
        children: [],
        selectedChild: null,
        attendanceSummary: emptyAttendanceSummary(),
        examResults: [],
        homework: [],
        feeSummary: emptyFeeSummary(),
        communications: [],
        teachers: [],
      };
    }
  },

  async getTeacherPortalData(
    actor: PortalActorContext,
    requestedTeacherId?: string | null,
  ): Promise<TeacherPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      return {
        linked: false,
        isPreviewMode,
        teacher: null,
        classAssignments: [],
        linkedStudents: [],
        linkedGuardians: [],
        upcomingEvents: [],
      };
    }

    try {
      return await runTenantPortalTx(actor.schoolId, async (tx) => {
        let teacher = null;
        let teacherOptions: TeacherPortalPayload["teacherOptions"];

        if (isPreviewMode) {
          const teachers = await tx.teacherProfile.findMany({
            where: { schoolId: actor.schoolId },
            orderBy: { fullName: "asc" },
            take: 30,
          });
          teacherOptions = teachers.map((t) => ({
            id: t.id,
            fullName: t.fullName,
            department: t.department,
          }));
          teacher =
            (requestedTeacherId
              ? teachers.find((t) => t.id === requestedTeacherId)
              : null) ??
            teachers[0] ??
            null;
        } else {
          teacher = await tx.teacherProfile.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actor.email ? [{ email: actor.email }] : []),
                ...(actor.phone ? [{ phone: actor.phone }] : []),
              ],
            },
          });
        }

        const now = new Date();
        const todayStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
        );
        const [rawEvents, structure] = await Promise.all([
          tx.schoolCalendarEvent.findMany({
            where: { schoolId: actor.schoolId, endDate: { gte: todayStart } },
            orderBy: { startDate: "asc" },
            take: 20,
          }),
          academicStructureStore.getState(actor.schoolId),
        ]);

        const events = rawEvents
          .map((e) => {
            const meta = structure.calendarEventMeta[e.id];
            return {
              id: e.id,
              title: e.title,
              eventType: e.eventType,
              startDate: e.startDate.toISOString(),
              startTime: e.startTime ?? null,
              endTime: e.endTime ?? null,
              venue: meta?.venue ?? null,
              description: e.description ?? null,
              classScope: e.classScope ?? null,
              audienceRoles: meta?.audienceRoles ?? ["ALL"],
            };
          })
          .filter((ev) =>
            isCalendarEventVisibleToRole({
              audienceRoles: ev.audienceRoles,
              classScope: ev.classScope,
              viewerRole: isPreviewMode ? "TEACHER" : actor.role,
            }),
          )
          .slice(0, 8)
          .map((ev) => ({
            id: ev.id,
            title: ev.title,
            eventType: ev.eventType,
            startDate: ev.startDate,
            startTime: ev.startTime,
            endTime: ev.endTime,
            venue: ev.venue,
            description: ev.description,
            classScope: ev.classScope,
          }));

        if (!teacher) {
          return {
            linked: false,
            isPreviewMode,
            teacherOptions,
            teacher: null,
            classAssignments: [],
            linkedStudents: [],
            linkedGuardians: [],
            upcomingEvents: events,
            timetableSlots: [],
          };
        }

        const [studentLinks, guardianLinks, assignments] = await Promise.all([
          tx.teacherStudentLink.findMany({
            where: { schoolId: actor.schoolId, teacherId: teacher.id, isActive: true },
            include: { student: true },
            take: 60,
          }),
          tx.teacherGuardianLink.findMany({
            where: { schoolId: actor.schoolId, teacherId: teacher.id, isActive: true },
            include: { guardian: true },
            take: 40,
          }),
          tx.classSubjectAssignment.findMany({
            where: {
              schoolId: actor.schoolId,
              isActive: true,
              teacherName: { equals: teacher.fullName, mode: "insensitive" },
            },
            include: { academicClass: true, subject: true },
          }),
        ]);

        const subjects = Array.isArray(teacher.subjectsJson)
          ? teacher.subjectsJson.map((s) => String(s))
          : [];
        const assignedClasses = Array.isArray(teacher.assignedClassesJson)
          ? teacher.assignedClassesJson.map((c) => String(c))
          : [];

        return {
          linked: true,
          isPreviewMode,
          teacherOptions,
          teacher: {
            id: teacher.id,
            employeeCode: teacher.employeeCode,
            fullName: teacher.fullName,
            email: teacher.email,
            phone: teacher.phone,
            department: teacher.department,
            designation: teacher.designation,
            weeklyLoadPeriods: teacher.weeklyLoadPeriods,
            subjects,
            assignedClasses,
          },
          classAssignments: assignments.map((a) => ({
            id: a.id,
            className: a.academicClass.name,
            subjectName: a.subject.name,
            academicYear: a.academicYear,
            weeklyPeriods: a.weeklyPeriods,
          })),
          linkedStudents: studentLinks.map((l) => ({
            id: l.id,
            studentId: l.student.id,
            studentName: l.student.studentName,
            className: l.className || l.student.currentGrade,
            sectionName: l.sectionName || l.student.currentSection,
            subjectName: l.subjectName,
            relationType: l.relationType,
            isClassTeacher: l.isClassTeacher,
          })),
          linkedGuardians: guardianLinks.map((g) => ({
            id: g.id,
            guardianId: g.guardian.id,
            guardianName: g.guardian.fullName,
            phone: g.guardian.phone,
            relationType: g.relationType,
            canCommunicate: g.canCommunicate,
          })),
          upcomingEvents: events,
          timetableSlots:
            structure.timetable.status === "PUBLISHED"
              ? structure.timetable.slots
                  .filter(
                    (slot) =>
                      slot.teacherName &&
                      slot.teacherName.trim().toLowerCase() ===
                        teacher.fullName.trim().toLowerCase(),
                  )
                  .map((slot) => ({
                    id: slot.id,
                    className: slot.className,
                    sectionName: slot.sectionName,
                    dayOfWeek: slot.dayOfWeek,
                    periodNumber: slot.periodNumber,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    subjectName: slot.subjectName,
                    roomNumber: slot.roomNumber,
                  }))
              : [],
        };
      });
    } catch (err) {
      logger.warn({ err, schoolId: actor.schoolId }, "Teacher portal data lookup failed");
      return {
        linked: false,
        isPreviewMode,
        teacher: null,
        classAssignments: [],
        linkedStudents: [],
        linkedGuardians: [],
        upcomingEvents: [],
      };
    }
  },
};
