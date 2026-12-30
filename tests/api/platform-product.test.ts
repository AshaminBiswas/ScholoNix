import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as productGet } from "@/app/api/platform/analytics/product/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import type { ProductAnalyticsSnapshot } from "@/modules/platform/product-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-prd-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Product",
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

describe("Product Analytics API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth, RBAC, and query validation on GET /api/platform/analytics/product", async () => {
    expect(
      (await productGet(new NextRequest("http://localhost/api/platform/analytics/product"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await productGet(new NextRequest("http://localhost/api/platform/analytics/product"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    expect(
      (
        await productGet(
          new NextRequest("http://localhost/api/platform/analytics/product?platform=INVALID"),
        )
      ).status,
    ).toBe(400);
  });

  it("computes real onboarding milestones, module adoption, NPS, and filters cleanly", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );
    vi.spyOn(platformService, "getOverview").mockResolvedValue({
      periodDays: 30,
      kpis: {} as never,
      planBreakdown: [],
      subscriptionBreakdown: [],
      boardBreakdown: [],
      signupTrend: [],
      dailySignupTrend: [],
      expiringTrials: [],
      recentRegistrations: [],
      recentOpenTickets: [],
      recentAuditLogs: [],
      health: {
        databaseConnected: true,
        dbLatencyMs: 14,
        redisConfigured: true,
        redisLatencyMs: 6,
        avgApiResponseMs: 28,
        blockedRequests24h: 0,
        lastCheckedIso: nowIso,
        platformSchemaProvisioned: true,
        admissionsSchemaProvisioned: true,
        serverTimeIso: nowIso,
        environment: "test",
      },
    });
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "t-rate-1",
        referenceCode: "FDBK-01",
        source: "FEEDBACK_FORM",
        schoolId: "sch-1",
        userId: null,
        senderName: "Principal",
        senderEmail: "p@school.example",
        senderPhone: null,
        schoolName: "Apex Academy",
        role: "PRINCIPAL",
        category: "Feedback",
        subject: "Great app",
        message: "Easy attendance",
        rating: 5,
        sentiment: "POSITIVE",
        module: "attendance",
        status: "RESOLVED",
        priority: "LOW",
        resolutionNotes: null,
        resolvedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-1",
          name: "Apex Academy",
          slug: "apex",
          uniqueId: "SNX-1",
          code: "APX",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000001",
          contactEmail: "admin@apex.example",
          website: null,
          addressLine: null,
          city: "Pune",
          state: "Maharashtra",
          pinCode: null,
          country: "India",
          status: "ACTIVE",
          plan: "ENTERPRISE",
          billingCycle: "YEARLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 2000,
          maxStaffLimit: 200,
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
          onboardingStep: 4,
          onboardingDone: true,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: {
          users: 40,
          staffCount: 15,
          studentCount: 200,
          applications: 20,
          enquiries: 5,
          admitted: 180,
          feeCollectedPaise: 0,
          saasBilledPaise: 0,
        },
      },
      {
        school: {
          id: "sch-2",
          name: "Starter School",
          slug: "starter",
          uniqueId: "SNX-2",
          code: "STR",
          category: "Co-Ed",
          affiliationBoard: "STATE",
          contactPhone: "+919800000002",
          contactEmail: "admin@starter.example",
          website: null,
          addressLine: null,
          city: "Jaipur",
          state: "Rajasthan",
          pinCode: null,
          country: "India",
          status: "TRIAL",
          plan: "ESSENTIAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "TRIALING",
          maxStudentsLimit: 500,
          maxStaffLimit: 50,
          enabledModules: {
            admissions: true,
            enquiries: false,
            admittedStudents: true,
            feeLedgers: false,
            customFields: false,
            crmIntegration: false,
            reportsExport: false,
            smsAlerts: false,
          },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 2,
          onboardingDone: false,
          trialEndsAt: nowIso,
          createdAt: nowIso,
        },
        users: [],
        counts: {
          users: 10,
          staffCount: 4,
          studentCount: 50,
          applications: 5,
          enquiries: 0,
          admitted: 40,
          feeCollectedPaise: 0,
          saasBilledPaise: 0,
        },
      },
    ]);

    const res = await productGet(
      new NextRequest("http://localhost/api/platform/analytics/product?range=30"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as {
      success: boolean;
      data: ProductAnalyticsSnapshot;
    };
    expect(json.success).toBe(true);
    expect(json.data.kpis.scopedSchoolCount).toBe(2);
    expect(json.data.kpis.totalRegisteredUsers).toBe(50);
    expect(json.data.kpis.onboardingCompletionPct).toBe(50);
    expect(json.data.kpis.avgSessionDurationLabel).toBe("—");
    expect(json.data.telemetryConnected.clientSdkCrashTracking).toBe(false);
    expect(json.data.telemetryStrip.dbLatencyMs).toBe(14);
    expect(json.data.telemetryStrip.avgApiResponseMs).toBe(28);
    expect(json.data.telemetryStrip.npsScore).toBe(100);
    expect(json.data.telemetryStrip.avgRating).toBe(5);
    expect(json.data.onboardingMilestones[1]?.completedCount).toBe(2);

    // Filter plan=ENTERPRISE narrows to 1 school & category=CORE narrows table
    const filtRes = await productGet(
      new NextRequest(
        "http://localhost/api/platform/analytics/product?plan=ENTERPRISE&category=CORE",
      ),
    );
    const filtJson = (await filtRes.json()) as { data: ProductAnalyticsSnapshot };
    expect(filtJson.data.kpis.scopedSchoolCount).toBe(1);
    expect(filtJson.data.kpis.onboardingCompletionPct).toBe(100);
    expect(filtJson.data.modules.rows.every((m) => m.category === "CORE")).toBe(true);
  });
});
