import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as marketingGet } from "@/app/api/platform/analytics/marketing/route";
import { POST as campPost } from "@/app/api/platform/marketing/campaigns/route";
import { PATCH as campPatch } from "@/app/api/platform/marketing/campaigns/[campaignId]/route";
import { resetPlatformMarketingMemoryForTests } from "@/server/platform/platform-marketing-service";
import { resetPlatformFinanceMemoryForTests } from "@/server/platform/platform-finance-service";
import { resetPlatformSalesMemoryForTests } from "@/server/platform/platform-sales-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformService } from "@/server/platform/platform-service";
import type {
  MarketingAnalyticsSnapshot,
  MarketingCampaignRow,
} from "@/modules/platform/marketing-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-mkt-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Marketing",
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

describe("Marketing Analytics & Campaign Tracking APIs", () => {
  beforeEach(() => {
    resetPlatformMarketingMemoryForTests();
    resetPlatformFinanceMemoryForTests();
    resetPlatformSalesMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on marketing GET, campaign POST, and PATCH", async () => {
    expect(
      (await marketingGet(new NextRequest("http://localhost/api/platform/analytics/marketing")))
        .status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await marketingGet(new NextRequest("http://localhost/api/platform/analytics/marketing")))
        .status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (
        await campPost(
          new NextRequest("http://localhost/api/platform/marketing/campaigns", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name: "Blocked Campaign",
              channel: "Google Ads",
              spendRupees: 1000,
            }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    const missingPatch = await campPatch(
      new NextRequest("http://localhost/api/platform/marketing/campaigns/missing-id", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "PAUSED" }),
      }),
      { params: Promise.resolve({ campaignId: "missing-id" }) },
    );
    expect(missingPatch.status).toBe(404);
  });

  it("logs campaigns with idempotency, updates metrics, and reconciles coupons, promos & contact SLA", async () => {
    const now = Date.now();
    const createdIso = new Date(now - 20 * 60_000).toISOString();
    const resolvedIso = new Date(now - 10 * 60_000).toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformPlansService, "listCampaigns").mockResolvedValue([
      {
        id: "pc-1",
        name: "Back to School Promo",
        slug: "bts-2026",
        campaignType: "SEASONAL",
        offerHeadline: "20% Off Annual",
        description: null,
        discountType: "PERCENT",
        discountValue: 20,
        promoCode: "BTS20",
        applicablePlanCodes: [],
        startsAt: null,
        endsAt: null,
        showBannerOnWebsite: true,
        isActive: true,
        participationCount: 4,
        revenueImpactPaise: 2_000_000,
        totalDiscountPaise: 400_000,
        createdAt: createdIso,
        updatedAt: createdIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listCoupons").mockResolvedValue([
      {
        id: "cp-1",
        code: "BTS20",
        title: "Back to School 20%",
        description: null,
        discountType: "PERCENT",
        discountValue: 20,
        applicablePlanCodes: [],
        maxRedemptions: 100,
        redemptionsCount: 4,
        totalDiscountPaise: 400_000,
        totalRevenuePaise: 2_000_000,
        startsAt: null,
        expiresAt: null,
        isActive: true,
        campaignId: "pc-1",
        createdAt: createdIso,
        updatedAt: createdIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listRedemptions").mockResolvedValue([
      {
        id: "rd-1",
        redemptionCode: "RED-001",
        schoolId: "sch-1",
        schoolName: "Apex School",
        schoolDomain: null,
        couponId: "cp-1",
        campaignId: "pc-1",
        codeApplied: "BTS20",
        sourceType: "COUPON",
        planCode: "PRO",
        planName: "Professional",
        billingCycle: "YEARLY",
        discountLabel: "20% OFF",
        orderAmountPaise: 500_000,
        discountPaise: 100_000,
        finalAmountPaise: 400_000,
        status: "REDEEMED",
        invoiceId: null,
        redeemedAt: createdIso,
        createdAt: createdIso,
      },
    ]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "t-1",
        referenceCode: "CNTC-9001",
        source: "CONTACT_FORM",
        schoolId: null,
        userId: null,
        senderName: "Principal A",
        senderEmail: "a@school.example",
        senderPhone: null,
        schoolName: "Model Public",
        role: "PRINCIPAL",
        category: "Sales & Contact Inquiry",
        subject: "Demo inquiry",
        message: "Requesting demo",
        rating: null,
        sentiment: null,
        module: null,
        status: "RESOLVED",
        priority: "MEDIUM",
        resolutionNotes: null,
        resolvedAt: resolvedIso,
        createdAt: createdIso,
        updatedAt: resolvedIso,
      },
    ]);

    // Validation 400 on negative spend
    expect(
      (
        await campPost(
          new NextRequest("http://localhost/api/platform/marketing/campaigns", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name: "Bad",
              channel: "Google Ads",
              spendRupees: -10,
            }),
          }),
        )
      ).status,
    ).toBe(400);

    // Log Google Ads campaign
    const payload = {
      name: "CBSE Search Q4",
      channel: "Google Ads",
      segment: "CBSE / ICSE",
      status: "ACTIVE",
      spendRupees: 10000,
      budgetRupees: 20000,
      mqlCount: 20,
      demosBooked: 5,
      attributedArrRupees: 50000,
      landingPage: "/pricing",
      idempotencyKey: "mkt-idem-001",
    };
    const r1 = await campPost(
      new NextRequest("http://localhost/api/platform/marketing/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    expect(r1.status).toBe(201);
    const created = ((await r1.json()) as { data: MarketingCampaignRow }).data;

    // Duplicate idempotencyKey returns 409 Conflict
    const dup = await campPost(
      new NextRequest("http://localhost/api/platform/marketing/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    expect(dup.status).toBe(409);

    // PATCH status to OPTIMIZING and bump MQLs
    const pRes = await campPatch(
      new NextRequest(`http://localhost/api/platform/marketing/campaigns/${created.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "OPTIMIZING", mqlCount: 25 }),
      }),
      { params: Promise.resolve({ campaignId: created.id }) },
    );
    expect(pRes.status).toBe(200);

    // Snapshot reconciles ad campaign + promo campaign + contact SLA (10 mins)
    const snapRes = await marketingGet(
      new NextRequest("http://localhost/api/platform/analytics/marketing?range=30"),
    );
    expect(snapRes.status).toBe(200);
    expect(snapRes.headers.get("cache-control")).toBe("no-store");
    const json = (await snapRes.json()) as {
      success: boolean;
      data: MarketingAnalyticsSnapshot;
    };
    expect(json.success).toBe(true);
    expect(json.data.hasAdTrackedCampaigns).toBe(true);
    expect(json.data.telemetryConnected.webAnalytics).toBe(false);
    expect(json.data.telemetryConnected.emailEsp).toBe(false);
    expect(json.data.kpis.totalSpendPaise).toBe(1_400_000); // 10k ad + 4k promo discount
    expect(json.data.kpis.totalMqls).toBe(30); // 25 ad + 4 promo + 1 contact form
    expect(json.data.kpis.attributedArrPaise).toBe(7_000_000); // 50k ad + 20k promo
    expect(json.data.opsStrip.couponRedemptionsCount).toBe(1);
    expect(json.data.opsStrip.avgSpeedToLeadMinutes).toBe(10);
    expect(json.data.topPromos[0]?.code).toBe("BTS20");
    expect(json.data.landingPages[0]?.path).toBe("/pricing");

    // Filter channel=Google Ads narrows table & metrics
    const chRes = await marketingGet(
      new NextRequest("http://localhost/api/platform/analytics/marketing?channel=Google+Ads"),
    );
    const chJson = (await chRes.json()) as { data: MarketingAnalyticsSnapshot };
    expect(chJson.data.campaigns.matchingCount).toBe(1);
    expect(chJson.data.kpis.totalSpendPaise).toBe(1_000_000);
  });
});
