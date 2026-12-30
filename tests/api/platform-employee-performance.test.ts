import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as empPerfGet } from "@/app/api/platform/analytics/employees/route";
import { POST as coachingPost } from "@/app/api/platform/employees/coaching/route";
import { resetPlatformEmployeePerfMemoryForTests } from "@/server/platform/platform-employee-performance-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { platformEmployeesService } from "@/server/platform/platform-employees-service";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { platformRetentionService } from "@/server/platform/platform-retention-service";
import { platformSalesService } from "@/server/platform/platform-sales-service";
import { platformService } from "@/server/platform/platform-service";
import type { EmployeePerformanceSnapshot } from "@/modules/platform/employee-performance-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "BILLING_MANAGER" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-ep-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Operations",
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

describe("Employee Performance Analytics & Coaching APIs", () => {
  beforeEach(() => {
    resetPlatformEmployeePerfMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth, 403 RBAC, and 400 validation", async () => {
    expect(
      (await empPerfGet(new NextRequest("http://localhost/api/platform/analytics/employees"))).status,
    ).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (await empPerfGet(new NextRequest("http://localhost/api/platform/analytics/employees"))).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("BILLING_MANAGER") as never,
    );
    expect(
      (
        await coachingPost(
          new NextRequest("http://localhost/api/platform/employees/coaching", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              employeeId: "emp-1",
              employeeName: "Rep A",
              topic: "Discovery Review",
            }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("OPERATIONS") as never,
    );
    expect(
      (
        await empPerfGet(
          new NextRequest("http://localhost/api/platform/analytics/employees?tier=INVALID"),
        )
      ).status,
    ).toBe(400);
  });

  it("reconciles HR employees, CRM quota, retention ownership, support SLA, and persists 1:1 coaching", async () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const twoHoursAgoIso = new Date(nowMs - 2 * 3_600_000).toISOString();
    const twoDaysAgoIso = new Date(nowMs - 2 * 86_400_000).toISOString();

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("OPERATIONS") as never,
    );
    vi.spyOn(platformAdminAuthService, "listAdmins").mockResolvedValue([
      {
        id: "adm-1",
        name: "Rohan Synthetic",
        email: "rohan@scholonix.example",
        phone: null,
        role: "OPERATIONS",
        status: "ACTIVE",
        department: "Enterprise Sales",
        lastLoginAt: nowIso,
        createdByAdminId: null,
        mustChangePassword: false,
        passwordChangedAt: nowIso,
        emailVerifiedAt: nowIso,
        phoneVerifiedAt: null,
        twoFactorEnabled: true,
        createdAt: nowIso,
      },
    ]);
    vi.spyOn(platformEmployeesService, "listEmployees").mockResolvedValue([
      {
        id: "emp-1",
        employeeCode: "EMP001",
        fullName: "Rohan Synthetic",
        email: "rohan@scholonix.example",
        phone: null,
        department: "Enterprise Sales",
        designation: "Enterprise AE",
        status: "ACTIVE",
        workLocation: "Pune",
        joinedAt: "2025-01-10",
        reportingToId: null,
        linkedAdminId: "adm-1",
        avatarUrl: null,
        profileData: null,
        notes: "West India AE",
        source: "employee",
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: "emp-2",
        employeeCode: "EMP002",
        fullName: "Meera Synthetic",
        email: "meera@scholonix.example",
        phone: null,
        department: "Support Ops",
        designation: "Support Engineer",
        status: "ACTIVE",
        workLocation: "Bengaluru",
        joinedAt: "2025-03-01",
        reportingToId: null,
        linkedAdminId: null,
        avatarUrl: null,
        profileData: null,
        notes: null,
        source: "employee",
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: "emp-3",
        employeeCode: "EMP003",
        fullName: "Kiran Synthetic",
        email: "kiran@scholonix.example",
        phone: null,
        department: "Enterprise Sales",
        designation: "Account Executive",
        status: "ACTIVE",
        workLocation: "Kolkata",
        joinedAt: "2025-05-01",
        reportingToId: null,
        linkedAdminId: null,
        avatarUrl: null,
        profileData: null,
        notes: null,
        source: "employee",
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "s-1",
          name: "Synthetic School",
          slug: "syn-1",
          uniqueId: "SNX-1",
          code: "SYN1",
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
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([
      {
        id: "t-1",
        referenceCode: "SUP-1",
        source: "PORTAL_SUPPORT",
        schoolId: "s-1",
        userId: null,
        senderName: "Principal",
        senderEmail: "p@example.com",
        senderPhone: null,
        schoolName: "Synthetic School",
        role: "PRINCIPAL",
        category: "TECHNICAL",
        subject: "Fee receipt",
        message: "Help",
        rating: 5,
        sentiment: "POSITIVE",
        module: "fees",
        status: "RESOLVED",
        priority: "MEDIUM",
        resolutionNotes: "Done",
        resolvedAt: nowIso,
        createdAt: twoHoursAgoIso,
        updatedAt: nowIso,
      },
    ]);
    vi.spyOn(platformSalesService, "loadMonthlyQuotaPaise").mockResolvedValue(10000000); // Rs 1L quota
    vi.spyOn(platformSalesService, "loadCrmDeals").mockResolvedValue([
      {
        id: "d-1",
        dealCode: "DL-1",
        schoolId: null,
        linkedTicketId: null,
        schoolName: "Group A",
        repName: "Rohan Synthetic",
        leadSource: "Inbound Demo",
        region: "West India",
        stage: "CLOSED_WON",
        amountPaise: 12000000, // 120% quota
        targetDate: nowIso.slice(0, 10),
        statusNote: "Won",
        driverTag: "Multi-Campus ERP",
        contactEmail: null,
        createdAt: twoDaysAgoIso,
        closedAt: nowIso,
        origin: "CRM_DEAL",
        revision: 1,
      },
      {
        id: "d-2",
        dealCode: "DL-2",
        schoolId: null,
        linkedTicketId: null,
        schoolName: "Group B",
        repName: "Kiran Synthetic",
        leadSource: "Outbound SDR",
        region: "East & NE",
        stage: "CLOSED_WON",
        amountPaise: 5000000, // 50% quota => COACHING
        targetDate: nowIso.slice(0, 10),
        statusNote: "Won",
        driverTag: null,
        contactEmail: null,
        createdAt: twoDaysAgoIso,
        closedAt: nowIso,
        origin: "CRM_DEAL",
        revision: 1,
      },
    ]);
    vi.spyOn(platformRetentionService, "loadRetentionActions").mockResolvedValue(new Map());

    // Initial GET
    const res1 = await empPerfGet(new NextRequest("http://localhost/api/platform/analytics/employees"));
    expect(res1.status).toBe(200);
    expect(res1.headers.get("cache-control")).toBe("no-store");
    const snap1 = ((await res1.json()) as { data: EmployeePerformanceSnapshot }).data;

    expect(snap1.kpis.activeFteCount).toBe(3); // adm-1 deduplicated into emp-1!
    expect(snap1.kpis.teamQuotaAttainmentPct).toBe(170);
    expect(snap1.kpis.repsAtTargetCount).toBe(1);
    expect(snap1.kpis.salesRepsTotal).toBe(2);
    expect(snap1.kpis.supportSlaPct).toBe(100);
    expect(snap1.kpis.employeeEnps).toBeNull();
    expect(snap1.efficiencyStrip.avgTicketRating).toBe(5);
    expect(snap1.coachingQueue.some((c) => c.employeeId === "emp-3" && c.status === "RECOMMENDED")).toBe(true);

    // Log 1:1 coaching for emp-3
    const coachRes = await coachingPost(
      new NextRequest("http://localhost/api/platform/employees/coaching", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          employeeId: "emp-3",
          employeeName: "Kiran Synthetic",
          topic: "Late-stage procurement",
          status: "SCHEDULED",
          notes: "Pair with VP Sales",
        }),
      }),
    );
    expect(coachRes.status).toBe(201);

    const snap2 = ((
      await (
        await empPerfGet(
          new NextRequest("http://localhost/api/platform/analytics/employees?department=Enterprise+Sales"),
        )
      ).json()
    ) as { data: EmployeePerformanceSnapshot }).data;
    expect(snap2.employees.rows.every((r) => r.department === "Enterprise Sales")).toBe(true);
    expect(snap2.coachingQueue.some((c) => c.employeeId === "emp-3" && c.status === "SCHEDULED")).toBe(true);
  });

  it("returns honest nulls when quota, deals, ratings, and eNPS are absent", async () => {
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );
    vi.spyOn(platformAdminAuthService, "listAdmins").mockResolvedValue([]);
    vi.spyOn(platformEmployeesService, "listEmployees").mockResolvedValue([]);
    vi.spyOn(platformPlansService, "listPlans").mockResolvedValue([]);
    vi.spyOn(platformService, "listSchools").mockResolvedValue([]);
    vi.spyOn(platformService, "listSupportTickets").mockResolvedValue([]);
    vi.spyOn(platformSalesService, "loadMonthlyQuotaPaise").mockResolvedValue(null);
    vi.spyOn(platformSalesService, "loadCrmDeals").mockResolvedValue([]);
    vi.spyOn(platformRetentionService, "loadRetentionActions").mockResolvedValue(new Map());

    const snap = ((
      await (
        await empPerfGet(new NextRequest("http://localhost/api/platform/analytics/employees"))
      ).json()
    ) as { data: EmployeePerformanceSnapshot }).data;

    expect(snap.kpis.revenuePerFtePaise).toBeNull();
    expect(snap.kpis.teamQuotaAttainmentPct).toBeNull();
    expect(snap.kpis.avgCsmRetentionPct).toBeNull();
    expect(snap.kpis.supportSlaPct).toBeNull();
    expect(snap.kpis.employeeEnps).toBeNull();
    expect(snap.dataFlags.hasHrEmployees).toBe(false);
    expect(snap.dataFlags.hasEnpsSurvey).toBe(false);
  });
});
