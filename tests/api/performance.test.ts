import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as ASSESSMENTS_POST } from "@/app/api/school/assessments/route";
import {
  GET as PERFORMANCE_GET,
  POST as PERFORMANCE_POST,
} from "@/app/api/school/performance/route";
import { GET as PERFORMANCE_EXPORT_GET } from "@/app/api/school/performance/export/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

function makeReq(
  url: string,
  options: { method?: string; cookie?: string; body?: unknown } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function seedPerfTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Perf School ${unique}`,
      slug: `perf-${unique.toLowerCase()}`,
      code: `PF-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${tag}`,
      email: `pf-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `pf-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stu1Email = `pf-s1-${unique.toLowerCase()}@scholonix.example`;
  const stu1Phone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const stu1User = await platformRepository.createSchoolUser(school.id, {
    name: `Top Student ${tag}`,
    email: stu1Email,
    phone: stu1Phone,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const stu1Cookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(stu1User.id))!, school })).token}`;

  await teachersPost(
    makeReq("http://localhost:3000/api/school/teachers", {
      method: "POST",
      cookie: adminCookie,
      body: {
        employeeCode: `EMP-PF-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: `Teacher ${tag}`,
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics", "Science"],
        allocations: [
          {
            className: "Class 10",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      },
    }),
  );

  const student1 = await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Top Student ${tag}`,
      admissionNumber: `ADM-PF1-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Female",
      dateOfBirth: "2011-02-10",
      email: stu1Email,
      phone: stu1Phone,
      guardianName: `Guardian One ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `pf-p1-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "01",
    },
  );

  const student2 = await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Support Student ${tag}`,
      admissionNumber: `ADM-PF2-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-05-14",
      email: `pf-s2-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianName: `Guardian Two ${tag}`,
      guardianPhone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `pf-p2-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "FATHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "02",
    },
  );

  return { school, student1, student2, teacherCookie, stu1Cookie };
}

describe("Performance Analytics API — Trends, Student Isolation & ImageKit/R2 Exports", () => {
  it("computes live trends/rankings from assessments, protects peer data from students, and isolates PDF/CSV exports", async () => {
    const tA = await seedPerfTenant("A");
    const tB = await seedPerfTenant("B");

    // 1. Unauthenticated -> 401
    const unauth = await PERFORMANCE_GET(makeReq("http://localhost:3000/api/school/performance"));
    expect(unauth.status).toBe(401);

    // 2. Seed 2 graded assessments in Mathematics so trend delta & rankings are computed
    const a1Res = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_ASSESSMENT",
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "UT-1 Algebra",
          type: "UNIT_TEST",
          totalMarks: 100,
          dueDate: "2026-08-01",
          assignNow: true,
        },
      }),
    );
    const a1 = ((await a1Res.json()) as { assessment: { id: string } }).assessment;

    const a2Res = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_ASSESSMENT",
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Mid Term",
          type: "UNIT_TEST",
          totalMarks: 100,
          dueDate: "2026-10-05",
          assignNow: true,
        },
      }),
    );
    const a2 = ((await a2Res.json()) as { assessment: { id: string } }).assessment;

    await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "SAVE_SUBMISSIONS",
          assessmentId: a1.id,
          entries: [
            { studentId: tA.student1.id, marksObtained: 90 },
            { studentId: tA.student2.id, marksObtained: 50 },
          ],
        },
      }),
    );

    await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "SAVE_SUBMISSIONS",
          assessmentId: a2.id,
          entries: [
            { studentId: tA.student1.id, marksObtained: 96 },
            { studentId: tA.student2.id, marksObtained: 54 },
          ],
        },
      }),
    );

    // 3. Teacher overview metrics
    const wsRes = await PERFORMANCE_GET(
      makeReq("http://localhost:3000/api/school/performance?className=Class+10&sectionName=A&subjectName=Mathematics", {
        cookie: tA.teacherCookie,
      }),
    );
    expect(wsRes.status).toBe(200);
    const ws = (await wsRes.json()) as {
      stats: { totalStudents: number; classAverage: number; above75: number; below60: number; termGain: number };
      trend: Array<{ deltaLabel: string; averagePct: number }>;
      topPerformers: Array<{ studentId: string; averagePct: number }>;
      students: Array<{ studentId: string; rank: number; averagePct: number }>;
    };
    expect(ws.stats.totalStudents).toBe(2);
    expect(ws.stats.above75).toBe(1);
    expect(ws.stats.below60).toBe(1);
    expect(ws.stats.classAverage).toBe(73);
    expect(ws.stats.termGain).toBe(5); // UT-1 avg 70 -> Mid Term avg 75
    expect(ws.trend[0]?.deltaLabel).toBe("Baseline");
    expect(ws.trend[1]?.deltaLabel).toBe("+5%");
    expect(ws.topPerformers[0]?.studentId).toBe(tA.student1.id);
    expect(ws.students[0]?.rank).toBe(1);

    // 4. Band filter: below60 returns only student2
    const belowRes = await PERFORMANCE_GET(
      makeReq("http://localhost:3000/api/school/performance?className=Class+10&sectionName=A&band=below60", {
        cookie: tA.teacherCookie,
      }),
    );
    const belowJson = (await belowRes.json()) as { students: Array<{ studentId: string }> };
    expect(belowJson.students.map((s) => s.studentId)).toEqual([tA.student2.id]);

    // 5. Student sees ONLY own performance (no peer leakage)
    const stuRes = await PERFORMANCE_GET(
      makeReq("http://localhost:3000/api/school/performance", { cookie: tA.stu1Cookie }),
    );
    expect(stuRes.status).toBe(200);
    const stuJson = (await stuRes.json()) as {
      students: unknown[];
      topPerformers: unknown[];
      myPerformance: { studentId: string; averagePct: number; grade: string } | null;
    };
    expect(stuJson.students.length).toBe(0);
    expect(stuJson.topPerformers.length).toBe(0);
    expect(stuJson.myPerformance?.studentId).toBe(tA.student1.id);
    expect(stuJson.myPerformance?.averagePct).toBe(93);
    expect(stuJson.myPerformance?.grade).toBe("A+");

    // 6. Student cannot export -> 403
    const stuExport = await PERFORMANCE_POST(
      makeReq("http://localhost:3000/api/school/performance", {
        method: "POST",
        cookie: tA.stu1Cookie,
        body: { action: "EXPORT_REPORT", reportType: "CLASS_SUMMARY", format: "PDF" },
      }),
    );
    expect(stuExport.status).toBe(403);

    // 7. Teacher exports PDF & CSV stored via pluggable adapter
    const pdfRes = await PERFORMANCE_POST(
      makeReq("http://localhost:3000/api/school/performance", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "EXPORT_REPORT",
          reportType: "CLASS_SUMMARY",
          format: "PDF",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
        },
      }),
    );
    expect(pdfRes.status).toBe(201);
    const pdfJson = (await pdfRes.json()) as {
      artifact: { id: string; storageKey: string; format: string };
    };
    expect(pdfJson.artifact.storageKey.startsWith(`${tA.school.id}/performance-reports/`)).toBe(true);

    const csvRes = await PERFORMANCE_POST(
      makeReq("http://localhost:3000/api/school/performance", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "EXPORT_REPORT",
          reportType: "AT_RISK",
          format: "CSV",
          className: "Class 10",
          sectionName: "A",
        },
      }),
    );
    expect(csvRes.status).toBe(201);

    // 8. Owner downloads export (200), cross-tenant blocked (404)
    const ownDl = await PERFORMANCE_EXPORT_GET(
      makeReq(
        `http://localhost:3000/api/school/performance/export?artifactId=${encodeURIComponent(pdfJson.artifact.id)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(ownDl.status).toBe(200);
    expect(ownDl.headers.get("content-type")).toContain("application/pdf");

    const crossDl = await PERFORMANCE_EXPORT_GET(
      makeReq(
        `http://localhost:3000/api/school/performance/export?artifactId=${encodeURIComponent(pdfJson.artifact.id)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossDl.status).toBe(404);
  });
});
