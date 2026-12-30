import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as forecastingGet } from "@/app/api/platform/analytics/forecasting/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformFinanceService } from "@/server/platform/platform-finance-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformSalesService } from "@/server/platform/platform-sales-service";
import { platformService } from "@/server/platform/platform-service";
import type { ForecastingSnapshot } from "@/modules/platform/forecasting-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-fc-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Finance",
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

describe("Forecasting & Scenario Planning API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, and 400 validation", async () => {
    expect(
      (await forecastingGet(new NextRequest("http://localhost/api/platform/analytics/forecasting"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await forecastingGet(new NextRequest("http://localhost/api/platform/analytics/forecasting"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await forecastingGet(
          new NextRequest("http://localhost/api/platform/analytics/forecasting?scenario=MOON"),
        )
      ).status,
    ).toBe(400);
  });

  it("computes Bear/Base/Bull scenarios, weighted CRM pipeline, and honest cash-runway nulls", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("BILLING_MANAGER") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([]);
    vi.spyOn(platformFinanceService, "loadManualVouchers").mockResolvedValue([]);
    vi.spyOn(platformSalesService, "loadCrmDeals").mockResolvedValue([
      {
        id: "d-fc-1",
        dealCode: "DL-1",
        schoolId: null,
        linkedTicketId: null,
        schoolName: "Lead School",
        repName: "Rep",
        leadSource: "Inbound Demo",
        region: "West India",
        stage: "NEGOTIATION", // 0.65 * 10,000,000 = 6,500,000
        amountPaise: 10000000,
        targetDate: nowIso.slice(0, 10),
        statusNote: "Active",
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
          id: "s-1",
          name: "School 1",
          slug: "s-1",
          uniqueId: "SNX-1",
          code: "S1",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000001",
          contactEmail: "s1@example.com",
          website: null,
          addressLine: null,
          city: "Pune",
          state: "Maharashtra",
          pinCode: null,
          country: "India",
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
        counts: { users: 5, staffCount: 2, studentCount: 100, applications: 0, enquiries: 0, admitted: 0, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
    ]);

    const res = await forecastingGet(
      new NextRequest("http://localhost/api/platform/analytics/forecasting?horizon=12m&scenario=base"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const snap = ((await res.json()) as { data: ForecastingSnapshot }).data;

    expect(snap.currentBaseline.currentSchools).toBe(1);
    expect(snap.currentBaseline.weightedPipelinePaise).toBe(6500000);
    expect(snap.kpis.runwayMonths).toBeNull();
    expect(snap.dataFlags.hasCashBalance).toBe(false);
    expect(snap.scenarios.length).toBe(3);

    const bull = snap.scenarios.find((s) => s.scenario === "bull")!;
    const base = snap.scenarios.find((s) => s.scenario === "base")!;
    const bear = snap.scenarios.find((s) => s.scenario === "bear")!;
    expect(bull.projectedArrPaise).toBeGreaterThan(base.projectedArrPaise);
    expect(base.projectedArrPaise).toBeGreaterThan(bear.projectedArrPaise);
    expect(snap.quarters.rows.length).toBe(4);
  });
});
