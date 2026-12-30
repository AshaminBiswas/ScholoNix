import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as unitEconomicsGet } from "@/app/api/platform/analytics/unit-economics/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformFinanceService } from "@/server/platform/platform-finance-service";
import { platformMarketingService } from "@/server/platform/platform-marketing-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformService } from "@/server/platform/platform-service";
import type { UnitEconomicsSnapshot } from "@/modules/platform/unit-economics-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-ue-${role}`,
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

function makeSchool(
  id: string,
  plan: "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL",
  state: string,
  status: "ACTIVE" | "SUSPENDED",
  subStatus: "ACTIVE" | "CANCELED",
  createdAt: string,
) {
  return {
    school: {
      id,
      name: `Synthetic ${id}`,
      slug: id,
      uniqueId: `SNX-${id}`,
      code: id.toUpperCase(),
      category: "Co-Ed",
      affiliationBoard: "CBSE",
      contactPhone: "+919800000001",
      contactEmail: `${id}@example.com`,
      website: null,
      addressLine: null,
      city: "Pune",
      state,
      pinCode: null,
      country: "India",
      status,
      plan,
      billingCycle: "MONTHLY" as const,
      subscriptionStatus: subStatus,
      maxStudentsLimit: 1000,
      maxStaffLimit: 100,
      enabledModules: {
        admissions: true,
        enquiries: true,
        admittedStudents: true,
        feeLedgers: true,
        customFields: false,
        crmIntegration: false,
        reportsExport: true,
        smsAlerts: false,
      },
      suspendedReason: null,
      internalNotes: null,
      onboardingStep: 4,
      onboardingDone: true,
      trialEndsAt: null,
      createdAt,
    },
    users: [],
    counts: {
      users: 10,
      staffCount: 5,
      studentCount: 100,
      applications: 5,
      enquiries: 5,
      admitted: 5,
      feeCollectedPaise: 0,
      saasBilledPaise: 0,
    },
  };
}

describe("Unit Economics Analytics API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, and 400 validation", async () => {
    expect(
      (await unitEconomicsGet(new NextRequest("http://localhost/api/platform/analytics/unit-economics"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await unitEconomicsGet(new NextRequest("http://localhost/api/platform/analytics/unit-economics"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await unitEconomicsGet(
          new NextRequest("http://localhost/api/platform/analytics/unit-economics?status=BOGUS"),
        )
      ).status,
    ).toBe(400);
  });

  it("computes exact paise CAC, Gross Margin, Churn, LTV, Ratio, Payback, Magic Number, and filters", async () => {
    const nowIso = new Date().toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("BILLING_MANAGER") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([
      {
        id: "plan-pro",
        code: "PROFESSIONAL",
        name: "Professional",
        tagline: "Pro plan",
        basePlanTier: "PROFESSIONAL",
        monthlyPaise: 1000000, // Rs 10,000
        yearlyPaise: 12000000,
        isCustomPricing: false,
        customPriceLabel: null,
        maxStudents: 1500,
        maxStaff: 120,
        maxTeachers: 80,
        maxBranches: 1,
        maxStorageMb: 5120,
        badgeText: null,
        isMostPopular: true,
        isActive: true,
        showOnWebsite: true,
        sortOrder: 1,
        features: [],
        moduleEntitlements: {} as never,
        portalEntitlements: {} as never,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    // 2 active paying schools created in window + 1 canceled => logoChurn = 1/3 = 33.3%
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      makeSchool("s-1", "PROFESSIONAL", "Maharashtra", "ACTIVE", "ACTIVE", nowIso),
      makeSchool("s-2", "PROFESSIONAL", "Karnataka", "ACTIVE", "ACTIVE", nowIso),
      makeSchool("s-3", "PROFESSIONAL", "Maharashtra", "SUSPENDED", "CANCELED", nowIso),
    ]);
    // Paid income = Rs 20,000 (2,000,000 paise)
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-1",
        schoolId: "s-1",
        schoolName: "Synthetic s-1",
        schoolUniqueId: "SNX-s-1",
        invoiceNumber: "INV-1",
        idempotencyKey: "k-1",
        plan: "PROFESSIONAL",
        billingCycle: "MONTHLY",
        amountPaise: 2000000,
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
    // Cloud & Infra COGS = Rs 4,000 (400,000 paise) => GM = 80.0%
    // Sales & Marketing Voucher = Rs 10,000 (1,000,000 paise)
    vi.spyOn(platformFinanceService, "loadManualVouchers").mockResolvedValue([
      {
        id: "v-cogs",
        voucherCode: "VCH-1",
        party: "Cloud Provider",
        costCenter: "Cloud & Infra",
        account: "Corporate Bank",
        entryType: "EXPENSE",
        amountPaise: 400000,
        signedAmountPaise: -400000,
        gstPaise: 0,
        postingDate: nowIso,
        statusLabel: "Approved & Recorded",
        source: "MANUAL_VOUCHER",
      },
      {
        id: "v-sm",
        voucherCode: "VCH-2",
        party: "Agency",
        costCenter: "Sales & Marketing",
        account: "Corporate Bank",
        entryType: "EXPENSE",
        amountPaise: 1000000,
        signedAmountPaise: -1000000,
        gstPaise: 0,
        postingDate: nowIso,
        statusLabel: "Approved & Recorded",
        source: "MANUAL_VOUCHER",
      },
    ]);
    // Paid Search campaign = Rs 6,000 (600,000 paise) => total S&M = Rs 16,000 / 2 new = Rs 8,000 CAC (800,000 paise)
    vi.spyOn(platformMarketingService, "loadAdCampaigns").mockResolvedValue([
      {
        id: "cmp-1",
        campaignCode: "CMP-1",
        name: "Search Push",
        channel: "Paid Search",
        segment: "K-12",
        status: "ACTIVE",
        spendPaise: 600000,
        budgetPaise: 1000000,
        mqlCount: 10,
        demosBooked: 4,
        attributedArrPaise: 0,
        roas: null,
        cacPaise: 150000,
        landingPage: null,
        promoCode: null,
        origin: "AD_TRACKED",
        createdAt: nowIso,
        revision: 1,
      },
    ]);

    const res = await unitEconomicsGet(
      new NextRequest("http://localhost/api/platform/analytics/unit-economics?range=30"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const snap = ((await res.json()) as { data: UnitEconomicsSnapshot }).data;
    expect(snap.kpis.activePayingSchools).toBe(2);
    expect(snap.kpis.monthlyArpuPaise).toBe(1000000);
    expect(snap.efficiencyStrip.smSpendPaise).toBe(1600000);
    expect(snap.efficiencyStrip.newSchoolsInWindow).toBe(2);
    expect(snap.kpis.blendedCacPaise).toBe(800000);
    expect(snap.efficiencyStrip.grossMarginPct).toBe(80);
    expect(snap.efficiencyStrip.cogsSharePct).toBe(20);
    expect(snap.efficiencyStrip.monthlyLogoChurnPct).toBe(33.3);
    // LTV = (1,000,000 * 0.8) / 0.333 = 2,402,402 paise
    expect(snap.kpis.avgSchoolLtvPaise).toBe(2402402);
    expect(snap.kpis.ltvToCacRatio).toBe(3);
    // Payback = 800,000 / 800,000 = 1.0 mos
    expect(snap.kpis.cacPaybackMonths).toBe(1);
    // Net new ARR = (2 - 1) * 10,000 * 12 = 120,000 / 16,000 = 7.5
    expect(snap.kpis.magicNumber).toBe(7.5);
    expect(snap.costComposition.length).toBe(2);
    expect(snap.cohorts.rows.some((r) => r.channel === "Paid Search")).toBe(true);

    // Channel filter narrows cohort rows
    const filtered = ((
      await (
        await unitEconomicsGet(
          new NextRequest("http://localhost/api/platform/analytics/unit-economics?channel=Paid+Search"),
        )
      ).json()
    ) as { data: UnitEconomicsSnapshot }).data;
    expect(filtered.cohorts.rows.every((r) => r.channel === "Paid Search")).toBe(true);
  });

  it("returns null (not fabricated estimates) when S&M spend, COGS, and churn are absent", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      makeSchool("s-only", "ESSENTIAL", "Delhi", "ACTIVE", "ACTIVE", nowIso),
    ]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([]);
    vi.spyOn(platformFinanceService, "loadManualVouchers").mockResolvedValue([]);
    vi.spyOn(platformMarketingService, "loadAdCampaigns").mockResolvedValue([]);

    const snap = ((
      await (
        await unitEconomicsGet(new NextRequest("http://localhost/api/platform/analytics/unit-economics"))
      ).json()
    ) as { data: UnitEconomicsSnapshot }).data;

    expect(snap.dataFlags).toEqual({
      hasMarketingSpend: false,
      hasCogsVouchers: false,
      hasChurnHistory: false,
    });
    expect(snap.kpis.blendedCacPaise).toBeNull();
    expect(snap.kpis.avgSchoolLtvPaise).toBeNull();
    expect(snap.kpis.ltvToCacRatio).toBeNull();
    expect(snap.kpis.cacPaybackMonths).toBeNull();
    expect(snap.kpis.magicNumber).toBeNull();
    expect(snap.efficiencyStrip.grossMarginPct).toBeNull();
    expect(snap.efficiencyStrip.monthlyLogoChurnPct).toBe(0);
  });
});
