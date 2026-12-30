import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as supportAnalyticsGet } from "@/app/api/platform/analytics/support/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformService } from "@/server/platform/platform-service";
import type { SupportAnalyticsSnapshot } from "@/modules/platform/support-analytics-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-sup-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Support",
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

describe("Support Analytics API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, and 400 validation", async () => {
    expect(
      (await supportAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/support"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await supportAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/support"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    expect(
      (
        await supportAnalyticsGet(
          new NextRequest("http://localhost/api/platform/analytics/support?priority=CRITICAL"),
        )
      ).status,
    ).toBe(400);
  });

  it("computes priority SLA targets, escalations, module hotspots, CSAT, and filters", async () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const threeHoursAgo = new Date(nowMs - 3 * 3_600_000).toISOString();
    const twoHoursAgo = new Date(nowMs - 2 * 3_600_000).toISOString();
    const fiveHoursAgo = new Date(nowMs - 5 * 3_600_000).toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformService, "listSchools").mockResolvedValue([]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "11111111-1111-4111-8111-111111111111",
        referenceCode: "TKT-URG-1",
        source: "PORTAL_SUPPORT",
        schoolId: "s-1",
        userId: null,
        senderName: "Principal A",
        senderEmail: "a@example.com",
        senderPhone: null,
        schoolName: "Alpha School",
        role: "PRINCIPAL",
        category: "BILLING",
        subject: "Razorpay webhook delay",
        message: "Urgent sync delay",
        rating: null,
        sentiment: "NEGATIVE",
        module: "Fees",
        status: "OPEN",
        priority: "URGENT", // 4h SLA, age 3.5h => SLA Risk!
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: new Date(nowMs - 3.5 * 3_600_000).toISOString(),
        updatedAt: nowIso,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        referenceCode: "TKT-RES-1",
        source: "PORTAL_SUPPORT",
        schoolId: "s-2",
        userId: null,
        senderName: "Admin B",
        senderEmail: "b@example.com",
        senderPhone: null,
        schoolName: "Beta School",
        role: "SCHOOL_ADMIN",
        category: "TECHNICAL",
        subject: "Report card margins",
        message: "Resolved",
        rating: 5,
        sentiment: "POSITIVE",
        module: "Exams",
        status: "RESOLVED",
        priority: "MEDIUM", // 24h SLA, resolved in 2h => met!
        resolutionNotes: "Fixed template",
        resolvedAt: nowIso,
        createdAt: twoHoursAgo,
        updatedAt: nowIso,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        referenceCode: "TKT-RES-2",
        source: "CONTACT_FORM",
        schoolId: null,
        userId: null,
        senderName: "Enquirer",
        senderEmail: "e@example.com",
        senderPhone: null,
        schoolName: "Gamma Academy",
        role: null,
        category: "BILLING",
        subject: "Pricing query",
        message: "Slow reply",
        rating: 3,
        sentiment: "NEUTRAL",
        module: "Fees",
        status: "RESOLVED",
        priority: "URGENT", // 4h SLA, resolved in 5h => breached!
        resolutionNotes: "Answered",
        resolvedAt: nowIso,
        createdAt: fiveHoursAgo,
        updatedAt: nowIso,
      },
    ]);

    const res = await supportAnalyticsGet(
      new NextRequest("http://localhost/api/platform/analytics/support?range=30"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const snap = ((await res.json()) as { data: SupportAnalyticsSnapshot }).data;

    expect(snap.kpis.totalTickets).toBe(3);
    expect(snap.kpis.resolvedCount).toBe(2);
    expect(snap.kpis.openBacklogCount).toBe(1);
    expect(snap.kpis.slaCompliancePct).toBe(50); // 1 of 2 met target
    expect(snap.kpis.csatPct).toBe(50); // 1 of 2 rated >= 4
    expect(snap.kpis.avgRating).toBe(4);
    expect(snap.kpis.firstResponseMinutes).toBeNull();
    expect(snap.escalations.length).toBe(1);
    expect(snap.escalations[0]?.referenceCode).toBe("TKT-URG-1");
    expect(snap.modules[0]?.module).toBe("Fees");
    expect(snap.modules[0]?.count).toBe(2);

    // Filter status=SLA_RISK
    const riskSnap = ((
      await (
        await supportAnalyticsGet(
          new NextRequest("http://localhost/api/platform/analytics/support?status=SLA_RISK"),
        )
      ).json()
    ) as { data: SupportAnalyticsSnapshot }).data;
    expect(riskSnap.tickets.rows.length).toBe(1);
    expect(riskSnap.tickets.rows[0]?.referenceCode).toBe("TKT-URG-1");
    expect(threeHoursAgo).toBeTruthy();
  });

  it("returns honest nulls when no tickets exist", async () => {
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );
    vi.spyOn(platformService, "listSchools").mockResolvedValue([]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([]);

    const snap = ((
      await (
        await supportAnalyticsGet(new NextRequest("http://localhost/api/platform/analytics/support"))
      ).json()
    ) as { data: SupportAnalyticsSnapshot }).data;

    expect(snap.kpis.totalTickets).toBe(0);
    expect(snap.kpis.slaCompliancePct).toBeNull();
    expect(snap.kpis.avgResolutionHours).toBeNull();
    expect(snap.kpis.csatPct).toBeNull();
    expect(snap.opsStrip.botDeflectionPct).toBeNull();
  });
});
