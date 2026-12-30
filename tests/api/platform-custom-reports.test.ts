import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as reportsGet } from "@/app/api/platform/analytics/reports/route";
import { POST as reportsPost, PUT as reportsPreviewPut } from "@/app/api/platform/reports/route";
import { PATCH as reportPatch } from "@/app/api/platform/reports/[reportId]/route";
import { resetPlatformCustomReportsMemoryForTests } from "@/server/platform/platform-custom-reports-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformSalesService } from "@/server/platform/platform-sales-service";
import { platformService } from "@/server/platform/platform-service";
import type {
  CustomReportsSnapshot,
  ReportPreviewResult,
  SavedCustomReport,
} from "@/modules/platform/custom-reports-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-cr-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Analytics",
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

describe("Custom Reports & Scheduled Exports APIs", () => {
  beforeEach(() => {
    resetPlatformCustomReportsMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, 400 validation, and 404 on unknown report", async () => {
    expect(
      (await reportsGet(new NextRequest("http://localhost/api/platform/analytics/reports"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await reportsGet(new NextRequest("http://localhost/api/platform/analytics/reports"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    expect(
      (
        await reportsPreviewPut(
          new NextRequest("http://localhost/api/platform/reports", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ domain: "DROP_TABLE", metrics: [] }),
          }),
        )
      ).status,
    ).toBe(400);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPER_ADMIN") as never,
    );
    expect(
      (
        await reportPatch(
          new NextRequest("http://localhost/api/platform/reports/nonexistent", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "RUN_NOW" }),
          }),
          { params: Promise.resolve({ reportId: "nonexistent" }) },
        )
      ).status,
    ).toBe(404);
  });

  it("computes live cross-domain previews, saves reports, runs exports, and toggles pause status", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([]);
    vi.spyOn(platformSalesService, "loadCrmDeals").mockResolvedValue([
      {
        id: "d-cr-1",
        dealCode: "DL-1",
        schoolId: null,
        linkedTicketId: null,
        schoolName: "Apex Academy",
        repName: "Rep A",
        leadSource: "Inbound Demo",
        region: "West India",
        stage: "CLOSED_WON",
        amountPaise: 5000000,
        targetDate: nowIso.slice(0, 10),
        statusNote: "Won",
        driverTag: null,
        contactEmail: null,
        createdAt: nowIso,
        closedAt: nowIso,
        origin: "CRM_DEAL",
        revision: 1,
      },
    ]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "s-1",
          name: "West Academy",
          slug: "west",
          uniqueId: "SNX-W",
          code: "WA",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000001",
          contactEmail: "w@example.com",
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
        counts: { users: 10, staffCount: 5, studentCount: 300, applications: 5, enquiries: 5, admitted: 5, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
    ]);

    // Preview Sales & CRM
    const prevRes = await reportsPreviewPut(
      new NextRequest("http://localhost/api/platform/reports", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          range: "30",
          domain: "SALES_CRM",
          groupBy: "region",
          metrics: ["schools", "mrr", "nrr"],
        }),
      }),
    );
    expect(prevRes.status).toBe(200);
    const preview = ((await prevRes.json()) as { data: ReportPreviewResult }).data;
    expect(preview.segments.length).toBe(1);
    expect(preview.segments[0]?.segment).toBe("West India");
    expect(preview.stats.rateLabel).toBe("100% Win");

    // Save custom report
    const createRes = await reportsPost(
      new NextRequest("http://localhost/api/platform/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Board Revenue Pack",
          domain: "REVENUE_BILLING",
          groupBy: "region",
          metrics: ["schools", "mrr"],
          schedule: "WEEKLY_MON",
          format: "CSV",
          recipients: "board@scholonix.example, cfo@scholonix.example",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const saved = ((await createRes.json()) as { data: SavedCustomReport }).data;
    expect(saved.status).toBe("SCHEDULED");

    // Run report now
    const runRes = await reportPatch(
      new NextRequest(`http://localhost/api/platform/reports/${saved.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "RUN_NOW", range: "30" }),
      }),
      { params: Promise.resolve({ reportId: saved.id }) },
    );
    expect(runRes.status).toBe(200);

    // Pause report
    const pauseRes = await reportPatch(
      new NextRequest(`http://localhost/api/platform/reports/${saved.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_STATUS", status: "PAUSED" }),
      }),
      { params: Promise.resolve({ reportId: saved.id }) },
    );
    expect(pauseRes.status).toBe(200);

    // Snapshot reflects saved report, 1 run, 2 unique recipients, paused status
    const snapRes = await reportsGet(
      new NextRequest("http://localhost/api/platform/analytics/reports"),
    );
    expect(snapRes.headers.get("cache-control")).toBe("no-store");
    const snap = ((await snapRes.json()) as { data: CustomReportsSnapshot }).data;
    expect(snap.kpis.savedReportsCount).toBe(1);
    expect(snap.kpis.exportsInWindow).toBe(1);
    expect(snap.kpis.uniqueRecipientsCount).toBe(2);
    expect(snap.kpis.hasScheduledWorker).toBe(false);
    expect(snap.reports.rows[0]?.status).toBe("PAUSED");
  });
});
