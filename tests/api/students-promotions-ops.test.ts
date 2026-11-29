import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as studentsGet, POST as studentsPost } from "@/app/api/school/students/route";
import { GET as studentGet, PATCH as studentPatch } from "@/app/api/school/students/[studentId]/route";
import { GET as dossierGet, POST as dossierPost } from "@/app/api/school/students/[studentId]/dossier/route";
import { GET as dossierPdfGet } from "@/app/api/school/students/[studentId]/dossier/pdf/route";
import { POST as bulkPost } from "@/app/api/school/students/bulk/route";
import { GET as studentsExportGet } from "@/app/api/school/students/export/route";
import { POST as groupsPost } from "@/app/api/school/students/groups/route";
import { POST as studentsImportPost } from "@/app/api/school/students/import/route";
import { POST as automationRunPost } from "@/app/api/school/students/promotions/automation/run/route";
import { POST as promotionsExecutePost } from "@/app/api/school/students/promotions/execute/route";
import { GET as promotionsExportGet } from "@/app/api/school/students/promotions/export/route";
import { GET as promotionsLogsGet } from "@/app/api/school/students/promotions/logs/route";
import { POST as promotionsTestNotifPost } from "@/app/api/school/students/promotions/notifications/test/route";
import { GET as promotionsOverviewGet } from "@/app/api/school/students/promotions/overview/route";
import { PATCH as promotionsRulesPatch } from "@/app/api/school/students/promotions/rules/route";
import { PATCH as studentSettingsPatch } from "@/app/api/school/students/settings/route";
import { POST as studentTransferPost } from "@/app/api/school/students/transfer/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedStudentActor(
  tag: string,
  role: "PRINCIPAL" | "TEACHER" | "STUDENT" = "PRINCIPAL",
) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Stu!${randomBytes(8).toString("hex")}8`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Students School ${tag} ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `ST-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Actor ${tag}`,
      email: `stu.${unique}@scholonix.example`,
      phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  const cookieHeader = `${getSessionCookieName()}=${session.token}`;
  return { school, user, cookieHeader };
}

function reqJson(
  path: string,
  cookieHeader: string,
  options?: { method?: string; body?: unknown },
) {
  return new NextRequest(`http://localhost${path}`, {
    method: options?.method ?? "GET",
    headers: {
      cookie: cookieHeader,
      ...(options?.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

describe("Students Directory, Dossier 360/PDF, Transfers & Promotion Engine API Suite", () => {
  it("runs student CRUD, bulk group actions, CSV import/export, settings, transfers, and tenant isolation", async () => {
    const tenantA = await seedStudentActor("A", "PRINCIPAL");
    const tenantB = await seedStudentActor("B", "PRINCIPAL");
    const slugA = tenantA.school.slug;
    const slugB = tenantB.school.slug;

    // 1. Create primary synthetic student with CSV-formula guard test value
    const createRes = await studentsPost(
      reqJson(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "=HYPERLINK(\"http://evil.example\") Synthetic Student",
          guardianName: "Synthetic Guardian One",
          guardianPhone: "+919111110001",
          academicYear: "2025-2026",
          grade: "Class V",
          section: "A",
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const studentId = (await createRes.json()).student.id as string;

    // 2. Import additional synthetic student
    const importRes = await studentsImportPost(
      reqJson(`/api/school/students/import?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          rows: [
            {
              studentName: "Synthetic Imported Learner",
              guardianName: "Synthetic Guardian Two",
              guardianPhone: "+919111110002",
              academicYear: "2025-2026",
              grade: "Class V",
              section: "A",
            },
          ],
        },
      }),
    );
    expect(importRes.status).toBe(201);

    // 3. List full dashboard + directory cursor mode
    const listRes = await studentsGet(
      reqJson(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).total).toBeGreaterThanOrEqual(2);

    const dirRes = await studentsGet(
      reqJson(`/api/school/students?schoolSlug=${slugA}&mode=directory`, tenantA.cookieHeader),
    );
    expect(dirRes.status).toBe(200);

    // 4. Detail + update + cross-tenant block
    const getRes = await studentGet(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect(getRes.status).toBe(200);

    const patchRes = await studentPatch(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { bloodGroup: "O+", section: "B" },
      }),
      { params: Promise.resolve({ studentId }) },
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).student.currentSection).toBe("B");

    const crossGetRes = await studentGet(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugB}`, tenantB.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect([403, 404]).toContain(crossGetRes.status);

    // 5. Group creation + bulk assign + settings + export CSV
    const groupRes = await groupsPost(
      reqJson(`/api/school/students/groups?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { name: "Robotics Club", category: "Clubs" },
      }),
    );
    expect(groupRes.status).toBe(201);
    const groupId = (await groupRes.json()).group.id as string;

    const bulkRes = await bulkPost(
      reqJson(`/api/school/students/bulk?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentIds: [studentId],
          action: "ADD_TO_GROUP",
          groupId,
        },
      }),
    );
    expect(bulkRes.status).toBe(200);

    const settingsRes = await studentSettingsPatch(
      reqJson(`/api/school/students/settings?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { rollNumberMode: "AUTO_ALPHA", requireTcOnTransfer: true },
      }),
    );
    expect(settingsRes.status).toBe(200);

    const exportRes = await studentsExportGet(
      reqJson(`/api/school/students/export?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");
    const csv = await exportRes.text();
    expect(csv).toContain("'=HYPERLINK");

    // 6. Transfer out workflow + cross-tenant denial
    const crossTransferRes = await studentTransferPost(
      reqJson(`/api/school/students/transfer?schoolSlug=${slugB}`, tenantB.cookieHeader, {
        method: "POST",
        body: {
          studentId,
          transferType: "TRANSFER_OUT",
          tcNumber: "TC-CROSS-99",
          counterpartySchool: "External Academy",
        },
      }),
    );
    expect([403, 404]).toContain(crossTransferRes.status);

    const transferRes = await studentTransferPost(
      reqJson(`/api/school/students/transfer?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentId,
          transferType: "TRANSFER_OUT",
          tcNumber: "TC-2026-001",
          counterpartySchool: "Synthetic Public School",
          reason: "Family relocation",
        },
      }),
    );
    expect(transferRes.status).toBe(200);

    const afterTransfer = await studentGet(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect((await afterTransfer.json()).student.status).toBe("TRANSFERRED");
  });

  it("manages student 360 dossier actions, idempotent fee payments, PDF export, and tenant isolation", async () => {
    const tenantA = await seedStudentActor("dos-a", "PRINCIPAL");
    const tenantB = await seedStudentActor("dos-b", "PRINCIPAL");
    const slugA = tenantA.school.slug;
    const slugB = tenantB.school.slug;

    const stRes = await studentsPost(
      reqJson(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Dossier Learner Synthetic",
          guardianName: "Guardian Dossier",
          guardianPhone: "+919111120001",
          academicYear: "2025-2026",
          grade: "Class VII",
          section: "A",
        },
      }),
    );
    const studentId = (await stRes.json()).student.id as string;

    const dosGetRes = await dossierGet(
      reqJson(`/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect(dosGetRes.status).toBe(200);

    // Record fee payment in paise + replay same idempotencyKey
    const payKey = `fee-idemp-${randomBytes(6).toString("hex")}`;
    const feeRes1 = await dossierPost(
      reqJson(
        `/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: {
            action: "RECORD_FEE_PAYMENT",
            idempotencyKey: payKey,
            amountPaise: 250_000,
            paymentMode: "UPI",
            feeHeadsLabel: "Term 1 Tuition",
          },
        },
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect(feeRes1.status).toBe(200);
    const fee1Json = await feeRes1.json();
    const initialPaid = fee1Json.dossier.feeSummary.paidPaise as number;
    expect(initialPaid).toBeGreaterThanOrEqual(250_000);

    const feeResReplay = await dossierPost(
      reqJson(
        `/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: {
            action: "RECORD_FEE_PAYMENT",
            idempotencyKey: payKey,
            amountPaise: 250_000,
            paymentMode: "UPI",
            feeHeadsLabel: "Term 1 Tuition",
          },
        },
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect(feeResReplay.status).toBe(409);

    const afterReplayGet = await dossierGet(
      reqJson(`/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect((await afterReplayGet.json()).dossier.feeSummary.paidPaise).toBe(initialPaid);

    // Overpayment beyond outstanding fee balance rejected with 400
    const overpayRes = await dossierPost(
      reqJson(
        `/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: {
            action: "RECORD_FEE_PAYMENT",
            idempotencyKey: `fee-overpay-${randomBytes(6).toString("hex")}`,
            amountPaise: 400_000_000,
            paymentMode: "UPI",
            feeHeadsLabel: "Overpayment Guard",
          },
        },
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect(overpayRes.status).toBe(400);

    // Academic mark + remark
    const markRes = await dossierPost(
      reqJson(
        `/api/school/students/${studentId}/dossier?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: {
            action: "UPSERT_ACADEMIC_MARK",
            academicYear: "2025-2026",
            term: "Term 1",
            subject: "Mathematics",
            maxMarks: 100,
            marksObtained: 91,
            grade: "A+",
          },
        },
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect(markRes.status).toBe(200);

    // Valid PDF output
    const pdfRes = await dossierPdfGet(
      reqJson(
        `/api/school/students/${studentId}/dossier/pdf?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toContain("application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    // Cross-tenant dossier and PDF blocked
    const crossDosRes = await dossierGet(
      reqJson(`/api/school/students/${studentId}/dossier?schoolSlug=${slugB}`, tenantB.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect([403, 404]).toContain(crossDosRes.status);

    const crossPdfRes = await dossierPdfGet(
      reqJson(
        `/api/school/students/${studentId}/dossier/pdf?schoolSlug=${slugB}`,
        tenantB.cookieHeader,
      ),
      { params: Promise.resolve({ studentId }) },
    );
    expect([403, 404]).toContain(crossPdfRes.status);
  });

  it("executes promotion rules, dry-run, batch promotion, logs, CSV export, automation, and RBAC checks", async () => {
    const tenantA = await seedStudentActor("pro-a", "PRINCIPAL");
    const teacher = await seedStudentActor("pro-t", "TEACHER");
    const studentUser = await seedStudentActor("pro-s", "STUDENT");
    const slugA = tenantA.school.slug;

    // 1. Seed a Class V student
    const stRes = await studentsPost(
      reqJson(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Promote Candidate Synthetic",
          guardianName: "Guardian Promote",
          guardianPhone: "+919111130001",
          academicYear: "2025-2026",
          grade: "Class V",
          section: "A",
        },
      }),
    );
    const studentId = (await stRes.json()).student.id as string;

    // 2. Rules PATCH & Overview GET
    const rulesRes = await promotionsRulesPatch(
      reqJson(`/api/school/students/promotions/rules?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: {
          academicYear: "2025-2026",
          rules: [
            {
              ruleName: "Class V to VI",
              fromGrade: "Class V",
              toGrade: "Class VI",
              minResultPct: 40,
              minAttendancePct: 75,
            },
          ],
          settings: { autoAssignRollNumbers: true },
        },
      }),
    );
    expect(rulesRes.status).toBe(200);

    const overviewRes = await promotionsOverviewGet(
      reqJson(
        `/api/school/students/promotions/overview?schoolSlug=${slugA}&academicYear=2025-2026`,
        tenantA.cookieHeader,
      ),
    );
    expect(overviewRes.status).toBe(200);

    // 3. Dry-run leaves grade unchanged; real execution advances grade
    const dryRes = await promotionsExecutePost(
      reqJson(`/api/school/students/promotions/execute?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentIds: [studentId],
          academicYear: "2025-2026",
          toAcademicYear: "2026-2027",
          toGrade: "Class VI",
          toSection: "A",
          decision: "PROMOTE",
          dryRun: true,
        },
      }),
    );
    expect(dryRes.status).toBe(200);

    const beforeRealGet = await studentGet(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    expect((await beforeRealGet.json()).student.currentGrade).toBe("Class V");

    const execRes = await promotionsExecutePost(
      reqJson(`/api/school/students/promotions/execute?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentIds: [studentId],
          academicYear: "2025-2026",
          toAcademicYear: "2026-2027",
          toGrade: "Class VI",
          toSection: "B",
          decision: "PROMOTE",
          dryRun: false,
        },
      }),
    );
    expect(execRes.status).toBe(200);

    const afterRealGet = await studentGet(
      reqJson(`/api/school/students/${studentId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ studentId }) },
    );
    const updatedStudent = (await afterRealGet.json()).student;
    expect(updatedStudent.currentGrade).toBe("Class VI");
    expect(updatedStudent.currentAcademicYear).toBe("2026-2027");

    // 4. Audit logs, CSV export, automation run, test notification
    const logsRes = await promotionsLogsGet(
      reqJson(`/api/school/students/promotions/logs?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(logsRes.status).toBe(200);

    const proExportRes = await promotionsExportGet(
      reqJson(`/api/school/students/promotions/export?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(proExportRes.status).toBe(200);
    expect(proExportRes.headers.get("content-type")).toContain("text/csv");

    const autoRes = await automationRunPost(
      reqJson(
        `/api/school/students/promotions/automation/run?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { academicYear: "2025-2026", toAcademicYear: "2026-2027", dryRun: true },
        },
      ),
    );
    expect(autoRes.status).toBe(200);

    const notifRes = await promotionsTestNotifPost(
      reqJson(
        `/api/school/students/promotions/notifications/test?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { templateName: "Promotion Published", channel: "IN_APP" },
        },
      ),
    );
    expect(notifRes.status).toBe(200);

    // 5. RBAC blocks TEACHER on write/promote/export and STUDENT on read
    const tchPostStudent = await studentsPost(
      reqJson(`/api/school/students?schoolSlug=${teacher.school.slug}`, teacher.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Blocked",
          guardianName: "Blocked",
          guardianPhone: "+919000000000",
          academicYear: "2025-2026",
          grade: "Class I",
        },
      }),
    );
    expect(tchPostStudent.status).toBe(403);

    const tchExportPro = await promotionsExportGet(
      reqJson(
        `/api/school/students/promotions/export?schoolSlug=${teacher.school.slug}`,
        teacher.cookieHeader,
      ),
    );
    expect(tchExportPro.status).toBe(403);

    const stuListRes = await studentsGet(
      reqJson(
        `/api/school/students?schoolSlug=${studentUser.school.slug}`,
        studentUser.cookieHeader,
      ),
    );
    expect(stuListRes.status).toBe(403);
  });
});
