import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as examsGet, POST as examsPost } from "@/app/api/school/exams/route";
import { DELETE as marksDelete } from "@/app/api/school/exams/marks/route";
import { GET as settingsGet, PUT as settingsPut } from "@/app/api/school/exams/settings/route";
import { PUT as gradingScalePut } from "@/app/api/school/exams/grading-scale/route";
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

  it("enforces RBAC, allowTeacherMarksEntry, PUBLISHED lock, and tenant isolation on DELETE_SUBJECT_MARK", async () => {
    const tenantA = await seedExamTenant("Del-A");
    const tenantB = await seedExamTenant("Del-B");

    const stuRes = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          studentName: "Mira Test",
          academicYear: "2026-2027",
          grade: "Class X",
          section: "A",
          guardianName: "Guardian Mira",
          guardianPhone: "+919900112233",
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const { student: studentA } = (await stuRes.json()) as { student: { id: string } };

    const examRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Half Yearly 2026",
          examType: "TERM_EXAM",
          academicYear: "2026-2027",
          term: "Term 1",
          classScope: "Class X",
          startDate: "2026-09-10",
          endDate: "2026-09-20",
        }),
      }),
    );
    expect(examRes.status).toBe(201);
    const { examId } = (await examRes.json()) as { examId: string };

    const paperRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_PAPER",
          examId,
          className: "Class X",
          sectionName: "A",
          subjectName: "Science",
          examDate: "2026-09-11",
          startTime: "09:00",
          endTime: "12:00",
          maxMarks: 100,
          passingMarks: 35,
        }),
      }),
    );
    expect(paperRes.status).toBe(200);

    const ws1 = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    const paperId = ((await ws1.json()) as { workspace: { papers: Array<{ id: string }> } })
      .workspace.papers[0]!.id;

    // Teacher saves a mark while teacher entry is allowed
    const saveRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId,
          entries: [{ studentId: studentA.id, marksObtained: 84, isAbsent: false }],
        }),
      }),
    );
    expect(saveRes.status).toBe(200);

    // Cross-tenant admin cannot delete School A's mark
    const crossTenantDel = await marksDelete(
      new NextRequest("http://localhost:3000/api/school/exams/marks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({ examId, paperId, studentId: studentA.id, reason: "Probe" }),
      }),
    );
    expect(crossTenantDel.status).toBe(404);

    // Disable teacher marks entry -> teacher DELETE must return 403
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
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

    const blockedTeacherDel = await marksDelete(
      new NextRequest("http://localhost:3000/api/school/exams/marks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ examId, paperId, studentId: studentA.id, reason: "Fix" }),
      }),
    );
    expect(blockedTeacherDel.status).toBe(403);

    // Re-enable teacher entry -> teacher DELETE succeeds and writes audit trail
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_EXAM_SETTINGS",
          allowTeacherMarksEntry: true,
          requireApprovalBeforePublish: true,
          lockMarksAfterPublish: true,
          showRankOnReportCard: true,
          showClassAverage: true,
          notifyParentsOnPublish: true,
        }),
      }),
    );

    const teacherDelOk = await marksDelete(
      new NextRequest("http://localhost:3000/api/school/exams/marks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          examId,
          paperId,
          studentId: studentA.id,
          reason: "Wrong student entry",
        }),
      }),
    );
    expect(teacherDelOk.status).toBe(200);

    // Re-add mark, publish exam, then verify DELETE is blocked with 409
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId,
          entries: [{ studentId: studentA.id, marksObtained: 90, isAbsent: false }],
        }),
      }),
    );
    const pubRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_EXAM", examId }),
      }),
    );
    expect(pubRes.status).toBe(200);

    const lockedDel = await marksDelete(
      new NextRequest("http://localhost:3000/api/school/exams/marks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ examId, paperId, studentId: studentA.id, reason: "Post publish" }),
      }),
    );
    expect(lockedDel.status).toBe(409);

    const wsFinal = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    const wsJson = (await wsFinal.json()) as {
      workspace: {
        marks: Array<{ marksObtained: number | null }>;
        recentChanges: Array<{ nextMarks: number | null; previousMarks: number | null; reason: string | null }>;
      };
    };
    expect(wsJson.workspace.marks).toHaveLength(1);
    expect(wsJson.workspace.marks[0]?.marksObtained).toBe(90);
    expect(
      wsJson.workspace.recentChanges.some(
        (c) => c.previousMarks === 84 && c.nextMarks === null && c.reason === "Wrong student entry",
      ),
    ).toBe(true);
  });

  it("enforces RBAC, validation, versioning, and isolation on exam settings & grading scale APIs", async () => {
    const tenantA = await seedExamTenant("Set-A");
    const tenantB = await seedExamTenant("Set-B");

    // Teacher can read settings, cannot update
    const teacherGet = await settingsGet(
      new NextRequest("http://localhost:3000/api/school/exams/settings", {
        headers: { cookie: tenantA.teacherCookie },
      }),
    );
    expect(teacherGet.status).toBe(200);

    const teacherPut = await settingsPut(
      new NextRequest("http://localhost:3000/api/school/exams/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ allowTeacherMarksEntry: false }),
      }),
    );
    expect(teacherPut.status).toBe(403);

    // Reject duplicate exam type code
    const dupCodePut = await settingsPut(
      new NextRequest("http://localhost:3000/api/school/exams/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          examTypes: [
            { id: "t1", name: "Unit 1", code: "UT", isActive: true, sortOrder: 1 },
            { id: "t2", name: "Unit 2", code: "UT", isActive: true, sortOrder: 2 },
          ],
        }),
      }),
    );
    expect(dupCodePut.status).toBe(400);

    // Reject overlapping grading scale bands
    const overlapScalePut = await gradingScalePut(
      new NextRequest("http://localhost:3000/api/school/exams/grading-scale", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          roundingMode: "NEAREST",
          overallPassPercentage: 33,
          bands: [
            { id: "b1", grade: "A", minPercentage: 60, maxPercentage: 100, gradePoint: 9, remark: "High", isPassing: true },
            { id: "b2", grade: "B", minPercentage: 40, maxPercentage: 70, gradePoint: 7, remark: "Overlap", isPassing: true },
          ],
        }),
      }),
    );
    expect(overlapScalePut.status).toBe(400);

    // Valid full settings save persists resultRules, reportCardTemplates, code/category, and increments version
    const okPut = await settingsPut(
      new NextRequest("http://localhost:3000/api/school/exams/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          allowTeacherMarksEntry: true,
          requireApprovalBeforePublish: true,
          lockMarksAfterPublish: true,
          showRankOnReportCard: true,
          showClassAverage: true,
          notifyParentsOnPublish: true,
          examTypes: [
            {
              id: "et-ut",
              name: "Unit Test",
              code: "UT",
              category: "Formative",
              durationMinutes: 45,
              description: "Short test",
              isActive: true,
              sortOrder: 1,
            },
          ],
          resultRules: {
            overallMinPct: 35,
            subjectMinPct: 33,
            subjectWisePassing: true,
            graceMarksEnabled: true,
            maxGraceMarks: 5,
            graceEligibility: "MAX_2_SUBJECTS",
            attendanceEligibilityEnabled: true,
            minAttendancePct: 75,
            absentHandling: "MARK_AB_ZERO",
            optionalSubjectExclusion: true,
            teacherVerificationRequired: true,
            adminApprovalRequired: true,
            customRules: [
              {
                id: "cr-1",
                name: "Best of 5",
                description: "Aggregate top 5 core subjects",
                enabled: true,
                createdAt: new Date().toISOString(),
              },
            ],
          },
          reportCardTemplates: [
            {
              id: "tpl-a",
              name: "Classic A",
              schoolName: "School A",
              schoolAddress: "Campus 1",
              description: "Main card",
              includeRankAndAttendance: true,
              includeRemarks: true,
              includeSignatures: true,
              isDefault: true,
              status: "Active",
              updatedAt: "2026-12-21",
            },
          ],
        }),
      }),
    );
    expect(okPut.status).toBe(200);

    const getA = (await (
      await settingsGet(
        new NextRequest("http://localhost:3000/api/school/exams/settings", {
          headers: { cookie: tenantA.adminCookie },
        }),
      )
    ).json()) as {
      settings: {
        extended?: {
          settingsVersion?: number;
          resultRules?: { overallMinPct: number; customRules: Array<{ name: string }> };
          reportCardTemplates?: Array<{ name: string }>;
        };
      };
      examTypes: Array<{ code?: string | null; category?: string }>;
    };
    expect(getA.settings.extended?.settingsVersion).toBe(1);
    expect(getA.settings.extended?.resultRules?.overallMinPct).toBe(35);
    expect(getA.settings.extended?.resultRules?.customRules[0]?.name).toBe("Best of 5");
    expect(getA.settings.extended?.reportCardTemplates?.[0]?.name).toBe("Classic A");
    expect(getA.examTypes[0]?.code).toBe("UT");
    expect(getA.examTypes[0]?.category).toBe("Formative");

    // Tenant B must not see Tenant A's custom rules or templates
    const getB = (await (
      await settingsGet(
        new NextRequest("http://localhost:3000/api/school/exams/settings", {
          headers: { cookie: tenantB.adminCookie },
        }),
      )
    ).json()) as {
      settings: { extended?: { resultRules?: unknown; reportCardTemplates?: unknown } };
    };
    expect(getB.settings.extended?.resultRules).toBeUndefined();
    expect(getB.settings.extended?.reportCardTemplates).toBeUndefined();
  });
});
