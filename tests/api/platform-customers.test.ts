import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as customersGet } from "@/app/api/platform/analytics/customers/route";
import { POST as checkinPost } from "@/app/api/platform/customers/checkin/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import type { CustomerAnalyticsSnapshot } from "@/modules/platform/customer-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-cust-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "CS",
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

describe("Customer Analytics & CSM Check-in APIs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on customer analytics and CSM check-in routes", async () => {
    expect((await customersGet(new NextRequest("http://localhost/api/platform/analytics/customers"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect((await customersGet(new NextRequest("http://localhost/api/platform/analytics/customers"))).status).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    const bmCheckin = await checkinPost(
      new NextRequest("http://localhost/api/platform/customers/checkin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: "sch-risk-1" }),
      }),
    );
    expect(bmCheckin.status).toBe(403);
  });

  it("computes real health scores, segments, NPS, funnel, filters & schedules CSM check-ins", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-healthy-1",
          name: "Healthy CBSE School",
          slug: "healthy-cbse",
          uniqueId: "SNX-HC-1",
          code: "HCS",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000020",
          contactEmail: "h@example.com",
          website: null,
          addressLine: null,
          city: "Pune",
          state: "Maharashtra",
          pinCode: "411001",
          country: "India",
          status: "ACTIVE",
          plan: "ENTERPRISE",
          billingCycle: "MONTHLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 10000,
          maxStaffLimit: 500,
          enabledModules: {
            admissions: true,
            enquiries: true,
            admittedStudents: true,
            feeLedgers: true,
            customFields: true,
            crmIntegration: true,
            reportsExport: true,
            smsAlerts: true,
            examsResults: true,
            communications: true,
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
            id: "u-h1",
            schoolId: "sch-healthy-1",
            name: "Principal",
            email: "p@example.com",
            phone: null,
            role: "PRINCIPAL",
            status: "ACTIVE",
            emailVerified: true,
            phoneVerified: true,
            createdAt: nowIso,
          },
        ],
        counts: { users: 4, applications: 10, enquiries: 5, admitted: 200, studentCount: 200, feeCollectedPaise: 0, saasBilledPaise: 799900 },
      },
      {
        school: {
          id: "sch-risk-1",
          name: "At Risk Academy",
          slug: "at-risk-acad",
          uniqueId: "SNX-AR-1",
          code: "ARA",
          category: "Coaching",
          affiliationBoard: "State Board",
          contactPhone: "+919800000021",
          contactEmail: "a@example.com",
          website: null,
          addressLine: null,
          city: "Jaipur",
          state: "Rajasthan",
          pinCode: "302001",
          country: "India",
          status: "SUSPENDED",
          plan: "ESSENTIAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "PAST_DUE",
          maxStudentsLimit: 500,
          maxStaffLimit: 50,
          enabledModules: {
            admissions: true,
            enquiries: true,
            admittedStudents: true,
            feeLedgers: false,
            customFields: false,
            crmIntegration: false,
            reportsExport: false,
            smsAlerts: false,
          },
          suspendedReason: "Overdue payment",
          internalNotes: null,
          onboardingStep: 1,
          onboardingDone: false,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 1, applications: 0, enquiries: 0, admitted: 0, studentCount: 0, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
    ]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-o1",
        schoolId: "sch-risk-1",
        schoolName: "At Risk Academy",
        schoolUniqueId: "SNX-AR-1",
        invoiceNumber: "INV-2026-2001",
        idempotencyKey: "k-o2",
        plan: "ESSENTIAL",
        billingCycle: "MONTHLY",
        amountPaise: 199900,
        currency: "INR",
        periodStart: nowIso,
        periodEnd: nowIso,
        status: "OVERDUE",
        paymentMode: null,
        paymentReference: null,
        paidAt: null,
        notes: null,
        createdAt: nowIso,
      },
    ]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "tk-1",
        referenceCode: "SUP-1",
        source: "FEEDBACK_FORM",
        schoolId: "sch-healthy-1",
        userId: null,
        senderName: "Principal",
        senderEmail: "p@example.com",
        senderPhone: null,
        schoolName: "Healthy CBSE School",
        role: "PRINCIPAL",
        category: "PRODUCT",
        subject: "Great",
        message: "Awesome platform",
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
    vi.spyOn(platformService, "listAuditLogs").mockResolvedValue([]);

    const badRes = await customersGet(
      new NextRequest("http://localhost/api/platform/analytics/customers?health=BROKEN"),
    );
    expect(badRes.status).toBe(400);

    const okRes = await customersGet(
      new NextRequest("http://localhost/api/platform/analytics/customers?range=fy"),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    const json = (await okRes.json()) as { success: boolean; data: CustomerAnalyticsSnapshot };
    expect(json.success).toBe(true);
    expect(json.data.kpis.registeredSchools).toBe(2);
    expect(json.data.kpis.activePayingSchools).toBe(1);
    expect(json.data.kpis.atRiskCount).toBe(1);
    expect(json.data.kpis.npsScore).toBe(100);
    expect(json.data.kpis.promoterPct).toBe(100);
    expect(json.data.directory.rows[0]?.id).toBe("sch-risk-1");
    expect(json.data.directory.rows[0]?.healthTier).toBe("AT_RISK");
    expect(json.data.directory.rows[0]?.segment).toBe("PRE_SCHOOL");
    expect(json.data.directory.rows[1]?.healthScore).toBe(100);
    expect(json.data.directory.rows[1]?.segment).toBe("CBSE_ICSE");

    // Filter segment=CBSE_ICSE returns 1 healthy school
    const segRes = await customersGet(
      new NextRequest("http://localhost/api/platform/analytics/customers?segment=CBSE_ICSE"),
    );
    const segJson = (await segRes.json()) as { data: CustomerAnalyticsSnapshot };
    expect(segJson.data.directory.matchingCount).toBe(1);

    // Schedule CSM Check-in succeeds for valid school, 404 for unknown
    const annSpy = vi.spyOn(platformService, "createAnnouncement").mockResolvedValue({} as never);
    const notFoundRes = await checkinPost(
      new NextRequest("http://localhost/api/platform/customers/checkin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: "non-existent" }),
      }),
    );
    expect(notFoundRes.status).toBe(404);

    const checkinRes = await checkinPost(
      new NextRequest("http://localhost/api/platform/customers/checkin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: "sch-risk-1" }),
      }),
    );
    expect(checkinRes.status).toBe(200);
    expect(annSpy).toHaveBeenCalledTimes(1);
  });
});
