import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as entitlementsGet } from "@/app/api/school/entitlements/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

describe("GET /api/school/entitlements", () => {
  it("rejects unauthenticated requests (401) and returns compiled entitlements + lifecycle for authenticated school", async () => {
    const unauth = await entitlementsGet(
      new NextRequest("http://localhost/api/school/entitlements"),
    );
    expect(unauth.status).toBe(401);

    const unique = `ent-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral randomized test credential, never static
    const password = ["Ent", randomBytes(8).toString("hex"), "5!"].join("");
    const passwordHash = await hashPassword(password);

    const { school, user } = await authRepository.createUserWithSchool({
      school: {
        name: `Entitlement School ${unique}`,
        slug: `ent-school-${unique.toLowerCase()}`,
        code: `EN-${randomBytes(2).toString("hex").toUpperCase()}`,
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
        name: "Entitlement Admin",
        email: `ent-admin-${unique.toLowerCase()}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const session = await sessionService.createSession({ ...user, school });
    const cookie = `${getSessionCookieName()}=${session.token}`;

    const res = await entitlementsGet(
      new NextRequest("http://localhost/api/school/entitlements", {
        headers: { cookie },
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.schoolId).toBe(school.id);
    expect(json.entitlements.planTier).toBe("ESSENTIAL");
    expect(json.entitlements.modules.academics).toBe(true);
    expect(json.lifecycle.state).toBe("ACTIVE");
    expect(json.lifecycle.isOperationalAllowed).toBe(true);
  });
});
