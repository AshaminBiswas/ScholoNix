import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import {
  GET as submissionsGet,
  POST as submissionsPost,
} from "@/app/api/school/exam-submissions/route";
import { GET as submissionsExportGet } from "@/app/api/school/exam-submissions/export/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedSubmissionsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sub", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Exam Sub School ${unique}`,
      slug: `es-school-${unique.toLowerCase()}`,
      code: `ES-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `es-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `es-teacher-${unique.toLowerCase()}@scholonix.example`;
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
    email: `es-stu-${unique.toLowerCase()}@scholonix.example`,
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
        department: "Science",
        designation: "PGT Physics",
        qualification: "M.Sc. Physics, B.Ed.",
        experienceYears: 7,
        subjects: ["Physics"],
        allocations: [
          {
            className: "Class IX",
            sectionName: "A",
            subjectName: "Physics",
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
          guardianPhone: "+919500088888",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const student1Id = await enroll("Aarav Sharma", "Class IX", "A");
  const student2Id = await enroll("=cmd|' /C calc'!A0 Ananya Das", "Class IX", "A");
  const outOfScopeStudentId = await enroll("Kabir Outside", "Class VII", "B");

  return {
    school,
    adminCookie,
    teacherCookie,
    studentCookie,
    student1Id,
    student2Id,
    outOfScopeStudentId,
  };
}

describe("Exam Submissions & Reports Dedicated API", () => {
  it("enforces auth, RBAC, tenant isolation, submission analytics, reminders, status updates, and sanitized exports", async () => {
    // 1. Unauthenticated requests blocked
    const unauthGet = await submissionsGet(
      new NextRequest("http://localhost:3000/api/school/exam-submissions"),
    );
    expect(unauthGet.status).toBe(401);

    const unauthPost = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_REMINDER",
          examId: "x",
          examSource: "mock",
          studentId: "y",
        }),
      }),
    );
    expect(unauthPost.status).toBe(401);

    const tenantA = await seedSubmissionsTenant("a");
    const tenantB = await seedSubmissionsTenant("b");

    // 2. Student cannot access teacher submissions report or send reminders
    const studentRead = await submissionsGet(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        headers: { cookie: tenantA.studentCookie },
      }),
    );
    expect(studentRead.status).toBe(403);

    const studentReminder = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.studentCookie },
        body: JSON.stringify({
          action: "SEND_REMINDER",
          examId: "x",
          examSource: "mock",
          studentId: tenantA.student1Id,
        }),
      }),
    );
    expect(studentReminder.status).toBe(403);

    // 3. Teacher creates a mock exam with 1 MCQ question
    const createRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          title: "Unit Test – Motion & Laws",
          examType: "Unit Test",
          academicSession: "2026 – 2027",
          className: "Class IX",
          sectionName: "A",
          subjectName: "Physics",
          scheduledDate: "2026-12-21",
          startTime: "10:00",
          endTime: "11:00",
          venue: "Hall A",
          durationMinutes: 60,
          examMode: "Online",
          totalMarks: 20,
          passingMarks: 8,
          status: "PUBLISHED",
          questions: [
            {
              id: "q-1",
              prompt: "SI unit of Force?",
              questionType: "MCQ",
              marks: 10,
              options: ["Newton", "Joule", "Watt", "Pascal"],
              correctAnswer: "Newton",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(createRes.status).toBe(201);
    const mockExamId = String((await createRes.json()).mockExam.id);

    // 4. GET submissions workspace shows scoped Class IX-A students as PENDING
    const wsRes = await submissionsGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-submissions?examId=${encodeURIComponent(mockExamId)}&examSource=mock&page=1&pageSize=5`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(wsRes.status).toBe(200);
    const wsData = (await wsRes.json()).data;
    expect(wsData.selectedExam.id).toBe(mockExamId);
    expect(wsData.summary.totalStudents).toBe(2);
    expect(wsData.summary.pendingCount).toBe(2);
    expect(wsData.summary.submittedCount).toBe(0);
    expect(wsData.classBreakdown).toHaveLength(1);
    expect(wsData.trend).toHaveLength(7);

    // 5. Teacher sends reminder to student 1
    const remRes = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SEND_REMINDER",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student1Id,
        }),
      }),
    );
    expect(remRes.status).toBe(200);
    const remJson = await remRes.json();
    expect(remJson.sent).toBe(true);
    expect(remJson.reminderCount).toBe(1);

    // 6. Bulk reminder hits all pending/not_attempted students
    const bulkRes = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "BULK_SEND_REMINDERS",
          examId: mockExamId,
          examSource: "mock",
        }),
      }),
    );
    expect(bulkRes.status).toBe(200);
    expect((await bulkRes.json()).sentCount).toBe(2);

    // 7. Submit response for student 1 (auto-scores correct MCQ -> 10 marks)
    const submitRes = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_STUDENT_EXAM",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student1Id,
          timeSpentMinutes: 36,
          answers: [
            {
              questionId: "q-1",
              prompt: "SI unit of Force?",
              questionType: "MCQ",
              responseText: "Newton",
              maxMarks: 10,
            },
          ],
        }),
      }),
    );
    expect(submitRes.status).toBe(201);

    // 8. Mark student 2 as NOT_ATTEMPTED
    const statusRes = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_SUBMISSION_STATUS",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student2Id,
          status: "NOT_ATTEMPTED",
        }),
      }),
    );
    expect(statusRes.status).toBe(200);

    // 9. Verify updated workspace metrics + search filter
    const wsAfterRes = await submissionsGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-submissions?examId=${encodeURIComponent(mockExamId)}&examSource=mock&status=SUBMITTED`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(wsAfterRes.status).toBe(200);
    const wsAfter = (await wsAfterRes.json()).data;
    expect(wsAfter.summary.submittedCount).toBe(1);
    expect(wsAfter.summary.notAttemptedCount).toBe(1);
    expect(wsAfter.summary.submittedPct).toBe(50);
    expect(wsAfter.rows).toHaveLength(1);
    expect(wsAfter.rows[0].marksObtained).toBe(10);
    expect(wsAfter.rows[0].timeSpentMinutes).toBe(36);

    // 10. Cross-tenant isolation: tenant B cannot inspect or remind tenant A's exam
    const crossTenantWs = await submissionsGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-submissions?examId=${encodeURIComponent(mockExamId)}&examSource=mock`,
        { headers: { cookie: tenantB.teacherCookie } },
      ),
    );
    expect(crossTenantWs.status).toBe(200);
    expect((await crossTenantWs.json()).data.selectedExam).toBeNull();

    const crossTenantRemind = await submissionsPost(
      new NextRequest("http://localhost:3000/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.teacherCookie },
        body: JSON.stringify({
          action: "SEND_REMINDER",
          examId: mockExamId,
          examSource: "mock",
          studentId: tenantA.student1Id,
        }),
      }),
    );
    expect(crossTenantRemind.status).toBe(404);

    // 11. Export CSV sanitizes formula injection and includes class breakdown
    const csvRes = await submissionsExportGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-submissions/export?examId=${encodeURIComponent(mockExamId)}&examSource=mock&format=excel`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("Aarav Sharma");
    expect(csvText).toContain("'=cmd|");

    const classCsvRes = await submissionsExportGet(
      new NextRequest(
        `http://localhost:3000/api/school/exam-submissions/export?examId=${encodeURIComponent(mockExamId)}&examSource=mock&format=class`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(classCsvRes.status).toBe(200);
    const classCsvText = await classCsvRes.text();
    expect(classCsvText).toContain("Class IX");
    expect(classCsvText).toContain("50%");
  });
});
