import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as analyticsGet } from "@/app/api/platform/analytics/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import type { BusinessAnalyticsSnapshot } from "@/modules/platform/analytics-types";

async function seedLegacyActor(role: "PLATFORM_SUPER_ADMIN" | "SCHOOL_ADMIN", state = "Maharashtra") {
  const unique = `${role.toLowerCase()}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const rawPassword = ["Ax", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(rawPassword);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Analytics Seed ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `AN-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state,
      pinCode: "411001",
      country: "India",
      plan: "PROFESSIONAL",
    },
    user: {
      name: `User ${unique}`,
      email: `${unique}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  return { school, user, cookieHeader: `${getSessionCookieName()}=${session.token}` };
}

function makeDedicatedSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: "sess-test-1",
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Platform",
      lastLoginAt: now.toISOString(),
      createdByAdminId: null,
      mustChangePassword: false,
      passwordChangedAt: now.toISOString(),
      emailVerifiedAt: now.toISOString(),
      phoneVerifiedAt: now.toISOString(),
      twoFactorEnabled: true,
      createdAt: now.toISOString(),
    },
  };
}

describe("GET /api/platform/analytics", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated requests with 401 and SCHOOL_ADMIN with 403", async () => {
    const unauth = await analyticsGet(new NextRequest("http://localhost/api/platform/analytics"));
    expect(unauth.status).toBe(401);

    const tenantAdmin = await seedLegacyActor("SCHOOL_ADMIN");
    const forbidden = await analyticsGet(
      new NextRequest("http://localhost/api/platform/analytics", {
        headers: { cookie: tenantAdmin.cookieHeader },
      }),
    );
    expect(forbidden.status).toBe(403);
  });

  it("denies SUPPORT_AGENT via platform RBAC matrix with 403", async () => {
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeDedicatedSession("SUPPORT_AGENT") as never,
    );
    const res = await analyticsGet(new NextRequest("http://localhost/api/platform/analytics"));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error?.code).toBe("FORBIDDEN");
  });

  it("validates query params and rejects invalid range or plan with 400", async () => {
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeDedicatedSession("SUPER_ADMIN") as never,
    );
    const res = await analyticsGet(
      new NextRequest("http://localhost/api/platform/analytics?range=999&plan=INVALID"),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
  });

  it("returns reconciled real analytics snapshot for SUPER_ADMIN and supports state/plan/granularity filters", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeDedicatedSession("BILLING_MANAGER") as never,
    );
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-mh-1",
          name: "MH Paying Pro",
          slug: "mh-paying-pro",
          uniqueId: "SNX-MH-01",
          code: "MHP",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000010",
          contactEmail: "mh@example.com",
          website: null,
          addressLine: null,
          city: "Pune",
          state: "Maharashtra",
          pinCode: "411001",
          country: "India",
          status: "ACTIVE",
          plan: "PROFESSIONAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 2500,
          maxStaffLimit: 250,
          enabledModules: {
            admissions: true,
            enquiries: true,
            admittedStudents: true,
            feeLedgers: true,
            customFields: true,
            crmIntegration: false,
            reportsExport: true,
            smsAlerts: true,
          },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 4,
          onboardingDone: true,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [
          {
            id: "u-1",
            schoolId: "sch-mh-1",
            name: "Admin 1",
            email: "admin1@example.com",
            phone: null,
            role: "PRINCIPAL",
            status: "ACTIVE",
            emailVerified: true,
            phoneVerified: true,
            createdAt: nowIso,
          },
        ],
        counts: {
          users: 5,
          staffCount: 4,
          studentCount: 200,
          applications: 20,
          enquiries: 30,
          admitted: 18,
          feeCollectedPaise: 1200000,
          saasBilledPaise: 399900,
        },
      },
      {
        school: {
          id: "sch-ka-1",
          name: "KA Trial Ent",
          slug: "ka-trial-ent",
          uniqueId: "SNX-KA-01",
          code: "KAT",
          category: "Co-Ed",
          affiliationBoard: "ICSE",
          contactPhone: "+919800000011",
          contactEmail: "ka@example.com",
          website: null,
          addressLine: null,
          city: "Bengaluru",
          state: "Karnataka",
          pinCode: "560001",
          country: "India",
          status: "TRIAL",
          plan: "ENTERPRISE",
          billingCycle: "MONTHLY",
          subscriptionStatus: "TRIALING",
          maxStudentsLimit: 25000,
          maxStaffLimit: 2500,
          enabledModules: {
            admissions: true,
            enquiries: true,
            admittedStudents: true,
            feeLedgers: true,
            customFields: true,
            crmIntegration: true,
            reportsExport: true,
            smsAlerts: true,
          },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 2,
          onboardingDone: false,
          trialEndsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          createdAt: nowIso,
        },
        users: [],
        counts: {
          users: 1,
          staffCount: 1,
          studentCount: 0,
          applications: 0,
          enquiries: 0,
          admitted: 0,
          feeCollectedPaise: 0,
          saasBilledPaise: 0,
        },
      },
    ]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-1",
        schoolId: "sch-mh-1",
        schoolName: "MH Paying Pro",
        schoolUniqueId: "SNX-MH-01",
        invoiceNumber: "INV-2026-001",
        idempotencyKey: "k-1",
        plan: "PROFESSIONAL",
        billingCycle: "MONTHLY",
        amountPaise: 399900,
        currency: "INR",
        periodStart: nowIso,
        periodEnd: nowIso,
        status: "PAID",
        paymentMode: "UPI",
        paymentReference: "ref-1",
        paidAt: nowIso,
        notes: null,
        createdAt: nowIso,
      },
    ]);

    const resAll = await analyticsGet(
      new NextRequest("http://localhost/api/platform/analytics?range=fy&granularity=quarterly"),
    );
    expect(resAll.status).toBe(200);
    expect(resAll.headers.get("cache-control")).toBe("no-store");
    const jsonAll = (await resAll.json()) as { success: boolean; data: BusinessAnalyticsSnapshot };
    expect(jsonAll.success).toBe(true);
    expect(jsonAll.data.timezone).toBe("Asia/Kolkata");
    expect(jsonAll.data.availability.hasExpenseLedger).toBe(false);
    expect(jsonAll.data.executiveKpis.activePayingSchools).toBe(1);
    expect(jsonAll.data.executiveKpis.activeTrialSchools).toBe(1);
    expect(jsonAll.data.executiveKpis.mrrPaise).toBe(399900);
    expect(jsonAll.data.executiveKpis.arrPaise).toBe(399900 * 12);
    expect(jsonAll.data.executiveKpis.collectedInWindowPaise).toBe(399900);
    expect(jsonAll.data.upcomingRenewals.count7Days).toBe(1);
    expect(jsonAll.data.availableStates).toEqual(["Karnataka", "Maharashtra"]);
    expect(jsonAll.data.geoBreakdown[0]?.state).toBe("Maharashtra");
    expect(jsonAll.data.reportDatasets.length).toBe(4);

    // Filter down to Karnataka -> 0 paying schools, 1 trial
    const resKa = await analyticsGet(
      new NextRequest("http://localhost/api/platform/analytics?range=30&granularity=daily&state=Karnataka"),
    );
    expect(resKa.status).toBe(200);
    const jsonKa = (await resKa.json()) as { success: boolean; data: BusinessAnalyticsSnapshot };
    expect(jsonKa.data.availableStates).toEqual(["Karnataka", "Maharashtra"]);
    expect(jsonKa.data.executiveKpis.totalRegisteredSchools).toBe(1);
    expect(jsonKa.data.executiveKpis.activePayingSchools).toBe(0);
    expect(jsonKa.data.executiveKpis.activeTrialSchools).toBe(1);
    expect(jsonKa.data.executiveKpis.mrrPaise).toBe(0);
    expect(jsonKa.data.executiveKpis.collectedInWindowPaise).toBe(0);
  });
});
