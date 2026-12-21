import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import {
  GET as evaluationGet,
  POST as evaluationPost,
} from "@/app/api/school/exam-evaluation/route";
import { GET as evaluationExportGet } from "@/app/api/school/exam-evaluation/export/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedEvaluationTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Evl", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Exam Eval School ${unique}`,
      slug: `ev-school-${unique.toLowerCase()}`,
      code: `EV-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `ev-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `ev-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Dr. Kavita Iyer",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Sharma",
    email: `ev-stu-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });
  const fullStudent = await authRepository.findUserById(studentUser.id);
  const studentSess = await sessionService.createSession({ ...fullStudent!, school });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const teacherCookie = `${cookieName}=${teacherSess.token}`;
  const studentCookie = `${cookieName}=${studentSess.token}`;

  const tRes = await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Dr. Kavita Iyer",
        phone: teacherPhone,
        email: teacherEmail,
        gender: "Female",
        department: "Mathematics",
        designation: "Senior Teacher",
        qualification: "M.Sc., B.Ed.",
        experienceYears: 8,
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
  expect(tRes.status).toBe(201);

  async function enroll(studentName: string, grade: string, section: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email: `${studentName.toLowerCase().replace(/[^a-z0-9]/g, "")}-${unique.toLowerCase()}@scholonix.example`,
          grade,
          section,
          academicYear: "2026 – 2027",
          guardianName: "Guardian Demo",
          guardianRelation: "Father",
          guardianPhone: "+919500077777",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const student1Id = await enroll("Aarav Sharma", "Class IX", "A");
  const student2Id = await enroll("+SUM(1+2) Aditya Roy", "Class IX", "A");

  return {
    school,
    teacherCookie,
    studentCookie,
    student1Id,
    student2Id,
  };
}

describe("Exam Evaluation, Marking Summary & Results Publishing API", () => {
  it("enforces auth, RBAC, tenant isolation, draft/submit evaluation, pending publish gate, grade analytics, and sanitized exports", async () => {
    const unauthGet = await evaluationGet(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation"),
    );
    expect(unauthGet.status).toBe(401);

    const tenantA = await seedEvaluationTenant("a");
    const tenantB = await seedEvaluationTenant("b");

    // Student forbidden
    const stuRes = await evaluationGet(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        headers: { cookie: tenantA.studentCookie },
      }),
    );
    expect(stuRes.status).toBe(403);

    // Create 20-mark mock exam with 2 questions
    const createRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          title: "Unit Test – Algebra Evaluation",
          examType: "Unit Test",
          academicSession: "2026 – 2027",
          className: "Class IX",
          sectionName: "A",
          subjectName: "Mathematics",
          scheduledDate: "2026-12-21",
          startTime: "10:00",
          endTime: "11:00",
          venue: "Room 101",
          durationMinutes: 60,
          examMode: "Online",
          totalMarks: 20,
          passingMarks: 10,
          status: "PUBLISHED",
          questions: [
            {
              id: "q-1",
              prompt: "Factorise x^2 - 9",
              questionType: "MCQ",
              marks: 10,
              options: ["(x-3)(x+3)", "(x-9)(x+1)"],
              correctAnswer: "(x-3)(x+3)",
            },
            {
              id: "q-2",
              prompt: "Solve 2x + 4 = 12",
              questionType: "SHORT",
              marks: 10,
              correctAnswer: "4",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(createRes.status).toBe(201);
    const mockExamId = String((await createRes.json()).mockExam.id);

    // Draft evaluation keeps pending count intact
    const draftRes = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EVALUATION_DRAFT",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student1Id,
          questionMarks: { "q-1": 10, "q-2": 8 },
          totalMarksObtained: 18,
          teacherFeedback: "Draft check",
        }),
      }),
    );
    expect(draftRes.status).toBe(200);

    // Submit evaluation for student 1 (18/20 -> 90% A+ PASSED)
    const sub1Res = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_EVALUATION",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student1Id,
          questionMarks: { "q-1": 10, "q-2": 8 },
          totalMarksObtained: 18,
          teacherFeedback: "Strong algebraic accuracy.",
        }),
      }),
    );
    expect(sub1Res.status).toBe(200);

    // Publish fails while 1 pending evaluation remains
    const blockedPubRes = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "PUBLISH_RESULTS",
          examId: mockExamId,
          examSource: "mock",
        }),
      }),
    );
    expect(blockedPubRes.status).toBe(400);

    // Submit evaluation for student 2 (6/20 -> 30% D FAILED)
    const sub2Res = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_EVALUATION",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student2Id,
          questionMarks: { "q-1": 4, "q-2": 2 },
          totalMarksObtained: 6,
          teacherFeedback: "Needs practice on factorization.",
        }),
      }),
    );
    expect(sub2Res.status).toBe(200);

    // Bulk mark reviewed
    const bulkRes = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "BULK_MARK_REVIEWED",
          examId: mockExamId,
          examSource: "mock",
          studentIds: [tenantA.student1Id, tenantA.student2Id],
        }),
      }),
    );
    expect(bulkRes.status).toBe(200);
    expect((await bulkRes.json()).updatedCount).toBe(2);

    // Now publish succeeds
    const pubRes = await evaluationPost(
      new NextRequest("http://localhost:3000/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "PUBLISH_RESULTS",
          examId: mockExamId,
          examSource: "mock",
        }),
      }),
    );
    expect(pubRes.status).toBe(200);

    // Inspect GET analytics + grade distribution + published state
    const wsRes = await evaluationGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-evaluation?examId=${encodeURIComponent(mockExamId)}&examSource=mock&sortBy=marks`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(wsRes.status).toBe(200);
    const ws = (await wsRes.json()).data;
    expect(ws.resultsPublished).toBe(true);
    expect(ws.overview.totalStudents).toBe(2);
    expect(ws.overview.evaluatedCount).toBe(2);
    expect(ws.overview.pendingCount).toBe(0);
    expect(ws.overview.highestMarks).toBe(18);
    expect(ws.overview.lowestMarks).toBe(6);
    expect(ws.overview.averageMarks).toBe(12);
    expect(ws.overview.passedCount).toBe(1);
    expect(ws.overview.failedCount).toBe(1);
    expect(ws.overview.passPercentage).toBe(50);
    expect(ws.rows[0].grade).toBe("A+");
    expect(ws.rows[1].grade).toBe("D");

    // Cross-tenant isolation
    const crossWs = await evaluationGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-evaluation?examId=${encodeURIComponent(mockExamId)}&examSource=mock`,
        { headers: { cookie: tenantB.teacherCookie } },
      ),
    );
    expect(crossWs.status).toBe(200);
    expect((await crossWs.json()).data.selectedExam).toBeNull();

    // CSV export sanitizes leading '+' injection and exports summary
    const csvRes = await evaluationExportGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-evaluation/export?examId=${encodeURIComponent(mockExamId)}&examSource=mock&format=excel`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(csvRes.status).toBe(200);
    const csv = await csvRes.text();
    expect(csv).toContain("'+SUM(1+2) Aditya Roy");
    expect(csv).toContain("A+");

    const summaryCsvRes = await evaluationExportGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-evaluation/export?examId=${encodeURIComponent(mockExamId)}&examSource=mock&format=summary`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(summaryCsvRes.status).toBe(200);
    const summaryCsv = await summaryCsvRes.text();
    expect(summaryCsv).toContain("Class Average");
    expect(summaryCsv).toContain("50%");
  });
});
