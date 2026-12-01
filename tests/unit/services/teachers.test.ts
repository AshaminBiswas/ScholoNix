import { beforeEach, describe, expect, it } from "vitest";
import { teacherService } from "@/server/school/teacher-service";
import { staffService } from "@/server/school/staff-service";
import { resetInMemoryTeacherStoreForTests } from "@/server/school/teacher-repository";
import { resetInMemoryStaffStoreForTests } from "@/server/school/staff-repository";
import {
  computeTeacherAnalytics,
  filterAndSortTeachers,
  sanitizeTeacherCsvCell,
} from "@/modules/teachers/analytics";

describe("Teacher Management service, RBAC, analytics & tenant isolation", () => {
  const schoolA = "11111111-1111-4111-8111-111111111111";
  const schoolB = "22222222-2222-4222-8222-222222222222";

  const principalA = {
    userId: "user-principal-a",
    userName: "Principal A",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const teacherActorA = {
    userId: "user-teacher-a",
    userName: "Teacher A",
    role: "TEACHER",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const studentActorA = {
    userId: "user-student-a",
    userName: "Student A",
    role: "STUDENT",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const principalB = {
    userId: "user-principal-b",
    userName: "Principal B",
    role: "PRINCIPAL",
    schoolId: schoolB,
    schoolSlug: "school-b",
    schoolName: "Synthetic School B",
  };

  beforeEach(() => {
    resetInMemoryTeacherStoreForTests();
  });

  it("creates, updates, allocates classes, and transitions portal status for a teacher", async () => {
    const created = await teacherService.createTeacher(principalA, {
      employeeCode: "TCH-2026-101",
      fullName: "Dr. Synthetic Faculty",
      phone: "9810002001",
      email: "faculty@synthetic.test",
      department: "Mathematics",
      designation: "Senior PGT",
      qualification: "Ph.D., B.Ed.",
      experienceYears: 9,
      subjects: ["Mathematics", "Statistics"],
      allocations: [],
      weeklyLoadPeriods: 24,
    });

    expect(created.id).toBeTruthy();
    expect(created.employeeCode).toBe("TCH-2026-101");
    expect(created.portalStatus).toBe("NOT_INVITED");

    const updated = await teacherService.updateTeacher(principalA, created.id, {
      designation: "HOD Mathematics",
      status: "ON_LEAVE",
    });
    expect(updated.designation).toBe("HOD Mathematics");
    expect(updated.status).toBe("ON_LEAVE");

    const assigned = await teacherService.assignAllocations(principalA, created.id, {
      allocations: [
        {
          className: "Grade 10",
          sectionName: "A",
          subjectName: "Mathematics",
          isClassTeacher: true,
          weeklyPeriods: 12,
        },
        {
          className: "Grade 9",
          sectionName: "B",
          subjectName: "Statistics",
          isClassTeacher: false,
          weeklyPeriods: 10,
        },
      ],
      subjects: ["Mathematics", "Statistics"],
    });
    expect(assigned.allocations).toHaveLength(2);
    expect(assigned.weeklyLoadPeriods).toBe(22);

    const invited = await teacherService.updatePortalAccess(
      principalA,
      created.id,
      "INVITE",
    );
    expect(invited.portalStatus).toBe("INVITED");

    const activated = await teacherService.updatePortalAccess(
      principalA,
      created.id,
      "ACTIVATE",
    );
    expect(activated.portalStatus).toBe("ACTIVE");
  });

  it("rejects duplicate employeeCode within the same school", async () => {
    await teacherService.createTeacher(principalA, {
      employeeCode: "EMP-DUP-1",
      fullName: "First Synthetic Teacher",
      phone: "9810002002",
      department: "Science",
      designation: "Teacher",
      experienceYears: 3,
      subjects: ["Physics"],
      allocations: [],
      weeklyLoadPeriods: 20,
    });

    await expect(
      teacherService.createTeacher(principalA, {
        employeeCode: "EMP-DUP-1",
        fullName: "Second Synthetic Teacher",
        phone: "9810002003",
        department: "Science",
        designation: "Teacher",
        experienceYears: 2,
        subjects: ["Chemistry"],
        allocations: [],
        weeklyLoadPeriods: 20,
      }),
    ).rejects.toThrow(/already exists/i);
  });

  it("enforces RBAC: TEACHER can read directory, cannot create or assign; STUDENT is denied", async () => {
    const dash = await teacherService.getDashboardData(teacherActorA);
    expect(dash.snapshot.schoolId).toBe(schoolA);

    await expect(
      teacherService.createTeacher(teacherActorA, {
        fullName: "Unauthorized Teacher",
        phone: "9810002004",
        department: "General",
        designation: "Teacher",
        experienceYears: 1,
        subjects: [],
        allocations: [],
        weeklyLoadPeriods: 18,
      }),
    ).rejects.toThrow();

    await expect(teacherService.getDashboardData(studentActorA)).rejects.toThrow();
  });

  it("enforces strict tenant isolation between School A and School B", async () => {
    const teacherInA = await teacherService.createTeacher(principalA, {
      employeeCode: "ISO-A-1",
      fullName: "Isolated Teacher A",
      phone: "9810002005",
      department: "English",
      designation: "TGT",
      experienceYears: 4,
      subjects: ["English"],
      allocations: [],
      weeklyLoadPeriods: 22,
    });

    const schoolBDash = await teacherService.getDashboardData(principalB);
    expect(schoolBDash.snapshot.teachers).toHaveLength(0);

    await expect(
      teacherService.getTeacherDetail(principalB, teacherInA.id),
    ).rejects.toThrow(/not found/i);
  });

  it("computes analytics, filters teachers, and escapes CSV formula prefixes", async () => {
    await teacherService.createTeacher(principalA, {
      employeeCode: "TCH-AN-1",
      fullName: "Alpha Mathematics",
      phone: "9810002010",
      department: "Mathematics",
      designation: "Lecturer",
      experienceYears: 5,
      subjects: ["Mathematics"],
      allocations: [
        {
          className: "Grade 8",
          sectionName: "A",
          subjectName: "Mathematics",
          isClassTeacher: true,
          weeklyPeriods: 18,
        },
      ],
      weeklyLoadPeriods: 18,
    });

    const dash = await teacherService.getDashboardData(principalA);
    const analytics = computeTeacherAnalytics(dash.snapshot.teachers);
    expect(analytics.kpis.totalTeachers).toBe(1);
    expect(analytics.kpis.classTeachersCount).toBe(1);
    expect(analytics.departmentWorkload[0]?.department).toBe("Mathematics");

    const filtered = filterAndSortTeachers(dash.snapshot.teachers, {
      classTeacherOnly: true,
      search: "Mathematics",
    });
    expect(filtered).toHaveLength(1);

    expect(sanitizeTeacherCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(sanitizeTeacherCsvCell("+SUM(A1:A2)")).toBe(`"'+SUM(A1:A2)"`);
  });

  it("links and unlinks teachers with students and parents while enforcing tenant isolation and RBAC", async () => {
    const teacherInA = await teacherService.createTeacher(principalA, {
      employeeCode: "TCH-LNK-1",
      fullName: "Prof. Link Synthetic",
      phone: "9810002099",
      department: "Science",
      designation: "TGT",
      experienceYears: 6,
      subjects: ["Science"],
      allocations: [],
      weeklyLoadPeriods: 20,
    });

    const studentUuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const guardianUuid = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    const linked = await teacherService.linkTeacherToStudentAndParent(principalA, teacherInA.id, {
      studentId: studentUuid,
      guardianId: guardianUuid,
      className: "Grade 10",
      sectionName: "A",
      subjectName: "Science",
      relationType: "CLASS_TEACHER",
      isClassTeacher: true,
      canCommunicate: true,
      linkStudentGuardians: true,
    });

    expect(linked.studentLinks).toHaveLength(1);
    expect(linked.studentLinks[0]?.studentId).toBe(studentUuid);
    expect(linked.studentLinks[0]?.guardianId).toBe(guardianUuid);
    expect(linked.guardianLinks).toHaveLength(1);
    expect(linked.guardianLinks[0]?.guardianId).toBe(guardianUuid);
    expect(linked.guardianLinks[0]?.studentId).toBe(studentUuid);

    const detail = await teacherService.getTeacherDetail(principalA, teacherInA.id);
    expect(detail.studentLinks).toHaveLength(1);
    expect(detail.guardianLinks).toHaveLength(1);

    // Cross-tenant access & RBAC checks
    await expect(
      teacherService.getTeacherLinks(principalB, teacherInA.id),
    ).rejects.toThrow(/not found/i);
    await expect(
      teacherService.linkTeacherToStudentAndParent(teacherActorA, teacherInA.id, {
        studentId: studentUuid,
        relationType: "MENTOR",
        isClassTeacher: false,
        canCommunicate: true,
        linkStudentGuardians: true,
      }),
    ).rejects.toThrow();

    // Unlink student and parent links
    const afterStudentUnlink = await teacherService.unlinkTeacherLink(principalA, teacherInA.id, {
      linkType: "student",
      linkId: linked.studentLinks[0]!.id,
    });
    expect(afterStudentUnlink.studentLinks).toHaveLength(0);
    expect(afterStudentUnlink.guardianLinks).toHaveLength(1);

    const afterGuardianUnlink = await teacherService.unlinkTeacherLink(principalA, teacherInA.id, {
      linkType: "guardian",
      linkId: linked.guardianLinks[0]!.id,
    });
    expect(afterGuardianUnlink.guardianLinks).toHaveLength(0);
  });

  it("syncs newly created teachers into the Staff HR directory automatically", async () => {
    resetInMemoryStaffStoreForTests();
    // Initialize staff snapshot for schoolA
    await staffService.getDashboardData(principalA);

    const created = await teacherService.createTeacher(principalA, {
      employeeCode: "TCH-SYNC-001",
      fullName: "Meera Synthetic Teacher",
      phone: "9810002099",
      email: "meera@synthetic.test",
      department: "STEM",
      designation: "PGT Physics",
      qualification: "M.Sc. Physics, B.Ed.",
      experienceYears: 7,
      subjects: ["Physics"],
      allocations: [],
      weeklyLoadPeriods: 22,
    });

    const staffDash = await staffService.getDashboardData(principalA);
    const syncedStaff = staffDash.snapshot.staff.find(
      (s) => s.teacherProfileId === created.id || s.employeeCode === "TCH-SYNC-001",
    );
    expect(syncedStaff).toBeTruthy();
    expect(syncedStaff?.staffCategory).toBe("TEACHING");
    expect(syncedStaff?.teacherProfileId).toBe(created.id);
    expect(syncedStaff?.fullName).toBe("Meera Synthetic Teacher");
  });
});
