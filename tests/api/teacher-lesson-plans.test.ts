import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedLessonPlanTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `LP School ${unique}`,
      slug: `lp-eco-${unique.toLowerCase()}`,
      code: `LP-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `lp-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `lp-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Ananya Das",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-LP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Ananya Das",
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

  return { school, adminCookie, teacherCookie };
}

describe("Teacher Lesson Plans Lifecycle, Templates, Class Scope & Tenant Isolation", () => {
  it("creates, edits, updates status, exposes templates, blocks unassigned classes & cross-tenant access, and deletes cleanly", async () => {
    const tenantA = await seedLessonPlanTenant("A");
    const tenantB = await seedLessonPlanTenant("B");

    // 1. Create Draft lesson plan for assigned Class IX-A
    const createRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_LESSON_PLAN",
          academicYear: "2026-2027",
          className: "Class IX",
          sectionName: "A",
          subjectName: "Mathematics",
          chapter: "Trigonometry",
          topicTitle: "Trigonometry – Introduction",
          plannedDate: "2027-01-22",
          periodsCount: 2,
          teachingMethod: "5E Inquiry",
          objectives: ["Identify right-triangle sides", "Define sine, cosine, tangent"],
          resources: "Geometry kit, Practice sheet",
          timeline: [
            { label: "Warm-up", durationMins: 15 },
            { label: "Ratio Derivation", durationMins: 35 },
          ],
          status: "DRAFT",
          templateKey: "5e-inquiry",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { lessonPlan: { id: string; status: string } };
    expect(created.lessonPlan.status).toBe("DRAFT");
    const planId = created.lessonPlan.id;

    // 2. Block unassigned class (Class XII-C -> 403)
    const unassignedRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_LESSON_PLAN",
          className: "Class XII",
          sectionName: "C",
          subjectName: "Mathematics",
          chapter: "Calculus",
          topicTitle: "Limits Intro",
          plannedDate: "2027-01-25",
          periodsCount: 1,
          status: "PENDING",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(unassignedRes.status).toBe(403);

    // 3. Update status to COMPLETED
    const statusRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_LESSON_PLAN_STATUS",
          planId,
          status: "COMPLETED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(statusRes.status).toBe(200);
    const updated = (await statusRes.json()) as { lessonPlan: { status: string } };
    expect(updated.lessonPlan.status).toBe("COMPLETED");

    // 4. Verify portal returns plan & default templates
    const portalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantA.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalRes.status).toBe(200);
    const portalJson = (await portalRes.json()) as {
      data: {
        lessonPlans: Array<{ id: string; status: string }>;
        lessonPlanTemplates: Array<{ key: string }>;
      };
    };
    expect(portalJson.data.lessonPlans.some((p) => p.id === planId && p.status === "COMPLETED")).toBe(true);
    expect(portalJson.data.lessonPlanTemplates.length).toBeGreaterThanOrEqual(3);

    // 5. Cross-tenant delete blocked (404)
    const crossDel = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_LESSON_PLAN",
          planId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(crossDel.status).toBe(404);

    // 6. Owner deletes cleanly
    const delRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_LESSON_PLAN",
          planId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(delRes.status).toBe(200);
  });
});
