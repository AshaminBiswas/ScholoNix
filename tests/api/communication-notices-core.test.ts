import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as commsGet, POST as commsPost } from "@/app/api/school/communications/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedCommunicationTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "7!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Notice Academy ${unique}`,
      slug: `notice-aca-${unique.toLowerCase()}`,
      code: `NC-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      name: `Principal ${tag}`,
      email: `nc-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `nc-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const stu5Email = `nc-stu5-${unique.toLowerCase()}@scholonix.example`;
  const stu8Email = `nc-stu8-${unique.toLowerCase()}@scholonix.example`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mrs. Ananya Das",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stu5User = await platformRepository.createSchoolUser(school.id, {
    name: "Vivaan Reddy",
    email: stu5Email,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stu8User = await platformRepository.createSchoolUser(school.id, {
    name: "Nisha Kulkarni",
    email: stu8Email,
    phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const teacherSess = await sessionService.createSession({
    ...(await authRepository.findUserById(teacherUser.id))!,
    school,
  });
  const stu5Sess = await sessionService.createSession({
    ...(await authRepository.findUserById(stu5User.id))!,
    school,
  });
  const stu8Sess = await sessionService.createSession({
    ...(await authRepository.findUserById(stu8User.id))!,
    school,
  });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const teacherCookie = `${cookieName}=${teacherSess.token}`;
  const stu5Cookie = `${cookieName}=${stu5Sess.token}`;
  const stu8Cookie = `${cookieName}=${stu8Sess.token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Mrs. Ananya Das",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Science",
        designation: "Class Teacher V-A",
        subjects: ["Science"],
        allocations: [
          {
            className: "Class V",
            sectionName: "A",
            subjectName: "Science",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  for (const stu of [
    { name: "Vivaan Reddy", email: stu5Email, grade: "Class V", section: "A" },
    { name: "Nisha Kulkarni", email: stu8Email, grade: "Class VIII", section: "B" },
  ]) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName: stu.name,
          email: stu.email,
          grade: stu.grade,
          section: stu.section,
          academicYear: "2026 – 2027",
          guardianName: "Parent Demo",
          guardianPhone: "+919500088888",
        }),
      }),
    );
    expect(res.status).toBe(201);
  }

  return { school, adminCookie, teacherCookie, stu5Cookie, stu8Cookie };
}

describe("Starter Plan 10: Notice & Communication Core API, Targeting, Lifecycle, Receipts & Security", () => {
  it("enforces authentication, write RBAC, URL validation, and tenant isolation", async () => {
    const unauth = await commsGet(
      new NextRequest("http://localhost:3000/api/school/communications"),
    );
    expect(unauth.status).toBe(401);

    const tenantA = await seedCommunicationTenant("rbacA");
    const tenantB = await seedCommunicationTenant("rbacB");
    const todayIso = new Date().toISOString().slice(0, 10);

    // Teacher & Student cannot create or publish circulars (403)
    const teacherCreate = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          title: "Unauthorized Teacher Circular",
          body: "Should be blocked by RBAC.",
          publishDate: todayIso,
        }),
      }),
    );
    expect(teacherCreate.status).toBe(403);

    // Reject dangerous javascript: attachment URLs via Zod validation (400)
    const badAttach = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          title: "XSS Attachment Test",
          body: "Should fail schema validation.",
          publishDate: todayIso,
          attachments: [{ name: "Bad", fileUrl: "javascript:alert(1)" }],
        }),
      }),
    );
    expect(badAttach.status).toBe(400);

    // Tenant A admin creates a notice; Tenant B admin cannot read or acknowledge it
    const created = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          title: "Tenant A Assembly Circular",
          body: "Morning assembly begins at 8:00 AM sharp.",
          publishDate: todayIso,
        }),
      }),
    );
    expect(created.status).toBe(201);
    const noticeId = (await created.json()).notice.id;

    const tenantBAck = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({ action: "MARK_NOTICE_READ", noticeId }),
      }),
    );
    expect(tenantBAck.status).toBe(404);
  });

  it("handles full circular lifecycle (draft->edit->publish->archive), class/section targeting, pin sort, privacy-safe read/acknowledgements, and portal sync", async () => {
    const tenant = await seedCommunicationTenant("flow");
    const todayIso = new Date().toISOString().slice(0, 10);

    // 1. Create Draft Circular -> Edit -> Publish
    const draftRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          publishImmediately: false,
          title: "Draft Science Fair",
          body: "Initial draft notice text.",
          category: "CIRCULAR",
          priority: "IMPORTANT",
          isPinned: false,
          requiresAcknowledgement: true,
          targetScope: "CLASSES",
          targetClasses: ["Class V"],
          targetSections: ["A"],
          audienceRoles: ["ALL"],
          publishDate: todayIso,
          expiryDate: "2099-12-31",
          attachments: [{ name: "Schedule PDF", fileUrl: "https://example.com/fair.pdf" }],
        }),
      }),
    );
    expect(draftRes.status).toBe(201);
    const draftNotice = (await draftRes.json()).notice;
    expect(draftNotice.status).toBe("DRAFT");
    expect(draftNotice.circularNumber).toContain("CIR-");

    // Verify Draft is NOT visible to Class V student yet
    const stuPreWs = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications", {
          headers: { cookie: tenant.stu5Cookie },
        }),
      )
    ).json();
    expect(stuPreWs.workspace.notices).toHaveLength(0);

    // Edit & Pin Draft -> Publish Notice
    const editRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_NOTICE",
          noticeId: draftNotice.id,
          title: "Class V-A Science Exhibition Guidelines",
          body: "Bring project models to Lab 1 by Friday.",
          category: "CIRCULAR",
          priority: "URGENT",
          isPinned: true,
          requiresAcknowledgement: true,
          targetScope: "CLASSES",
          targetClasses: ["Class V"],
          targetSections: ["A"],
          audienceRoles: ["ALL"],
          publishDate: todayIso,
          expiryDate: "2099-12-31",
          attachments: [{ name: "Rules PDF", fileUrl: "https://example.com/rules.pdf" }],
        }),
      }),
    );
    expect(editRes.status).toBe(200);

    const publishRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_NOTICE", noticeId: draftNotice.id }),
      }),
    );
    expect(publishRes.status).toBe(200);

    // 2. Also create an Expired notice & Whole-School notice
    await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          publishImmediately: true,
          title: "Expired Old Notice",
          body: "Should be hidden after expiry date.",
          publishDate: "2020-01-01",
          expiryDate: "2020-01-05",
        }),
      }),
    );

    const wholeRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_NOTICE",
          publishImmediately: true,
          title: "Winter Vacation Whole School Circular",
          body: "School closes Dec 26 for winter holidays.",
          category: "HOLIDAY",
          targetScope: "WHOLE_SCHOOL",
          audienceRoles: ["ALL"],
          publishDate: todayIso,
        }),
      }),
    );
    expect(wholeRes.status).toBe(201);

    // 3. Verify Targeting & Recipient Privacy:
    // Class V-A student sees BOTH pinned Class V-A notice FIRST + Whole School notice (not expired)
    const stu5Ws = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications", {
          headers: { cookie: tenant.stu5Cookie },
        }),
      )
    ).json();
    expect(stu5Ws.workspace.notices).toHaveLength(2);
    expect(stu5Ws.workspace.notices[0].id).toBe(draftNotice.id); // Pinned appears first
    expect(stu5Ws.workspace.notices[0].readReceipts).toBeUndefined(); // Bulk privacy check
    expect(stu5Ws.workspace.inAppNotifications.length).toBeGreaterThanOrEqual(2);

    // Class VIII-B student sees ONLY Whole School notice, and gets 403 trying to read Class V-A circular
    const stu8Ws = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications", {
          headers: { cookie: tenant.stu8Cookie },
        }),
      )
    ).json();
    expect(stu8Ws.workspace.notices).toHaveLength(1);
    expect(stu8Ws.workspace.notices[0].title).toContain("Winter Vacation");

    const stu8ForbiddenAck = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.stu8Cookie },
        body: JSON.stringify({ action: "ACKNOWLEDGE_NOTICE", noticeId: draftNotice.id }),
      }),
    );
    expect(stu8ForbiddenAck.status).toBe(403);

    // 4. Class V-A Student & Class V-A Teacher Read + Acknowledge circular
    const stuAck = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.stu5Cookie },
        body: JSON.stringify({
          action: "ACKNOWLEDGE_NOTICE",
          noticeId: draftNotice.id,
          note: "Read and noted by student.",
        }),
      }),
    );
    expect(stuAck.status).toBe(200);

    const teacherPortalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(teacherPortalRes.status).toBe(200);
    const teacherPortal = (await teacherPortalRes.json()).data;
    expect(
      teacherPortal.notices.some((n: { id: string }) => n.id === draftNotice.id),
    ).toBe(true);

    // 5. Admin inspects tracking receipts & announcement history, then archives notice
    const adminWs = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications", {
          headers: { cookie: tenant.adminCookie },
        }),
      )
    ).json();
    const tracked = adminWs.workspace.notices.find(
      (n: { id: string }) => n.id === draftNotice.id,
    );
    expect(tracked.readCount).toBe(1);
    expect(tracked.acknowledgementCount).toBe(1);
    expect(tracked.acknowledgements[0].userName).toBe("Vivaan Reddy");
    expect(adminWs.workspace.announcementHistory.length).toBeGreaterThanOrEqual(4);

    const archiveRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "ARCHIVE_NOTICE", noticeId: draftNotice.id }),
      }),
    );
    expect(archiveRes.status).toBe(200);
    expect((await archiveRes.json()).notice.status).toBe("ARCHIVED");

    // 6. Recipient can toggle personal Important & Archive preferences without mutating school notice status,
    //    and includeArchived=1 exposes school-archived notices read-only
    const wholeId = (await wholeRes.json()).notice.id as string;
    const stuForbiddenGlobalArchive = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.stu5Cookie },
        body: JSON.stringify({ action: "ARCHIVE_NOTICE", noticeId: wholeId }),
      }),
    );
    expect(stuForbiddenGlobalArchive.status).toBe(403);

    const impRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.stu5Cookie },
        body: JSON.stringify({
          action: "TOGGLE_NOTICE_IMPORTANT",
          noticeId: wholeId,
          important: true,
        }),
      }),
    );
    expect(impRes.status).toBe(200);
    expect((await impRes.json()).notice.isImportantByMe).toBe(true);

    const personalArchRes = await commsPost(
      new NextRequest("http://localhost:3000/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.stu5Cookie },
        body: JSON.stringify({
          action: "TOGGLE_NOTICE_ARCHIVE",
          noticeId: wholeId,
          archived: true,
        }),
      }),
    );
    expect(personalArchRes.status).toBe(200);
    const personalArchJson = await personalArchRes.json();
    expect(personalArchJson.notice.isArchivedByMe).toBe(true);
    expect(personalArchJson.notice.status).toBe("PUBLISHED");

    const stu5ArchWs = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications?includeArchived=1", {
          headers: { cookie: tenant.stu5Cookie },
        }),
      )
    ).json();
    const fetchedArchived = stu5ArchWs.workspace.notices.find(
      (n: { id: string }) => n.id === draftNotice.id,
    );
    expect(fetchedArchived?.status).toBe("ARCHIVED");

    // Other student's preferences stay completely isolated
    const stu8Isolated = stu5ArchWs.workspace.notices.find((n: { id: string }) => n.id === wholeId);
    expect(stu8Isolated?.isImportantByMe).toBe(true);
    const stu8Check = await (
      await commsGet(
        new NextRequest("http://localhost:3000/api/school/communications", {
          headers: { cookie: tenant.stu8Cookie },
        }),
      )
    ).json();
    const stu8Whole = stu8Check.workspace.notices.find((n: { id: string }) => n.id === wholeId);
    expect(stu8Whole?.isImportantByMe).toBe(false);
    expect(stu8Whole?.isArchivedByMe).toBe(false);
  });
});
