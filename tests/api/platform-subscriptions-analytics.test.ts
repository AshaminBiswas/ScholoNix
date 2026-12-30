import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as subAnalyticsGet } from "@/app/api/platform/analytics/subscriptions/route";
import { POST as renewalLinkPost } from "@/app/api/platform/subscriptions/renewal-link/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import type { SubscriptionAnalyticsSnapshot } from "@/modules/platform/subscription-analytics-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-sub-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Billing",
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

describe("Subscription Analytics & Renewal Link APIs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on subscription analytics and renewal link endpoints", async () => {
    expect((await subAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/subscriptions"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect((await subAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/subscriptions"))).status).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    const opsLink = await renewalLinkPost(
      new NextRequest("http://localhost/api/platform/subscriptions/renewal-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: "sch-sub-1" }),
      }),
    );
    expect(opsLink.status).toBe(403);
  });

  it("reconciles subscription metrics, coupons, renewal modes & sends renewal links", async () => {
    const nowIso = new Date().toISOString();
    const soonTrialIso = new Date(Date.now() + 3 * 86_400_000).toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("BILLING_MANAGER") as never,
    );
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-sub-1",
          name: "Annual Auto School",
          slug: "annual-auto",
          uniqueId: "SUB-001",
          code: "AAS",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000030",
          contactEmail: "aa@example.com",
          website: null,
          addressLine: null,
          city: "Pune",
          state: "Maharashtra",
          pinCode: "411001",
          country: "India",
          status: "ACTIVE",
          plan: "PROFESSIONAL",
          billingCycle: "YEARLY",
          subscriptionStatus: "ACTIVE",
          maxStudentsLimit: 2500,
          maxStaffLimit: 250,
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
        counts: { users: 4, applications: 0, enquiries: 0, admitted: 100, feeCollectedPaise: 0, saasBilledPaise: 3838800 },
      },
      {
        school: {
          id: "sch-sub-2",
          name: "Trial Due School",
          slug: "trial-due",
          uniqueId: "SUB-002",
          code: "TDS",
          category: "Co-Ed",
          affiliationBoard: "ICSE",
          contactPhone: "+919800000031",
          contactEmail: "td@example.com",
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
          trialEndsAt: soonTrialIso,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 1, applications: 0, enquiries: 0, admitted: 0, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
    ]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-auto-1",
        schoolId: "sch-sub-1",
        schoolName: "Annual Auto School",
        schoolUniqueId: "SUB-001",
        invoiceNumber: "INV-2026-3001",
        idempotencyKey: "k-a1",
        plan: "PROFESSIONAL",
        billingCycle: "YEARLY",
        amountPaise: 3838800,
        currency: "INR",
        periodStart: nowIso,
        periodEnd: new Date(Date.now() + 365 * 86_400_000).toISOString(),
        status: "PAID",
        paymentMode: "AUTO_DEBIT",
        paymentReference: "mandate-1",
        paidAt: nowIso,
        notes: null,
        createdAt: nowIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listCoupons").mockResolvedValue([
      {
        id: "cpn-1",
        code: "ANNUAL15",
        title: "Annual 15% Off",
        description: null,
        discountType: "PERCENT",
        discountValue: 15,
        applicablePlanCodes: [],
        maxRedemptions: 100,
        redemptionsCount: 12,
        totalDiscountPaise: 120000,
        totalRevenuePaise: 900000,
        startsAt: null,
        expiresAt: null,
        isActive: true,
        campaignId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listRedemptions").mockResolvedValue([]);
    vi.spyOn(platformService, "listAuditLogs").mockResolvedValue([]);

    // Invalid enum returns 400
    expect(
      (await subAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/subscriptions?renewal=BAD"))).status,
    ).toBe(400);

    const res = await subAnalyticsGet(
      new NextRequest("http://localhost/api/platform/analytics/subscriptions?range=fy"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as { success: boolean; data: SubscriptionAnalyticsSnapshot };
    expect(json.success).toBe(true);
    expect(json.data.kpis.activeSubscriptions).toBe(1);
    expect(json.data.kpis.activeTrials).toBe(1);
    expect(json.data.kpis.renewalsDue7d).toBe(1);
    expect(json.data.kpis.annualBillingSharePct).toBe(100);
    expect(json.data.kpis.autoRenewCount).toBe(1);
    expect(json.data.topCoupons[0]?.code).toBe("ANNUAL15");
    expect(json.data.ledger.rows.find((r) => r.schoolId === "sch-sub-2")?.lifecycleStatus).toBe("RENEWAL_DUE");

    // Renewal filter AUTO_RENEW returns 1
    const autoRes = await subAnalyticsGet(
      new NextRequest("http://localhost/api/platform/analytics/subscriptions?renewal=AUTO_RENEW"),
    );
    const autoJson = (await autoRes.json()) as { data: SubscriptionAnalyticsSnapshot };
    expect(autoJson.data.ledger.matchingCount).toBe(1);

    // Renewal link 404 unknown, 200 valid
    const annSpy = vi.spyOn(platformService, "createAnnouncement").mockResolvedValue({} as never);
    expect(
      (
        await renewalLinkPost(
          new NextRequest("http://localhost/api/platform/subscriptions/renewal-link", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ schoolId: "missing-school" }),
          }),
        )
      ).status,
    ).toBe(404);

    const okLink = await renewalLinkPost(
      new NextRequest("http://localhost/api/platform/subscriptions/renewal-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: "sch-sub-2" }),
      }),
    );
    expect(okLink.status).toBe(200);
    expect(annSpy).toHaveBeenCalledTimes(1);
  });
});
