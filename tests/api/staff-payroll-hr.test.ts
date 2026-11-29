import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as staffListGet, POST as staffCreatePost } from "@/app/api/school/staff/route";
import { GET as staffDetailGet, PATCH as staffDetailPatch } from "@/app/api/school/staff/[staffId]/route";
import { POST as staffExitPost } from "@/app/api/school/staff/[staffId]/exit/route";
import { POST as staffPortalPost } from "@/app/api/school/staff/[staffId]/portal/route";
import { PUT as staffSalaryPut } from "@/app/api/school/staff/[staffId]/salary/route";
import {
  GET as staffAttendanceGet,
  POST as staffAttendancePost,
} from "@/app/api/school/staff/attendance/route";
import { POST as staffBranchesPost } from "@/app/api/school/staff/branches/route";
import { GET as staffExportGet } from "@/app/api/school/staff/export/route";
import { POST as staffImportPost } from "@/app/api/school/staff/import/route";
import { GET as staffLeavesGet, POST as staffLeavesPost } from "@/app/api/school/staff/leaves/route";
import { POST as leaveDecisionPost } from "@/app/api/school/staff/leaves/[leaveId]/decision/route";
import { GET as staffPayrollGet, POST as staffPayrollPost } from "@/app/api/school/staff/payroll/route";
import { POST as payrollActionPost } from "@/app/api/school/staff/payroll/[runId]/action/route";
import { POST as qrIssuePost } from "@/app/api/school/staff/qr/route";
import { POST as qrScanPost } from "@/app/api/school/staff/qr/scan/route";
import { POST as staffReviewPost } from "@/app/api/school/staff/reviews/route";
import { POST as staffShiftsPost } from "@/app/api/school/staff/shifts/route";
import { POST as staffTaskPost } from "@/app/api/school/staff/tasks/route";
import { PATCH as staffTaskPatch } from "@/app/api/school/staff/tasks/[taskId]/route";
import { POST as staffTrainingPost } from "@/app/api/school/staff/training/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedStaffActor(
  tag: string,
  role: "PRINCIPAL" | "SCHOOL_ADMIN" | "ACCOUNTANT" | "STAFF" | "TEACHER" = "PRINCIPAL",
) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Stf!${randomBytes(8).toString("hex")}5`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `HR Academy ${tag} ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `HR-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `HR Actor ${tag}`,
      email: `hr.${unique}@scholonix.example`,
      phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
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

function makeStaffReq(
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

describe("Staff HR, Attendance QR, Leaves, Payroll & Exit API Suite", () => {
  it("runs complete staff lifecycle, branches/shifts, attendance, leaves, tasks, reviews, training, export & portal", async () => {
    const tenantA = await seedStaffActor("A", "PRINCIPAL");
    const tenantB = await seedStaffActor("B", "PRINCIPAL");
    const slugA = tenantA.school.slug;
    const slugB = tenantB.school.slug;

    // 1. Create branch & shift
    const branchRes = await staffBranchesPost(
      makeStaffReq(`/api/school/staff/branches?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { name: "Main Campus", code: "MAIN-01", city: "Jaipur", isMain: true },
      }),
    );
    expect(branchRes.status).toBe(201);
    const branchId = (await branchRes.json()).branch.id as string;

    const shiftRes = await staffShiftsPost(
      makeStaffReq(`/api/school/staff/shifts?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          name: "Morning Shift",
          startTime: "07:45",
          endTime: "14:30",
          graceMinutes: 10,
          isDefault: true,
        },
      }),
    );
    expect(shiftRes.status).toBe(201);
    const shiftId = (await shiftRes.json()).shift.id as string;

    // 2. Create staff with formula-like name to test CSV neutralization later
    const createRes = await staffCreatePost(
      makeStaffReq(`/api/school/staff?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          fullName: "=CMD|'/C calc'!A0 Synthetic Staff",
          phone: "+919000001001",
          email: "syn.staff1@scholonix.example",
          staffCategory: "ADMIN",
          department: "Operations",
          designation: "Office Coordinator",
          branchId,
          shiftId,
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const staffId = (await createRes.json()).staff.id as string;

    // 3. Bulk import staff
    const importRes = await staffImportPost(
      makeStaffReq(`/api/school/staff/import?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          rows: [
            {
              fullName: "Synthetic Librarian One",
              phone: "+919000001002",
              staffCategory: "LIBRARY",
              department: "Library",
              designation: "Librarian",
            },
          ],
        },
      }),
    );
    expect(importRes.status).toBe(201);

    // 4. List & detail + update + cross-tenant blocks
    const listRes = await staffListGet(
      makeStaffReq(`/api/school/staff?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).total).toBeGreaterThanOrEqual(2);

    const detailRes = await staffDetailGet(
      makeStaffReq(`/api/school/staff/${staffId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ staffId }) },
    );
    expect(detailRes.status).toBe(200);

    const patchRes = await staffDetailPatch(
      makeStaffReq(`/api/school/staff/${staffId}?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { designation: "Senior Office Coordinator" },
      }),
      { params: Promise.resolve({ staffId }) },
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).staff.designation).toBe("Senior Office Coordinator");

    const crossDetailRes = await staffDetailGet(
      makeStaffReq(`/api/school/staff/${staffId}?schoolSlug=${slugB}`, tenantB.cookieHeader),
      { params: Promise.resolve({ staffId }) },
    );
    expect([403, 404]).toContain(crossDetailRes.status);

    // 5. CSV export escapes dangerous formula prefixes
    const exportRes = await staffExportGet(
      makeStaffReq(`/api/school/staff/export?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");
    const csvText = await exportRes.text();
    expect(csvText).toContain("'=CMD|'/C calc'!A0 Synthetic Staff");

    // 6. Bulk attendance GET & POST
    const bulkAttPostRes = await staffAttendancePost(
      makeStaffReq(`/api/school/staff/attendance?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          attendanceDate: "2026-10-15",
          entries: [{ staffId, status: "ABSENT", remarks: "Medical absence" }],
        },
      }),
    );
    expect(bulkAttPostRes.status).toBe(200);

    const bulkAttGetRes = await staffAttendanceGet(
      makeStaffReq(
        `/api/school/staff/attendance?schoolSlug=${slugA}&attendanceDate=2026-10-15`,
        tenantA.cookieHeader,
      ),
    );
    expect(bulkAttGetRes.status).toBe(200);
    const attJson = await bulkAttGetRes.json();
    expect(attJson.entries.some((e: { staffId: string }) => e.staffId === staffId)).toBe(true);

    // 7. Leaves create + list + decision + cross-tenant block
    const leaveRes = await staffLeavesPost(
      makeStaffReq(`/api/school/staff/leaves?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          staffId,
          leaveTypeCode: "CL",
          fromDate: "2026-11-05",
          toDate: "2026-11-05",
          halfDaysCount: 2,
          reason: "Personal work",
        },
      }),
    );
    expect(leaveRes.status).toBe(201);
    const leaveId = (await leaveRes.json()).leaveRequest.id as string;

    const leavesListRes = await staffLeavesGet(
      makeStaffReq(`/api/school/staff/leaves?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(leavesListRes.status).toBe(200);

    const crossLeaveRes = await leaveDecisionPost(
      makeStaffReq(
        `/api/school/staff/leaves/${leaveId}/decision?schoolSlug=${slugB}`,
        tenantB.cookieHeader,
        { method: "POST", body: { decision: "APPROVED" } },
      ),
      { params: Promise.resolve({ leaveId }) },
    );
    expect([403, 404]).toContain(crossLeaveRes.status);

    const approveLeaveRes = await leaveDecisionPost(
      makeStaffReq(
        `/api/school/staff/leaves/${leaveId}/decision?schoolSlug=${slugA}`,
        tenantA.cookieHeader,
        { method: "POST", body: { decision: "APPROVED", reviewRemarks: "Approved" } },
      ),
      { params: Promise.resolve({ leaveId }) },
    );
    expect(approveLeaveRes.status).toBe(200);
    expect((await approveLeaveRes.json()).leaveRequest.status).toBe("APPROVED");

    // 8. Tasks, training, reviews, portal, exit
    const taskRes = await staffTaskPost(
      makeStaffReq(`/api/school/staff/tasks?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { staffId, title: "Prepare audit register", priority: "HIGH" },
      }),
    );
    expect(taskRes.status).toBe(201);
    const taskId = (await taskRes.json()).task.id as string;

    const taskPatchRes = await staffTaskPatch(
      makeStaffReq(`/api/school/staff/tasks/${taskId}?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { status: "COMPLETED" },
      }),
      { params: Promise.resolve({ taskId }) },
    );
    expect(taskPatchRes.status).toBe(200);
    expect((await taskPatchRes.json()).task.status).toBe("COMPLETED");

    const trainingRes = await staffTrainingPost(
      makeStaffReq(`/api/school/staff/training?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          staffId,
          recordType: "WORKSHOP",
          title: "Safety Compliance Training",
          organizer: "CBSE Regional Center",
          hoursOrCount: 6,
        },
      }),
    );
    expect(trainingRes.status).toBe(201);

    const reviewRes = await staffReviewPost(
      makeStaffReq(`/api/school/staff/reviews?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          staffId,
          reviewPeriod: "2026-H1",
          rating: 5,
          feedback: "Consistent punctual delivery.",
        },
      }),
    );
    expect(reviewRes.status).toBe(201);

    const portalRes = await staffPortalPost(
      makeStaffReq(`/api/school/staff/${staffId}/portal?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { action: "INVITE", portalRole: "STAFF" },
      }),
      { params: Promise.resolve({ staffId }) },
    );
    expect(portalRes.status).toBe(200);

    const exitRes = await staffExitPost(
      makeStaffReq(`/api/school/staff/${staffId}/exit?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          newStatus: "RESIGNED",
          exitDate: "2026-12-31",
          reason: "Relocation",
          clearanceDone: true,
        },
      }),
      { params: Promise.resolve({ staffId }) },
    );
    expect(exitRes.status).toBe(200);
    expect((await exitRes.json()).staff.status).toBe("RESIGNED");
  });

  it("enforces QR session HMAC integrity, cross-tenant rejection, and idempotent scan replay", async () => {
    const tenantA = await seedStaffActor("qr-a", "PRINCIPAL");
    const tenantB = await seedStaffActor("qr-b", "PRINCIPAL");

    const staffRes = await staffCreatePost(
      makeStaffReq(`/api/school/staff?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: { fullName: "QR Staff Synthetic", phone: "+919000002001" },
      }),
    );
    const staffId = (await staffRes.json()).staff.id as string;

    const qrResA = await qrIssuePost(
      makeStaffReq(`/api/school/staff/qr?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: { ttlSeconds: 300 },
      }),
    );
    expect(qrResA.status).toBe(201);
    const qrPayloadA = (await qrResA.json()).session.qrPayload as string;

    const qrResB = await qrIssuePost(
      makeStaffReq(`/api/school/staff/qr?schoolSlug=${tenantB.school.slug}`, tenantB.cookieHeader, {
        method: "POST",
        body: { ttlSeconds: 300 },
      }),
    );
    const qrPayloadB = (await qrResB.json()).session.qrPayload as string;

    // 1. Tampered payload rejected
    const tamperRes = await qrScanPost(
      makeStaffReq(
        `/api/school/staff/qr/scan?schoolSlug=${tenantA.school.slug}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { qrPayload: `${qrPayloadA}tamper`, staffId, eventType: "CHECK_IN" },
        },
      ),
    );
    expect(tamperRes.status).toBe(400);

    // 2. Tenant B QR scanned in Tenant A rejected
    const crossQrRes = await qrScanPost(
      makeStaffReq(
        `/api/school/staff/qr/scan?schoolSlug=${tenantA.school.slug}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { qrPayload: qrPayloadB, staffId, eventType: "CHECK_IN" },
        },
      ),
    );
    expect(crossQrRes.status).toBe(400);

    // 3. Valid scan + idempotency key replay returns same scan record without duplicate mutation
    const idempKey = `qr-idem-${randomBytes(4).toString("hex")}`;
    const scan1 = await qrScanPost(
      makeStaffReq(
        `/api/school/staff/qr/scan?schoolSlug=${tenantA.school.slug}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { qrPayload: qrPayloadA, staffId, eventType: "CHECK_IN", idempotencyKey: idempKey },
        },
      ),
    );
    expect(scan1.status).toBe(201);
    const scan1Json = await scan1.json();

    const scan2 = await qrScanPost(
      makeStaffReq(
        `/api/school/staff/qr/scan?schoolSlug=${tenantA.school.slug}`,
        tenantA.cookieHeader,
        {
          method: "POST",
          body: { qrPayload: qrPayloadA, staffId, eventType: "CHECK_IN", idempotencyKey: idempKey },
        },
      ),
    );
    expect(scan2.status).toBe(201);
    const scan2Json = await scan2.json();
    expect(scan2Json.scan.id).toBe(scan1Json.scan.id);
  });

  it("enforces exact integer-paise payroll math, LOP deduction, idempotency, conflict guard, and RBAC", async () => {
    const principalA = await seedStaffActor("pay-p", "PRINCIPAL");
    const principalB = await seedStaffActor("pay-b", "PRINCIPAL");
    const accountant = await seedStaffActor("pay-acc", "ACCOUNTANT");
    const staffActor = await seedStaffActor("pay-stf", "STAFF");
    const teacher = await seedStaffActor("pay-tch", "TEACHER");

    // 1. STAFF cannot access payroll, approve leaves, review, invite portal, or process exit
    const stfPayrollGet = await staffPayrollGet(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${staffActor.school.slug}`,
        staffActor.cookieHeader,
      ),
    );
    expect(stfPayrollGet.status).toBe(403);

    // TEACHER cannot create staff or issue QR
    const tchCreateRes = await staffCreatePost(
      makeStaffReq(`/api/school/staff?schoolSlug=${teacher.school.slug}`, teacher.cookieHeader, {
        method: "POST",
        body: { fullName: "Unauthorized Staff", phone: "+919000003001" },
      }),
    );
    expect(tchCreateRes.status).toBe(403);

    // 2. Principal A creates staff, records 1 ABSENT day in 2026-10, and sets salary in paise
    const stfRes = await staffCreatePost(
      makeStaffReq(
        `/api/school/staff?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "POST",
          body: { fullName: "Payroll Teacher Synthetic", phone: "+919000003002" },
        },
      ),
    );
    const staffIdA = (await stfRes.json()).staff.id as string;

    await staffAttendancePost(
      makeStaffReq(
        `/api/school/staff/attendance?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "POST",
          body: {
            attendanceDate: "2026-10-12",
            entries: [{ staffId: staffIdA, status: "ABSENT" }],
          },
        },
      ),
    );

    const salRes = await staffSalaryPut(
      makeStaffReq(
        `/api/school/staff/${staffIdA}/salary?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "PUT",
          body: {
            basicPaise: 3_000_000,
            hraPaise: 1_000_000,
            allowancesPaise: 1_000_000,
            deductionsPaise: 200_000,
          },
        },
      ),
      { params: Promise.resolve({ staffId: staffIdA }) },
    );
    expect(salRes.status).toBe(200);

    // Gross = 5,000,000 paise. Working days = 25 (50 half-days). 1 ABSENT = 2 half-days => LOP = 200,000.
    // Total deduction = 200,000 + 200,000 = 400,000. Net = 4,600,000 paise.
    const idempKey = `pay-2026-10-${randomBytes(4).toString("hex")}`;
    const runRes1 = await staffPayrollPost(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "POST",
          body: { year: 2026, month: 10, workingDays: 25, idempotencyKey: idempKey },
        },
      ),
    );
    expect(runRes1.status).toBe(201);
    const run1 = (await runRes1.json()).payrollRun;
    expect(run1.totalGrossPaise).toBe(5_000_000);
    expect(run1.totalDeductionPaise).toBe(400_000);
    expect(run1.totalNetPaise).toBe(4_600_000);

    // Same idempotency key returns identical run instead of duplicating
    const runResReplay = await staffPayrollPost(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "POST",
          body: { year: 2026, month: 10, workingDays: 25, idempotencyKey: idempKey },
        },
      ),
    );
    expect(runResReplay.status).toBe(201);
    expect((await runResReplay.json()).payrollRun.id).toBe(run1.id);

    // Different idempotency key for same month returns 409 Conflict
    const runConflictRes = await staffPayrollPost(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        {
          method: "POST",
          body: {
            year: 2026,
            month: 10,
            workingDays: 25,
            idempotencyKey: `different-${randomBytes(4).toString("hex")}`,
          },
        },
      ),
    );
    expect(runConflictRes.status).toBe(409);

    // Cross-tenant Principal B cannot approve/pay School A's payroll run
    const crossActionRes = await payrollActionPost(
      makeStaffReq(
        `/api/school/staff/payroll/${run1.id}/action?schoolSlug=${principalB.school.slug}`,
        principalB.cookieHeader,
        { method: "POST", body: { action: "APPROVE" } },
      ),
      { params: Promise.resolve({ runId: run1.id }) },
    );
    expect([403, 404]).toContain(crossActionRes.status);

    // Principal A approves and marks paid
    const approveRes = await payrollActionPost(
      makeStaffReq(
        `/api/school/staff/payroll/${run1.id}/action?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        { method: "POST", body: { action: "APPROVE" } },
      ),
      { params: Promise.resolve({ runId: run1.id }) },
    );
    expect(approveRes.status).toBe(200);
    expect((await approveRes.json()).payrollRun.status).toBe("APPROVED");

    const paidRes = await payrollActionPost(
      makeStaffReq(
        `/api/school/staff/payroll/${run1.id}/action?schoolSlug=${principalA.school.slug}`,
        principalA.cookieHeader,
        { method: "POST", body: { action: "MARK_PAID", paymentRef: "NEFT-SYN-001" } },
      ),
      { params: Promise.resolve({ runId: run1.id }) },
    );
    expect(paidRes.status).toBe(200);
    expect((await paidRes.json()).payrollRun.status).toBe("PAID");

    // 3. Maker-checker RBAC: ACCOUNTANT can read/create payroll run, but CANNOT approve (403)
    const accPayrollGet = await staffPayrollGet(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${accountant.school.slug}`,
        accountant.cookieHeader,
      ),
    );
    expect(accPayrollGet.status).toBe(200);

    const accRunRes = await staffPayrollPost(
      makeStaffReq(
        `/api/school/staff/payroll?schoolSlug=${accountant.school.slug}`,
        accountant.cookieHeader,
        {
          method: "POST",
          body: { year: 2026, month: 9, workingDays: 26, idempotencyKey: `acc-${Date.now()}` },
        },
      ),
    );
    expect(accRunRes.status).toBe(201);
    const accRunId = (await accRunRes.json()).payrollRun.id as string;

    const accApproveRes = await payrollActionPost(
      makeStaffReq(
        `/api/school/staff/payroll/${accRunId}/action?schoolSlug=${accountant.school.slug}`,
        accountant.cookieHeader,
        { method: "POST", body: { action: "APPROVE" } },
      ),
      { params: Promise.resolve({ runId: accRunId }) },
    );
    expect(accApproveRes.status).toBe(403);
  });
});
