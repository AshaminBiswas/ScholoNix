import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as featureEngineGet, PATCH as featureEnginePatch } from "@/app/api/platform/feature-engine/route";
import { GET as portalApiGet } from "@/app/api/school/portals/[portal]/route";
import { GET as studentsApiGet, POST as studentsApiPost } from "@/app/api/school/students/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { resetPlatformPlansMemoryForTests } from "@/server/platform/platform-plans-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { normalizePlanTier } from "@/modules/platform/feature-engine";
import { buildPortalPath, resolvePrimaryPortalForRole } from "@/modules/school/portals";

async function seedTenantWithUsers(plan: "ESSENTIAL" | "PROFESSIONAL" | "ENTERPRISE" | "CUSTOM") {
  const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "8!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: adminUser } = await authRepository.createUserWithSchool({
    school: {
      name: `Product Structure Academy ${suffix}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `PSA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
      plan,
      planCode: plan.toLowerCase(),
      maxStudentsLimit: 10,
      maxStaffLimit: 5,
      maxTeachersLimit: 5,
    },
    user: {
      name: `Admin ${suffix}`,
      email: `admin-${suffix}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const makeRoleUser = async (role: "TEACHER" | "PARENT" | "STUDENT") => {
    const email = `${role.toLowerCase()}-${suffix}@scholonix.example`;
    const phone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
    const u = await platformRepository.createSchoolUser(school.id, {
      name: `${role} ${suffix}`,
      email,
      phone,
      password,
      role,
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });
    const fullUser = await authRepository.findUserById(u.id);
    const session = await sessionService.createSession({ ...fullUser!, school });
    return {
      user: u,
      email,
      password,
      cookieHeader: `${getSessionCookieName()}=${session.token}`,
    };
  };

  const { user: superAdmin } = await authRepository.createUserWithSchool({
    school: {
      name: `Platform Seed ${suffix}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `PL-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
    },
    user: {
      name: `Platform Super ${suffix}`,
      email: `super-${suffix}@scholonix.example`,
      phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "PLATFORM_SUPER_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const superSession = await sessionService.createSession(superAdmin);
  const adminSession = await sessionService.createSession({ ...adminUser, school });

  return {
    school,
    password,
    superAdminCookie: `${getSessionCookieName()}=${superSession.token}`,
    adminCookie: `${getSessionCookieName()}=${adminSession.token}`,
    teacher: await makeRoleUser("TEACHER"),
    parent: await makeRoleUser("PARENT"),
    student: await makeRoleUser("STUDENT"),
  };
}

describe("Product Structure: Plan Engine, Feature Engine, 4 Portals & 3-Layer Security", () => {
  beforeEach(() => {
    resetPlatformPlansMemoryForTests();
  });

  it("maps legacy STARTER tier to ESSENTIAL cleanly and resolves portal defaults per role", () => {
    expect(normalizePlanTier("STARTER")).toBe("ESSENTIAL");
    expect(normalizePlanTier("essential")).toBe("ESSENTIAL");
    expect(normalizePlanTier("custom")).toBe("CUSTOM");

    expect(buildPortalPath("sc_abc", resolvePrimaryPortalForRole("STUDENT"))).toBe("/sc_abc/student");
    expect(buildPortalPath("sc_abc", resolvePrimaryPortalForRole("PARENT"))).toBe("/sc_abc/parent");
    expect(buildPortalPath("sc_abc", resolvePrimaryPortalForRole("GUARDIAN"))).toBe("/sc_abc/parent");
    expect(buildPortalPath("sc_abc", resolvePrimaryPortalForRole("TEACHER"))).toBe("/sc_abc/teacher");
    expect(buildPortalPath("sc_abc", resolvePrimaryPortalForRole("SCHOOL_ADMIN"))).toBe("/sc_abc");
  });

  it("enforces Feature Engine entitlements (Essential includes Starter Portals, locks Enterprise API, and Custom overrides unlock it)", async () => {
    const essentialTenant = await seedTenantWithUsers("ESSENTIAL");

    // Starter/Essential plan now entitles Student & Parent Portals
    const starterStudentRes = await portalApiGet(
      new NextRequest("http://localhost/api/school/portals/student", {
        headers: { cookie: essentialTenant.student.cookieHeader },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(starterStudentRes.status).toBe(200);

    const starterEntRes = await portalApiGet(
      new NextRequest("http://localhost/api/school/portals/entitlements", {
        headers: { cookie: essentialTenant.adminCookie },
      }),
      { params: Promise.resolve({ portal: "entitlements" }) },
    );
    expect(starterEntRes.status).toBe(200);
    const starterEntJson = await starterEntRes.json();
    expect(starterEntJson.entitlements.modules.portalStudent).toBe(true);
    expect(starterEntJson.entitlements.modules.portalParent).toBe(true);
    expect(starterEntJson.entitlements.modules.apiAccess).toBe(false);

    // Company Admin upgrades/overrides tenant to CUSTOM with Enterprise API unlocked
    const feSnapRes = await featureEngineGet(
      new NextRequest("http://localhost/api/platform/feature-engine", {
        headers: { cookie: essentialTenant.superAdminCookie },
      }),
    );
    expect(feSnapRes.status).toBe(200);
    const feSnapJson = await feSnapRes.json();
    expect(feSnapJson.plans.map((p: { code: string }) => p.code)).toEqual(
      expect.arrayContaining(["essential", "professional", "enterprise", "custom"]),
    );

    const overrideRes = await featureEnginePatch(
      new NextRequest("http://localhost/api/platform/feature-engine", {
        method: "PATCH",
        headers: {
          cookie: essentialTenant.superAdminCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "update_school_entitlements",
          schoolId: essentialTenant.school.id,
          plan: "CUSTOM",
          planCode: "custom",
          maxStudentsLimit: 1200,
          featureOverrides: {
            apiAccess: true,
          },
          notes: "Bespoke Custom upgrade",
        }),
      }),
    );
    expect(overrideRes.status).toBe(200);

    const updatedEntRes = await portalApiGet(
      new NextRequest("http://localhost/api/school/portals/entitlements", {
        headers: { cookie: essentialTenant.adminCookie },
      }),
      { params: Promise.resolve({ portal: "entitlements" }) },
    );
    const updatedEntJson = await updatedEntRes.json();
    expect(updatedEntJson.entitlements.modules.apiAccess).toBe(true);
  });

  it("enforces Role & Portal Isolation, Login portal redirect, and Tenant Quotas", async () => {
    const proTenant = await seedTenantWithUsers("PROFESSIONAL");
    const otherTenant = await seedTenantWithUsers("PROFESSIONAL");

    // 1. Login returns role-specific portal URL
    const studentLoginRes = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: proTenant.student.email,
          password: proTenant.password,
          schoolSlug: proTenant.school.slug,
        }),
      }),
    );
    expect(studentLoginRes.status).toBe(200);
    const studentLoginJson = await studentLoginRes.json();
    expect(studentLoginJson.data.redirectTo).toBe(`/${proTenant.school.slug}/student`);

    // 2. Role & Portal Boundary: STUDENT cannot query School Admin /api/school/students or Parent Portal API
    const studentHitsAdminStudents = await studentsApiGet(
      new NextRequest("http://localhost/api/school/students", {
        headers: { cookie: proTenant.student.cookieHeader },
      }),
    );
    expect(studentHitsAdminStudents.status).toBe(403);

    const studentHitsParentPortal = await portalApiGet(
      new NextRequest("http://localhost/api/school/portals/parent", {
        headers: { cookie: proTenant.student.cookieHeader },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(studentHitsParentPortal.status).toBe(403);

    // 3. Cross-tenant isolation: Teacher/Admin in Tenant A cannot query Tenant B
    const crossTenantRes = await portalApiGet(
      new NextRequest(
        `http://localhost/api/school/portals/teacher?schoolId=${otherTenant.school.id}`,
        { headers: { cookie: proTenant.teacher.cookieHeader } },
      ),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(crossTenantRes.status).toBe(403);
    const crossJson = await crossTenantRes.json();
    expect(crossJson.error.code).toBe("TENANT_MISMATCH");

    // 4. Quota Limit enforcement: Exceeding maxStudents triggers QUOTA_EXCEEDED
    await expect(
      entitlementService.assertQuotaAvailable(proTenant.school.id, "maxStudents", 10, 1, {
        role: "SCHOOL_ADMIN",
      }),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", statusCode: 403 });

    // 5. School Admin can invoke POST /api/school/students cleanly while under quota
    const validStudentPost = await studentsApiPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: {
          cookie: proTenant.adminCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          studentName: "Riya Synthetic",
          gender: "Female",
          grade: "Grade 5",
          section: "A",
          academicYear: "2026 - 2027",
          guardianName: "Sanjay Synthetic",
          guardianPhone: "+919800112233",
        }),
      }),
    );
    expect(validStudentPost.status).toBe(201);
  });
});
