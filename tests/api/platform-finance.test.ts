import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as financeGet } from "@/app/api/platform/analytics/finance/route";
import { POST as voucherPost } from "@/app/api/platform/finance/vouchers/route";
import { resetPlatformFinanceMemoryForTests } from "@/server/platform/platform-finance-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import type { FinancialAnalyticsSnapshot } from "@/modules/platform/finance-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-fin-${role}`,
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

describe("Financial Analytics & Immutable Voucher APIs", () => {
  beforeEach(() => {
    resetPlatformFinanceMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on finance GET and voucher POST", async () => {
    expect((await financeGet(new NextRequest("http://localhost/api/platform/analytics/finance"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect((await financeGet(new NextRequest("http://localhost/api/platform/analytics/finance"))).status).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    const opsPost = await voucherPost(
      new NextRequest("http://localhost/api/platform/finance/vouchers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entryType: "EXPENSE",
          party: "Cloud bill",
          costCenter: "Cloud & Infra",
          account: "Bank",
          amountRupees: 1000,
        }),
      }),
    );
    expect(opsPost.status).toBe(403);
  });

  it("records immutable expense & tax vouchers with idempotency and reconciles P&L + GST", async () => {
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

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
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-f1",
        schoolId: "sch-1",
        schoolName: "Apex Academy",
        schoolUniqueId: "SNX-1",
        invoiceNumber: "INV-2026-4001",
        idempotencyKey: "k-f1",
        plan: "ENTERPRISE",
        billingCycle: "MONTHLY",
        amountPaise: 1_180_000, // ₹11,800 incl. ₹1,800 GST
        currency: "INR",
        periodStart: nowIso,
        periodEnd: nowIso,
        status: "PAID",
        paymentMode: "UPI",
        paymentReference: "ref-f1",
        paidAt: nowIso,
        notes: null,
        createdAt: nowIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listRedemptions").mockResolvedValue([]);

    // Validation error on negative amount
    expect(
      (
        await voucherPost(
          new NextRequest("http://localhost/api/platform/finance/vouchers", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              entryType: "EXPENSE",
              party: "Bad",
              costCenter: "Cloud & Infra",
              account: "Bank",
              amountRupees: -50,
            }),
          }),
        )
      ).status,
    ).toBe(400);

    // Record Cloud & Infra expense (₹2,000 + ₹300 GST ITC)
    const expPayload = {
      entryType: "EXPENSE",
      party: "Cloud Hosting Bill",
      costCenter: "Cloud & Infra",
      account: "Corporate Bank",
      amountRupees: 2000,
      gstRupees: 300,
      postingDate: todayDate,
      idempotencyKey: "idem-cloud-01",
    };
    const r1 = await voucherPost(
      new NextRequest("http://localhost/api/platform/finance/vouchers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(expPayload),
      }),
    );
    expect(r1.status).toBe(201);

    // Duplicate idempotencyKey returns 409 Conflict
    const dup = await voucherPost(
      new NextRequest("http://localhost/api/platform/finance/vouchers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(expPayload),
      }),
    );
    expect(dup.status).toBe(409);

    // Fetch financial snapshot & verify exact paise reconciliation
    const snapRes = await financeGet(
      new NextRequest("http://localhost/api/platform/analytics/finance?range=30"),
    );
    expect(snapRes.status).toBe(200);
    expect(snapRes.headers.get("cache-control")).toBe("no-store");
    const json = (await snapRes.json()) as { success: boolean; data: FinancialAnalyticsSnapshot };
    expect(json.success).toBe(true);
    expect(json.data.hasManualExpenseVouchers).toBe(true);
    expect(json.data.kpis.totalIncomePaise).toBe(1_180_000);
    expect(json.data.kpis.operatingExpensePaise).toBe(200_000);
    expect(json.data.kpis.netProfitPaise).toBe(980_000);
    expect(json.data.kpis.outputGstPaise).toBe(180_000);
    expect(json.data.kpis.inputTaxCreditPaise).toBe(30_000);
    expect(json.data.kpis.netGstPayablePaise).toBe(150_000);
    expect(json.data.ledger.rows.length).toBe(2);

    // Filter type=EXPENSE returns 1 entry
    const expOnlyRes = await financeGet(
      new NextRequest("http://localhost/api/platform/analytics/finance?type=EXPENSE"),
    );
    const expOnlyJson = (await expOnlyRes.json()) as { data: FinancialAnalyticsSnapshot };
    expect(expOnlyJson.data.ledger.matchingCount).toBe(1);
  });
});
