import { beforeEach, describe, expect, it } from "vitest";
import { attendanceService } from "@/server/school/attendance-service";
import { studentService } from "@/server/school/student-service";
import { studentDossierService } from "@/server/school/student-dossier-service";
import {
  resetInMemoryAttendanceStoreForTests,
  seedInMemoryAttendanceForTests,
} from "@/server/school/attendance-repository";
import {
  buildGoogleCalendarTemplateUrl,
  generateIcsFeed,
} from "@/modules/attendance/calendar-utils";

describe("Attendance Policy Modes, Teacher Assignment Scope, Audit & Free Google Calendar", () => {
  const schoolA = "11111111-1111-4111-8111-ccccccccccc1";
  const schoolB = "22222222-2222-4222-8222-ddddddddddd2";
  const student1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const student2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";

  const principalA = {
    userId: "user-principal-a",
    userName: "Principal A",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic Academy A",
  };

  const teacherA = {
    userId: "user-teacher-a",
    userName: "Teacher Maths A",
    role: "TEACHER",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic Academy A",
  };

  const principalB = {
    userId: "user-principal-b",
    userName: "Principal B",
    role: "PRINCIPAL",
    schoolId: schoolB,
    schoolSlug: "school-b",
    schoolName: "Synthetic Academy B",
  };

  beforeEach(() => {
    resetInMemoryAttendanceStoreForTests();
    seedInMemoryAttendanceForTests(schoolA, {
      classes: [
        { name: "Grade 10", sections: ["A"], subjects: ["Mathematics", "Physics"] },
        { name: "Grade 9", sections: ["B"], subjects: ["English"] },
      ],
      students: [
        {
          id: student1,
          admissionNumber: "ADM-101",
          studentName: "Aarav Synthetic",
          currentGrade: "Grade 10",
          currentSection: "A",
          rollNumber: "01",
        },
        {
          id: student2,
          admissionNumber: "ADM-102",
          studentName: "Diya Synthetic",
          currentGrade: "Grade 9",
          currentSection: "B",
          rollNumber: "02",
        },
      ],
      teacherSlotsByUserId: {
        "user-teacher-a": {
          teacherName: "Teacher Maths A",
          teacherProfileId: "tch-profile-1",
          slots: [
            {
              className: "Grade 10",
              sectionName: "A",
              subjectName: "Mathematics",
              isClassTeacher: false,
              weeklyPeriods: 6,
            },
          ],
        },
      },
    });
  });

  it("restricts teacher attendance marking to assigned classes and subjects unless allowed by admin", async () => {
    // Teacher A CAN mark Grade 10 - A Mathematics
    const okRes = await attendanceService.saveSession(teacherA, {
      attendanceDate: "2026-11-20",
      mode: "EVERY_CLASS",
      className: "Grade 10",
      sectionName: "A",
      subjectName: "Mathematics",
      periodLabel: "P1",
      overrideHoliday: false,
      entries: [{ studentId: student1, status: "PRESENT" }],
    });
    expect(okRes.session.presentCount).toBe(1);

    // Teacher A CANNOT mark unassigned subject Physics in Grade 10 - A
    await expect(
      attendanceService.saveSession(teacherA, {
        attendanceDate: "2026-11-20",
        mode: "EVERY_CLASS",
        className: "Grade 10",
        sectionName: "A",
        subjectName: "Physics",
        periodLabel: "P2",
        overrideHoliday: false,
        entries: [{ studentId: student1, status: "PRESENT" }],
      }),
    ).rejects.toThrow(/not assigned/i);

    // Teacher A CANNOT mark unassigned Grade 9 - B
    await expect(
      attendanceService.saveSession(teacherA, {
        attendanceDate: "2026-11-20",
        mode: "DAILY_START",
        className: "Grade 9",
        sectionName: "B",
        subjectName: "DAY_START",
        periodLabel: "DAY",
        overrideHoliday: false,
        entries: [{ studentId: student2, status: "PRESENT" }],
      }),
    ).rejects.toThrow(/not assigned/i);
  });

  it("enforces DAILY_START vs EVERY_CLASS policy settings and logs audit corrections on edit", async () => {
    // Switch policy to DAILY_START only
    await attendanceService.updateSettings(principalA, {
      attendanceMode: "DAILY_START",
      schoolTimezone: "Asia/Kolkata",
      requireReasonOnEdit: true,
      allowTeacherAllClasses: false,
      lockAfterDays: 7,
    });

    await expect(
      attendanceService.saveSession(principalA, {
        attendanceDate: "2026-11-21",
        mode: "EVERY_CLASS",
        className: "Grade 10",
        sectionName: "A",
        subjectName: "Mathematics",
        periodLabel: "P1",
        overrideHoliday: false,
        entries: [{ studentId: student1, status: "PRESENT" }],
      }),
    ).rejects.toThrow(/Day-Start/i);

    // Submit Day-Start roll call
    await attendanceService.saveSession(principalA, {
      attendanceDate: "2026-11-21",
      mode: "DAILY_START",
      className: "Grade 10",
      sectionName: "A",
      subjectName: "DAY_START",
      periodLabel: "DAY",
      overrideHoliday: false,
      entries: [{ studentId: student1, status: "ABSENT" }],
    });

    // Silent overwrite without correctionReason must fail
    await expect(
      attendanceService.saveSession(principalA, {
        attendanceDate: "2026-11-21",
        mode: "DAILY_START",
        className: "Grade 10",
        sectionName: "A",
        subjectName: "DAY_START",
        periodLabel: "DAY",
        overrideHoliday: false,
        entries: [{ studentId: student1, status: "PRESENT" }],
      }),
    ).rejects.toThrow(/correction reason/i);

    // Providing correctionReason succeeds and logs correction entry
    const corrected = await attendanceService.saveSession(principalA, {
      attendanceDate: "2026-11-21",
      mode: "DAILY_START",
      className: "Grade 10",
      sectionName: "A",
      subjectName: "DAY_START",
      periodLabel: "DAY",
      overrideHoliday: false,
      correctionReason: "Student arrived late with medical note",
      entries: [{ studentId: student1, status: "LATE" }],
    });
    expect(corrected.correctionsLogged).toBe(1);

    const ws = await attendanceService.getWorkspace(principalA, "2026-11-21");
    expect(ws.snapshot.corrections[0]?.previousStatus).toBe("ABSENT");
    expect(ws.snapshot.corrections[0]?.newStatus).toBe("LATE");
  });

  it("blocks marking on holidays unless overridden, generates free Google Calendar links & ICS feed, and isolates tenants", async () => {
    const holiday = await attendanceService.createCalendarEvent(principalA, {
      title: "Founder Day Holiday",
      eventType: "HOLIDAY",
      startDate: "2026-11-25",
      endDate: "2026-11-25",
      isAllDay: true,
    });

    expect(holiday.googleTemplateUrl).toContain("https://calendar.google.com/calendar/render");
    expect(holiday.googleTemplateUrl).toContain("Founder+Day+Holiday");

    await expect(
      attendanceService.saveSession(principalA, {
        attendanceDate: "2026-11-25",
        mode: "DAILY_START",
        className: "Grade 10",
        sectionName: "A",
        subjectName: "DAY_START",
        periodLabel: "DAY",
        overrideHoliday: false,
        entries: [{ studentId: student1, status: "PRESENT" }],
      }),
    ).rejects.toThrow(/holiday/i);

    const googleUrl = buildGoogleCalendarTemplateUrl(holiday, "Synthetic Academy A");
    expect(googleUrl).toContain("dates=20261125%2F20261126");

    const ics = generateIcsFeed({
      schoolName: "Synthetic Academy A",
      schoolSlug: "school-a",
      timezone: "Asia/Kolkata",
      events: [holiday],
      sessions: [],
    });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:[HOLIDAY] Founder Day Holiday");

    // School B cannot see School A events or sessions
    const wsB = await attendanceService.getWorkspace(principalB, "2026-11-25");
    expect(wsB.snapshot.calendarEvents).toHaveLength(0);
    expect(wsB.snapshot.students).toHaveLength(0);
  });

  it("syncs class attendance and single-student dossier attendance bidirectionally with class teacher scope", async () => {
    const createdStudent = await studentService.createStudent(principalA, {
      studentName: "Kabir Linked Synthetic",
      academicYear: "2026-2027",
      grade: "Grade 10",
      section: "A",
      status: "ACTIVE",
      admissionType: "FRESH",
      gender: "Male",
      guardianName: "Suresh Synthetic",
      guardianRelation: "Father",
      guardianPhone: "9810000123",
    });

    const classTeacher = {
      userId: "user-class-teacher-10a",
      userName: "Mrs. Kavita Class Teacher",
      role: "TEACHER",
      schoolId: schoolA,
      schoolSlug: "school-a",
      schoolName: "Synthetic Academy A",
    };

    const unassignedTeacher = {
      userId: "user-other-teacher",
      userName: "Other Teacher",
      role: "TEACHER",
      schoolId: schoolA,
      schoolSlug: "school-a",
      schoolName: "Synthetic Academy A",
    };

    seedInMemoryAttendanceForTests(schoolA, {
      classes: [{ name: "Grade 10", sections: ["A"], subjects: ["Mathematics"] }],
      students: [
        {
          id: createdStudent.id,
          admissionNumber: createdStudent.admissionNumber,
          studentName: createdStudent.studentName,
          currentGrade: "Grade 10",
          currentSection: "A",
          rollNumber: createdStudent.currentRollNumber,
        },
      ],
      teacherSlotsByUserId: {
        [teacherA.userId]: {
          teacherName: teacherA.userName,
          teacherProfileId: "tch-profile-1",
          slots: [
            {
              className: "Grade 10",
              sectionName: "A",
              subjectName: "Mathematics",
              isClassTeacher: false,
              weeklyPeriods: 6,
            },
          ],
        },
        [classTeacher.userId]: {
          teacherName: classTeacher.userName,
          teacherProfileId: "tch-ct-10a",
          slots: [
            {
              className: "Grade 10",
              sectionName: "A",
              subjectName: "Homeroom",
              isClassTeacher: true,
              weeklyPeriods: 6,
            },
          ],
        },
      },
    });

    // 1. Class Teacher marks class Daily attendance as LATE and Period attendance as HALF_DAY
    await attendanceService.saveSession(classTeacher, {
      attendanceDate: "2026-11-22",
      mode: "DAILY_START",
      className: "Grade 10",
      sectionName: "A",
      subjectName: "DAY_START",
      periodLabel: "DAY",
      overrideHoliday: false,
      entries: [{ studentId: createdStudent.id, status: "LATE", remarks: "Morning assembly" }],
    });

    await attendanceService.saveSession(teacherA, {
      attendanceDate: "2026-11-22",
      mode: "EVERY_CLASS",
      className: "Grade 10",
      sectionName: "A",
      subjectName: "Mathematics",
      periodLabel: "P1",
      overrideHoliday: false,
      entries: [{ studentId: createdStudent.id, status: "HALF_DAY", remarks: "Infirmary after P1" }],
    });

    // Student dossier shows exact daily status (LATE) + both class/period sessions + Class Teacher
    const dossierForClassTeacher = await studentDossierService.getDossier(
      classTeacher,
      createdStudent.id,
    );
    expect(dossierForClassTeacher.canMarkAttendance).toBe(true);
    expect(dossierForClassTeacher.classTeacherName).toBe("Mrs. Kavita Class Teacher");
    expect(dossierForClassTeacher.attendanceRecords.find((r) => r.attendanceDate === "2026-11-22")?.status).toBe("LATE");
    expect(dossierForClassTeacher.sessionAttendanceEntries).toHaveLength(2);
    expect(
      dossierForClassTeacher.sessionAttendanceEntries?.some(
        (e) => e.mode === "EVERY_CLASS" && e.subjectName === "Mathematics" && e.status === "HALF_DAY",
      ),
    ).toBe(true);

    // Unassigned teacher sees canMarkAttendance = false dynamically (not stale from previous actor)
    const dossierForOther = await studentDossierService.getDossier(
      unassignedTeacher,
      createdStudent.id,
    );
    expect(dossierForOther.canMarkAttendance).toBe(false);

    // 2. Marking inside single student syncs back into the class attendance register
    await studentDossierService.executeAction(classTeacher, createdStudent.id, {
      action: "MARK_ATTENDANCE",
      academicYear: "2026-2027",
      attendanceDate: "2026-11-23",
      status: "EXCUSED",
      remarks: "District Science Fair",
    });

    const classWorkspace = await attendanceService.getWorkspace(classTeacher, "2026-11-23");
    const syncedSession = classWorkspace.snapshot.sessionsOnDate.find(
      (s) => s.className === "Grade 10" && s.sectionName === "A" && s.mode === "DAILY_START",
    );
    expect(syncedSession).toBeTruthy();
    expect(
      syncedSession?.entries?.find((e) => e.studentId === createdStudent.id)?.status,
    ).toBe("EXCUSED");
  });
});
