import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { GET as REPORT_CARD_PDF_ROUTE } from "@/app/api/school/exams/report-card/pdf/route";
import { GET as BULK_PDF_ROUTE } from "@/app/api/school/exams/report-card/bulk/route";
import {
  GET as THEMES_GET_ROUTE,
  PATCH as THEMES_PATCH_ROUTE,
} from "@/app/api/school/exams/report-card/themes/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { examsService } from "@/server/school/exams-service";
import { examsRepository } from "@/server/school/exams-repository";
import { studentRepository } from "@/server/school/student-repository";
import { schoolJobsService } from "@/server/jobs/school-jobs";
import { buildDemoReportCardPdf } from "@/server/pdf/builders/student-pdf";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import {
  REPORT_CARD_THEME_PRESETS,
  createDefaultReportCardThemeConfig,
} from "@/modules/exams/report-card-themes";
import { hashPassword } from "@/server/security/crypto";

async function seedTenantWithRoles(label: string) {
  const unique = `${label}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test password
  const password = ["Rc!", randomBytes(8).toString("hex"), "8B"].join("");
  const passwordHash = await hashPassword(password);
  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `ReportCard Academy ${unique}`,
      slug: `rc-theme-${unique.toLowerCase()}`,
      code: `RT-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${label}`,
      email: `principal-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherRow = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${label}`,
    email: `teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    phoneVerified: true,
    emailVerified: true,
  });

  const studentEmail = `student-${unique.toLowerCase()}@scholonix.example`;
  const studentRow = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${label}`,
    email: studentEmail,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    phoneVerified: true,
    emailVerified: true,
  });

  const [teacher, studentUser] = await Promise.all([
    authRepository.findUserById(teacherRow.id),
    authRepository.findUserById(studentRow.id),
  ]);

  const [adminSess, teacherSess, studentSess] = await Promise.all([
    sessionService.createSession({ ...admin, school }),
    sessionService.createSession({ ...teacher!, school }),
    sessionService.createSession({ ...studentUser!, school }),
  ]);

  return {
    school,
    admin,
    teacher,
    studentUser,
    studentEmail,
    adminCookie: `${getSessionCookieName()}=${adminSess.token}`,
    teacherCookie: `${getSessionCookieName()}=${teacherSess.token}`,
    studentCookie: `${getSessionCookieName()}=${studentSess.token}`,
    adminActor: {
      userId: admin.id,
      userName: admin.name,
      userEmail: admin.email,
      role: admin.role,
      schoolId: school.id,
      schoolSlug: school.slug,
      schoolName: school.name,
    },
  };
}

describe("12 Report Card Themes, Customization RBAC, Auto Publish Jobs, Bulk Class PDF & R2/CDN Cache", () => {
  it("exposes 12 distinct themes and renders a valid PDF for every single preset", async () => {
    expect(REPORT_CARD_THEME_PRESETS.length).toBe(12);
    const ids = new Set(REPORT_CARD_THEME_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(12);

    const gradingScale = createDefaultGradingScale();
    for (const preset of REPORT_CARD_THEME_PRESETS) {
      const pdf = await buildDemoReportCardPdf({
        schoolId: "demo-school",
        schoolName: "ScholoNix Demo Public School",
        schoolSlug: "demo-public",
        gradingScale,
        themeConfig: createDefaultReportCardThemeConfig(preset.id),
      });
      expect(pdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdf.pageCount).toBe(1);
    }
  });

  it("enforces theme RBAC, scheduled publish date, background R2 PDF cache, bulk class multi-page PDF, and cross-tenant isolation", async () => {
    const tA = await seedTenantWithRoles("A");
    const tB = await seedTenantWithRoles("B");

    const student1 = await studentRepository.createStudent(
      tA.school.id,
      { userId: tA.admin.id, userName: tA.admin.name },
      {
        studentName: "Riya Verma",
        admissionNumber: `ADM-1-${randomBytes(2).toString("hex").toUpperCase()}`,
        grade: "Class VIII",
        section: "A",
        academicYear: "2026-2027",
        email: tA.studentEmail,
        guardianName: "Sanjay Verma",
        guardianRelation: "Father",
        guardianPhone: "+919811110001",
        guardianEmail: "sanjay.demo@scholonix.example",
        gender: "Female",
        dateOfBirth: "2012-03-14",
        admissionType: "FRESH",
        status: "ACTIVE",
      },
    );

    const student2 = await studentRepository.createStudent(
      tA.school.id,
      { userId: tA.admin.id, userName: tA.admin.name },
      {
        studentName: "Kabir Singh",
        admissionNumber: `ADM-2-${randomBytes(2).toString("hex").toUpperCase()}`,
        grade: "Class VIII",
        section: "A",
        academicYear: "2026-2027",
        guardianName: "Meena Singh",
        guardianRelation: "Mother",
        guardianPhone: "+919811110002",
        guardianEmail: "meena.demo@scholonix.example",
        gender: "Male",
        dateOfBirth: "2012-07-22",
        admissionType: "FRESH",
        status: "ACTIVE",
      },
    );

    // 1. Theme Studio RBAC
    const studentThemesRes = await THEMES_GET_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        headers: { cookie: tA.studentCookie },
      }),
    );
    expect(studentThemesRes.status).toBe(403);

    const teacherThemesRes = await THEMES_GET_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        headers: { cookie: tA.teacherCookie },
      }),
    );
    expect(teacherThemesRes.status).toBe(200);
    const teacherStudio = (await teacherThemesRes.json()) as {
      presets: unknown[];
      canActivateSchoolTheme: boolean;
    };
    expect(teacherStudio.presets.length).toBe(12);
    expect(teacherStudio.canActivateSchoolTheme).toBe(false);

    // Teacher can save custom preset, CANNOT activate school theme
    const customCfg = {
      ...createDefaultReportCardThemeConfig("golden-honors"),
      presetName: "Teacher Gold Custom",
      primaryHex: "#7C2D12",
      motto: "Learning with Honor",
    };
    const teacherSavePreset = await THEMES_PATCH_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { cookie: tA.teacherCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "SAVE_TEACHER_PRESET", config: customCfg }),
      }),
    );
    expect(teacherSavePreset.status).toBe(200);

    const teacherActivateAttempt = await THEMES_PATCH_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { cookie: tA.teacherCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ACTIVATE_SCHOOL_THEME", config: customCfg }),
      }),
    );
    expect(teacherActivateAttempt.status).toBe(403);

    // Admin activates school theme
    const adminActivate = await THEMES_PATCH_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { cookie: tA.adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ACTIVATE_SCHOOL_THEME", config: customCfg }),
      }),
    );
    expect(adminActivate.status).toBe(200);
    const activatedJson = (await adminActivate.json()) as {
      activeTheme: { themeId: string; primaryHex: string };
      themeRevision: number;
    };
    expect(activatedJson.activeTheme.themeId).toBe("golden-honors");
    expect(activatedJson.activeTheme.primaryHex).toBe("#7C2D12");

    // 2. Demo PDF preview works for Teacher, blocked for Student
    const demoTeacher = await REPORT_CARD_PDF_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/pdf?demo=1&themeId=emerald-academic", {
        headers: { cookie: tA.teacherCookie },
      }),
    );
    expect(demoTeacher.status).toBe(200);
    expect(Buffer.from(await demoTeacher.arrayBuffer()).subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const demoStudent = await REPORT_CARD_PDF_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/pdf?demo=1", {
        headers: { cookie: tA.studentCookie },
      }),
    );
    expect(demoStudent.status).toBe(403);

    // 3. Create Exam, add paper, enter marks for 2 students
    const examRes = await examsService.applyAction(tA.adminActor, {
      action: "CREATE_EXAM",
      title: "Final Term Exam",
      examType: "FINAL_EXAM",
      academicYear: "2026-2027",
      term: "Final Term",
      classScope: "Class VIII",
      startDate: "2026-12-01",
      endDate: "2026-12-10",
    });
    const examId = examRes.examId!;
    expect(examId).toBeTruthy();

    await examsService.applyAction(tA.adminActor, {
      action: "UPSERT_TIMETABLE_PAPER",
      examId,
      className: "Class VIII",
      sectionName: "A",
      subjectName: "Mathematics",
      examDate: "2026-12-02",
      startTime: "09:00",
      endTime: "12:00",
      maxMarks: 100,
      passingMarks: 33,
    });

    const state = await examsRepository.getState(tA.school.id);
    const paperId = state.papers.find((p) => p.examId === examId)!.id;

    await examsService.applyAction(tA.adminActor, {
      action: "SAVE_SUBJECT_MARKS",
      examId,
      paperId,
      entries: [
        { studentId: student1.id, marksObtained: 92, isAbsent: false },
        { studentId: student2.id, marksObtained: 78, isAbsent: false },
      ],
    });

    // Student cannot download draft report card
    const draftStudent = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(`http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${student1.id}`, {
        headers: { cookie: tA.studentCookie },
      }),
    );
    expect(draftStudent.status).toBe(403);

    // 4. Publish with FUTURE scheduledPublishAt -> background PDFs generated, Student still gated!
    await examsService.applyAction(tA.adminActor, {
      action: "PUBLISH_EXAM",
      examId,
      scheduledPublishAt: "2099-01-01",
    });

    const jobs = await schoolJobsService.listRecent(tA.adminActor);
    expect(jobs.some((j) => j.jobType === "REPORT_CARD_PDF_GENERATE")).toBe(true);
    expect(jobs.some((j) => j.jobType === "CLASS_REPORT_CARDS_BULK_PDF_GENERATE")).toBe(true);

    const futureStudent = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(`http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${student1.id}`, {
        headers: { cookie: tA.studentCookie },
      }),
    );
    expect(futureStudent.status).toBe(403);

    // Unlock scheduled date to past -> Student downloads immediately with X-PDF-Cache: HIT!
    await examsRepository.saveState(tA.school.id, (curr) => ({
      ...curr,
      examSettings: {
        ...curr.examSettings,
        extended: {
          ...(curr.examSettings.extended as NonNullable<typeof curr.examSettings.extended>),
          scheduledPublishAtMap: { [examId]: "2020-01-01" },
        },
      },
    }));

    const studentPdfUrl = `http://localhost:3000/api/school/exams/report-card/pdf?examId=${examId}&studentId=${student1.id}`;
    const unlockedRes = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(studentPdfUrl, { headers: { cookie: tA.studentCookie } }),
    );
    expect(unlockedRes.status).toBe(200);
    expect(unlockedRes.headers.get("content-type")).toBe("application/pdf");
    const firstSha = unlockedRes.headers.get("x-pdf-sha256");
    expect(firstSha).toBeTruthy();

    const hitRes = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(studentPdfUrl, { headers: { cookie: tA.studentCookie } }),
    );
    expect(hitRes.status).toBe(200);
    expect(hitRes.headers.get("x-pdf-cache")).toBe("HIT");
    expect(hitRes.headers.get("x-pdf-sha256")).toBe(firstSha);

    // 5. Switch active school theme -> cache version rotates & SHA-256 changes!
    await THEMES_PATCH_ROUTE(
      new NextRequest("http://localhost:3000/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { cookie: tA.adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ACTIVATE_SCHOOL_THEME",
          config: createDefaultReportCardThemeConfig("crimson-heritage"),
          regeneratePublished: false,
        }),
      }),
    );
    const rotatedRes = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(studentPdfUrl, { headers: { cookie: tA.studentCookie } }),
    );
    expect(rotatedRes.status).toBe(200);
    expect(rotatedRes.headers.get("x-pdf-sha256")).not.toBe(firstSha);

    // 6. Bulk Class PDF merges 2 students into 2-page PDF; blocked for Student
    const bulkUrl = `http://localhost:3000/api/school/exams/report-card/bulk?examId=${examId}&className=${encodeURIComponent("Class VIII")}&sectionName=A`;
    const bulkStudent = await BULK_PDF_ROUTE(
      new NextRequest(bulkUrl, { headers: { cookie: tA.studentCookie } }),
    );
    expect(bulkStudent.status).toBe(403);

    const bulkTeacher = await BULK_PDF_ROUTE(
      new NextRequest(bulkUrl, { headers: { cookie: tA.teacherCookie } }),
    );
    expect(bulkTeacher.status).toBe(200);
    const bulkBuf = Buffer.from(await bulkTeacher.arrayBuffer());
    const parsedBulk = await PDFDocument.load(bulkBuf);
    expect(parsedBulk.getPageCount()).toBe(2);

    const bulkHit = await BULK_PDF_ROUTE(
      new NextRequest(bulkUrl, { headers: { cookie: tA.adminCookie } }),
    );
    expect(bulkHit.status).toBe(200);
    expect(bulkHit.headers.get("x-pdf-cache")).toBe("HIT");

    // 7. Cross-tenant isolation: School B CANNOT access School A's report card or bulk PDF
    const crossSingle = await REPORT_CARD_PDF_ROUTE(
      new NextRequest(studentPdfUrl, { headers: { cookie: tB.adminCookie } }),
    );
    expect([403, 404]).toContain(crossSingle.status);

    const crossBulk = await BULK_PDF_ROUTE(
      new NextRequest(bulkUrl, { headers: { cookie: tB.adminCookie } }),
    );
    expect([403, 404]).toContain(crossBulk.status);
  });
});
