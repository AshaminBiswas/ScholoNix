import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as feesGet, POST as feesPost } from "@/app/api/school/fees/route";
import { GET as feeReceiptPdfGet } from "@/app/api/school/fees/receipt/pdf/route";
import { GET as feeReportCsvGet } from "@/app/api/school/fees/reports/csv/route";
import { POST as mobileFeesPayPost } from "@/app/api/mobile/fees/pay/route";
import { GET as mobileFeeOrderGet } from "@/app/api/mobile/fees/orders/[orderId]/route";
import { POST as mobileFeeOrderConfirmUtrPost } from "@/app/api/mobile/fees/orders/[orderId]/confirm-utr/route";
import { POST as mobileFeeOrderCancelPost } from "@/app/api/mobile/fees/orders/[orderId]/cancel/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { communicationStore } from "@/server/school/communication-store";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedFeesTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "7!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Fees School ${unique}`,
      slug: `fees-school-${unique.toLowerCase()}`,
      code: `FE-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `fees-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const accountantUser = await platformRepository.createSchoolUser(school.id, {
    name: `Accountant ${tag}`,
    email: `fees-acc-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "ACCOUNTANT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `fees-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const student1Email = `stu1-fees-${unique.toLowerCase()}@scholonix.example`;
  const studentUser1 = await platformRepository.createSchoolUser(school.id, {
    name: "Rohan Fees Student",
    email: student1Email,
    phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullAcc = await authRepository.findUserById(accountantUser.id);
  const accSess = await sessionService.createSession({ ...fullAcc!, school });
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });
  const fullStu1 = await authRepository.findUserById(studentUser1.id);
  const stu1Sess = await sessionService.createSession({ ...fullStu1!, school });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const accountantCookie = `${cookieName}=${accSess.token}`;
  const teacherCookie = `${cookieName}=${teacherSess.token}`;
  const student1Cookie = `${cookieName}=${stu1Sess.token}`;

  async function enrollStudent(studentName: string, email: string, grade: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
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
          guardianPhone: `+9199${Math.floor(10000000 + Math.random() * 89999999)}`,
        }),
      }),
    );
    const json = await res.json();
    expect(res.status).toBe(201);
    return String(json.student.id);
  }

  const student1Id = await enrollStudent("Rohan Fees Student", student1Email, "Class V");
  const student2Id = await enrollStudent(
    "Ananya Classmate",
    `ananya-${unique.toLowerCase()}@scholonix.example`,
    "Class V",
  );

  return {
    school,
    adminCookie,
    accountantCookie,
    teacherCookie,
    student1Cookie,
    student1Id,
    student2Id,
  };
}

describe("Starter Plan 6: Fee Management Core API, Financial Integrity & Security", () => {
  it("rejects unauthenticated requests and enforces role boundaries", async () => {
    const res = await feesGet(new NextRequest("http://localhost:3000/api/school/fees"));
    expect(res.status).toBe(401);

    const tenant = await seedFeesTenant("rbac");

    // Teacher lacks fees:read and fees:write -> 403
    const teacherGet = await feesGet(
      new NextRequest("http://localhost:3000/api/school/fees", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherGet.status).toBe(403);

    // Accountant can read fees -> 200
    const accGet = await feesGet(
      new NextRequest("http://localhost:3000/api/school/fees", {
        headers: { cookie: tenant.accountantCookie },
      }),
    );
    expect(accGet.status).toBe(200);
  });

  it("handles fee heads, class/student assignments, concessions, partial/full/advance counter payments, idempotency, PDF receipts, CSV export & tenant isolation", async () => {
    const tenant = await seedFeesTenant("flow");
    const tenantB = await seedFeesTenant("other");
    const todayIso = new Date().toISOString().slice(0, 10);

    // 1. Create Tuition & Bus Fee Heads
    const head1Res = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          code: "TUI-01",
          name: "Tuition Fee",
          category: "TUITION",
          frequency: "TERM",
          defaultAmountPaise: 1_500_000, // Rs 15,000
        }),
      }),
    );
    expect(head1Res.status).toBe(201);
    const { feeHeadId: tuitionHeadId } = await head1Res.json();

    const head2Res = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          code: "LAB-01",
          name: "Science Lab Fee",
          category: "LABORATORY",
          frequency: "ANNUAL",
          defaultAmountPaise: 200_000, // Rs 2,000
        }),
      }),
    );
    expect(head2Res.status).toBe(201);
    const { feeHeadId: labHeadId } = await head2Res.json();

    // 2. Create Class V Fee Structure (Rs 15,000 due in past to verify overdue calculation + Rs 2,000 optional)
    const structRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_STRUCTURE",
          name: "Class V Term 1 Fee Plan",
          academicYear: "2026 – 2027",
          className: "Class V",
          lines: [
            {
              feeHeadId: tuitionHeadId,
              amountPaise: 1_000_000, // Rs 10,000
              dueDate: "2026-01-15",
            },
          ],
        }),
      }),
    );
    expect(structRes.status).toBe(201);
    const { structureId } = await structRes.json();

    // 3. Assign Class Structure (2 active Class V students)
    const assignClassRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "ASSIGN_CLASS_FEE_STRUCTURE",
          structureId,
        }),
      }),
    );
    expect(assignClassRes.status).toBe(200);
    expect((await assignClassRes.json()).assignedStudentsCount).toBe(2);

    // 4. Student-wise assignment: assign Lab Fee (Rs 2,000) to student1
    const assignStudentRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "ASSIGN_STUDENT_FEE",
          studentId: tenant.student1Id,
          academicYear: "2026 – 2027",
          feeHeadId: labHeadId,
          amountPaise: 200_000, // Rs 2,000
          dueDate: "2027-02-01",
        }),
      }),
    );
    expect(assignStudentRes.status).toBe(200);

    // 5. Apply Concession: Flat Rs 1,000 (100,000 paise) for student1 -> Net payable becomes Rs 11,000 (1,100,000 paise)
    const concRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "APPLY_CONCESSION",
          studentId: tenant.student1Id,
          academicYear: "2026 – 2027",
          concessionType: "FLAT_PAISE",
          value: 100_000,
          reason: "Merit scholarship waiver",
        }),
      }),
    );
    expect(concRes.status).toBe(200);

    // 6. Counter Partial Payment Rs 4,000 (400,000 paise) with idempotency key
    const idemKey1 = `pay-${Date.now()}-1`;
    const pay1Res = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.student1Id,
          idempotencyKey: idemKey1,
          paymentType: "PARTIAL",
          amountPaise: 400_000,
          paymentDate: todayIso,
          paymentMode: "CASH",
          feeHeadLabel: "Tuition Fee Installment 1",
        }),
      }),
    );
    expect(pay1Res.status).toBe(201);
    const pay1Json = await pay1Res.json();
    expect(pay1Json.receiptNumber).toMatch(/^REC-\d{4}-0001$/);

    // Duplicate idempotency key MUST fail cleanly with 409
    const dupRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.student1Id,
          idempotencyKey: idemKey1,
          paymentType: "PARTIAL",
          amountPaise: 400_000,
          paymentDate: todayIso,
          paymentMode: "CASH",
          feeHeadLabel: "Duplicate retry",
        }),
      }),
    );
    expect(dupRes.status).toBe(409);

    // FULL payment with wrong amount rejected (remaining balance is 700,000 paise)
    const wrongFullRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.student1Id,
          idempotencyKey: `wrong-full-${Date.now()}`,
          paymentType: "FULL",
          amountPaise: 500_000,
          paymentDate: todayIso,
          paymentMode: "UPI",
          feeHeadLabel: "Mismatch full",
        }),
      }),
    );
    expect(wrongFullRes.status).toBe(400);

    // Exact FULL settlement of remaining Rs 7,000 (700,000 paise) -> REC-...-0002
    const fullPayRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.student1Id,
          idempotencyKey: `full-pay-${Date.now()}`,
          paymentType: "FULL",
          amountPaise: 700_000,
          paymentDate: todayIso,
          paymentMode: "UPI",
          feeHeadLabel: "Remaining Term 1 Balance",
        }),
      }),
    );
    expect(fullPayRes.status).toBe(201);
    const fullPayJson = await fullPayRes.json();
    expect(fullPayJson.receiptNumber).toMatch(/^REC-\d{4}-0002$/);

    // Record Advance Payment for student2 (Rs 12,000 vs Rs 10,000 billed -> Rs 2,000 advance) -> REC-...-0003
    const advPayRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.student2Id,
          idempotencyKey: `adv-pay-${Date.now()}`,
          paymentType: "ADVANCE",
          amountPaise: 1_200_000,
          paymentDate: todayIso,
          paymentMode: "CARD",
          feeHeadLabel: "Annual + Advance Deposit",
        }),
      }),
    );
    expect(advPayRes.status).toBe(201);
    const advPayJson = await advPayRes.json();
    expect(advPayJson.receiptNumber).toMatch(/^REC-\d{4}-0003$/);

    // 7. Verify workspace totals, daily summary & class report
    const wsRes = await feesGet(
      new NextRequest(`http://localhost:3000/api/school/fees?reportDate=${todayIso}`, {
        headers: { cookie: tenant.accountantCookie },
      }),
    );
    const wsJson = await wsRes.json();
    expect(wsJson.workspace.totals).toMatchObject({
      grossBilledPaise: 2_200_000,
      concessionPaise: 100_000,
      netPayablePaise: 2_100_000,
      collectedPaise: 2_300_000,
      outstandingPaise: 0,
      advanceBalancePaise: 200_000,
    });
    expect(wsJson.workspace.dailySummary.receiptsCount).toBe(3);
    expect(wsJson.workspace.dailySummary.totalCollectedPaise).toBe(2_300_000);

    // 8. Student 1 can download OWN sequential Receipt PDF, gets 403 on Student 2's receipt PDF
    const ownPdfRes = await feeReceiptPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/fees/receipt/pdf?receiptNumber=${pay1Json.receiptNumber}`,
        { headers: { cookie: tenant.student1Cookie } },
      ),
    );
    expect(ownPdfRes.status).toBe(200);
    expect(ownPdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBuf = Buffer.from(await ownPdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const peerPdfRes = await feeReceiptPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/fees/receipt/pdf?receiptNumber=${advPayJson.receiptNumber}`,
        { headers: { cookie: tenant.student1Cookie } },
      ),
    );
    expect(peerPdfRes.status).toBe(403);

    // 9. CSV report export works for Accountant, blocked for Student and cross-tenant School B
    const csvRes = await feeReportCsvGet(
      new NextRequest(`http://localhost:3000/api/school/fees/reports/csv?reportDate=${todayIso}`, {
        headers: { cookie: tenant.accountantCookie },
      }),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    const csvBody = await csvRes.text();
    expect(csvBody).toContain("Rohan Fees Student");
    expect(csvBody).toContain("Ananya Classmate");

    const stuCsvRes = await feeReportCsvGet(
      new NextRequest("http://localhost:3000/api/school/fees/reports/csv", {
        headers: { cookie: tenant.student1Cookie },
      }),
    );
    expect(stuCsvRes.status).toBe(403);

    const crossTenantGet = await feesGet(
      new NextRequest(`http://localhost:3000/api/school/fees?schoolId=${tenant.school.id}`, {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(crossTenantGet.status).toBe(403);
  });

  it("supports idempotent QUICK_BOOTSTRAP_FEES and tenant-isolated SEND_FEE_REMINDER", async () => {
    const tenant = await seedFeesTenant("Boot");
    const tenantB = await seedFeesTenant("BootPeer");
    const studentId = tenant.student1Id;

    // 2. Teacher cannot run QUICK_BOOTSTRAP_FEES (403)
    const teacherBoot = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({ action: "QUICK_BOOTSTRAP_FEES", classNames: ["Class V"] }),
      }),
    );
    expect(teacherBoot.status).toBe(403);

    // 3. Accountant runs QUICK_BOOTSTRAP_FEES once -> creates starter heads & structure, idempotent on repeat
    const bootRes1 = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({ action: "QUICK_BOOTSTRAP_FEES", classNames: ["Class V"] }),
      }),
    );
    expect(bootRes1.status).toBe(200);
    const bootJson1 = await bootRes1.json();
    expect(bootJson1.createdHeadsCount).toBeGreaterThanOrEqual(3);
    expect(bootJson1.createdStructuresCount).toBe(1);

    const bootRes2 = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({ action: "QUICK_BOOTSTRAP_FEES", classNames: ["Class V"] }),
      }),
    );
    expect(bootRes2.status).toBe(200);
    const bootJson2 = await bootRes2.json();
    expect(bootJson2.createdHeadsCount).toBe(0);
    expect(bootJson2.createdStructuresCount).toBe(0);

    // 4. Assign starter structure to Class V so Meera has outstanding dues
    const wsRes = await feesGet(
      new NextRequest("http://localhost:3000/api/school/fees", {
        headers: { cookie: tenant.accountantCookie },
      }),
    );
    const wsJson = await wsRes.json();
    const structId = wsJson.workspace.feeStructures[0].id as string;
    const assignRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "ASSIGN_CLASS_FEE_STRUCTURE",
          structureId: structId,
          className: "Class V",
        }),
      }),
    );
    expect(assignRes.status).toBe(200);

    // 5. Cross-tenant admin cannot send fee reminder for tenant's student (404 tenant isolation)
    const crossRemind = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          action: "SEND_FEE_REMINDER",
          studentIds: [studentId],
        }),
      }),
    );
    expect(crossRemind.status).toBe(404);

    // 6. Accountant sends reminder -> succeeds and pushes class-scoped FEE_REMINDER notification
    const remindRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "SEND_FEE_REMINDER",
          studentIds: [studentId],
          customMessage: "Term fees due this Friday.",
        }),
      }),
    );
    expect(remindRes.status).toBe(200);
    const remindJson = await remindRes.json();
    expect(remindJson.remindedCount).toBe(1);

    const commsState = await communicationStore.getState(tenant.school.id);
    expect(commsState.inAppNotifications.some((n) => n.category === "FEE_REMINDER")).toBe(true);
  });

  it("enforces school UPI configuration, handles all failure cases, and settles category-wise fees end-to-end", async () => {
    const tenant = await seedFeesTenant("MobCat");

    // 1. Create Tuition Fee (Rs 5,000) and Transport Fee (Rs 1,500)
    const tuitionRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          name: "Tuition Fee",
          category: "TUITION",
          frequency: "MONTHLY",
          defaultAmountPaise: 500_000,
        }),
      }),
    );
    const tuitionHeadId = (await tuitionRes.json()).feeHeadId as string;

    const transportRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          name: "Transport Fee",
          category: "TRANSPORT",
          frequency: "MONTHLY",
          defaultAmountPaise: 150_000,
        }),
      }),
    );
    const transportHeadId = (await transportRes.json()).feeHeadId as string;

    // 2. Assign both heads individually to student1
    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "ASSIGN_STUDENT_FEE",
          studentId: tenant.student1Id,
          academicYear: "2026 – 2027",
          feeHeadId: tuitionHeadId,
          amountPaise: 500_000,
          dueDate: "2026-04-10",
        }),
      }),
    );
    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "ASSIGN_STUDENT_FEE",
          studentId: tenant.student1Id,
          academicYear: "2026 – 2027",
          feeHeadId: transportHeadId,
          amountPaise: 150_000,
          dueDate: "2026-05-10",
        }),
      }),
    );

    const wsRes = await feesGet(
      new NextRequest("http://localhost:3000/api/school/fees", {
        headers: { cookie: tenant.student1Cookie },
      }),
    );
    const wsJson = await wsRes.json();
    const transportAssign = (wsJson.workspace.assignments as Array<{ id: string; feeHeadId: string }>).find(
      (a) => a.feeHeadId === transportHeadId,
    )!;
    const tuitionAssign = (wsJson.workspace.assignments as Array<{ id: string; feeHeadId: string }>).find(
      (a) => a.feeHeadId === tuitionHeadId,
    )!;

    // 3. Failure Case: School UPI not configured -> 422 PAYMENT_RECEIVER_NOT_CONFIGURED
    const unconfiguredPay = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Transport Fee"],
          assignmentIds: [transportAssign.id],
          amountPaise: 150_000,
          paymentMethod: "UPI",
        }),
      }),
    );
    expect(unconfiguredPay.status).toBe(422);

    // 3b. Failure Case: Card/NetBanking disabled on mobile fee pay -> 400
    const cardBlockedPay = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Transport Fee"],
          assignmentIds: [transportAssign.id],
          amountPaise: 150_000,
          paymentMethod: "CARD",
        }),
      }),
    );
    expect(cardBlockedPay.status).toBe(400);

    // 4. Failure Case: Admin cannot activate placeholder UPI ID ("school@upi") -> 400
    const badCfgRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_FEE_SETTINGS",
          receiptPrefix: "FEE",
          defaultDueDays: 15,
          allowPartialPayments: true,
          allowAdvancePayments: true,
          autoGenerateReceipts: true,
          lateFeeEnabled: false,
          lateFeeAmountPaise: 0,
          paymentReceiverConfig: {
            receiverType: "UPI_ID",
            upiId: "school@upi",
            payeeName: "Test School",
            settlementMode: "DIRECT_UPI_UTR",
            pspProvider: "DIRECT_UPI",
            isUpiActive: true,
          },
        }),
      }),
    );
    expect(badCfgRes.status).toBe(400);

    // 5. Admin configures school Phone Number + @ybl UPI receiver
    const goodCfgRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_FEE_SETTINGS",
          receiptPrefix: "FEE",
          defaultDueDays: 15,
          allowPartialPayments: true,
          allowAdvancePayments: true,
          autoGenerateReceipts: true,
          lateFeeEnabled: false,
          lateFeeAmountPaise: 0,
          paymentReceiverConfig: {
            receiverType: "MOBILE_UPI",
            merchantPhone: "9876543210",
            upiHandle: "@ybl",
            payeeName: "Sunrise Public Trust",
            settlementMode: "DIRECT_UPI_UTR",
            pspProvider: "DIRECT_UPI",
            isUpiActive: true,
          },
        }),
      }),
    );
    expect(goodCfgRes.status).toBe(200);

    // 6. Failure Case: Overpayment on selected category (> 150,000 paise) -> 400
    const overpayRes = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Transport Fee"],
          assignmentIds: [transportAssign.id],
          categories: ["TRANSPORT"],
          amountPaise: 200_000,
          paymentMethod: "UPI",
        }),
      }),
    );
    expect(overpayRes.status).toBe(400);

    // 7. Student initiates category-wise UPI order -> 202 with dynamic school VPA & QR
    const initRes = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Transport Fee"],
          assignmentIds: [transportAssign.id],
          categories: ["TRANSPORT"],
          amountPaise: 150_000,
          paymentMethod: "UPI",
          idempotencyKey: "mob_cat_transport_1",
        }),
      }),
    );
    expect(initRes.status).toBe(202);
    const initJson = await initRes.json();
    expect(initJson.order.status).toBe("INITIATED");
    expect(initJson.order.receiverUpiId).toBe("9876543210@ybl");
    expect(initJson.checkout.vpa).toBe("9876543210@ybl");
    const orderId = initJson.order.orderId as string;

    // 8. Failure Case: Concurrent duplicate order for same category -> 409 ORDER_ALREADY_PENDING
    const dupOrderRes = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Transport Fee"],
          assignmentIds: [transportAssign.id],
          amountPaise: 150_000,
          paymentMethod: "UPI",
          idempotencyKey: "mob_cat_transport_2",
        }),
      }),
    );
    expect(dupOrderRes.status).toBe(409);

    // 9. Failure Case: Invalid short UTR -> 400
    const badUtrRes = await mobileFeeOrderConfirmUtrPost(
      new NextRequest(`http://localhost:3000/api/mobile/fees/orders/${orderId}/confirm-utr`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({ utr: "123" }),
      }),
      { params: Promise.resolve({ orderId }) },
    );
    expect(badUtrRes.status).toBe(400);

    // 10. Student submits valid 12-digit UTR -> 200 AWAITING_VERIFICATION
    const goodUtrRes = await mobileFeeOrderConfirmUtrPost(
      new NextRequest(`http://localhost:3000/api/mobile/fees/orders/${orderId}/confirm-utr`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({ utr: "432198765432" }),
      }),
      { params: Promise.resolve({ orderId }) },
    );
    expect(goodUtrRes.status).toBe(200);
    const goodUtrJson = await goodUtrRes.json();
    expect(goodUtrJson.order.status).toBe("AWAITING_VERIFICATION");
    expect(goodUtrJson.order.submittedUtr).toBe("432198765432");

    // 11. Initiate second order on Tuition Fee & verify Duplicate UTR rejection (409) & clean Cancel
    const initTuitionRes = await mobileFeesPayPost(
      new NextRequest("http://localhost:3000/api/mobile/fees/pay", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          studentId: tenant.student1Id,
          feeLabels: ["Tuition Fee"],
          assignmentIds: [tuitionAssign.id],
          amountPaise: 500_000,
          paymentMethod: "UPI",
          idempotencyKey: "mob_cat_tuition_1",
        }),
      }),
    );
    expect(initTuitionRes.status).toBe(202);
    const tuitionOrderId = (await initTuitionRes.json()).order.orderId as string;

    const dupUtrRes = await mobileFeeOrderConfirmUtrPost(
      new NextRequest(`http://localhost:3000/api/mobile/fees/orders/${tuitionOrderId}/confirm-utr`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({ utr: "432198765432" }),
      }),
      { params: Promise.resolve({ orderId: tuitionOrderId }) },
    );
    expect(dupUtrRes.status).toBe(409);

    const cancelRes = await mobileFeeOrderCancelPost(
      new NextRequest(`http://localhost:3000/api/mobile/fees/orders/${tuitionOrderId}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({ reason: "User changed mind" }),
      }),
      { params: Promise.resolve({ orderId: tuitionOrderId }) },
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).order.status).toBe("CANCELLED");

    // 12. Accountant approves the Transport Fee UPI order -> issues sequential receipt & credits Transport category
    const approveRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenant.accountantCookie },
        body: JSON.stringify({
          action: "APPROVE_UPI_PAYMENT_ORDER",
          orderId,
          verifiedReferenceNo: "432198765432",
        }),
      }),
    );
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json();
    expect(approveJson.receiptNumber).toBeTruthy();

    // 13. Student fetches order status -> sees PAID + updated feeSummary (Transport=Paid, Tuition=Due)
    const statusRes = await mobileFeeOrderGet(
      new NextRequest(`http://localhost:3000/api/mobile/fees/orders/${orderId}`, {
        headers: { cookie: tenant.student1Cookie },
      }),
      { params: Promise.resolve({ orderId }) },
    );
    expect(statusRes.status).toBe(200);
    const statusJson = await statusRes.json();
    expect(statusJson.order.status).toBe("PAID");
    expect(statusJson.feeSummary.paidPaise).toBe(150_000);
    expect(statusJson.feeSummary.outstandingPaise).toBe(500_000);

    const assignments = statusJson.feeSummary.feeAssignments as Array<{
      feeHeadName: string;
      paidPaise: number;
      duePaise: number;
    }>;
    expect(assignments.find((a) => a.feeHeadName === "Transport Fee")).toMatchObject({
      paidPaise: 150_000,
      duePaise: 0,
    });
    expect(assignments.find((a) => a.feeHeadName === "Tuition Fee")).toMatchObject({
      paidPaise: 0,
      duePaise: 500_000,
    });
  });
});
