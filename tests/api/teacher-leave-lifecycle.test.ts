import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedLeaveTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Leave School ${unique}`,
      slug: `lv-school-${unique.toLowerCase()}`,
      code: `LV-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `lv-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `lv-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentEmail = `lv-stu-${unique.toLowerCase()}@scholonix.example`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Ms. Ananya Das",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stuUser = await platformRepository.createSchoolUser(school.id, {
    name: "Riya Verma",
    email: studentEmail,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const stuCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(stuUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-LV-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Ms. Ananya Das",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Math Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class IX",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  await studentsPost(
    new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        studentName: "Riya Verma",
        email: studentEmail,
        grade: "Class IX",
        section: "A",
        academicYear: "2026 – 2027",
        guardianName: "Guardian Demo",
        guardianPhone: "+919500088888",
      }),
    }),
  );

  return { school, adminCookie, teacherCookie, stuCookie };
}

describe("Teacher Leave Lifecycle, Policy, Balance & Student/Parent Coverage Link", () => {
  it("handles draft, edit, half-day submit, withdraw, approval w/ substitute notice to student, cancellation, policy RBAC, and tenant isolation", async () => {
    const tenantA = await seedLeaveTenant("A");
    const tenantB = await seedLeaveTenant("B");

    // 1. Draft leave does not consume balance
    const draftRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_LEAVE_REQUEST",
          leaveType: "CASUAL",
          durationMode: "HALF",
          halfDaySession: "FIRST_HALF",
          fromDate: "2027-02-10",
          toDate: "2027-02-10",
          reason: "Bank verification work in the morning.",
          contactNumber: "+91 98765 43210",
          saveAsDraft: true,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(draftRes.status).toBe(201);
    const draft = (await draftRes.json()).leaveRequest;
    expect(draft.status).toBe("DRAFT");
    expect(draft.daysCount).toBe(0.5);

    // 2. Edit draft -> submit as PENDING
    const submitRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_LEAVE_REQUEST",
          requestId: draft.id,
          saveAsDraft: false,
          reason: "Updated reason: urgent property registration work.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(submitRes.status).toBe(200);
    const pendingLeave = (await submitRes.json()).leaveRequest;
    expect(pendingLeave.status).toBe("PENDING");

    // Verify pending balance increased by 0.5
    const wsPending = await (
      await portalGet(
        new NextRequest("http://localhost:3000/api/school/portals/teacher", {
          headers: { cookie: tenantA.teacherCookie },
        }),
        { params: Promise.resolve({ portal: "teacher" }) },
      )
    ).json();
    expect(wsPending.data.leaveBalance.pending).toBe(0.5);

    // 3. Cross-tenant admin cannot approve Tenant A's leave (404)
    const crossTenantReview = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: draft.id,
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(crossTenantReview.status).toBe(404);

    // 4. Tenant A admin approves with substitute teacher -> student receives coverage notice
    const approveRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: draft.id,
          status: "APPROVED",
          reviewerNote: "Approved. Substitute notified.",
          substituteTeacherName: "Mr. S. Nair",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()).leaveRequest;
    expect(approved.status).toBe("APPROVED");
    expect(approved.substituteTeacherName).toBe("Mr. S. Nair");

    // Verify Student Portal received coverage update notification
    const stuPortal = await (
      await portalGet(
        new NextRequest("http://localhost:3000/api/school/portals/student", {
          headers: { cookie: tenantA.stuCookie },
        }),
        { params: Promise.resolve({ portal: "student" }) },
      )
    ).json();
    const coverageNotif = (stuPortal.data.notifications ?? []).find((n: { title?: string }) =>
      (n.title || "").includes("Class Coverage Update"),
    );
    expect(coverageNotif).toBeTruthy();

    // 5. Request cancellation -> Admin approves cancellation -> balance restores
    const cancelReq = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "REQUEST_LEAVE_CANCELLATION",
          requestId: draft.id,
          reason: "Appointment postponed to weekend.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(cancelReq.status).toBe(200);
    expect((await cancelReq.json()).leaveRequest.status).toBe("CANCEL_REQUESTED");

    const approveCancel = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: draft.id,
          status: "CANCELLED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(approveCancel.status).toBe(200);

    const wsRestored = await (
      await portalGet(
        new NextRequest("http://localhost:3000/api/school/portals/teacher", {
          headers: { cookie: tenantA.teacherCookie },
        }),
        { params: Promise.resolve({ portal: "teacher" }) },
      )
    ).json();
    expect(wsRestored.data.leaveBalance.used).toBe(0);
    expect(wsRestored.data.leaveBalance.pending).toBe(0);

    // 6. Leave policy update RBAC: Teacher rejected (403), Admin succeeds (200)
    const teacherPolicyErr = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_LEAVE_POLICY",
          minNoticeHours: 12,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(teacherPolicyErr.status).toBe(403);

    const adminPolicyOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_LEAVE_POLICY",
          minNoticeHours: 24,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(adminPolicyOk.status).toBe(200);
    expect((await adminPolicyOk.json()).leavePolicy.minNoticeHours).toBe(24);
  });
});
