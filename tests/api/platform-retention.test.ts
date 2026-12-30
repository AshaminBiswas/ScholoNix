import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as retentionGet } from "@/app/api/platform/analytics/retention/route";
import { POST as actionPost } from "@/app/api/platform/retention/actions/route";
import { resetPlatformRetentionMemoryForTests } from "@/server/platform/platform-retention-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformService } from "@/server/platform/platform-service";
import type { ChurnRetentionSnapshot } from "@/modules/platform/retention-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-ret-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Customer Success",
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

describe("Churn & Retention Analytics & Save-Play APIs", () => {
  beforeEach(() => {
    resetPlatformRetentionMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces auth and RBAC on retention GET and save-play POST", async () => {
    expect(
      (await retentionGet(new NextRequest("http://localhost/api/platform/analytics/retention")))
        .status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await retentionGet(new NextRequest("http://localhost/api/platform/analytics/retention")))
        .status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await actionPost(
          new NextRequest("http://localhost/api/platform/retention/actions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              schoolId: "s-1",
              csmOwner: "Owner",
              status: "SAVED",
              riskDriver: "Budget",
            }),
          }),
        )
      ).status,
    ).toBe(403);
  });

  it("computes GRR, logo churn, cohorts, risk drivers, and persists CSM save-plays", async () => {
    const nowIso = new Date().toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listInvoices").mockResolvedValue([
      {
        id: "inv-od-1",
        schoolId: "s-risk",
        schoolName: "At Risk School",
        schoolUniqueId: "SNX-R",
        invoiceNumber: "INV-1",
        idempotencyKey: "k-1",
        plan: "PROFESSIONAL",
        billingCycle: "MONTHLY",
        amountPaise: 399900,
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
        id: "t-esc-1",
        referenceCode: "ESC-1",
        source: "PORTAL_SUPPORT",
        schoolId: "s-risk",
        userId: null,
        senderName: "Principal",
        senderEmail: "p@school.example",
        senderPhone: null,
        schoolName: "At Risk School",
        role: "PRINCIPAL",
        category: "TECHNICAL",
        subject: "Attendance sync issue",
        message: "Urgent",
        rating: null,
        sentiment: "NEGATIVE",
        module: "attendance",
        status: "OPEN",
        priority: "URGENT",
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "s-risk",
          name: "At Risk School",
          slug: "at-risk",
          uniqueId: "SNX-R",
          code: "ARS",
          category: "Co-Ed",
          affiliationBoard: "CBSE",
          contactPhone: "+919800000001",
          contactEmail: "r@example.com",
          website: null,
          addressLine: null,
          city: "Nagpur",
          state: "Maharashtra",
          pinCode: null,
          country: "India",
          status: "ACTIVE",
          plan: "PROFESSIONAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "PAST_DUE",
          maxStudentsLimit: 1000,
          maxStaffLimit: 100,
          enabledModules: { admissions: true, enquiries: true, admittedStudents: true, feeLedgers: true, customFields: false, crmIntegration: false, reportsExport: true, smsAlerts: false },
          suspendedReason: null,
          internalNotes: null,
          onboardingStep: 2,
          onboardingDone: false,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 10, staffCount: 5, studentCount: 50, applications: 5, enquiries: 0, admitted: 40, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
      {
        school: {
          id: "s-churn",
          name: "Churned School",
          slug: "churned",
          uniqueId: "SNX-C",
          code: "CHS",
          category: "Co-Ed",
          affiliationBoard: "STATE",
          contactPhone: "+919800000002",
          contactEmail: "c@example.com",
          website: null,
          addressLine: null,
          city: "Agra",
          state: "Uttar Pradesh",
          pinCode: null,
          country: "India",
          status: "SUSPENDED",
          plan: "ESSENTIAL",
          billingCycle: "MONTHLY",
          subscriptionStatus: "CANCELED",
          maxStudentsLimit: 500,
          maxStaffLimit: 50,
          enabledModules: { admissions: true, enquiries: false, admittedStudents: true, feeLedgers: false, customFields: false, crmIntegration: false, reportsExport: false, smsAlerts: false },
          suspendedReason: "Budget freeze",
          internalNotes: null,
          onboardingStep: 1,
          onboardingDone: false,
          trialEndsAt: null,
          createdAt: nowIso,
        },
        users: [],
        counts: { users: 5, staffCount: 2, studentCount: 0, applications: 0, enquiries: 0, admitted: 0, feeCollectedPaise: 0, saasBilledPaise: 0 },
      },
    ]);

    // 404 for unknown school
    expect(
      (
        await actionPost(
          new NextRequest("http://localhost/api/platform/retention/actions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              schoolId: "missing-school",
              csmOwner: "CSM Lead",
              status: "SAVED",
              riskDriver: "Budget",
            }),
          }),
        )
      ).status,
    ).toBe(404);

    // First check auto-flagged risk & churn
    const snap1 = (
      await (
        await retentionGet(new NextRequest("http://localhost/api/platform/analytics/retention"))
      ).json()
    ).data as ChurnRetentionSnapshot;
    expect(snap1.kpis.churnedSchoolsCount).toBe(1);
    expect(snap1.kpis.atRiskSchoolsCount).toBe(1);
    expect(snap1.kpis.hasExpansionLedger).toBe(false);
    expect(snap1.earlyWarnings.overdueInvoicesCount).toBe(1);
    expect(snap1.earlyWarnings.openEscalationsCount).toBe(1);
    expect(snap1.cohorts.length).toBeGreaterThanOrEqual(1);

    // Log a CSM Save-Play moving s-risk -> SAVED
    const saveRes = await actionPost(
      new NextRequest("http://localhost/api/platform/retention/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolId: "s-risk",
          csmOwner: "CSM Lead",
          status: "SAVED",
          riskDriver: "Dunning",
          savePlay: "Auto-Dunning Retry",
          notes: "Recovered via UPI link",
        }),
      }),
    );
    expect(saveRes.status).toBe(201);

    // Verify updated snapshot reflects saved count & 100% save-play success
    const snap2Res = await retentionGet(
      new NextRequest("http://localhost/api/platform/analytics/retention"),
    );
    expect(snap2Res.headers.get("cache-control")).toBe("no-store");
    const snap2 = ((await snap2Res.json()) as { data: ChurnRetentionSnapshot }).data;
    expect(snap2.opsStrip.savedCount).toBe(1);
    expect(snap2.opsStrip.savePlaySuccessPct).toBe(100);
    expect(snap2.kpis.atRiskSchoolsCount).toBe(0);
  });
});
