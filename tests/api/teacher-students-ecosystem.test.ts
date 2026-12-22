import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { GET as studentsGet, POST as studentsPost } from "@/app/api/school/students/route";
import { GET as studentReportsGet } from "@/app/api/school/students/reports/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedStudentsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Students Eco School ${unique}`,
      slug: `st-eco-${unique.toLowerCase()}`,
      code: `SE-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `se-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherAEmail = `se-ta-${unique.toLowerCase()}@scholonix.example`;
  const teacherAPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherBEmail = `se-tb-${unique.toLowerCase()}@scholonix.example`;
  const teacherBPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentEmail = `se-stu-${unique.toLowerCase()}@scholonix.example`;

  const teacherAUser = await platformRepository.createSchoolUser(school.id, {
    name: "Teacher Class IX",
    email: teacherAEmail,
    phone: teacherAPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const teacherBUser = await platformRepository.createSchoolUser(school.id, {
    name: "Teacher Class X",
    email: teacherBEmail,
    phone: teacherBPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: "=FormulaTest Student",
    email: studentEmail,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherACookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherAUser.id))!, school })).token}`;
  const teacherBCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherBUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-IX-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Teacher Class IX",
        phone: teacherAPhone,
        email: teacherAEmail,
        department: "Mathematics",
        designation: "Math Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class IX",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-X-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Teacher Class X",
        phone: teacherBPhone,
        email: teacherBEmail,
        department: "Science",
        designation: "Science Teacher",
        subjects: ["Science"],
        allocations: [
          {
            className: "Class X",
            sectionName: "B",
            subjectName: "Science",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  const createdRes = await studentsPost(
    new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        studentName: "=FormulaTest Student",
        email: studentEmail,
        grade: "Class IX",
        section: "A",
        rollNumber: "01",
        academicYear: "2026 – 2027",
        guardianName: "Demo Guardian",
        guardianPhone: "+919500077777",
        guardianEmail: `guardian-${unique.toLowerCase()}@scholonix.example`,
        gender: "Male",
        dateOfBirth: "2012-08-14",
      }),
    }),
  );
  const createdJson = (await createdRes.json()) as { student: { id: string } };
  const studentId = createdJson.student.id;

  return {
    school,
    studentId,
    adminCookie,
    teacherACookie,
    teacherBCookie,
    studentCookie,
  };
}

describe("Teacher Students Module — Ecosystem Sync, RBAC & Reports", () => {
  it("supports permitted-field updates syncing across Admin, blocks unassigned/cross-tenant teachers, and exports formula-safe CSV & PDF reports", async () => {
    const tenantA = await seedStudentsTenant("A");
    const tenantB = await seedStudentsTenant("B");
    const today = new Date().toISOString().slice(0, 10);

    // 1. Teacher A marks attendance for Class IX-A
    const markRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherACookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: today,
          className: "Class IX",
          sectionName: "A",
          entries: [{ studentId: tenantA.studentId, status: "PRESENT" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(markRes.status).toBe(200);

    // 2. Teacher A edits ONLY permitted fields (rollNumber + ON_LEAVE)
    const editRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherACookie },
        body: JSON.stringify({
          action: "UPDATE_STUDENT_PERMITTED_FIELDS",
          studentId: tenantA.studentId,
          rollNumber: "14",
          status: "ON_LEAVE",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(editRes.status).toBe(200);
    const editJson = (await editRes.json()) as { student: { rollNumber: string; status: string } };
    expect(editJson.student.rollNumber).toBe("14");
    expect(editJson.student.status).toBe("ON_LEAVE");

    // 3. Verify School Admin directory sees the updated rollNumber immediately
    const adminListRes = await studentsGet(
      new NextRequest("http://localhost:3000/api/school/students", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(adminListRes.status).toBe(200);
    const adminListJson = (await adminListRes.json()) as {
      students: Array<{ id: string; currentRollNumber: string | null; inactiveReason: string | null }>;
    };
    const syncedStudent = adminListJson.students.find((s) => s.id === tenantA.studentId);
    expect(syncedStudent?.currentRollNumber).toBe("14");
    expect(syncedStudent?.inactiveReason).toBe("ON_LEAVE");

    // 4. Verify Teacher Portal roster reflects enriched fields & updated rollNumber
    const portalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantA.teacherACookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalRes.status).toBe(200);
    const portalJson = (await portalRes.json()) as {
      data: {
        rosterStudents: Array<{
          studentId: string;
          rollNumber: string | null;
          status: string | null;
          guardianEmail: string | null;
        }>;
      };
    };
    const rosterStu = portalJson.data.rosterStudents.find((r) => r.studentId === tenantA.studentId);
    expect(rosterStu?.rollNumber).toBe("14");
    expect(rosterStu?.status).toBe("ON_LEAVE");
    expect(rosterStu?.guardianEmail).toContain("@scholonix.example");

    // 5. Unassigned Teacher B cannot edit Class IX-A student (403)
    const unassignedRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherBCookie },
        body: JSON.stringify({
          action: "UPDATE_STUDENT_PERMITTED_FIELDS",
          studentId: tenantA.studentId,
          rollNumber: "99",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(unassignedRes.status).toBe(403);

    // 6. Cross-tenant Teacher A (Tenant B) cannot edit Tenant A student (404)
    const crossTenantRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.teacherACookie },
        body: JSON.stringify({
          action: "UPDATE_STUDENT_PERMITTED_FIELDS",
          studentId: tenantA.studentId,
          rollNumber: "77",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect([403, 404]).toContain(crossTenantRes.status);

    // 7. Student Reports summary scoped to Teacher A
    const summaryRes = await studentReportsGet(
      new NextRequest(
        `http://localhost:3000/api/school/students/reports?className=${encodeURIComponent("Class IX")}&sectionName=A&date=${today}`,
        { headers: { cookie: tenantA.teacherACookie } },
      ),
    );
    expect(summaryRes.status).toBe(200);
    const summaryJson = (await summaryRes.json()) as {
      totalStudents: number;
      attendance: { present: number; rows: Array<{ studentId: string; dateStatus: string }> };
    };
    expect(summaryJson.totalStudents).toBe(1);
    expect(summaryJson.attendance.present).toBe(1);
    expect(summaryJson.attendance.rows[0]?.dateStatus).toBe("PRESENT");

    // 8. Unassigned Teacher B blocked from querying Class IX-A report (403)
    const forbiddenRepRes = await studentReportsGet(
      new NextRequest(
        `http://localhost:3000/api/school/students/reports?className=${encodeURIComponent("Class IX")}&sectionName=A`,
        { headers: { cookie: tenantA.teacherBCookie } },
      ),
    );
    expect(forbiddenRepRes.status).toBe(403);

    // 9. CSV export neutralizes formula injection (=FormulaTest -> '=FormulaTest)
    const csvRes = await studentReportsGet(
      new NextRequest("http://localhost:3000/api/school/students/reports?type=list&format=csv", {
        headers: { cookie: tenantA.teacherACookie },
      }),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    const csvBody = await csvRes.text();
    expect(csvBody).toContain("'=FormulaTest Student");

    // 10. PDF export returns a valid PDF document
    const pdfRes = await studentReportsGet(
      new NextRequest("http://localhost:3000/api/school/students/reports?type=attendance&format=pdf", {
        headers: { cookie: tenantA.teacherACookie },
      }),
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toContain("application/pdf");
    const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
    const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(pdfHeader).toBe("%PDF-");
  });
});
