import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as geoGet } from "@/app/api/platform/analytics/geography/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformSalesService, resetPlatformSalesMemoryForTests } from "@/server/platform/platform-sales-service";
import { platformService } from "@/server/platform/platform-service";
import type { GeographicAnalyticsSnapshot } from "@/modules/platform/geography-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-geo-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Strategy",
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

describe("Geographic Analytics API", () => {
  beforeEach(() => {
    resetPlatformSalesMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth, RBAC, and query validation on GET /api/platform/analytics/geography", async () => {
    expect(
      (await geoGet(new NextRequest("http://localhost/api/platform/analytics/geography"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await geoGet(new NextRequest("http://localhost/api/platform/analytics/geography"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await geoGet(
          new NextRequest("http://localhost/api/platform/analytics/geography?tier=INVALID"),
        )
      ).status,
    ).toBe(400);
  });

  it("aggregates zones, city tiers, hotspots from open deals, and filters accurately", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformPlansService, "getPlanSettings").mockResolvedValue({
      id: "default",
      defaultTrialDays: 14,
      yearlyDiscountPercent: 20,
      currencyCode: "INR",
      currencySymbol: "₹",
      gstTaxPercent: 18,
      showPricingOnWebsite: true,
      allowTrialWithoutCard: true,
      updatedAt: nowIso,
    });
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([]);
    vi.spyOn(platformSalesService, "loadCrmDeals").mockResolvedValue([
      {
        id: "d-geo-1",
        dealCode: "DL-1",
        schoolId: null,
        linkedTicketId: null,
        schoolName: "Jaipur Public",
        repName: "Rep A",
        leadSource: "Inbound Demo",
        region: "North India",
        stage: "NEGOTIATION",
        amountPaise: 6_000_000,
        targetDate: nowIso.slice(0, 10),
        statusNote: "Open",
        driverTag: null,
        contactEmail: null,
        createdAt: nowIso,
        closedAt: null,
        origin: "CRM_DEAL",
        revision: 1,
      },
    ]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "s-mh",
          name: "Mumbai High",
          slug: "mumbai-high",
          uniqueId: "SNX-MH",
          code: "MH",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000001",
          contactEmail: "m@example.com",
          website: null,
          addressLine: null,
          city: "Mumbai",
          state: "Maharashtra",
          pinCode: null,
          country: "India",
          status: "ACTIVE",
          plan: "ENTERPRISE",
          billingCycle: "MONTHLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 2000,
          maxStaffLimit: 200,
          enabledModules: { admissions: true, enquiries: true, admittedStudents: true, feeLedgers: true, customFields: true, crmIntegration: true, reportsExport: true, smsAlerts: true },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 4,
          onboardingDone: true,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 20, staffCount: 10, studentCount: 400, applications: 20, enquiries: 5, admitted: 350, feeCollectedPaise: 0, saasBilledPaise: 1000000 },
      },
      {
        school: {
          id: "s-rj",
          name: "Jaipur Heritage",
          slug: "jaipur-heritage",
          uniqueId: "SNX-RJ",
          code: "RJ",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000002",
          contactEmail: "j@example.com",
          website: null,
          addressLine: null,
          city: "Jaipur",
          state: "Rajasthan",
          pinCode: null,
          country: "India",
          status: "TRIAL",
          plan: "PROFESSIONAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "TRIALING",
          maxStudentsLimit: 1000,
          maxStaffLimit: 100,
          enabledModules: { admissions: true, enquiries: true, admittedStudents: true, feeLedgers: true, customFields: false, crmIntegration: false, reportsExport: true, smsAlerts: false },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 2,
          onboardingDone: false,
          trialEndsAt: nowIso,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 10, staffCount: 5, studentCount: 150, applications: 10, enquiries: 2, admitted: 120, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
      {
        school: {
          id: "s-uae",
          name: "Dubai Indian Academy",
          slug: "dubai-academy",
          uniqueId: "SNX-AE",
          code: "AE",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+971500000001",
          contactEmail: "d@example.com",
          website: null,
          addressLine: null,
          city: "Dubai",
          state: "Dubai",
          pinCode: null,
          country: "UAE",
          status: "ACTIVE",
          plan: "PROFESSIONAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 1000,
          maxStaffLimit: 100,
          enabledModules: { admissions: true, enquiries: true, admittedStudents: true, feeLedgers: true, customFields: false, crmIntegration: false, reportsExport: true, smsAlerts: false },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 4,
          onboardingDone: true,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 15, staffCount: 8, studentCount: 250, applications: 15, enquiries: 3, admitted: 200, feeCollectedPaise: 0, saasBilledPaise: 500000 },
      },
    ]);

    const res = await geoGet(
      new NextRequest("http://localhost/api/platform/analytics/geography?range=all"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as {
      success: boolean;
      data: GeographicAnalyticsSnapshot;
    };
    expect(json.success).toBe(true);
    expect(json.data.kpis.statesCount).toBe(2); // Maharashtra + Rajasthan
    expect(json.data.kpis.internationalCount).toBe(1); // UAE
    expect(json.data.kpis.citiesCount).toBe(3); // Mumbai, Jaipur, Dubai
    expect(json.data.kpis.tier23SchoolsCount).toBe(1); // Jaipur (Tier-2)
    expect(json.data.kpis.topStateName).toBe("Maharashtra");
    expect(json.data.hotspots[0]?.zone).toBe("North India");
    expect(json.data.hotspots[0]?.pipelinePaise).toBe(6_000_000);
    expect(json.data.hotspots[0]?.trialsCount).toBe(1);

    // Zone filter narrows markets to West India only
    const wRes = await geoGet(
      new NextRequest("http://localhost/api/platform/analytics/geography?zone=West+India"),
    );
    const wJson = (await wRes.json()) as { data: GeographicAnalyticsSnapshot };
    expect(wJson.data.markets.matchingCount).toBe(1);
    expect(wJson.data.markets.rows[0]?.state).toBe("Maharashtra");
  });
});
