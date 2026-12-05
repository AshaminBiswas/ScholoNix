import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as examsGet, POST as examsPost } from "@/app/api/school/exams/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedExamTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "6!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Exam School ${unique}`,
      slug: `exam-school-${unique.toLowerCase()}`,
      code: `EX-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `exam-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `exam-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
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

describe("Examinations Persistence & Cross-Tenant Isolation", () => {
  it("enforces 401/403 RBAC for exam creation and exam settings", async () => {
    const tenantA = await seedExamTenant("A-RBAC");

    const unauthGet = await examsGet(new NextRequest("http://localhost:3000/api/school/exams"));
    expect(unauthGet.status).toBe(401);

    const teacherCreate = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Unauthorized Exam",
          examType: "UNIT_TEST",
          academicYear: "2025-2026",
          term: "Term 1",
          classScope: "ALL",
          startDate: "2026-01-10",
          endDate: "2026-01-15",
        }),
      }),
    );
    expect(teacherCreate.status).toBe(403);

    const teacherSettings = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_EXAM_SETTINGS",
          allowTeacherMarksEntry: false,
          requireApprovalBeforePublish: true,
          lockMarksAfterPublish: true,
          showRankOnReportCard: true,
          showClassAverage: true,
          notifyParentsOnPublish: true,
        }),
      }),
    );
    expect(teacherSettings.status).toBe(403);
  });

  it("persists exams, papers, marks, and settings with strict tenant isolation", async () => {
    const tenantA = await seedExamTenant("School-A");
    const tenantB = await seedExamTenant("School-B");

    // Seed student in School A
    const stuRes = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          studentName: "Aarav SchoolA",
          academicYear: "2025-2026",
          grade: "Class V",
          section: "A",
          guardianName: "Parent A",
          guardianPhone: "+919988776655",
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const { student: studentA } = (await stuRes.json()) as { student: { id: string } };

    // School A creates exam + paper + marks + settings
    const createARes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "School A Unit Test 1",
          examType: "UNIT_TEST",
          academicYear: "2025-2026",
          term: "Term 1",
          classScope: "Class V",
          startDate: "2026-02-01",
          endDate: "2026-02-05",
        }),
      }),
    );
    expect(createARes.status).toBe(201);
    const { examId: examAId } = (await createARes.json()) as { examId: string };

    // School A updates exam title & type via UPDATE_EXAM
    const updateARes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_EXAM",
          examId: examAId,
          title: "School A Unit Test 1 (Updated)",
          examType: "UNIT_TEST",
          academicYear: "2025-2026",
          term: "Term 1",
          classScope: "Class V",
          startDate: "2026-02-01",
          endDate: "2026-02-06",
          description: "Updated exam description",
        }),
      }),
    );
    expect(updateARes.status).toBe(200);

    const paperARes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_PAPER",
          examId: examAId,
          className: "Class V",
          sectionName: "A",
          subjectName: "Mathematics",
          examDate: "2026-02-02",
          startTime: "09:00",
          endTime: "11:00",
          roomName: "Room 101",
          invigilatorName: "Mr. S. Roy",
          maxMarks: 100,
          passingMarks: 33,
        }),
      }),
    );
    expect(paperARes.status).toBe(200);

    const settingsARes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_EXAM_SETTINGS",
          allowTeacherMarksEntry: false,
          requireApprovalBeforePublish: true,
          lockMarksAfterPublish: true,
          showRankOnReportCard: false,
          showClassAverage: true,
          notifyParentsOnPublish: false,
          extended: {
            defaultMaxMarks: 50,
            defaultPassingMarks: 20,
          },
          examTypes: [
            {
              id: "et-custom",
              name: "Practical Assessment",
              description: "Lab practical",
              weightage: 25,
              isActive: true,
              sortOrder: 1,
            },
          ],
        }),
      }),
    );
    expect(settingsARes.status).toBe(200);

    // School A reads workspace & saves marks
    const getA1 = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(getA1.status).toBe(200);
    const bodyA1 = (await getA1.json()) as {
      workspace: {
        exams: Array<{ id: string; title: string; examType?: string }>;
        papers: Array<{ id: string; examId: string; invigilatorName?: string | null }>;
        examSettings?: {
          allowTeacherMarksEntry: boolean;
          showRankOnReportCard: boolean;
          extended?: { defaultMaxMarks?: number };
        };
        examTypes?: Array<{ name: string }>;
      };
    };
    expect(bodyA1.workspace.exams).toHaveLength(1);
    expect(bodyA1.workspace.exams[0]?.examType).toBe("UNIT_TEST");
    expect(bodyA1.workspace.papers).toHaveLength(1);
    expect(bodyA1.workspace.papers[0]?.invigilatorName).toBe("Mr. S. Roy");
    expect(bodyA1.workspace.examSettings?.allowTeacherMarksEntry).toBe(false);
    expect(bodyA1.workspace.examSettings?.showRankOnReportCard).toBe(false);
    expect(bodyA1.workspace.examSettings?.extended?.defaultMaxMarks).toBe(50);
    expect(bodyA1.workspace.examTypes?.[0]?.name).toBe("Practical Assessment");

    const publishTtRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "PUBLISH_TIMETABLE",
          examId: examAId,
        }),
      }),
    );
    expect(publishTtRes.status).toBe(200);

    // School A updates grading scale + settings
    const gsRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_GRADING_SCALE",
          roundingMode: "CEIL",
          overallPassPercentage: 40,
          bands: [
            { id: "b1", grade: "A", minPercentage: 70, maxPercentage: 100, gradePoint: 9, remark: "Excellent", isPassing: true },
            { id: "b2", grade: "B", minPercentage: 40, maxPercentage: 69.99, gradePoint: 6, remark: "Pass", isPassing: true },
            { id: "b3", grade: "F", minPercentage: 0, maxPercentage: 39.99, gradePoint: 0, remark: "Fail", isPassing: false },
          ],
          settings: {
            gradingMethod: "GPA",
            defaultTotalMarks: 100,
            passGrade: "B",
            failGrade: "F",
            autoCalculatePercentage: true,
            autoAssignGrade: true,
            calculateGpa: true,
            includeInOverallResult: true,
          },
        }),
      }),
    );
    expect(gsRes.status).toBe(200);

    const paperAId = bodyA1.workspace.papers[0]!.id;
    const marksARes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId: examAId,
          paperId: paperAId,
          entries: [{ studentId: studentA.id, marksObtained: 92, isAbsent: false }],
        }),
      }),
    );
    expect(marksARes.status).toBe(200);

    // School B creates its own exam and must NEVER see School A's exam, paper, marks, or settings
    const createBRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "School B Final Exam",
          examType: "FINAL_EXAM",
          academicYear: "2025-2026",
          term: "Final",
          classScope: "ALL",
          startDate: "2026-03-01",
          endDate: "2026-03-10",
        }),
      }),
    );
    expect(createBRes.status).toBe(201);

    const getB = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(getB.status).toBe(200);
    const bodyB = (await getB.json()) as {
      workspace: {
        exams: Array<{ id: string; title: string; examType?: string }>;
        papers: Array<{ id: string }>;
        marks: Array<{ id: string }>;
        examSettings?: { allowTeacherMarksEntry: boolean; showRankOnReportCard: boolean };
      };
    };
    expect(bodyB.workspace.exams).toHaveLength(1);
    expect(bodyB.workspace.exams[0]?.title).toBe("School B Final Exam");
    expect(bodyB.workspace.papers).toHaveLength(0);
    expect(bodyB.workspace.marks).toHaveLength(0);
    expect(bodyB.workspace.examSettings?.allowTeacherMarksEntry).toBe(true);
    expect(bodyB.workspace.examSettings?.showRankOnReportCard).toBe(true);
  });
});
