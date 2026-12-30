import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as revenueGet } from "@/app/api/platform/analytics/revenue/route";
import { POST as remindPost } from "@/app/api/platform/billing/remind/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import type { RevenueAnalyticsSnapshot } from "@/modules/platform/revenue-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-rev-${role}`,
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

describe("Revenue Analytics & Invoice Reminder APIs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks unauthenticated and unauthorized roles cleanly", async () => {
    expect((await revenueGet(new NextRequest("http://localhost/api/platform/analytics/revenue"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect((await revenueGet(new NextRequest("http://localhost/api/platform/analytics/revenue"))).status).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    const opsRemind = await remindPost(
      new NextRequest("http://localhost/api/platform/billing/remind", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ invoiceId: "inv-overdue-1" }),
      }),
    );
    expect(opsRemind.status).toBe(403);
  });

  it("validates query params on revenue GET and returns reconciled waterfall, GST, aging, rails & ledger", async () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const futureYearIso = new Date(nowMs + 180 * 86_400_000).toISOString();
    const past45dIso = new Date(nowMs - 45 * 86_400_000).toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("BILLING_MANAGER") as never,
    );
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
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "sch-1",
          name: "Pune Model School",
          slug: "pune-model",
          uniqueId: "SNX-PM-1",
          code: "PMS",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000010",
          contactEmail: "pms@example.com",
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
        counts: { users: 5, applications: 0, enquiries: 0, admitted: 100, feeCollectedPaise: 0, saasBilledPaise: 1180000 },
      },
    ]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-paid-1",
        schoolId: "sch-1",
        schoolName: "Pune Model School",
        schoolUniqueId: "SNX-PM-1",
        invoiceNumber: "INV-2026-1001",
        idempotencyKey: "k-p1",
        plan: "PROFESSIONAL",
        billingCycle: "YEARLY",
        amountPaise: 1_180_000, // ₹11,800 incl 18% GST -> ₹10,000 sub + ₹1,800 GST
        currency: "INR",
        periodStart: new Date(nowMs - 185 * 86_400_000).toISOString(),
        periodEnd: futureYearIso,
        status: "PAID",
        paymentMode: "UPI",
        paymentReference: "utr-123",
        paidAt: nowIso,
        notes: null,
        createdAt: nowIso,
      },
      {
        id: "inv-overdue-1",
        schoolId: "sch-1",
        schoolName: "Pune Model School",
        schoolUniqueId: "SNX-PM-1",
        invoiceNumber: "INV-2026-1002",
        idempotencyKey: "k-o1",
        plan: "PROFESSIONAL",
        billingCycle: "MONTHLY",
        amountPaise: 399_900,
        currency: "INR",
        periodStart: new Date(nowMs - 75 * 86_400_000).toISOString(),
        periodEnd: past45dIso,
        status: "OVERDUE",
        paymentMode: null,
        paymentReference: null,
        paidAt: null,
        notes: null,
        createdAt: past45dIso,
      },
    ]);
    vi.spyOn(platformService, "listAuditLogs").mockResolvedValue([]);

    // Invalid enum returns 400
    const badRes = await revenueGet(
      new NextRequest("http://localhost/api/platform/analytics/revenue?cycle=DAILY"),
    );
    expect(badRes.status).toBe(400);

    const okRes = await revenueGet(
      new NextRequest("http://localhost/api/platform/analytics/revenue?range=fy&granularity=monthly"),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    const json = (await okRes.json()) as { success: boolean; data: RevenueAnalyticsSnapshot };
    expect(json.success).toBe(true);
    expect(json.data.gstTaxPercent).toBe(18);
    expect(json.data.kpis.grossCollectedPaise).toBe(1_180_000);
    expect(json.data.kpis.gstCollectedPaise).toBe(180_000);
    expect(json.data.kpis.overduePaise).toBe(399_900);
    expect(json.data.kpis.overdueCount).toBe(1);
    expect(json.data.kpis.overdue30PlusCount).toBe(1);
    expect(json.data.kpis.deferredRevenuePaise).toBeGreaterThan(500_000);
    expect(json.data.paymentRails[0]?.key).toBe("UPI_RAZORPAY");
    expect(json.data.paymentRails[0]?.sharePct).toBe(100);
    expect(json.data.aging.buckets.find((b) => b.key === "31_60")?.count).toBe(1);
    expect(json.data.ledger.rows.length).toBe(2);

    // Filter status=OVERDUE -> 1 row
    const overdueRes = await revenueGet(
      new NextRequest("http://localhost/api/platform/analytics/revenue?status=OVERDUE"),
    );
    const overdueJson = (await overdueRes.json()) as { data: RevenueAnalyticsSnapshot };
    expect(overdueJson.data.ledger.matchingCount).toBe(1);
    expect(overdueJson.data.ledger.totalInvoicesInScope).toBe(2);

    // Send reminder succeeds for OVERDUE invoice and rejects PAID invoice
    const createAnnSpy = vi.spyOn(platformService, "createAnnouncement").mockResolvedValue({} as never);
    const paidRemind = await remindPost(
      new NextRequest("http://localhost/api/platform/billing/remind", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ invoiceId: "inv-paid-1" }),
      }),
    );
    expect(paidRemind.status).toBe(400);

    const overdueRemind = await remindPost(
      new NextRequest("http://localhost/api/platform/billing/remind", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ invoiceId: "inv-overdue-1" }),
      }),
    );
    expect(overdueRemind.status).toBe(200);
    expect(createAnnSpy).toHaveBeenCalledTimes(1);
    const rJson = await overdueRemind.json();
    expect(rJson.data.invoiceNumber).toBe("INV-2026-1002");
  });
});
