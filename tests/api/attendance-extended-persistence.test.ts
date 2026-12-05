import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as attendanceGet,
  POST as attendancePost,
} from "@/app/api/school/attendance/route";
import { PUT as attendanceSettingsPut } from "@/app/api/school/attendance/settings/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { seedInMemoryAttendanceForTests } from "@/server/school/attendance-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "6!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Ext Att School ${unique}`,
      slug: `ext-att-school-${unique.toLowerCase()}`,
      code: `EA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `ext-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `ext-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession(admin);
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = fullTeacher ? await sessionService.createSession({ ...fullTeacher, school }) : null;

  return {
    school,
    adminCookie: `${cookieName}=${adminSess.token}`,
    teacherCookie: teacherSess ? `${cookieName}=${teacherSess.token}` : "",
  };
}

async function createStudentAndSeed(schoolId: string, cookie: string, name: string) {
  const res = await studentsPost(
    new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        studentName: name,
        academicYear: "2025-2026",
        grade: "Class V",
        section: "A",
        guardianName: "Guardian Test",
        guardianPhone: "+919900112233",
      }),
    }),
  );
  expect(res.status).toBe(201);
  const body = (await res.json()) as {
    student: { id: string; admissionNumber: string; studentName: string };
  };
  seedInMemoryAttendanceForTests(schoolId, {
    classes: [{ name: "Class V", sections: ["A"], subjects: ["Mathematics"] }],
    students: [
      {
        id: body.student.id,
        admissionNumber: body.student.admissionNumber,
        studentName: body.student.studentName,
        currentGrade: "Class V",
        currentSection: "A",
        rollNumber: "1",
      },
    ],
  });
  return body.student.id;
}

describe("Attendance Extended Policy & Session Notes Persistence + Tenant Isolation", () => {
  it("rejects unauthenticated requests (401) and non-admin settings updates (403)", async () => {
    const tenantA = await seedTenant("A-Auth");

    const unauthGet = await attendanceGet(
      new NextRequest("http://localhost:3000/api/school/attendance"),
    );
    expect(unauthGet.status).toBe(401);

    const unauthPut = await attendanceSettingsPut(
      new NextRequest("http://localhost:3000/api/school/attendance/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendanceMode: "DAILY_START" }),
      }),
    );
    expect(unauthPut.status).toBe(401);

    const teacherPut = await attendanceSettingsPut(
      new NextRequest("http://localhost:3000/api/school/attendance/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ attendanceMode: "DAILY_START" }),
      }),
    );
    expect(teacherPut.status).toBe(403);
  });

  it("persists extended policy, role permissions, and daily session notes with strict tenant isolation", async () => {
    const tenantA = await seedTenant("School-A");
    const tenantB = await seedTenant("School-B");

    const studentA = await createStudentAndSeed(tenantA.school.id, tenantA.adminCookie, "Aarav TenantA");
    const studentB = await createStudentAndSeed(tenantB.school.id, tenantB.adminCookie, "Rohan TenantB");

    // Tenant A saves custom extended policy + role permissions
    const putARes = await attendanceSettingsPut(
      new NextRequest("http://localhost:3000/api/school/attendance/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          attendanceMode: "BOTH",
          schoolTimezone: "Asia/Kolkata",
          requireReasonOnEdit: true,
          allowTeacherAllClasses: false,
          lockAfterDays: 3,
          extendedPolicy: {
            attendanceMethod: "BIOMETRIC",
            workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
            workingDaysInMonth: 26,
            excludeHolidays: true,
            excludeNonWorkingDays: false,
            lateThresholdMinutes: 15,
            earlyDepartureMinutes: 20,
            absentAfterMinutes: 45,
            minimumAttendancePct: 85,
            parentVisibility: {
              showToParents: true,
              showDaily: true,
              showPercentage: true,
              showLateLeave: false,
              onlyPublished: true,
            },
            notifications: {
              dailySummary: true,
              onAbsence: true,
              onLate: false,
              onLeaveApproval: true,
              monthlyReport: false,
            },
            integrations: {
              timetable: true,
              calendar: true,
              examinations: false,
              reports: true,
            },
            auditEnabled: false,
            rolePermissions: [
              { role: "School Admin", canMark: true, canEdit: true, canApprove: true, canViewReports: true },
              { role: "Teacher", canMark: true, canEdit: false, canApprove: false, canViewReports: true },
            ],
          },
        }),
      }),
    );
    expect(putARes.status).toBe(200);

    // Tenant B saves different extended policy
    const putBRes = await attendanceSettingsPut(
      new NextRequest("http://localhost:3000/api/school/attendance/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          attendanceMode: "DAILY_START",
          schoolTimezone: "Asia/Kolkata",
          requireReasonOnEdit: true,
          allowTeacherAllClasses: true,
          lockAfterDays: 1,
          extendedPolicy: {
            attendanceMethod: "MANUAL",
            workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
            workingDaysInMonth: 20,
            excludeHolidays: false,
            excludeNonWorkingDays: true,
            lateThresholdMinutes: 5,
            earlyDepartureMinutes: 5,
            absentAfterMinutes: 20,
            minimumAttendancePct: 70,
            parentVisibility: {
              showToParents: false,
              showDaily: false,
              showPercentage: false,
              showLateLeave: false,
              onlyPublished: false,
            },
            notifications: {
              dailySummary: false,
              onAbsence: true,
              onLate: true,
              onLeaveApproval: false,
              monthlyReport: true,
            },
            integrations: {
              timetable: false,
              calendar: true,
              examinations: true,
              reports: true,
            },
            auditEnabled: true,
            rolePermissions: [
              { role: "School Admin", canMark: true, canEdit: true, canApprove: true, canViewReports: true },
              { role: "Teacher", canMark: true, canEdit: true, canApprove: true, canViewReports: true },
            ],
          },
        }),
      }),
    );
    expect(putBRes.status).toBe(200);

    // Tenant A marks attendance with session notes
    const postARes = await attendancePost(
      new NextRequest("http://localhost:3000/api/school/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          academicYear: "2025-2026",
          attendanceDate: "2026-11-10",
          mode: "DAILY_START",
          className: "Class V",
          sectionName: "A",
          subjectName: "DAY_START",
          periodLabel: "DAY",
          overrideHoliday: false,
          notes: "School A Science Fair Excursion",
          entries: [{ studentId: studentA, status: "PRESENT" }],
        }),
      }),
    );
    expect(postARes.status).toBe(201);
    const postABody = (await postARes.json()) as { session: { id: string }; note?: string | null };
    expect(postABody.note).toBe("School A Science Fair Excursion");

    // Tenant B marks attendance with its own session notes
    const postBRes = await attendancePost(
      new NextRequest("http://localhost:3000/api/school/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          academicYear: "2025-2026",
          attendanceDate: "2026-11-10",
          mode: "DAILY_START",
          className: "Class V",
          sectionName: "A",
          subjectName: "DAY_START",
          periodLabel: "DAY",
          overrideHoliday: false,
          notes: "School B Annual Sports Day",
          entries: [{ studentId: studentB, status: "LATE" }],
        }),
      }),
    );
    expect(postBRes.status).toBe(201);
    const postBBody = (await postBRes.json()) as { session: { id: string }; note?: string | null };
    expect(postBBody.note).toBe("School B Annual Sports Day");

    // Verify Tenant A workspace sees ONLY Tenant A's data
    const getARes = await attendanceGet(
      new NextRequest("http://localhost:3000/api/school/attendance?date=2026-11-10", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(getARes.status).toBe(200);
    const getABody = (await getARes.json()) as {
      snapshot: {
        extendedPolicy?: {
          attendanceMethod: string;
          workingDaysInMonth: number;
          minimumAttendancePct: number;
          auditEnabled: boolean;
          rolePermissions: Array<{ role: string; canEdit: boolean }>;
        };
        sessionNotes?: Record<string, string>;
      };
    };

    expect(getABody.snapshot.extendedPolicy?.attendanceMethod).toBe("BIOMETRIC");
    expect(getABody.snapshot.extendedPolicy?.workingDaysInMonth).toBe(26);
    expect(getABody.snapshot.extendedPolicy?.minimumAttendancePct).toBe(85);
    expect(getABody.snapshot.extendedPolicy?.auditEnabled).toBe(false);
    expect(
      getABody.snapshot.extendedPolicy?.rolePermissions.find((r) => r.role === "Teacher")?.canEdit,
    ).toBe(false);
    expect(getABody.snapshot.sessionNotes?.[postABody.session.id]).toBe(
      "School A Science Fair Excursion",
    );
    expect(getABody.snapshot.sessionNotes?.[postBBody.session.id]).toBeUndefined();

    // Verify Tenant B workspace sees ONLY Tenant B's data
    const getBRes = await attendanceGet(
      new NextRequest("http://localhost:3000/api/school/attendance?date=2026-11-10", {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(getBRes.status).toBe(200);
    const getBBody = (await getBRes.json()) as typeof getABody;

    expect(getBBody.snapshot.extendedPolicy?.attendanceMethod).toBe("MANUAL");
    expect(getBBody.snapshot.extendedPolicy?.workingDaysInMonth).toBe(20);
    expect(getBBody.snapshot.extendedPolicy?.minimumAttendancePct).toBe(70);
    expect(getBBody.snapshot.extendedPolicy?.auditEnabled).toBe(true);
    expect(
      getBBody.snapshot.extendedPolicy?.rolePermissions.find((r) => r.role === "Teacher")?.canEdit,
    ).toBe(true);
    expect(getBBody.snapshot.sessionNotes?.[postBBody.session.id]).toBe(
      "School B Annual Sports Day",
    );
    expect(getBBody.snapshot.sessionNotes?.[postABody.session.id]).toBeUndefined();
  });
});
