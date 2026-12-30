import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as infraGet } from "@/app/api/platform/analytics/infrastructure/route";
import { POST as finopsPost } from "@/app/api/platform/infrastructure/finops/route";
import { resetPlatformInfraMemoryForTests } from "@/server/platform/platform-infrastructure-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformAnalyticsService } from "@/server/platform/platform-analytics-service";
import { platformFinanceService } from "@/server/platform/platform-finance-service";
import { platformService } from "@/server/platform/platform-service";
import type { InfrastructureCostsSnapshot } from "@/modules/platform/infrastructure-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-inf-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Platform",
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

describe("Infrastructure Costs Analytics & FinOps APIs", () => {
  beforeEach(() => {
    resetPlatformInfraMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, and 400 validation", async () => {
    expect(
      (await infraGet(new NextRequest("http://localhost/api/platform/analytics/infrastructure"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await infraGet(new NextRequest("http://localhost/api/platform/analytics/infrastructure"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (
        await finopsPost(
          new NextRequest("http://localhost/api/platform/infrastructure/finops", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "SET_BUDGET", monthlyBudgetPaise: 500000 }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPER_ADMIN") as never,
    );
    expect(
      (
        await finopsPost(
          new NextRequest("http://localhost/api/platform/infrastructure/finops", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "SET_BUDGET", monthlyBudgetPaise: -10 }),
          }),
        )
      ).status,
    ).toBe(400);
  });

  it("aggregates Cloud & Infra vouchers, classifies layers, persists budget & FinOps actions", async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformAnalyticsService, "getSnapshot").mockResolvedValue(null as never);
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
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-1",
        schoolId: "s-1",
        schoolName: "School 1",
        schoolUniqueId: "SNX-1",
        invoiceNumber: "INV-1",
        idempotencyKey: "k-1",
        plan: "PROFESSIONAL",
        billingCycle: "MONTHLY",
        amountPaise: 10000000, // Rs 1L rev
        currency: "INR",
        periodStart: nowIso,
        periodEnd: nowIso,
        status: "PAID",
        paymentMode: "UPI",
        paymentReference: "ref",
        paidAt: nowIso,
        notes: null,
        createdAt: nowIso,
      },
    ]);
    vi.spyOn(platformFinanceService, "loadManualVouchers").mockResolvedValue([
      {
        id: "v-1",
        voucherCode: "VCH-1",
        party: "Neon Postgres Cloud",
        costCenter: "Cloud & Infra",
        account: "Corporate Bank",
        entryType: "EXPENSE",
        amountPaise: 500000, // Rs 5k
        signedAmountPaise: -500000,
        gstPaise: 0,
        postingDate: nowIso,
        statusLabel: "Approved",
        source: "MANUAL_VOUCHER",
      },
      {
        id: "v-2",
        voucherCode: "VCH-2",
        party: "MSG91 SMS Gateway",
        costCenter: "Cloud & Infra",
        account: "Corporate Bank",
        entryType: "EXPENSE",
        amountPaise: 300000, // Rs 3k
        signedAmountPaise: -300000,
        gstPaise: 0,
        postingDate: nowIso,
        statusLabel: "Approved",
        source: "MANUAL_VOUCHER",
      },
    ]);

    // Set monthly budget cap = Rs 10,000 (1,000,000 paise) => 80% used => NEAR_BUDGET
    expect(
      (
        await finopsPost(
          new NextRequest("http://localhost/api/platform/infrastructure/finops", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "SET_BUDGET", monthlyBudgetPaise: 1000000 }),
          }),
        )
      ).status,
    ).toBe(201);

    // Queue FinOps action
    expect(
      (
        await finopsPost(
          new NextRequest("http://localhost/api/platform/infrastructure/finops", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              kind: "UPDATE_ACTION",
              actionKey: "rightsize-staging",
              title: "Rightsize Idle Staging Compute",
              status: "QUEUED",
            }),
          }),
        )
      ).status,
    ).toBe(201);

    const res = await infraGet(new NextRequest("http://localhost/api/platform/analytics/infrastructure"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const snap = ((await res.json()) as { data: InfrastructureCostsSnapshot }).data;

    expect(snap.kpis.totalCloudSpendPaise).toBe(800000);
    expect(snap.kpis.costPerSchoolPaise).toBe(800000);
    expect(snap.kpis.infraPctOfRevenue).toBe(8); // 8k / 1L
    expect(snap.kpis.messagingSpendPaise).toBe(300000);
    expect(snap.kpis.finopsSavingsAppliedCount).toBe(1);
    expect(snap.services.rows[0]?.status).toBe("NEAR_BUDGET");
    expect(snap.dataFlags.hasExternalCloudApi).toBe(false);
  });
});
