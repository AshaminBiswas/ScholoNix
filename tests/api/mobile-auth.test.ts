import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { DELETE as mobileLogout, POST as mobileLogin } from "@/app/api/mobile/auth/route";
import { GET as entitlementsGet } from "@/app/api/school/entitlements/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

describe("Mobile Auth & Bearer Entitlements API (/api/mobile/auth)", () => {
  it("issues bearer token, authenticates /api/school/entitlements via Bearer header, blocks driver surface for parents, and revokes on logout", async () => {
    const unique = `mob-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral randomized test credential, never static
    const password = ["Mob", randomBytes(8).toString("hex"), "8!"].join("");
    const passwordHash = await hashPassword(password);

    const { school } = await authRepository.createUserWithSchool({
      school: {
        name: `Mobile Academy ${unique}`,
        slug: `mobile-aca-${unique.toLowerCase()}`,
        code: `MB-${randomBytes(2).toString("hex").toUpperCase()}`,
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400001",
        country: "India",
        plan: "PROFESSIONAL",
        planCode: "professional",
      },
      user: {
        name: "Mobile Principal",
        email: `mob-admin-${unique.toLowerCase()}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const parentEmail = `mob-parent-${unique.toLowerCase()}@scholonix.example`;
    const parentPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
    const parentUser = await platformRepository.createSchoolUser(school.id, {
      name: "Mobile Parent",
      email: parentEmail,
      phone: parentPhone,
      password,
      role: "PARENT",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });

    // 1. Parent cannot sign into Driver App
    const driverReject = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: parentEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "driver",
        }),
      }),
    );
    expect(driverReject.status).toBe(403);

    // 2. Wrong schoolSlug rejected with TENANT_MISMATCH (403)
    const slugReject = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: parentEmail,
          password,
          schoolSlug: "wrong-school-slug",
          appSurface: "campus",
        }),
      }),
    );
    expect(slugReject.status).toBe(403);

    // 2b. Explicit rejection of Terms & Conditions returns 400 TERMS_NOT_ACCEPTED
    const termsReject = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: parentEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "campus",
          acceptedTerms: false,
        }),
      }),
    );
    expect(termsReject.status).toBe(400);
    const termsRejectJson = await termsReject.json();
    expect(termsRejectJson.error?.code).toBe("TERMS_NOT_ACCEPTED");

    // 3. Valid Campus App login with acceptedTerms returns bearer token, entitlements & persists DB consent
    const loginRes = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: parentEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "campus",
          acceptedTerms: true,
          termsVersion: "2026-12",
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json();
    expect(loginJson.success).toBe(true);
    expect(loginJson.user.termsAcceptedVersion).toBe("2026-12");
    expect(typeof loginJson.user.termsAcceptedAt).toBe("string");
    const persistedUser = await authRepository.findUserById(parentUser.id);
    expect(persistedUser?.termsAcceptedVersion).toBe("2026-12");
    expect(persistedUser?.termsAcceptedAt).toBeTruthy();
    expect(typeof loginJson.token).toBe("string");
    expect(loginJson.entitlements.planTier).toBe("PROFESSIONAL");

    // 3b. Phone + User ID (loginId) sign-in also resolve cleanly against SaaS auth
    const phoneLoginRes = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: parentPhone,
          password,
          schoolSlug: school.slug,
          appSurface: "campus",
        }),
      }),
    );
    expect(phoneLoginRes.status).toBe(200);

    const parentRecord = await authRepository.findUserById(parentUser.id);
    const loginIdToTest =
      (loginJson.user as { loginId?: string | null })?.loginId || parentRecord?.loginId;
    if (loginIdToTest) {
      const uidLoginRes = await mobileLogin(
        new NextRequest("http://localhost/api/mobile/auth", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            identifier: loginIdToTest,
            password,
            schoolSlug: school.slug,
            appSurface: "campus",
          }),
        }),
      );
      expect(uidLoginRes.status).toBe(200);
    }

    // 4. Bearer token authenticates /api/school/entitlements without cookies
    const entRes = await entitlementsGet(
      new NextRequest("http://localhost/api/school/entitlements", {
        headers: { authorization: `Bearer ${loginJson.token}` },
      }),
    );
    expect(entRes.status).toBe(200);
    const entJson = await entRes.json();
    expect(entJson.schoolId).toBe(school.id);

    // 5. Teacher & Driver sign into unified "driver" surface and are rejected on "campus"
    const teacherEmail = `mob-teacher-${unique.toLowerCase()}@scholonix.example`;
    const teacherPhone = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    await platformRepository.createSchoolUser(school.id, {
      name: "Mobile Teacher",
      email: teacherEmail,
      phone: teacherPhone,
      password,
      role: "TEACHER",
      status: "ACTIVE",
      emailVerified: true,
    });

    const teacherCampusReject = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: teacherEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "campus",
        }),
      }),
    );
    expect(teacherCampusReject.status).toBe(403);
    const teacherCampusJson = await teacherCampusReject.json();
    expect(teacherCampusJson.error?.code).toBe("PORTAL_ACCESS_DENIED");

    const teacherUnifiedOk = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: teacherEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "driver",
          acceptedTerms: true,
        }),
      }),
    );
    expect(teacherUnifiedOk.status).toBe(200);
    const teacherUnifiedJson = await teacherUnifiedOk.json();
    expect(teacherUnifiedJson.user.role).toBe("TEACHER");
    expect(typeof teacherUnifiedJson.token).toBe("string");

    const driverEmail = `mob-driver-${unique.toLowerCase()}@scholonix.example`;
    const driverPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
    await platformRepository.createSchoolUser(school.id, {
      name: "Mobile Driver",
      email: driverEmail,
      phone: driverPhone,
      password,
      role: "DRIVER" as unknown as "STAFF",
      status: "ACTIVE",
      emailVerified: true,
    });

    const driverCampusReject = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: driverEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "campus",
        }),
      }),
    );
    expect(driverCampusReject.status).toBe(403);

    const driverUnifiedOk = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: driverEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "driver",
          acceptedTerms: true,
        }),
      }),
    );
    expect(driverUnifiedOk.status).toBe(200);

    // 6. Logout revokes bearer token
    const logoutRes = await mobileLogout(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "DELETE",
        headers: { authorization: `Bearer ${loginJson.token}` },
      }),
    );
    expect(logoutRes.status).toBe(200);

    const postLogout = await entitlementsGet(
      new NextRequest("http://localhost/api/school/entitlements", {
        headers: { authorization: `Bearer ${loginJson.token}` },
      }),
    );
    expect(postLogout.status).toBe(401);
  });

  it("allows 35+ distinct accounts from a shared school WiFi IP while still rate-limiting brute force on a single account", async () => {
    const sharedIp = "203.0.113.55";
    const dummyPass = ["Try", randomBytes(6).toString("hex"), "1!"].join("");

    // 35 different accounts on the same NAT IP must not hit the old 30/5min IP cap
    for (let i = 0; i < 35; i += 1) {
      const res = await mobileLogin(
        new NextRequest("http://localhost/api/mobile/auth", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": sharedIp,
          },
          body: JSON.stringify({
            identifier: `wifi-student-${i}-${Date.now()}@scholonix.example`,
            password: dummyPass,
            appSurface: "campus",
          }),
        }),
      );
      expect(res.status).toBe(401);
    }

    // Repeated attempts against the SAME account from the same IP still get blocked (15 allowed, 16th -> 429)
    const targetEmail = `target-lock-${Date.now()}@scholonix.example`;
    let lastStatus = 0;
    for (let i = 0; i < 16; i += 1) {
      const res = await mobileLogin(
        new NextRequest("http://localhost/api/mobile/auth", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": sharedIp,
          },
          body: JSON.stringify({
            identifier: targetEmail,
            password: dummyPass,
            appSurface: "campus",
          }),
        }),
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
