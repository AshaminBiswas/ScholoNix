import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as salesGet } from "@/app/api/platform/analytics/sales/route";
import { POST as dealPost } from "@/app/api/platform/sales/deals/route";
import { PATCH as dealPatch } from "@/app/api/platform/sales/deals/[dealId]/route";
import { PUT as quotaPut } from "@/app/api/platform/sales/quota/route";
import { resetPlatformSalesMemoryForTests } from "@/server/platform/platform-sales-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import type { SalesAnalyticsSnapshot, SalesDealRecord } from "@/modules/platform/sales-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-sales-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Sales",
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

describe("Sales Analytics & Pipeline Deal APIs", () => {
  beforeEach(() => {
    resetPlatformSalesMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on sales GET, deal POST/PATCH, and quota PUT", async () => {
    expect(
      (await salesGet(new NextRequest("http://localhost/api/platform/analytics/sales"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await salesGet(new NextRequest("http://localhost/api/platform/analytics/sales"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await dealPost(
          new NextRequest("http://localhost/api/platform/sales/deals", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              schoolName: "Blocked School",
              repName: "Ops Rep",
              leadSource: "Inbound Demo",
              region: "North India",
              stage: "DEMO",
              amountRupees: 50000,
            }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await quotaPut(
          new NextRequest("http://localhost/api/platform/sales/quota", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ monthlyQuotaRupees: 500000 }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    const missingPatch = await dealPatch(
      new NextRequest("http://localhost/api/platform/sales/deals/non-existent", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stage: "CLOSED_WON" }),
      }),
      { params: Promise.resolve({ dealId: "non-existent" }) },
    );
    expect(missingPatch.status).toBe(404);
  });

  it("manages deals with idempotency, stage transitions, quota, and reconciles real contact forms & schools", async () => {
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "tkt-contact-1",
        referenceCode: "CNTC-100001",
        source: "CONTACT_FORM",
        schoolId: null,
        userId: null,
        senderName: "Principal Demo",
        senderEmail: "demo@prospect.example",
        senderPhone: "+919900000001",
        schoolName: "Heritage Prospect Academy",
        role: "PRINCIPAL",
        category: "Sales & Contact Inquiry",
        subject: "Need campus ERP demo",
        message: "We want to see attendance and fees.",
        rating: null,
        sentiment: null,
        module: null,
        status: "OPEN",
        priority: "MEDIUM",
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-active-1",
          name: "Sunrise Active School",
          slug: "sunrise-active",
          uniqueId: "SNX-2026-0001",
          code: "SAS",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000010",
          contactEmail: "admin@sunrise.example",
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
          users: 10,
          staffCount: 5,
          studentCount: 100,
          applications: 10,
          enquiries: 5,
          admitted: 100,
          feeCollectedPaise: 0,
          saasBilledPaise: 0,
        },
      },
    ]);

    // Validation 400 on negative amount
    expect(
      (
        await dealPost(
          new NextRequest("http://localhost/api/platform/sales/deals", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              schoolName: "Bad School",
              repName: "Rep A",
              leadSource: "Inbound Demo",
              region: "North India",
              stage: "DEMO",
              amountRupees: -100,
            }),
          }),
        )
      ).status,
    ).toBe(400);

    // Create CRM deal (linked to tkt-contact-1 so it doesn't double-count the inquiry)
    const createPayload = {
      schoolName: "Heritage Prospect Academy",
      linkedTicketId: "tkt-contact-1",
      repName: "Karan Mehta",
      leadSource: "Inbound Demo",
      region: "North India",
      stage: "NEGOTIATION",
      amountRupees: 100000,
      targetDate: todayDate,
      contactEmail: "demo@prospect.example",
      idempotencyKey: "deal-idem-001",
    };
    const r1 = await dealPost(
      new NextRequest("http://localhost/api/platform/sales/deals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(createPayload),
      }),
    );
    expect(r1.status).toBe(201);
    const created = ((await r1.json()) as { data: SalesDealRecord }).data;

    // Duplicate idempotencyKey returns 409 Conflict
    const dup = await dealPost(
      new NextRequest("http://localhost/api/platform/sales/deals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(createPayload),
      }),
    );
    expect(dup.status).toBe(409);

    // Move deal to CLOSED_WON with win driver tag
    const patchRes = await dealPatch(
      new NextRequest(`http://localhost/api/platform/sales/deals/${created.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage: "CLOSED_WON",
          driverTag: "Multi-Campus ERP",
        }),
      }),
      { params: Promise.resolve({ dealId: created.id }) },
    );
    expect(patchRes.status).toBe(200);

    // Set monthly quota to ₹2,00,000
    const quotaRes = await quotaPut(
      new NextRequest("http://localhost/api/platform/sales/quota", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ monthlyQuotaRupees: 200000 }),
      }),
    );
    expect(quotaRes.status).toBe(200);

    // Snapshot reconciles CRM deal (₹1,00,000) + active school (no double count of tkt-contact-1)
    const snapRes = await salesGet(
      new NextRequest("http://localhost/api/platform/analytics/sales?range=30"),
    );
    expect(snapRes.status).toBe(200);
    expect(snapRes.headers.get("cache-control")).toBe("no-store");
    const snapJson = (await snapRes.json()) as {
      success: boolean;
      data: SalesAnalyticsSnapshot;
    };
    expect(snapJson.success).toBe(true);
    expect(snapJson.data.hasCrmDeals).toBe(true);
    expect(snapJson.data.deals.totalInScope).toBe(2); // CRM deal + Sunrise Active School (tkt-contact-1 deduplicated!)
    expect(snapJson.data.kpis.closedWonCount).toBe(2);
    expect(snapJson.data.kpis.winRatePct).toBe(100);
    expect(snapJson.data.monthlyQuotaPaise).toBe(20_000_000);
    expect(snapJson.data.kpis.quotaAttainmentPct).not.toBeNull();
    expect(snapJson.data.winDrivers[0]?.label).toBe("Multi-Campus ERP");
    expect(snapJson.data.winDrivers[0]?.sharePct).toBe(100);

    // Filter by rep returns only Karan Mehta's deal
    const repRes = await salesGet(
      new NextRequest("http://localhost/api/platform/analytics/sales?rep=Karan+Mehta"),
    );
    const repJson = (await repRes.json()) as { data: SalesAnalyticsSnapshot };
    expect(repJson.data.deals.matchingCount).toBe(1);
    expect(repJson.data.kpis.closedWonArrPaise).toBe(10_000_000);
  });
});
