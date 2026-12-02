import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as attendancePost } from "@/app/api/school/attendance/route";
import { GET as attendanceReportsGet } from "@/app/api/school/attendance/reports/route";
import {
  GET as correctionsGet,
  POST as correctionsPost,
  PATCH as correctionsPatch,
} from "@/app/api/school/attendance/corrections/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { seedInMemoryAttendanceForTests } from "@/server/school/attendance-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedAttendanceTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "6!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Att School ${unique}`,
      slug: `att-school-${unique.toLowerCase()}`,
      code: `AT-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `att-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `att-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession(admin);
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });

  return {
    school,
    adminCookie: `${cookieName}=${adminSess.token}`,
    teacherCookie: `${cookieName}=${teacherSess.token}`,
  };
}

describe("Attendance Monthly Report, CSV Export & Correction Request Workflow", () => {
  it("computes monthly percentage report, exports CSV, and enforces Correction Request approval RBAC", async () => {
    const { school, adminCookie, teacherCookie } = await seedAttendanceTenant("AttFlow");

    // 1. Create a student in Class V-A and register in attendance test store
    const stuRes = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName: "Synthetic Kavya",
          academicYear: "2026 – 2027",
          grade: "Class V",
          section: "A",
          guardianName: "Synthetic Parent",
          guardianPhone: "+919000090001",
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const { student } = await stuRes.json();
    seedInMemoryAttendanceForTests(school.id, {
      classes: [{ name: "Class V", sections: ["A"], subjects: ["Mathematics"] }],
      students: [
        {
          id: student.id,
          admissionNumber: student.admissionNumber,
          studentName: student.studentName,
          currentGrade: "Class V",
          currentSection: "A",
          rollNumber: "1",
        },
      ],
    });

    // 2. Mark Day 1 PRESENT and Day 2 ABSENT (non-Sundays in Dec 2026: Dec 1 Tue, Dec 2 Wed)
    const day1 = await attendancePost(
      new NextRequest("http://localhost/api/school/attendance", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          attendanceDate: "2026-12-01",
          mode: "DAILY_START",
          className: "Class V",
          sectionName: "A",
          entries: [{ studentId: student.id, status: "PRESENT" }],
        }),
      }),
    );
    expect(day1.status).toBe(201);

    const day2 = await attendancePost(
      new NextRequest("http://localhost/api/school/attendance", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          attendanceDate: "2026-12-02",
          mode: "DAILY_START",
          className: "Class V",
          sectionName: "A",
          entries: [{ studentId: student.id, status: "ABSENT" }],
        }),
      }),
    );
    expect(day2.status).toBe(201);
    const day2Json = await day2.json();

    // 3. Monthly Report -> 2 sessions, 1 Present, 1 Absent, 50%
    const reportRes = await attendanceReportsGet(
      new NextRequest(
        "http://localhost/api/school/attendance/reports?month=2026-12&className=Class%20V&sectionName=A",
        { headers: { cookie: adminCookie } },
      ),
    );
    expect(reportRes.status).toBe(200);
    const reportJson = await reportRes.json();
    expect(reportJson.report.sessionsCount).toBe(2);
    expect(reportJson.report.overallPresentPct).toBe(50);
    expect(reportJson.report.rows[0].presentCount).toBe(1);
    expect(reportJson.report.rows[0].absentCount).toBe(1);

    // 4. CSV Export
    const csvRes = await attendanceReportsGet(
      new NextRequest(
        "http://localhost/api/school/attendance/reports?month=2026-12&format=csv",
        { headers: { cookie: adminCookie } },
      ),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    const csvText = await csvRes.text();
    expect(csvText).toContain("Synthetic Kavya");
    expect(csvText).toContain("50%");

    // 5. Teacher submits Correction Request (ABSENT -> LEAVE)
    const reqPost = await correctionsPost(
      new NextRequest("http://localhost/api/school/attendance/corrections", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({
          sessionId: day2Json.session.id,
          studentId: student.id,
          requestedStatus: "LEAVE",
          reason: "Verified medical leave note submitted",
        }),
      }),
    );
    expect(reqPost.status).toBe(201);
    const reqJson = await reqPost.json();
    expect(reqJson.request.status).toBe("PENDING");

    // Teacher cannot approve own correction request -> 403
    const teacherApproveAttempt = await correctionsPatch(
      new NextRequest("http://localhost/api/school/attendance/corrections", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({ requestId: reqJson.request.id, decision: "APPROVED" }),
      }),
    );
    expect(teacherApproveAttempt.status).toBe(403);

    // Admin approves correction request -> updates session + audit trail + monthly report shows 1 LEAVE
    const adminApprove = await correctionsPatch(
      new NextRequest("http://localhost/api/school/attendance/corrections", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          requestId: reqJson.request.id,
          decision: "APPROVED",
          reviewNote: "Approved medical leave",
        }),
      }),
    );
    expect(adminApprove.status).toBe(200);
    const approvedJson = await adminApprove.json();
    expect(approvedJson.request.status).toBe("APPROVED");

    const updatedList = await correctionsGet(
      new NextRequest("http://localhost/api/school/attendance/corrections", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(updatedList.status).toBe(200);

    const reportAfter = await attendanceReportsGet(
      new NextRequest("http://localhost/api/school/attendance/reports?month=2026-12", {
        headers: { cookie: adminCookie },
      }),
    );
    const afterJson = await reportAfter.json();
    expect(afterJson.report.rows[0].leaveCount).toBe(1);
    expect(afterJson.report.rows[0].absentCount).toBe(0);
  });
});
