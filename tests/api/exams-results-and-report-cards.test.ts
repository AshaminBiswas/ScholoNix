import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as examsGet, POST as examsPost } from "@/app/api/school/exams/route";
import { GET as reportCardPdfGet } from "@/app/api/school/exams/report-card/pdf/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedExamsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Exams School ${unique}`,
      slug: `exams-school-${unique.toLowerCase()}`,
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
      email: `exams-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `exams-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const student1Email = `aarav-${unique.toLowerCase()}@scholonix.example`;
  const student2Email = `meera-${unique.toLowerCase()}@scholonix.example`;

  const studentUser1 = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Learner",
    email: student1Email,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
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
  const fullStudent1 = await authRepository.findUserById(studentUser1.id);
  const student1Sess = await sessionService.createSession({ ...fullStudent1!, school });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const teacherCookie = `${cookieName}=${teacherSess.token}`;
  const student1Cookie = `${cookieName}=${student1Sess.token}`;

  async function enrollStudent(studentName: string, email: string, grade: string) {
    const req = new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        studentName,
        email,
        grade,
        section: "A",
        academicYear: "2026 – 2027",
        guardianName: `Parent of ${studentName}`,
        guardianRelation: "Parent",
        guardianPhone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      }),
    });
    const res = await studentsPost(req);
    const json = await res.json();
    expect(res.status).toBe(201);
    return String(json.student.id);
  }

  const student1Id = await enrollStudent("Aarav Learner", student1Email, "Class V");
  const student2Id = await enrollStudent("Meera Topper", student2Email, "Class V");
  const studentClass6Id = await enrollStudent("Kabir Senior", `kabir-${unique.toLowerCase()}@scholonix.example`, "Class VI");

  return {
    school,
    adminCookie,
    teacherCookie,
    student1Cookie,
    student1Id,
    student2Id,
    studentClass6Id,
  };
}

describe("Starter Plan 5: Examinations & Results Core API & Security", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await examsGet(new NextRequest("http://localhost:3000/api/school/exams"));
    expect(res.status).toBe(401);

    const pdfRes = await reportCardPdfGet(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/pdf?studentId=s1"),
    );
    expect(pdfRes.status).toBe(401);
  });

  it("supports exam creation, timetable, teacher marks validation, grading scale, publishing, lock & PDF report card", async () => {
    const tenant = await seedExamsTenant("main");
    const tenantB = await seedExamsTenant("other");

    // 1. Starter plan entitlement allows Admin & Teacher GET workspace
    const teacherWorkspaceRes = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherWorkspaceRes.status).toBe(200);

    // 2. Teacher CANNOT create exam (403 role separation)
    const teacherCreateRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Unauthorized Exam",
          academicYear: "2026 – 2027",
          term: "Term 1",
          classScope: "ALL",
          startDate: "2026-09-14",
          endDate: "2026-09-20",
        }),
      }),
    );
    expect(teacherCreateRes.status).toBe(403);

    // 3. Admin creates Exam & schedules 2 timetable papers for Class V
    const createRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Mid-Term Assessment 2026",
          academicYear: "2026 – 2027",
          term: "Mid-Term",
          classScope: "Class V",
          startDate: "2026-09-14",
          endDate: "2026-09-22",
        }),
      }),
    );
    const createJson = await createRes.json();
    expect(createRes.status).toBe(201);
    const examId = String(createJson.examId);

    for (const subj of [
      { subjectName: "Mathematics", examDate: "2026-09-15", maxMarks: 100, passingMarks: 33 },
      { subjectName: "Science", examDate: "2026-09-17", maxMarks: 100, passingMarks: 33 },
    ]) {
      const pRes = await examsPost(
        new NextRequest("http://localhost:3000/api/school/exams", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
          body: JSON.stringify({
            action: "UPSERT_TIMETABLE_PAPER",
            examId,
            className: "Class V",
            sectionName: "ALL",
            startTime: "09:00",
            endTime: "12:00",
            roomName: "Hall A",
            ...subj,
          }),
        }),
      );
      expect(pRes.status).toBe(200);
    }

    const snapRes = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    const snapJson = await snapRes.json();
    const papers = snapJson.workspace.papers as Array<{ id: string; subjectName: string }>;
    const mathPaper = papers.find((p) => p.subjectName === "Mathematics")!;
    const sciPaper = papers.find((p) => p.subjectName === "Science")!;
    expect(mathPaper).toBeDefined();
    expect(sciPaper).toBeDefined();

    // 4. Reject marks > maxMarks and wrong class student
    const invalidMarksRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId: mathPaper.id,
          entries: [{ studentId: tenant.student1Id, marksObtained: 120, isAbsent: false }],
        }),
      }),
    );
    expect(invalidMarksRes.status).toBe(400);

    const wrongClassRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId: mathPaper.id,
          entries: [{ studentId: tenant.studentClass6Id, marksObtained: 85, isAbsent: false }],
        }),
      }),
    );
    expect(wrongClassRes.status).toBe(400);

    // 5. Teacher saves valid marks for both papers
    const saveMath = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId: mathPaper.id,
          entries: [
            { studentId: tenant.student1Id, marksObtained: 88, isAbsent: false, remarks: "Strong work" },
            { studentId: tenant.student2Id, marksObtained: 95, isAbsent: false },
          ],
        }),
      }),
    );
    expect(saveMath.status).toBe(200);

    const saveSci = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId: sciPaper.id,
          entries: [
            { studentId: tenant.student1Id, marksObtained: 82, isAbsent: false },
            { studentId: tenant.student2Id, marksObtained: 91, isAbsent: false },
          ],
        }),
      }),
    );
    expect(saveSci.status).toBe(200);

    // 6. Student cannot download unpublished report card PDF
    const unpublishedPdf = await reportCardPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${tenant.student1Id}`,
        { headers: { cookie: tenant.student1Cookie } },
      ),
    );
    expect(unpublishedPdf.status).toBe(403);

    // 7. Admin publishes exam results
    const publishRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_EXAM", examId }),
      }),
    );
    expect(publishRes.status).toBe(200);
    const publishJson = await publishRes.json();
    expect(publishJson.publishedCount).toBe(2);

    // 8. Editing marks on published exam is blocked (409 Conflict)
    const editLockedRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId: mathPaper.id,
          entries: [{ studentId: tenant.student1Id, marksObtained: 99, isAbsent: false }],
        }),
      }),
    );
    expect(editLockedRes.status).toBe(409);

    // 9. Published Student Result History & Rankings verified
    const historyRes = await examsGet(
      new NextRequest(`http://localhost:3000/api/school/exams?studentId=${tenant.student1Id}`, {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    const historyJson = await historyRes.json();
    expect(historyJson.workspace.studentHistory).toHaveLength(1);
    expect(historyJson.workspace.studentHistory[0]).toMatchObject({
      examId,
      totalMaxMarks: 200,
      totalObtainedMarks: 170,
      percentage: 85,
      grade: "A",
      overallStatus: "PASS",
      classRank: 2,
    });

    // 10. Student can download OWN published PDF, CANNOT download peer's PDF (403)
    const ownPdfRes = await reportCardPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${tenant.student1Id}`,
        { headers: { cookie: tenant.student1Cookie } },
      ),
    );
    expect(ownPdfRes.status).toBe(200);
    expect(ownPdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBuf = Buffer.from(await ownPdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const peerPdfRes = await reportCardPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${tenant.student2Id}`,
        { headers: { cookie: tenant.student1Cookie } },
      ),
    );
    expect(peerPdfRes.status).toBe(403);

    // 11. Cross-tenant isolation: School B admin cannot access School A exam PDF or workspace
    const crossTenantRes = await examsGet(
      new NextRequest(`http://localhost:3000/api/school/exams?schoolId=${tenant.school.id}`, {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(crossTenantRes.status).toBe(403);
  });
});
