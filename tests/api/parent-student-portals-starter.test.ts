import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { GET as leaveGet, PATCH as leavePatch, POST as leavePost } from "@/app/api/mobile/leave/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as academicsPost } from "@/app/api/school/academics/route";
import { POST as examsPost, GET as examsGet } from "@/app/api/school/exams/route";
import { POST as feesPost } from "@/app/api/school/fees/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedPortalTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "5!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Portal Academy ${unique}`,
      slug: `portal-aca-${unique.toLowerCase()}`,
      code: `PA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `portal-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const parentEmail = `parent-${unique.toLowerCase()}@scholonix.example`;
  const student1Email = `child1-${unique.toLowerCase()}@scholonix.example`;
  const student2Email = `child2-${unique.toLowerCase()}@scholonix.example`;

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Rajesh Sharma",
    email: parentEmail,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser1 = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Sharma",
    email: student1Email,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullParent = await authRepository.findUserById(parentUser.id);
  const parentSess = await sessionService.createSession({ ...fullParent!, school });
  const fullStu1 = await authRepository.findUserById(studentUser1.id);
  const stu1Sess = await sessionService.createSession({ ...fullStu1!, school });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const parentCookie = `${cookieName}=${parentSess.token}`;
  const student1Cookie = `${cookieName}=${stu1Sess.token}`;

  async function enrollChild(
    studentName: string,
    email: string,
    grade: string,
    guardianMail: string,
  ) {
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
          guardianName: "Rajesh Sharma",
          guardianRelation: "Father",
          guardianPhone: "+919500012345",
          guardianEmail: guardianMail,
        }),
      }),
    );
    const json = await res.json();
    expect(res.status).toBe(201);
    return String(json.student.id);
  }

  const child1Id = await enrollChild("Aarav Sharma", student1Email, "Class V", parentEmail);
  const child2Id = await enrollChild("Anika Sharma", student2Email, "Class VI", parentEmail);
  const unlinkedChildId = await enrollChild(
    "Other Family Student",
    `other-stu-${unique.toLowerCase()}@scholonix.example`,
    "Class V",
    `other-parent-${unique.toLowerCase()}@scholonix.example`,
  );

  return {
    school,
    password,
    parentEmail,
    student1Email,
    adminCookie,
    parentCookie,
    student1Cookie,
    child1Id,
    child2Id,
    unlinkedChildId,
  };
}

describe("Starter Plan 8: Parent & Student Portals API, Multi-Child Linking, Notifications & Helpdesk", () => {
  it("authenticates parent & student login cleanly to portal URLs and enforces role/tenant isolation", async () => {
    const tenant = await seedPortalTenant("auth");
    const tenantB = await seedPortalTenant("other");

    // 1. Student and Parent login redirect to role-specific portal routes
    const sLoginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: tenant.student1Email,
          password: tenant.password,
          schoolSlug: tenant.school.slug,
        }),
      }),
    );
    expect(sLoginRes.status).toBe(200);
    expect((await sLoginRes.json()).data.redirectTo).toBe(`/${tenant.school.slug}/student`);

    const pLoginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: tenant.parentEmail,
          password: tenant.password,
          schoolSlug: tenant.school.slug,
        }),
      }),
    );
    expect(pLoginRes.status).toBe(200);
    expect((await pLoginRes.json()).data.redirectTo).toBe(`/${tenant.school.slug}/parent`);

    // 2. Role isolation: Student blocked from Parent Portal, Parent blocked from Student Portal
    const sOnParent = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/parent", {
        headers: { cookie: tenant.student1Cookie },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(sOnParent.status).toBe(403);

    const pOnStudent = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.parentCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(pOnStudent.status).toBe(403);

    // 3. Cross-tenant block
    const crossTenant = await portalGet(
      new NextRequest(`http://localhost:3000/api/school/portals/student?schoolId=${tenant.school.id}`, {
        headers: { cookie: tenantB.adminCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(crossTenant.status).toBe(403);
  });

  it("serves published timetable, exams, fees/receipts, multi-child switching, notifications & helpdesk on Essential/Starter plan", async () => {
    const tenant = await seedPortalTenant("live");
    const todayIso = new Date().toISOString().slice(0, 10);

    // 1. Publish a Timetable Slot for Class V-A
    await academicsPost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:30",
          endTime: "09:15",
          subjectName: "Mathematics",
          subjectCode: "MATH",
          teacherName: "Ms. Sen",
          roomNumber: "102",
        }),
      }),
    );
    await academicsPost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_TIMETABLE", status: "PUBLISHED" }),
      }),
    );

    // 2. Create Exam + Timetable Paper + Marks + Publish Exam
    const exRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Unit Test 1",
          academicYear: "2026 – 2027",
          term: "Term 1",
          classScope: "Class V",
          startDate: "2026-08-10",
          endDate: "2026-08-15",
        }),
      }),
    );
    const { examId } = await exRes.json();
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_PAPER",
          examId,
          className: "Class V",
          sectionName: "ALL",
          subjectName: "Mathematics",
          examDate: "2026-08-11",
          startTime: "09:00",
          endTime: "11:00",
          roomName: "Room 101",
          maxMarks: 100,
          passingMarks: 33,
        }),
      }),
    );
    const exWs = await (
      await examsGet(
        new NextRequest("http://localhost:3000/api/school/exams", {
          headers: { cookie: tenant.adminCookie },
        }),
      )
    ).json();
    const paperId = exWs.workspace.papers[0].id;
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "SAVE_SUBJECT_MARKS",
          examId,
          paperId,
          entries: [{ studentId: tenant.child1Id, marksObtained: 94, isAbsent: false }],
        }),
      }),
    );
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_EXAM", examId }),
      }),
    );

    // 3. Assign Fee & Record Counter Receipt for Child 1
    const headRes = await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          code: "TUI-P",
          name: "Term 1 Tuition",
          category: "TUITION",
          frequency: "TERM",
          defaultAmountPaise: 800_000,
        }),
      }),
    );
    const { feeHeadId } = await headRes.json();
    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_STRUCTURE",
          name: "Class V Annual Fee Plan",
          academicYear: "2026 – 2027",
          className: "Class V",
          frequency: "TERM",
          isActive: true,
          lines: [{ feeHeadId, amountPaise: 800_000, dueDate: "2026-09-01" }],
        }),
      }),
    );
    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_STRUCTURE",
          name: "Class IX Board Fee Plan",
          academicYear: "2026 – 2027",
          className: "Class IX",
          frequency: "ANNUAL",
          isActive: true,
          lines: [{ feeHeadId, amountPaise: 1_200_000, dueDate: "2026-09-01" }],
        }),
      }),
    );

    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ASSIGN_STUDENT_FEE",
          studentId: tenant.child1Id,
          academicYear: "2026 – 2027",
          feeHeadId,
          amountPaise: 800_000,
          dueDate: "2026-09-01",
        }),
      }),
    );
    await feesPost(
      new NextRequest("http://localhost:3000/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: tenant.child1Id,
          idempotencyKey: `portal-fee-${Date.now()}`,
          paymentType: "PARTIAL",
          amountPaise: 500_000,
          paymentDate: todayIso,
          paymentMode: "UPI",
          feeHeadLabel: "Term 1 Tuition",
        }),
      }),
    );

    // 4. Student Portal loads School Info, Timetable, Published Exam Schedule & Results, and Fee Receipts!
    const stuRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.student1Cookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(stuRes.status).toBe(200);
    const stuData = (await stuRes.json()).data;
    expect(stuData.linked).toBe(true);
    expect(stuData.schoolInfo.name).toBe(tenant.school.name);
    expect(stuData.timetableSlots).toHaveLength(1);
    expect(stuData.publishedExamSchedules).toHaveLength(1);
    expect(stuData.examResults[0]).toMatchObject({ subject: "Mathematics", marksObtained: 94 });
    expect(stuData.feeSummary).toMatchObject({
      totalFeePaise: 800_000,
      paidPaise: 500_000,
      outstandingPaise: 300_000,
    });
    expect(stuData.feeSummary.recentReceipts[0].receiptNumber).toMatch(/^REC-\d{4}-0001$/);
    expect(stuData.feeSummary.feeStructures).toHaveLength(1);
    expect(stuData.feeSummary.feeStructures[0]).toMatchObject({
      name: "Class V Annual Fee Plan",
      className: "Class V",
      totalAmountPaise: 800_000,
    });

    // Parent switching to child1 also receives Class V Fee Structure (even without studentId query on child1)
    const parentChild1Res = await portalGet(
      new NextRequest(`http://localhost:3000/api/school/portals/parent?studentId=${tenant.child1Id}`, {
        headers: { cookie: tenant.parentCookie },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    const parentChild1Data = (await parentChild1Res.json()).data;
    expect(parentChild1Data.feeSummary.feeStructures).toHaveLength(1);
    expect(parentChild1Data.feeSummary.feeStructures[0].name).toBe("Class V Annual Fee Plan");

    // 5. Parent Portal shows BOTH linked children & switches cleanly; ignores unlinked studentId
    const parentRes = await portalGet(
      new NextRequest(`http://localhost:3000/api/school/portals/parent?studentId=${tenant.child2Id}`, {
        headers: { cookie: tenant.parentCookie },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(parentRes.status).toBe(200);
    const parentData = (await parentRes.json()).data;
    expect(parentData.children).toHaveLength(2);
    expect(parentData.selectedChild.id).toBe(tenant.child2Id);
    expect(Array.isArray(parentData.subjects)).toBe(true);

    const parentSafeRes = await portalGet(
      new NextRequest(
        `http://localhost:3000/api/school/portals/parent?studentId=${tenant.unlinkedChildId}`,
        { headers: { cookie: tenant.parentCookie } },
      ),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    const parentSafeData = (await parentSafeRes.json()).data;
    expect(parentSafeData.selectedChild.id).not.toBe(tenant.unlinkedChildId);

    // 6. Student Helpdesk Request Entry + Ownership check + Admin Resolution + Read Notifications
    const badTicket = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          action: "CREATE_HELPDESK_REQUEST",
          studentId: tenant.unlinkedChildId,
          category: "FEES",
          subject: "Attempt access peer",
          message: "Trying to submit for peer",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(badTicket.status).toBe(403);

    const ticketRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          action: "CREATE_HELPDESK_REQUEST",
          studentId: tenant.child1Id,
          category: "FEES",
          subject: "Receipt copy request",
          message: "Please confirm transaction UTR reference on receipt.",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(ticketRes.status).toBe(201);
    const { ticket } = await ticketRes.json();

    // Student cannot resolve their own ticket
    const stuUpdate = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          action: "UPDATE_HELPDESK_STATUS",
          requestId: ticket.id,
          status: "RESOLVED",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(stuUpdate.status).toBe(403);

    // Admin resolves ticket & pushes notification -> Student reads notifications
    const adminResolve = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_HELPDESK_STATUS",
          requestId: ticket.id,
          status: "RESOLVED",
          replyNote: "UTR verified and updated in ledger.",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(adminResolve.status).toBe(200);

    await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({ action: "MARK_NOTIFICATION_READ", notificationId: "ALL" }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );

    const updatedFeedRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.student1Cookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    const updatedFeed = (await updatedFeedRes.json()).data;
    expect(updatedFeed.helpdeskRequests[0].status).toBe("RESOLVED");
    expect(updatedFeed.notifications.every((n: { isRead: boolean }) => n.isRead)).toBe(true);
  });

  it("supports end-to-end student leave application, ward isolation, approval, and cancellation", async () => {
    const tenant = await seedPortalTenant("leave");
    const otherTenant = await seedPortalTenant("leave-other");

    // 1. Parent submits a leave application with attachment for linked child1
    const submitRes = await leavePost(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          studentId: tenant.child1Id,
          leaveType: "Medical Leave",
          fromDate: "2026-12-18",
          toDate: "2026-12-19",
          reason: "High fever and physician advised two days of rest.",
          attachmentName: "doctor-note.pdf",
          attachmentMimeType: "application/pdf",
          attachmentSizeBytes: 24500,
        }),
      }),
    );
    expect(submitRes.status).toBe(201);
    const submitJson = await submitRes.json();
    expect(submitJson.success).toBe(true);
    expect(submitJson.application.studentId).toBe(tenant.child1Id);
    expect(submitJson.application.daysCount).toBe(2);
    expect(submitJson.application.status).toBe("PENDING");
    expect(submitJson.application.attachmentName).toBe("doctor-note.pdf");
    const firstLeaveId = String(submitJson.application.id);

    // 2. Parent cannot submit leave for an unlinked child
    const unlinkedRes = await leavePost(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          studentId: tenant.unlinkedChildId,
          leaveType: "Casual Leave",
          fromDate: "2026-12-20",
          toDate: "2026-12-20",
          reason: "Unauthorized ward test",
        }),
      }),
    );
    expect(unlinkedRes.status).toBe(403);

    // 3. Ward-scoped GET returns child1 leave only for child1, not child2
    const listChild1Res = await leaveGet(
      new NextRequest(`http://localhost:3000/api/mobile/leave?studentId=${tenant.child1Id}`, {
        headers: { cookie: tenant.parentCookie },
      }),
    );
    expect(listChild1Res.status).toBe(200);
    const listChild1 = await listChild1Res.json();
    expect(listChild1.applications.length).toBe(1);
    expect(listChild1.applications[0].id).toBe(firstLeaveId);

    const listChild2Res = await leaveGet(
      new NextRequest(`http://localhost:3000/api/mobile/leave?studentId=${tenant.child2Id}`, {
        headers: { cookie: tenant.parentCookie },
      }),
    );
    expect(listChild2Res.status).toBe(200);
    expect((await listChild2Res.json()).applications.length).toBe(0);

    // 4. Student submits a second leave request via portal action and Admin approves it
    const stuSubmitRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.student1Cookie },
        body: JSON.stringify({
          action: "SUBMIT_STUDENT_LEAVE_REQUEST",
          leaveType: "Family Event",
          startDate: "2026-12-22",
          endDate: "2026-12-22",
          reason: "Attending family wedding out of town.",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(stuSubmitRes.status).toBe(201);
    const secondLeaveId = String((await stuSubmitRes.json()).leaveRequest.id);

    // Parent cannot approve leave (403)
    const parentApproveAttempt = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/parent", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId: secondLeaveId,
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(parentApproveAttempt.status).toBe(403);

    // Other-school admin cannot review this tenant's leave (403)
    const crossAdminAttempt = await portalPost(
      new NextRequest(`http://localhost:3000/api/school/portals/parent?schoolId=${tenant.school.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otherTenant.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId: secondLeaveId,
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(crossAdminAttempt.status).toBe(403);

    // School admin approves secondLeaveId and Parent cancels firstLeaveId
    const adminApprove = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId: secondLeaveId,
          status: "APPROVED",
          reviewerNote: "Approved by coordinator.",
        }),
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(adminApprove.status).toBe(200);
    expect((await adminApprove.json()).leaveRequest.status).toBe("APPROVED");

    const cancelRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/parent", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          action: "CANCEL_STUDENT_LEAVE_REQUEST",
          requestId: firstLeaveId,
        }),
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).leaveRequest.status).toBe("CANCELLED");

    // 5. Parent portal feed reflects both leaveRequests accurately
    const parentFeedRes = await portalGet(
      new NextRequest(`http://localhost:3000/api/school/portals/parent?studentId=${tenant.child1Id}`, {
        headers: { cookie: tenant.parentCookie },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(parentFeedRes.status).toBe(200);
    const parentFeed = (await parentFeedRes.json()).data;
    expect(Array.isArray(parentFeed.leaveRequests)).toBe(true);
    const statusesById = Object.fromEntries(
      parentFeed.leaveRequests.map((r: { id: string; status: string }) => [r.id, r.status]),
    );
    expect(statusesById[firstLeaveId]).toBe("CANCELLED");
    expect(statusesById[secondLeaveId]).toBe("APPROVED");

    // 6. School Admin sees all school leave requests and can reject via PATCH /api/mobile/leave
    const thirdRes = await leavePost(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          studentId: tenant.child2Id,
          leaveType: "Personal Leave",
          fromDate: "2026-12-26",
          toDate: "2026-12-27",
          reason: "Short outstation travel during exam prep week.",
        }),
      }),
    );
    expect(thirdRes.status).toBe(201);
    const thirdLeaveId = String((await thirdRes.json()).application.id);

    const adminListRes = await leaveGet(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    expect(adminListRes.status).toBe(200);
    const adminApps = (await adminListRes.json()).applications as Array<{ id: string }>;
    expect(adminApps.length).toBe(3);

    const otherAdminListRes = await leaveGet(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        headers: { cookie: otherTenant.adminCookie },
      }),
    );
    expect(otherAdminListRes.status).toBe(200);
    expect((await otherAdminListRes.json()).applications.length).toBe(0);

    const rejectRes = await leavePatch(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REJECT",
          requestId: thirdLeaveId,
          reviewerNote: "Unit tests scheduled on those dates.",
        }),
      }),
    );
    expect(rejectRes.status).toBe(200);
    const rejectedApp = (await rejectRes.json()).application;
    expect(rejectedApp.status).toBe("REJECTED");
    expect(rejectedApp.reviewerNote).toBe("Unit tests scheduled on those dates.");
  });
});
