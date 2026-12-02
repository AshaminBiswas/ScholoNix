import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as reportsGet } from "@/app/api/school/reports/route";
import { GET as reportExportGet } from "@/app/api/school/reports/export/route";
import { GET as settingsGet, POST as settingsPost } from "@/app/api/school/settings/route";
import { GET as logoGet, POST as logoPost } from "@/app/api/school/settings/logo/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { POST as feesPost } from "@/app/api/school/fees/route";
import { GET as examsGet } from "@/app/api/school/exams/route";
import { DEFAULT_GRADING_SCALE_BANDS } from "@/modules/exams/calculator";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedReportsSettingsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Rep", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Horizon International ${unique}`,
      slug: `horizon-int-${unique.toLowerCase()}`,
      code: `HI-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Hyderabad",
      state: "Telangana",
      pinCode: "500001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Director ${tag}`,
      email: `rep-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mr. Anand Rao",
    email: `rep-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const accountantUser = await platformRepository.createSchoolUser(school.id, {
    name: "Ms. Deepa Sen",
    email: `rep-acc-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "ACCOUNTANT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Sinha",
    email: `rep-stu-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const accountantCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(accountantUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  const stuRes = await studentsPost(
    new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        studentName: "Aarav Sinha",
        email: `rep-stu-${unique.toLowerCase()}@scholonix.example`,
        grade: "Class X",
        section: "A",
        academicYear: "2026 – 2027",
        guardianName: "Guardian Sinha",
        guardianPhone: "+919500022222",
      }),
    }),
  );
  expect(stuRes.status).toBe(201);
  const studentId = String((await stuRes.json()).student.id);

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Mr. Anand Rao",
        phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `rep-teacher-${unique.toLowerCase()}@scholonix.example`,
        department: "Science",
        designation: "Senior Teacher",
        subjects: ["Physics"],
      }),
    }),
  );

  // Add fee head so fee module state initializes cleanly
  const headRes = await feesPost(
    new NextRequest("http://localhost:3000/api/school/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        action: "CREATE_FEE_HEAD",
        code: "TUI",
        name: "Annual Tuition",
        category: "TUITION",
        frequency: "ANNUAL",
        defaultAmountPaise: 1200000,
      }),
    }),
  );
  expect([200, 201]).toContain(headRes.status);

  return {
    school,
    adminCookie,
    teacherCookie,
    accountantCookie,
    studentCookie,
    studentId,
  };
}

describe("Starter Plan 16: Reports, PDF/Excel Exports, School Settings, Logo, Grading & Security Core", () => {
  it("enforces authentication (401), domain-scoped report permissions (403), and settings RBAC", async () => {
    expect((await reportsGet(new NextRequest("http://localhost:3000/api/school/reports"))).status).toBe(401);
    expect((await reportExportGet(new NextRequest("http://localhost:3000/api/school/reports/export?domain=STUDENTS&format=pdf"))).status).toBe(401);
    expect((await settingsGet(new NextRequest("http://localhost:3000/api/school/settings"))).status).toBe(401);
    expect((await settingsPost(new NextRequest("http://localhost:3000/api/school/settings", { method: "POST" }))).status).toBe(401);

    const tenant = await seedReportsSettingsTenant("rbac");

    // Student has no reports:view or settings:read
    expect(
      (
        await reportsGet(
          new NextRequest("http://localhost:3000/api/school/reports", {
            headers: { cookie: tenant.studentCookie },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await settingsGet(
          new NextRequest("http://localhost:3000/api/school/settings", {
            headers: { cookie: tenant.studentCookie },
          }),
        )
      ).status,
    ).toBe(403);

    // Teacher sees STUDENTS/ATTENDANCE/EXAMINATIONS/STAFF reports, but NOT FEES (403) and NOT Settings (403)
    const teacherRep = await reportsGet(
      new NextRequest("http://localhost:3000/api/school/reports", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherRep.status).toBe(200);
    const teacherRepBody = await teacherRep.json();
    expect(teacherRepBody.workspace.permittedDomains).toContain("STUDENTS");
    expect(teacherRepBody.workspace.permittedDomains).toContain("EXAMINATIONS");
    expect(teacherRepBody.workspace.permittedDomains).not.toContain("FEES");

    const teacherFeeExportBlocked = await reportExportGet(
      new NextRequest("http://localhost:3000/api/school/reports/export?domain=FEES&format=pdf", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherFeeExportBlocked.status).toBe(403);

    const teacherSettingsBlocked = await settingsGet(
      new NextRequest("http://localhost:3000/api/school/settings", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherSettingsBlocked.status).toBe(403);

    // Accountant sees FEES/STUDENTS/STAFF reports, but NOT EXAMINATIONS (403)
    const accExamExportBlocked = await reportExportGet(
      new NextRequest("http://localhost:3000/api/school/reports/export?domain=EXAMINATIONS&format=excel", {
        headers: { cookie: tenant.accountantCookie },
      }),
    );
    expect(accExamExportBlocked.status).toBe(403);
  });

  it("supports all 5 report domains, PDF & Excel export generation, school profile/logo upload, academic defaults, grading scale & audit logs", async () => {
    const tenantA = await seedReportsSettingsTenant("main");
    const tenantB = await seedReportsSettingsTenant("other");

    // 1. All 5 report domains & PDF/Excel exports
    const repRes = await reportsGet(
      new NextRequest("http://localhost:3000/api/school/reports?month=2026-12", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(repRes.status).toBe(200);
    const repWs = (await repRes.json()).workspace;
    expect(repWs.permittedDomains).toEqual([
      "STUDENTS",
      "ATTENDANCE",
      "EXAMINATIONS",
      "FEES",
      "STAFF",
    ]);
    expect(repWs.sections.STUDENTS.rows).toHaveLength(1);
    expect(repWs.sections.STAFF.rows).toHaveLength(1);

    const pdfExp = await reportExportGet(
      new NextRequest("http://localhost:3000/api/school/reports/export?domain=STUDENTS&format=pdf&month=2026-12", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(pdfExp.status).toBe(200);
    expect(pdfExp.headers.get("content-type")).toBe("application/pdf");
    const pdfHeader = Buffer.from(await pdfExp.arrayBuffer()).subarray(0, 5).toString("utf8");
    expect(pdfHeader).toBe("%PDF-");

    const xlsExp = await reportExportGet(
      new NextRequest("http://localhost:3000/api/school/reports/export?domain=STAFF&format=excel&month=2026-12", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(xlsExp.status).toBe(200);
    expect(xlsExp.headers.get("content-type")).toContain("application/vnd.ms-excel");
    const xlsText = await xlsExp.text();
    expect(xlsText).toContain("<Workbook");
    expect(xlsText).toContain("Mr. Anand Rao");

    // 2. School Logo Upload security + cross-tenant guard
    const invalidLogoForm = new FormData();
    invalidLogoForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%Bad")], "logo.pdf", { type: "application/pdf" }),
    );
    const invalidLogoRes = await logoPost(
      new NextRequest("http://localhost:3000/api/school/settings/logo", {
        method: "POST",
        headers: { cookie: tenantA.adminCookie },
        body: invalidLogoForm,
      }),
    );
    expect(invalidLogoRes.status).toBe(400);

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const validLogoForm = new FormData();
    validLogoForm.append("file", new File([validPng], "crest.png", { type: "image/png" }));
    const logoUpRes = await logoPost(
      new NextRequest("http://localhost:3000/api/school/settings/logo", {
        method: "POST",
        headers: { cookie: tenantA.adminCookie },
        body: validLogoForm,
      }),
    );
    expect(logoUpRes.status).toBe(201);
    const logoBody = await logoUpRes.json();
    const logoUrl = logoBody.uploaded.logoUrl as string;
    const storageKey = logoBody.uploaded.storageKey as string;

    const logoReadOwn = await logoGet(
      new NextRequest(`http://localhost:3000/api/school/settings/logo?key=${encodeURIComponent(storageKey)}`, {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(logoReadOwn.status).toBe(200);
    expect(logoReadOwn.headers.get("content-type")).toBe("image/png");

    const logoReadCrossTenant = await logoGet(
      new NextRequest(`http://localhost:3000/api/school/settings/logo?key=${encodeURIComponent(storageKey)}`, {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(logoReadCrossTenant.status).toBe(403);

    // 3. Update School Profile, Logo, Address & Contact
    const profRes = await settingsPost(
      new NextRequest("http://localhost:3000/api/school/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_SCHOOL_PROFILE",
          name: "Horizon Global School",
          category: "Co-Educational Senior Secondary",
          affiliationBoard: "ICSE",
          udiseCode: "36050101012",
          contactPhone: "+919900011223",
          contactEmail: "office@horizon-example.scholonix.example",
          website: "https://horizon.scholonix.example",
          addressLine: "14 Jubilee Hills Road",
          city: "Hyderabad",
          state: "Telangana",
          pinCode: "500033",
          country: "India",
          logoUrl,
        }),
      }),
    );
    expect(profRes.status).toBe(200);
    const profBody = await profRes.json();
    expect(profBody.snapshot.schoolProfile).toMatchObject({
      name: "Horizon Global School",
      affiliationBoard: "ICSE",
      udiseCode: "36050101012",
      pinCode: "500033",
      logoUrl,
    });

    // 4. Update Academic Defaults
    const acadRes = await settingsPost(
      new NextRequest("http://localhost:3000/api/school/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_ACADEMIC_DEFAULTS",
          currentAcademicYear: "2027 – 2028",
          attendanceGraceMinutes: 15,
          minimumAttendancePct: 80,
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI"],
          alternateSaturdaysOff: true,
          periodsPerDay: 8,
          periodDurationMinutes: 40,
          schoolStartTime: "08:15",
        }),
      }),
    );
    expect(acadRes.status).toBe(200);
    const acadBody = await acadRes.json();
    expect(acadBody.snapshot.academicDefaults).toMatchObject({
      currentAcademicYear: "2027 – 2028",
      attendanceGraceMinutes: 15,
      minimumAttendancePct: 80,
      workingDaysConfig: expect.objectContaining({
        periodsPerDay: 8,
        schoolStartTime: "08:15",
      }),
    });

    // 5. Update Grading Settings -> synced directly into Exams service!
    const gradeRes = await settingsPost(
      new NextRequest("http://localhost:3000/api/school/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_GRADING_SCALE",
          roundingMode: "NEAREST",
          overallPassPercentage: 40,
          bands: DEFAULT_GRADING_SCALE_BANDS,
        }),
      }),
    );
    expect(gradeRes.status).toBe(200);
    expect((await gradeRes.json()).snapshot.gradingScale).toMatchObject({
      roundingMode: "NEAREST",
      overallPassPercentage: 40,
    });

    const examCheck = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(examCheck.status).toBe(200);
    expect((await examCheck.json()).workspace.gradingScale.overallPassPercentage).toBe(40);

    // 6. Security Audit feed includes tenant events only
    const secCheck = await settingsGet(
      new NextRequest("http://localhost:3000/api/school/settings", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    const secSnap = (await secCheck.json()).snapshot;
    const actions = secSnap.securityPosture.recentAuditEvents.map((e: { action: string }) => e.action);
    expect(actions).toContain("SCHOOL_PROFILE_SETTINGS_UPDATED");
    expect(actions).toContain("ACADEMIC_DEFAULT_SETTINGS_UPDATED");
    expect(actions).toContain("REPORT_EXPORTED");
  });
});
