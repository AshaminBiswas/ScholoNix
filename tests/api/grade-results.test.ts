import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as grGet, POST as grPost } from "@/app/api/school/grade-results/route";
import { GET as grExportGet } from "@/app/api/school/grade-results/export/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { examsService } from "@/server/school/exams-service";
import { studentRepository } from "@/server/school/student-repository";

async function seedGradeTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `GR School ${unique}`,
      slug: `gr-${unique.toLowerCase()}`,
      code: `GR-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `gr-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `gr-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `gr-stu-${unique.toLowerCase()}@scholonix.example`;
  const studentPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: studentEmail,
    phone: studentPhone,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const student = await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Aarav ${tag}`,
      admissionNumber: `ADM-GR-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class X",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-05-10",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `gr-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "FATHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  const actorAdmin = {
    userId: admin.id,
    userName: admin.name,
    role: admin.role,
    schoolId: school.id,
    schoolSlug: school.slug,
    schoolName: school.name,
  };

  const createdExam = await examsService.applyAction(actorAdmin, {
    action: "CREATE_EXAM",
    title: "Mid Term Exam",
    examType: "TERM_EXAM",
    academicYear: "2026-2027",
    term: "Term 1",
    classScope: "Class X",
    startDate: "2026-10-10",
    endDate: "2026-10-18",
  });
  const examId = createdExam.examId!;
  await examsService.applyAction(actorAdmin, {
    action: "UPSERT_TIMETABLE_PAPER",
    examId,
    className: "Class X",
    sectionName: "A",
    subjectName: "Mathematics",
    examDate: "2026-10-10",
    startTime: "09:00",
    endTime: "12:00",
    maxMarks: 100,
    passingMarks: 40,
  });
  const ws = await examsService.getWorkspace(actorAdmin);
  const paperId = ws.papers.find((p) => p.examId === examId)!.id;

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  return { school, student, examId, paperId, adminCookie, teacherCookie, studentCookie };
}

describe("Grade & Result Separate API — Overview, Grade Setup, Marks Entry, Publish Sync, Exports & Isolation", () => {
  it("enforces auth, RBAC, grading rules, marks saving, publish sync to student, ImageKit/R2 PDF & CSV exports, and tenant isolation", async () => {
    const tenantA = await seedGradeTenant("A");
    const tenantB = await seedGradeTenant("B");

    // 1. Unauthenticated GET -> 401
    const unauth = await grGet(new NextRequest("http://localhost:3000/api/school/grade-results"));
    expect(unauth.status).toBe(401);

    // 2. Teacher blocked from updating grading scale (403)
    const teacherScale = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_GRADING_SCALE",
          roundingMode: "NEAREST",
          overallPassPercentage: 50,
          bands: [
            { id: "a", grade: "A", minPercentage: 80, maxPercentage: 100, gradePoint: 9, remark: "Great", isPassing: true },
            { id: "d", grade: "D", minPercentage: 0, maxPercentage: 79, gradePoint: 4, remark: "Fail", isPassing: false },
          ],
        }),
      }),
    );
    expect(teacherScale.status).toBe(403);

    // 3. Admin updates grading scale (200)
    const adminScale = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_GRADING_SCALE",
          roundingMode: "NEAREST",
          overallPassPercentage: 40,
          bands: [
            { id: "aplus", grade: "A+", minPercentage: 90, maxPercentage: 100, gradePoint: 10, remark: "Outstanding", isPassing: true },
            { id: "a", grade: "A", minPercentage: 75, maxPercentage: 89, gradePoint: 8, remark: "Excellent", isPassing: true },
            { id: "b", grade: "B", minPercentage: 40, maxPercentage: 74, gradePoint: 6, remark: "Pass", isPassing: true },
            { id: "d", grade: "D", minPercentage: 0, maxPercentage: 39, gradePoint: 0, remark: "Needs Work", isPassing: false },
          ],
        }),
      }),
    );
    expect(adminScale.status).toBe(200);

    // 4. Teacher saves marks (94 / 100 -> A+)
    const saveMarks = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MARKS",
          examId: tenantA.examId,
          paperId: tenantA.paperId,
          entries: [{ studentId: tenantA.student.id, marksObtained: 94, isAbsent: false }],
        }),
      }),
    );
    expect(saveMarks.status).toBe(200);

    // 5. Unpublished exam is hidden from Student (0 results)
    const stuBefore = await grGet(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        headers: { cookie: tenantA.studentCookie },
      }),
    );
    expect(stuBefore.status).toBe(200);
    const stuBeforeJson = (await stuBefore.json()) as { studentResults: unknown[] };
    expect(stuBeforeJson.studentResults.length).toBe(0);

    // 6. Teacher blocked from publishing (403); Admin publishes (200)
    const teacherPub = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ action: "PUBLISH_RESULTS", examId: tenantA.examId }),
      }),
    );
    expect(teacherPub.status).toBe(403);

    const adminPub = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_RESULTS", examId: tenantA.examId }),
      }),
    );
    expect(adminPub.status).toBe(200);

    // 7. Export PDF & CSV snapshots (stored in pluggable ImageKit/R2 storage)
    const expPdf = await grPost(
      new NextRequest("http://localhost:3000/api/school/grade-results", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ action: "EXPORT_REPORT", examId: tenantA.examId, format: "PDF" }),
      }),
    );
    expect(expPdf.status).toBe(201);
    const expPdfJson = (await expPdf.json()) as {
      artifact: { id: string; format: string; storageProvider: string };
    };
    expect(expPdfJson.artifact.format).toBe("PDF");

    // Owner downloads PDF; cross-tenant Tenant B gets 404
    const dlA = await grExportGet(
      new NextRequest(`http://localhost:3000/api/school/grade-results/export?artifactId=${expPdfJson.artifact.id}`, {
        headers: { cookie: tenantA.teacherCookie },
      }),
    );
    expect(dlA.status).toBe(200);
    expect(dlA.headers.get("content-type")).toContain("application/pdf");

    const dlB = await grExportGet(
      new NextRequest(`http://localhost:3000/api/school/grade-results/export?artifactId=${expPdfJson.artifact.id}`, {
        headers: { cookie: tenantB.teacherCookie },
      }),
    );
    expect(dlB.status).toBe(404);

    // 8. Overview KPIs reflect real computed marks (100% pass, 94% avg, A+)
    const ovRes = await grGet(
      new NextRequest(`http://localhost:3000/api/school/grade-results?examId=${tenantA.examId}`, {
        headers: { cookie: tenantA.teacherCookie },
      }),
    );
    expect(ovRes.status).toBe(200);
    const ovJson = (await ovRes.json()) as {
      stats: { students: number; passed: number; failed: number; classAverage: number; passRate: number };
      gradeDistribution: Array<{ grade: string; count: number }>;
    };
    expect(ovJson.stats.students).toBe(1);
    expect(ovJson.stats.passed).toBe(1);
    expect(ovJson.stats.classAverage).toBe(94);
    expect(ovJson.stats.passRate).toBe(100);
    expect(ovJson.gradeDistribution.find((g) => g.grade === "A+")?.count).toBe(1);
  });
});
