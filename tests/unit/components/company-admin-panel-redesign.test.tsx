// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { ThemeProvider } from "@/components/theme/theme-provider";
import { CompanyAdminPanel } from "@/modules/platform/components/company-admin-panel";
import {
  buildPlatformRouteUrl,
  parsePlatformSubSegments,
} from "@/modules/platform/routing";
import type { PlatformOverviewData, PlatformSchoolEntry } from "@/modules/platform/types";

const mockOverview: PlatformOverviewData = {
  periodDays: 30,
  kpis: {
    totalSchools: 2,
    activeSchools: 1,
    trialSchools: 1,
    suspendedSchools: 0,
    totalUsers: 45,
    totalApplications: 18,
    totalEnquiries: 10,
    totalAdmittedStudents: 120,
    studentFeeCollectedPaise: 5000000,
    saasRevenueCollectedPaise: 399900,
    saasPendingPaise: 199900,
    openSupportTickets: 1,
    mrrPaise: 599800,
    feeVolumePeriodPaise: 5000000,
    trialsExpiringNext7Days: 1,
    schoolsDelta: 1,
    schoolsGrowthPct: 100,
    activeSchoolsDelta: 1,
    activeSchoolsGrowthPct: 100,
    usersDelta: 20,
    usersGrowthPct: 80,
    admissionsDelta: 0,
    admissionsGrowthPct: 0,
    feeVolumeGrowthPct: 12.5,
    mrrGrowthPct: 20,
    ticketsDelta: 1,
    ticketsGrowthPct: 100,
  },
  planBreakdown: [
    { plan: "ESSENTIAL", label: "Essential", count: 1, percentage: 50 },
    { plan: "PROFESSIONAL", label: "Professional", count: 1, percentage: 50 },
    { plan: "ENTERPRISE", label: "Enterprise", count: 0, percentage: 0 },
    { plan: "CUSTOM", label: "Custom", count: 0, percentage: 0 },
  ],
  subscriptionBreakdown: [
    { status: "ACTIVE", label: "Active", count: 1, percentage: 50 },
    { status: "TRIALING", label: "Trialing", count: 1, percentage: 50 },
    { status: "PAST_DUE", label: "Past Due", count: 0, percentage: 0 },
    { status: "CANCELED", label: "Canceled", count: 0, percentage: 0 },
  ],
  boardBreakdown: [{ board: "CBSE", count: 2 }],
  signupTrend: [{ label: "Nov 26", count: 2 }],
  dailySignupTrend: [
    { date: "2026-11-26", label: "Nov 26", count: 1 },
    { date: "2026-11-27", label: "Nov 27", count: 1 },
  ],
  expiringTrials: [],
  recentRegistrations: [],
  recentOpenTickets: [
    {
      id: "t-1",
      referenceCode: "SUP-9001",
      source: "PORTAL_SUPPORT",
      schoolId: "s-1",
      userId: null,
      senderName: "Principal",
      senderEmail: "p@school.example",
      senderPhone: null,
      schoolName: "Green Valley School",
      role: "PRINCIPAL",
      category: "ACCESS",
      subject: "Staff OTP delay",
      message: "Help check OTP delivery",
      rating: null,
      sentiment: null,
      module: "auth",
      status: "OPEN",
      priority: "HIGH",
      resolutionNotes: null,
      resolvedAt: null,
      createdAt: "2026-11-27T04:00:00.000Z",
      updatedAt: "2026-11-27T04:00:00.000Z",
    },
  ],
  recentAuditLogs: [],
  health: {
    databaseConnected: true,
    dbLatencyMs: 14,
    redisConfigured: true,
    redisLatencyMs: 6,
    avgApiResponseMs: 32,
    blockedRequests24h: 0,
    lastCheckedIso: "2026-11-27T05:00:00.000Z",
    platformSchemaProvisioned: true,
    admissionsSchemaProvisioned: true,
    serverTimeIso: "2026-11-27T05:00:00.000Z",
    environment: "test",
  },
};

const mockSchools: PlatformSchoolEntry[] = [
  {
    school: {
      id: "s-1",
      name: "Green Valley Synthetic School",
      slug: "green-valley",
      uniqueId: "SNX-2026-ABCD",
      code: "GVS",
      category: "Co-Ed",
      affiliationBoard: "CBSE",
      contactPhone: "+919800000001",
      contactEmail: "office@gvs.example",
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
      maxStudentsLimit: 2000,
      maxStaffLimit: 200,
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
      createdAt: "2026-11-27T04:00:00.000Z",
    },
    users: [],
    counts: {
      users: 25,
      staffCount: 15,
      studentCount: 100,
      applications: 12,
      enquiries: 5,
      admitted: 100,
      feeCollectedPaise: 5000000,
      saasBilledPaise: 399900,
    },
  },
];

describe("CompanyAdminPanel Command Center Redesign", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/admin");
    document.documentElement.classList.remove("dark", "light");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/overview")) {
          return new Response(JSON.stringify({ success: true, data: { ...mockOverview, periodDays: 7 } }), {
            status: 200,
          });
        }
        if (url.includes("/api/platform/schools/s-1/data")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                schoolId: "s-1",
                settings: { currentAcademicYear: "2026-27", applicationPrefix: "APP", enabledGrades: ["Class V"] },
                applications: [
                  {
                    id: "app-1",
                    applicationCode: "APP-2026-0001",
                    admissionNumber: "ADM-2026-011",
                    studentName: "Aarav Sharma",
                    gender: "Male",
                    dateOfBirth: "2015-04-12",
                    bloodGroup: "O+",
                    nationality: "Indian",
                    studentIdNumber: "STU-001",
                    previousSchool: "Sunrise Public School",
                    admissionType: "FRESH",
                    gradeApplied: "Class V",
                    academicYear: "2026-27",
                    guardianName: "Rajesh Sharma",
                    guardianRelation: "Father",
                    guardianPhone: "9876543210",
                    guardianEmail: "rajesh.sharma@example.com",
                    fatherName: "Rajesh Sharma",
                    fatherPhone: "9876543210",
                    motherName: "Priya Sharma",
                    motherPhone: "9876500001",
                    studentDetails: {
                      email: "aarav.sharma@example.com",
                      phone: "9876543210",
                      address: { addressLine1: "42 Park Street", city: "Kolkata", state: "WB", postalCode: "700016" },
                    },
                    guardianDetails: {
                      primary: { fullName: "Rajesh Sharma", relationship: "Father", occupation: "Engineer", phone: "9876543210" },
                      secondary: { fullName: "Priya Sharma", relationship: "Mother", phone: "9876500001" },
                      sameAsStudentAddress: true,
                      emergencyContactNumber: "9876543210",
                      preferredCommunicationMode: "WhatsApp",
                    },
                    academicDetails: {
                      previousSchoolName: "Sunrise Public School",
                      boardCurriculum: "CBSE",
                      lastStandardStudied: "Class IV",
                      yearOfCompletion: "2026",
                      percentage: 94.5,
                    },
                    documentsChecklist: [{ key: "birth_cert", label: "Birth Certificate", submitted: true, verified: true }],
                    uploadedDocuments: [],
                    status: "ADMITTED",
                    verificationStatus: "VERIFIED",
                    enrollmentStatus: "ACTIVE",
                    appliedAt: "2026-03-01T10:00:00.000Z",
                    admittedAt: "2026-03-10T10:00:00.000Z",
                  },
                ],
                enquiries: [],
                feeLedgers: [
                  {
                    id: "led-1",
                    applicationId: "app-1",
                    studentName: "Aarav Sharma",
                    academicYear: "2026-27",
                    totalFeePaise: 5000000,
                    concessionPaise: 500000,
                    paidPaise: 3000000,
                    outstandingPaise: 1500000,
                    updatedAt: "2026-03-10T10:00:00.000Z",
                  },
                ],
                feePayments: [
                  {
                    id: "pay-1",
                    applicationId: "app-1",
                    receiptNumber: "REC-2026-001",
                    studentName: "Aarav Sharma",
                    feeHead: "Admission Fee",
                    amountPaise: 3000000,
                    paymentMode: "UPI",
                    paymentDate: "2026-03-10T10:00:00.000Z",
                  },
                ],
                saasInvoices: [],
                supportTickets: [],
              },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ success: true, passkeys: [], users: [], logs: [] }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders redesigned Command Center overview, charts, schools table, health strip, sidebar collapse, and Light/Dark toggle", async () => {
    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{
            id: "pa-1",
            name: "Founder Admin",
            email: "founder@scholonix.example",
            platformRole: "SUPER_ADMIN",
            twoFactorEnabled: true,
            passkeyCount: 1,
          }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole("heading", { name: "Platform Overview", level: 2 })).toBeTruthy();
    expect(screen.getByText("MRR (Monthly Recurring)")).toBeTruthy();
    expect(screen.getByText("New School Signups")).toBeTruthy();
    expect(screen.getByText("Schools by Plan")).toBeTruthy();
    expect(screen.getByText("Subscription Status")).toBeTruthy();
    expect(screen.getByText("SUP-9001")).toBeTruthy();
    expect(screen.getByText("All Systems Operational")).toBeTruthy();
    expect(screen.getAllByText("Green Valley Synthetic School").length).toBeGreaterThanOrEqual(1);

    // Collapse sidebar toggles cleanly & persists
    const collapseBtn = screen.getByRole("button", { name: "Collapse sidebar" });
    fireEvent.click(collapseBtn);
    expect(window.localStorage.getItem("snx_platform_sidebar_collapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();

    // Timeframe selector fetches updated period
    const periodSelect = screen.getByLabelText("Overview timeframe");
    fireEvent.change(periodSelect, { target: { value: "7" } });
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/platform/overview?days=7",
        expect.objectContaining({ cache: "no-store" }),
      );
    });

    // Provision Modal opens directly from Overview button
    fireEvent.click(screen.getByRole("button", { name: /Provision New School/i }));
    expect(await screen.findByRole("dialog", { name: "Provision New School" }, { timeout: 10000 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close provision modal" }));

    // Light -> Dark toggle updates html class cleanly
    const themeBtn = screen.getByRole("button", { name: /Switch to dark mode/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    expect(screen.getByTitle("Clients")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByTitle("Schools")).toBeTruthy();
    expect(screen.getByTitle("Academics & Tree")).toBeTruthy();
    expect(screen.getByTitle("Parents & Guardians")).toBeTruthy();
    expect(screen.getByTitle("Global Users")).toBeTruthy();

    // Clients dropdown toggles cleanly; clicking Schools opens All Schools List and updates URL
    fireEvent.click(screen.getByTitle("Schools"));
    expect(window.location.pathname).toBe("/admin/clients/schools");
    expect(screen.getByTitle("Clients").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTitle("Schools").getAttribute("aria-expanded")).toBeNull();
    expect(await screen.findByText(/All Schools List/i, {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getAllByText(/Green Valley Synthetic School/i).length).toBeGreaterThanOrEqual(1);

    // Clicking a school opens the full-page All Details view and updates URL
    fireEvent.click(screen.getByRole("button", { name: /View All Details/i }));
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1");
    expect(screen.getByRole("button", { name: /Back to All Schools/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Download Complete School Data/i })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByText(/Aarav Sharma/i).length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole("button", { name: /Users & Sessions/i }));
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/users");

    fireEvent.click(screen.getAllByRole("button", { name: /^Academics & Tree$/i }).at(-1)!);
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/academics");

    fireEvent.click(screen.getAllByRole("button", { name: /^Parents & Guardians$/i }).at(-1)!);
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/parents");

    fireEvent.click(screen.getAllByRole("button", { name: /^Students$/i }).at(-1)!);
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/students");
    expect(screen.getByPlaceholderText(/Search student, parent, phone, class/i)).toBeTruthy();

    // Clicking a student opens their dedicated Student Details Dossier and updates URL
    fireEvent.click(screen.getByRole("button", { name: /View Details/i }));
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/students/app-1");
    expect(screen.getByText(/Student Personal & Contact Details/i)).toBeTruthy();
    expect(screen.getByText(/Parent, Guardian & Emergency Details/i)).toBeTruthy();
    expect(screen.getByText(/Previous School & Academic History/i)).toBeTruthy();
    expect(screen.getByText(/Sunrise Public School/i)).toBeTruthy();
    expect(screen.getByText(/REC-2026-001/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Back to Students List/i }));
    expect(window.location.pathname).toBe("/admin/clients/schools/s-1/students");

    // Returning to All Schools list cleanly works & updates URL
    fireEvent.click(screen.getByRole("button", { name: /Back to All Schools/i }));
    expect(window.location.pathname).toBe("/admin/clients/schools");
    expect(screen.getByText(/All Schools List/i)).toBeTruthy();

    fireEvent.click(screen.getByTitle("Clients"));
    expect(screen.getByTitle("Clients").getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTitle("Schools")).toBeNull();
    fireEvent.click(screen.getByTitle("Clients"));
    expect(screen.getByTitle("Clients").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTitle("Schools")).toBeTruthy();
    for (const label of [
      "Employees",
      "Recruitment",
      "Attendance",
      "Leave & Holidays",
      "Payroll",
      "Expenses",
      "Tasks & Projects",
      "Sales & Invoicing",
      "Documents",
      "Reports",
    ]) {
      expect(screen.getByTitle(label)).toBeTruthy();
    }

    fireEvent.click(screen.getByTitle("Reports"));
    expect(await screen.findByText(/Platform Reports & Exports/i, {}, { timeout: 10000 })).toBeTruthy();

    // Navigate to Settings tab
    fireEvent.click(screen.getByTitle("Settings"));
    expect(window.location.pathname).toBe("/admin/settings");
    expect(await screen.findByText(/Company Portal & Account Settings/i, {}, { timeout: 10000 })).toBeTruthy();

    // Verify nested URL parser supports both canonical and singular/short route segments
    expect(parsePlatformSubSegments(["clint", "school", "school-1", "student", "app-1"])).toEqual({
      tab: "schools",
      schoolId: "school-1",
      schoolSubTab: "students",
      studentId: "app-1",
    });
    expect(
      buildPlatformRouteUrl("/company-admin-pannel", {
        tab: "schools",
        schoolId: "school-1",
        schoolSubTab: "students",
        studentId: "app-1",
      }),
    ).toBe("/company-admin-pannel/clients/schools/school-1/students/app-1");

    expect(parsePlatformSubSegments(["clients", "academics"])).toEqual({
      tab: "academics",
      schoolId: null,
      schoolSubTab: "all",
      studentId: null,
    });
    expect(parsePlatformSubSegments(["clients", "parents"])).toEqual({
      tab: "parents",
      schoolId: null,
      schoolSubTab: "all",
      studentId: null,
    });
    expect(
      buildPlatformRouteUrl("/admin", {
        tab: "schools",
        schoolId: "school-1",
        schoolSubTab: "academics",
        studentId: null,
      }),
    ).toBe("/admin/clients/schools/school-1/academics");

    expect(parsePlatformSubSegments(["analytics", "revenue"])).toEqual({
      tab: "analytics",
      schoolId: null,
      schoolSubTab: "all",
      studentId: null,
      analyticsSection: "revenue",
    });
    expect(
      buildPlatformRouteUrl("/admin", {
        tab: "analytics",
        schoolId: null,
        schoolSubTab: "all",
        studentId: null,
        analyticsSection: "geography",
      }),
    ).toBe("/admin/analytics/geography");
  });

  it("opens expandable Business Analytics submenu, fetches /api/platform/analytics, and switches sub-views with filter chips", async () => {
    const analyticsPayload = {
      generatedAtIso: "2026-12-30T08:00:00.000Z",
      timezone: "Asia/Kolkata",
      filters: { range: "30", granularity: "monthly", compare: "prev_period", state: "ALL", plan: "ALL" },
      window: {
        startIso: "2026-12-01T00:00:00.000Z",
        endIso: "2026-12-30T23:59:59.000Z",
        label: "Last 30 Days",
        days: 30,
        compareLabel: "vs previous period",
      },
      availableStates: ["Karnataka", "Maharashtra"],
      availability: {
        hasExpenseLedger: false,
        hasWebsiteTraffic: false,
        hasInfraCostBilling: false,
        hasUsageCounters: false,
        hasWebhookTelemetry: false,
        hasOutboxTelemetry: false,
        hasCallTelemetry: false,
        databaseConnected: true,
      },
      executiveKpis: {
        mrrPaise: 399900,
        mrrGrowthPct: 12.5,
        arrPaise: 4798800,
        potentialTrialMrrPaise: 799900,
        activePayingSchools: 1,
        netPayingDelta: 1,
        newRegistrations: 2,
        registrationsGrowthPct: 100,
        churnRatePct: 0,
        churnDeltaPct: 0,
        netCashflowPaise: 399900,
        collectedInWindowPaise: 399900,
        collectedMarginPct: null,
        totalRegisteredSchools: 2,
        activeTrialSchools: 1,
        trialConversionRatePct: 50,
        totalActiveStudents: 200,
        totalStaffUsers: 15,
        arpaPaise: 399900,
        outstandingPaise: 0,
        overdueInvoiceCount: 0,
        unpaidInvoiceCount: 0,
        overdueOver30DaysCount: 0,
        discountGivenPaise: 0,
        estimatedLtvPaise: null,
      },
      series: [
        { key: "2026-11", label: "Nov 26", revenuePaise: 200000, expensesPaise: null, netProfitPaise: null, newRegistrations: 1, newPaying: 1, cancelled: 0, netGrowth: 1 },
        { key: "2026-12", label: "Dec 26", revenuePaise: 399900, expensesPaise: null, netProfitPaise: null, newRegistrations: 1, newPaying: 1, cancelled: 0, netGrowth: 1 },
      ],
      sparklines: { mrr: [200000, 399900], registrations: [1, 1], paying: [1, 1], churn: [0, 0] },
      planDistribution: [
        { plan: "PROFESSIONAL", label: "Professional", schools: 1, activePaying: 1, trialing: 0, cancelled: 0, mrrPaise: 399900, sharePct: 100, churnPct: 0, monthlyPricePaise: 399900 },
        { plan: "ENTERPRISE", label: "Enterprise", schools: 1, activePaying: 0, trialing: 1, cancelled: 0, mrrPaise: 0, sharePct: 0, churnPct: 0, monthlyPricePaise: 799900 },
      ],
      billingCycleMix: [{ key: "MONTHLY", label: "Monthly Billing", count: 1, percentage: 100, mrrPaise: 399900 }],
      subscriptionStatusMix: [{ status: "ACTIVE", label: "Active", count: 1, percentage: 50 }],
      funnel: [
        { key: "registered", label: "Registered Schools", count: 2, pctOfTop: 100, conversionLabel: "100% baseline" },
        { key: "paid", label: "Paid Customers", count: 1, pctOfTop: 50, conversionLabel: "50% active conversion" },
      ],
      funnelBasisLabel: "Derived from registered school lifecycle.",
      geoBreakdown: [
        { state: "Maharashtra", totalSchools: 1, activePaying: 1, trialSchools: 0, studentCount: 200, mrrPaise: 399900, collectedPaise: 399900, sharePct: 100 },
      ],
      upcomingRenewals: { count7Days: 1, count30Days: 1, potentialRenewalPaise7d: 799900, schools: [] },
      atRiskCustomers: { count: 0, mrrAtRiskPaise: 0, schools: [] },
      outstandingPayments: { totalPaise: 0, unpaidCount: 0, overdueCount: 0, overdue30PlusCount: 0, agingBuckets: [] },
      alerts: [],
      marketing: { activeCampaigns: 0, totalCampaigns: 0, activeCoupons: 0, totalCoupons: 0, totalRedemptions: 0, totalDiscountPaise: 0, totalOrderRevenuePaise: 0, campaigns: [], coupons: [] },
      product: { enabledModuleCounts: [], onboardingCompletedCount: 1, onboardingCompletionPct: 50, totalEnquiries: 10, totalApplications: 18, totalAdmitted: 12, studentFeeVolumePaise: 5000000, avgStudentsPerActiveSchool: 200, usageCounters: [] },
      employees: { totalEmployees: 0, activeEmployees: 0, onLeaveEmployees: 0, inactiveEmployees: 0, totalPlatformAdmins: 1, activePlatformAdmins: 1, mfaAdoptedAdmins: 1, departments: [], adminRoles: [{ role: "SUPER_ADMIN", count: 1 }] },
      support: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, avgResolutionHours: null, avgRating: null, byPriority: [], byCategory: [], bySentiment: [], byModule: [] },
      infrastructure: { databaseConnected: true, dbLatencyMs: 12, redisConfigured: false, redisLatencyMs: null, blockedRequests24h: 0, outboxByStatus: [], webhooksByStatus: [], commsCallsTotal: 0, commsCallDurationMinutes: 0, commsMessagesTotal: 0 },
      forecast: { methodLabel: "Linear projection", mrrSlopePaisePerPeriod: 199900, projectedPoints: [] },
      reportDatasets: [
        { id: "executive-summary", title: "Executive KPI Summary", description: "KPI summary", rowCount: 2, headers: ["Metric", "Value"], rows: [["MRR", "3999.00"]] },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/analytics/infrastructure")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                generatedAtIso: "2026-12-30T12:30:00.000Z",
                timezone: "Asia/Kolkata",
                window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
                filters: { range: "30", category: "ALL", status: "ALL", q: "" },
                dataFlags: { hasInfraVouchers: false, hasMonthlyBudget: false, hasExternalCloudApi: false },
                kpis: { totalCloudSpendPaise: 0, monthlyBudgetPaise: null, costPerSchoolPaise: null, activeSchoolsCount: 1, infraPctOfRevenue: null, computeSpendPaise: 0, messagingSpendPaise: 0, finopsSavingsAppliedCount: 0 },
                telemetry: { databaseConnected: true, dbLatencyMs: 12, redisConfigured: false, redisLatencyMs: null, commsCallsTotal: 0, commsCallDurationMinutes: 0, commsMessagesTotal: 0, usageCounters: [], outboxCount: 0, webhooksCount: 0 },
                monthlySeries: [],
                layers: [],
                finopsQueue: [],
                services: { totalInScope: 0, matchingCount: 0, rows: [] },
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/analytics")) {
          return new Response(JSON.stringify({ success: true, data: analyticsPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{
            id: "pa-1",
            name: "Founder Admin",
            email: "founder@scholonix.example",
            platformRole: "SUPER_ADMIN",
            twoFactorEnabled: true,
          }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
        />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByTitle("Business Analytics"));
    expect(window.location.pathname).toBe("/admin/analytics");
    expect(await screen.findByText("Executive SaaS Performance", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Revenue & Business Growth")).toBeTruthy();
    expect(screen.getByText("Subscription Distribution")).toBeTruthy();
    expect(screen.getByText("School Growth Analytics")).toBeTruthy();
    expect(screen.getByText("Customer Acquisition Funnel")).toBeTruthy();
    expect(screen.getByText("Revenue by Geographic Region")).toBeTruthy();
    expect(screen.getByText("Top Performing Subscription Plans")).toBeTruthy();
    expect(screen.getAllByText("Maharashtra").length).toBeGreaterThanOrEqual(2);

    // State filter creates removable active chip and refetches API
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "Maharashtra" } });
    expect(screen.getByText("State: Maharashtra")).toBeTruthy();
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining("state=Maharashtra"),
        expect.any(Object),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear All Filters" }));
    expect(screen.queryByText("State: Maharashtra")).toBeNull();

    // Switch to Infrastructure Costs submenu item (16th dedicated sub-panel)
    fireEvent.click(screen.getByRole("button", { name: "Infrastructure Costs" }));
    expect(window.location.pathname).toBe("/admin/analytics/infrastructure");
    expect(await screen.findByText("Infrastructure Costs Analytics", { selector: "h2" }, { timeout: 10000 })).toBeTruthy();
  });

  it("renders Revenue Analytics with Waterfall/Trend switch, Invoice Receipt modal, and Send Reminder action", async () => {
    const revPayload = {
      generatedAtIso: "2026-12-30T08:00:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", granularity: "monthly", plan: "ALL", cycle: "ALL", state: "ALL", status: "ALL", aging: "ALL", q: "" },
      availableStates: ["Maharashtra"],
      gstTaxPercent: 18,
      kpis: {
        mrrPaise: 399900,
        mrrGrowthPct: 12.5,
        activePayingSchools: 1,
        arrPaise: 4798800,
        arrGrowthPct: 12.5,
        netNewMrrPaise: 399900,
        netNewGrowthPct: 12.5,
        nrrPct: 100,
        grossCollectedPaise: 1180000,
        collectionRatePct: 75,
        overduePaise: 399900,
        overdueCount: 1,
        overdue30PlusCount: 1,
        arpaPaise: 399900,
        ltvPaise: null,
        ltvToCacAvailable: false,
        deferredRevenuePaise: 500000,
        gstCollectedPaise: 180000,
      },
      waterfall: {
        startMrrPaise: 200000,
        newBizMrrPaise: 199900,
        expansionMrrPaise: 0,
        reactivationMrrPaise: 0,
        contractionMrrPaise: 0,
        churnMrrPaise: 0,
        endMrrPaise: 399900,
        netNewMrrPaise: 199900,
        logoChurnPct: 0,
        hasUpgradeEventLedger: false,
      },
      trend: [
        { key: "2026-11", label: "Nov 2026", recognizedMrrPaise: 200000, cashCollectedPaise: 200000 },
        { key: "2026-12", label: "Dec 2026", recognizedMrrPaise: 399900, cashCollectedPaise: 1180000 },
      ],
      planMix: [{ plan: "PROFESSIONAL", label: "Professional", schools: 1, mrrPaise: 399900, sharePct: 100 }],
      paymentRails: [{ key: "UPI_RAZORPAY", label: "UPI / Razorpay", count: 1, amountPaise: 1180000, sharePct: 100 }],
      aging: {
        dunningRecoveryPct: 75,
        buckets: [
          { key: "0_15", label: "0–15 Days", filterStatus: "PENDING", count: 0, amountPaise: 0 },
          { key: "16_30", label: "16–30 Days", filterStatus: "PENDING", count: 0, amountPaise: 0 },
          { key: "31_60", label: "31–60 Days", filterStatus: "OVERDUE", count: 1, amountPaise: 399900 },
          { key: "60_PLUS", label: "60+ Days", filterStatus: "OVERDUE", count: 0, amountPaise: 0 },
        ],
      },
      addons: { hasAddonData: true, totalMonthlyPaise: 0, pctOfMrr: 0, items: [] },
      ledger: {
        totalInvoicesInScope: 2,
        matchingCount: 2,
        rows: [
          {
            id: "inv-p1",
            schoolId: "s-1",
            invoiceNumber: "INV-2026-9001",
            schoolName: "Green Valley Synthetic School",
            plan: "PROFESSIONAL",
            planLabel: "Professional",
            billingCycle: "YEARLY",
            state: "Maharashtra",
            subtotalPaise: 1000000,
            gstPaise: 180000,
            totalPaise: 1180000,
            status: "PAID",
            paymentMode: "UPI",
            paymentReference: "utr-9001",
            paidAt: "2026-12-28T00:00:00.000Z",
            periodStart: "2026-12-01T00:00:00.000Z",
            periodEnd: "2027-12-01T00:00:00.000Z",
            createdAt: "2026-12-01T00:00:00.000Z",
            agingBucketKey: null,
            remindedAt: null,
          },
          {
            id: "inv-o1",
            schoolId: "s-1",
            invoiceNumber: "INV-2026-9002",
            schoolName: "Green Valley Synthetic School",
            plan: "PROFESSIONAL",
            planLabel: "Professional",
            billingCycle: "MONTHLY",
            state: "Maharashtra",
            subtotalPaise: 338898,
            gstPaise: 61002,
            totalPaise: 399900,
            status: "OVERDUE",
            paymentMode: null,
            paymentReference: null,
            paidAt: null,
            periodStart: "2026-10-01T00:00:00.000Z",
            periodEnd: "2026-11-01T00:00:00.000Z",
            createdAt: "2026-10-01T00:00:00.000Z",
            agingBucketKey: "31_60",
            remindedAt: null,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/billing/remind")) {
          return new Response(
            JSON.stringify({ success: true, data: { invoiceId: "inv-o1", invoiceNumber: "INV-2026-9002", remindedAt: "2026-12-30T08:05:00.000Z" } }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/analytics/revenue")) {
          return new Response(JSON.stringify({ success: true, data: revPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "revenue" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("MRR Movement Waterfall", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Revenue Mix & Channels")).toBeTruthy();
    expect(screen.getByText("Invoice Aging & Collection Health")).toBeTruthy();
    expect(screen.getByText("INV-2026-9001")).toBeTruthy();
    expect(screen.getByText("INV-2026-9002")).toBeTruthy();

    // Switch Waterfall -> 6-Mo Trend
    fireEvent.click(screen.getByRole("button", { name: "6-Mo Trend" }));
    expect(screen.getByText("Recognized MRR (Accrual)")).toBeTruthy();

    // Compare toggle On -> Off
    fireEvent.click(screen.getByRole("button", { name: /Compare: On/i }));
    expect(screen.getByRole("button", { name: /Compare: Off/i })).toBeTruthy();

    // View Receipt modal opens & closes
    fireEvent.click(screen.getByRole("button", { name: "View Receipt" }));
    expect(screen.getByRole("dialog", { name: "Invoice Details" })).toBeTruthy();
    expect(screen.getByText("utr-9001")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close invoice details" }));

    // Send Reminder hits POST /api/platform/billing/remind and updates state
    fireEvent.click(screen.getByRole("button", { name: /Send payment reminder to Green Valley Synthetic School/i }));
    expect(await screen.findByText("Reminder Sent", {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/billing/remind",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Customer Analytics with Growth/Funnel toggle, Health inspection modal, and CSM check-in action", async () => {
    const custPayload = {
      generatedAtIso: "2026-12-30T08:30:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", segment: "ALL", plan: "ALL", state: "ALL", health: "ALL", q: "" },
      availableStates: ["Maharashtra"],
      kpis: {
        registeredSchools: 2,
        newInWindow: 1,
        stateCount: 1,
        activePayingSchools: 1,
        netPayingDelta: 1,
        payingSharePct: 50,
        activeTrials: 1,
        trialConversionPct: 50,
        activeStudents: 200,
        avgStudentsPerSchool: 200,
        avgHealthScore: 82,
        healthySharePct: 50,
        atRiskCount: 1,
        atRiskMrrPaise: 399900,
        onboardingCompletionPct: 50,
        onboardingCompletedCount: 1,
        multiBranchGroups: 0,
        totalBranches: 0,
        npsScore: 100,
        promoterPct: 100,
        ratedFeedbackCount: 1,
      },
      growthSeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", newSignups: 2, paidConversions: 1, churned: 0 },
      ],
      growthTotals: { signupsInWindow: 2, conversionsInWindow: 1, churnedTotal: 0, netPayingDelta: 1 },
      funnel: [
        { key: "registered", label: "1. School Registration Completed", count: 2, pct: 100 },
        { key: "paying", label: "4. Active Paying Subscription", count: 1, pct: 50 },
      ],
      healthDistribution: [
        { tier: "HEALTHY", label: "Healthy", rangeLabel: "80–100", count: 1, sharePct: 50, mrrPaise: 399900, description: "Normal" },
        { tier: "WATCH", label: "Watch", rangeLabel: "60–79", count: 0, sharePct: 0, mrrPaise: 0, description: "Needs follow-up" },
        { tier: "AT_RISK", label: "At-Risk", rangeLabel: "< 60", count: 1, sharePct: 50, mrrPaise: 0, description: "Overdue" },
      ],
      segments: [
        { key: "CBSE_ICSE", label: "K-12 CBSE / ICSE", schools: 2, mrrPaise: 399900, sharePct: 100 },
      ],
      moduleAdoption: [
        { key: "admittedStudents", label: "Student Information & Attendance", schools: 1, adoptionPct: 100 },
      ],
      directory: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "s-1",
            name: "Green Valley Synthetic School",
            uniqueId: "SNX-2026-ABCD",
            city: "Pune",
            state: "Maharashtra",
            segment: "CBSE_ICSE",
            segmentLabel: "K-12 CBSE / ICSE",
            affiliationBoard: "CBSE",
            plan: "PROFESSIONAL",
            planLabel: "Professional",
            status: "ACTIVE",
            subscriptionStatus: "ACTIVE",
            studentCount: 200,
            branchCount: 1,
            mrrPaise: 399900,
            healthScore: 92,
            healthTier: "HEALTHY",
            openTicketCount: 0,
            overdueInvoiceCount: 0,
            onboardingDone: true,
            notes: "Active: Attendance, Fees",
            checkinScheduledAt: null,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/customers/checkin")) {
          return new Response(
            JSON.stringify({ success: true, data: { schoolId: "s-1", schoolName: "Green Valley Synthetic School", scheduledAt: "2026-12-30T08:35:00.000Z" } }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/analytics/customers")) {
          return new Response(JSON.stringify({ success: true, data: custPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "customers" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("School Acquisition & Lifecycle Movement", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Account Health Distribution")).toBeTruthy();
    expect(screen.getByText("Customer Segments & Board Mix")).toBeTruthy();
    expect(screen.getByText("School Customer Directory & Health Scores")).toBeTruthy();

    // Switch Monthly Growth -> Activation Funnel
    fireEvent.click(screen.getByRole("button", { name: "Activation Funnel" }));
    expect(screen.getByText("1. School Registration Completed")).toBeTruthy();

    // Open Inspect modal & schedule CSM check-in
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "School Account Health" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Schedule CSM Check-in" }));
    expect(await screen.findByRole("button", { name: "Check-in Scheduled" }, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/customers/checkin",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Subscription Analytics with chart toggle, Manage modal, and Send Renewal Link action", async () => {
    const subPayload = {
      generatedAtIso: "2026-12-30T08:40:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", plan: "ALL", cycle: "ALL", renewal: "ALL", status: "ALL", q: "" },
      kpis: {
        activeSubscriptions: 1,
        newPayingInWindow: 1,
        cancelledCount: 0,
        netDelta: 1,
        activeTrials: 1,
        trialConversionPct: 50,
        renewalRatePct: 100,
        renewalsDue7d: 1,
        planUpgradeEvents: 0,
        planDowngradeEvents: 0,
        hasPlanMigrationLedger: false,
        churnedMrrPaise: 0,
        churnRatePct: 0,
        annualBillingSharePct: 100,
        annualSchoolsCount: 1,
        monthlySchoolsCount: 0,
        addonAttachRatePct: 0,
        addonAttachedSchools: 0,
        couponDiscountPaise: 120000,
        discountPctOfMrr: 37.5,
        avgTenureMonths: 4.5,
        autoRenewCount: 1,
        autoRenewPct: 100,
        manualRenewCount: 0,
        manualRenewPct: 0,
        totalMrrPaise: 319900,
      },
      velocitySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", newPaying: 1, trialSignups: 1, cancelled: 0, trialConversionPct: 50 },
      ],
      planCards: [
        { plan: "PROFESSIONAL", label: "Professional", schools: 1, mrrPaise: 319900, churnPct: 0 },
      ],
      topCoupons: [{ id: "c1", code: "ANNUAL15", title: "Annual 15%", redemptions: 5, discountPaise: 120000 }],
      addonAttach: [],
      hasAddonData: true,
      ledger: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "s-1",
            subId: "SNX-2026-ABCD",
            schoolId: "s-1",
            schoolName: "Green Valley Synthetic School",
            plan: "PROFESSIONAL",
            planLabel: "Professional",
            billingCycle: "YEARLY",
            renewalMode: "AUTO_RENEW",
            addonsLabel: "None",
            mrrPaise: 319900,
            lifecycleStatus: "RENEWAL_DUE",
            nextBillingOrEndIso: "2027-01-03T00:00:00.000Z",
            note: "Paid term renewing within 7 days",
            renewalLinkSentAt: null,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/subscriptions/renewal-link")) {
          return new Response(
            JSON.stringify({ success: true, data: { schoolId: "s-1", schoolName: "Green Valley Synthetic School", sentAt: "2026-12-30T08:45:00.000Z" } }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/analytics/subscriptions")) {
          return new Response(JSON.stringify({ success: true, data: subPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "subscriptions" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Plan Migrations & Conversion Velocity", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Billing Cycle & Auto-Renew")).toBeTruthy();
    expect(screen.getByText("ANNUAL15")).toBeTruthy();
    expect(screen.getByText("SNX-2026-ABCD")).toBeTruthy();

    // Switch Signups vs. Churn -> Trial Conversion
    fireEvent.click(screen.getByRole("button", { name: "Trial Conversion" }));
    expect(screen.getByText(/Overall active conversion rate/i)).toBeTruthy();

    // Manage modal & Send Renewal Link
    fireEvent.click(screen.getByRole("button", { name: "Manage" }));
    expect(screen.getByRole("dialog", { name: "Subscription Details" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send Renewal Link" }));
    expect(await screen.findByRole("button", { name: "Renewal Link Sent" }, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/subscriptions/renewal-link",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Financial Analytics with P&L/Cash Flow switch, Voucher inspect & Record Voucher modal", async () => {
    const finPayload = {
      generatedAtIso: "2026-12-30T08:50:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", basis: "ACCRUAL", costCenter: "ALL", account: "ALL", type: "ALL", q: "" },
      availableAccounts: ["Razorpay / UPI"],
      gstTaxPercent: 18,
      hasManualExpenseVouchers: false,
      kpis: {
        totalIncomePaise: 1180000,
        operatingExpensePaise: 0,
        netProfitPaise: 1180000,
        profitMarginPct: 100,
        grossMarginPct: 100,
        directCogsPaise: 0,
        netCashFlowPaise: 1180000,
        receivablesArPaise: 0,
        receivablesInvoiceCount: 0,
        overdueOver30dPaise: 0,
        taxOutflowPaise: 0,
        outputGstPaise: 180000,
        inputTaxCreditPaise: 0,
        netGstPayablePaise: 180000,
        payrollPaise: 0,
        payrollSharePct: 0,
        couponDiscountsPaise: 0,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", incomePaise: 1180000, expensePaise: 0, taxPaise: 0, netProfitPaise: 1180000, cashInPaise: 1180000, cashOutPaise: 0 },
      ],
      sixMonthNetProfitPaise: 1180000,
      expenseBreakdown: [
        { costCenter: "Payroll & HR", amountPaise: 0, sharePct: 0 },
        { costCenter: "Cloud & Infra", amountPaise: 0, sharePct: 0 },
      ],
      accountFlows: [{ account: "Razorpay / UPI", inflowPaise: 1180000, outflowPaise: 0, netPaise: 1180000, entryCount: 1 }],
      ledger: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "inv-f1",
            voucherCode: "INV-2026-4001",
            party: "Green Valley Synthetic School (PROFESSIONAL)",
            costCenter: "SaaS Revenue",
            account: "Razorpay / UPI",
            entryType: "INCOME",
            amountPaise: 1180000,
            signedAmountPaise: 1180000,
            gstPaise: 180000,
            postingDate: "2026-12-28T00:00:00.000Z",
            statusLabel: "Settled & Reconciled",
            source: "INVOICE",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/finance/vouchers")) {
          return new Response(
            JSON.stringify({ success: true, data: { voucherCode: "VCH-2026-ABCD" } }),
            { status: 201 },
          );
        }
        if (url.includes("/api/platform/analytics/finance")) {
          return new Response(JSON.stringify({ success: true, data: finPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "finance" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Profit & Loss Statement Trend", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Operating Expense Breakdown")).toBeTruthy();
    expect(screen.getByText("GST & Tax Compliance Summary")).toBeTruthy();
    expect(screen.getByText("INV-2026-4001")).toBeTruthy();

    // Switch P&L View -> Cash Flow
    fireEvent.click(screen.getByRole("button", { name: "Cash Flow" }));
    expect(screen.getByText(/Net Operating Cash Flow/i)).toBeTruthy();

    // Open Inspect modal
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Ledger Voucher Details" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close voucher modal" }));

    // Record a new expense voucher
    fireEvent.click(screen.getByRole("button", { name: /Record Voucher/i }));
    expect(screen.getByRole("dialog", { name: "Record Financial Voucher" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Description / Vendor *"), { target: { value: "Cloudflare Workers" } });
    fireEvent.change(screen.getByLabelText("Amount (INR) *"), { target: { value: "4500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Voucher" }));
    expect(await screen.findByText(/VCH-2026-ABCD/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/finance/vouchers",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Sales Analytics with Bookings/Funnel switch, Deal inspect & New Deal + Set Quota modals", async () => {
    const salesPayload = {
      generatedAtIso: "2026-12-30T10:30:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", rep: "ALL", source: "ALL", region: "ALL", stage: "ALL", q: "" },
      availableReps: ["Karan Mehta"],
      availableSources: ["Inbound Demo"],
      availableRegions: ["North India"],
      monthlyQuotaPaise: 20000000,
      hasCrmDeals: true,
      kpis: {
        totalPipelinePaise: 9600000,
        activeDealsCount: 1,
        closedWonArrPaise: 18000000,
        closedWonCount: 1,
        winRatePct: 100,
        closedDealsCount: 1,
        avgDealSizePaise: 18000000,
        avgSalesCycleDays: 12,
        quotaAttainmentPct: 90,
      },
      opsStrip: {
        inboundLeadsCount: 2,
        demoDealsCount: 1,
        openProposalsCount: 1,
        openProposalsPaise: 9600000,
        trialSchoolsCount: 1,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", wonArrPaise: 18000000, quotaPaise: 20000000, wonCount: 1 },
      ],
      sixMonthTotalWonPaise: 18000000,
      funnel: [
        { key: "all", label: "1. Total Inquiries & Deals", count: 2, pctOfTop: 100, conversionLabel: "100%" },
        { key: "won", label: "4. Closed-Won Schools", count: 1, pctOfTop: 50, conversionLabel: "50% close rate" },
      ],
      stageBreakdown: [
        { stage: "CLOSED_WON", label: "Closed Won", count: 1, amountPaise: 18000000, sharePct: 65.2 },
        { stage: "NEGOTIATION", label: "Negotiation", count: 1, amountPaise: 9600000, sharePct: 34.8 },
      ],
      repLeaderboard: [
        { repName: "Karan Mehta", primaryRegion: "North India", wonCount: 1, openCount: 1, wonArrPaise: 18000000, quotaAttainmentPct: 90 },
      ],
      winDrivers: [{ label: "Multi-Campus ERP", count: 1, sharePct: 100 }],
      lossDrivers: [],
      deals: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "deal-s1",
            dealCode: "DL-2026-S1",
            schoolId: null,
            linkedTicketId: null,
            schoolName: "Sunrise Academy Trust",
            repName: "Karan Mehta",
            leadSource: "Inbound Demo",
            region: "North India",
            stage: "NEGOTIATION",
            amountPaise: 9600000,
            targetDate: "2026-12-31",
            statusNote: "Negotiation • Proposal & terms",
            driverTag: null,
            contactEmail: "trust@sunrise.example",
            createdAt: "2026-12-20T00:00:00.000Z",
            closedAt: null,
            origin: "CRM_DEAL",
            revision: 1,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/sales/quota")) {
          return new Response(JSON.stringify({ success: true, data: { monthlyQuotaPaise: 30000000 } }), { status: 200 });
        }
        if (url.includes("/api/platform/sales/deals")) {
          return new Response(JSON.stringify({ success: true, data: { dealCode: "DL-2026-NEW9" } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/sales")) {
          return new Response(JSON.stringify({ success: true, data: salesPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "sales" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Bookings vs Quota & Conversion Funnel", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Pipeline by Deal Stage")).toBeTruthy();
    expect(screen.getByText("Sales Rep Leaderboard")).toBeTruthy();
    expect(screen.getByText("Win & Loss Drivers")).toBeTruthy();
    expect(screen.getByText("DL-2026-S1")).toBeTruthy();

    // Switch Bookings Trend -> Lead Funnel
    fireEvent.click(screen.getByRole("button", { name: "Lead Funnel" }));
    expect(screen.getByText("1. Total Inquiries & Deals")).toBeTruthy();

    // Inspect modal opens & closes
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Sales Deal Details" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close deal modal" }));

    // Set Quota modal submits PUT /api/platform/sales/quota
    fireEvent.click(screen.getByRole("button", { name: /Set Quota/i }));
    expect(screen.getByRole("dialog", { name: "Set Monthly Sales Quota" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Monthly Closed-Won Target (INR)"), { target: { value: "300000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Quota" }));
    expect(await screen.findByText(/Monthly sales quota updated/i, {}, { timeout: 10000 })).toBeTruthy();

    // New Deal modal submits POST /api/platform/sales/deals
    fireEvent.click(screen.getByRole("button", { name: /New Deal/i }));
    expect(screen.getByRole("dialog", { name: "Add Sales Deal" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("School / Trust Name *"), { target: { value: "Apex Public School" } });
    fireEvent.change(screen.getByLabelText("Sales Rep *"), { target: { value: "Karan Mehta" } });
    fireEvent.change(screen.getByLabelText("Annual Value (INR) *"), { target: { value: "120000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Deal" }));
    expect(await screen.findByText(/DL-2026-NEW9/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/sales/deals",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Marketing Analytics with Spend/CAC switch, Campaign inspect & Log Campaign modal", async () => {
    const mktPayload = {
      generatedAtIso: "2026-12-30T10:40:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", channel: "ALL", attribution: "MULTI_TOUCH", segment: "ALL", status: "ALL", q: "" },
      availableChannels: ["Google Ads"],
      availableSegments: ["CBSE / ICSE"],
      hasAdTrackedCampaigns: true,
      telemetryConnected: { webAnalytics: false, emailEsp: false },
      kpis: {
        totalSpendPaise: 5000000,
        totalBudgetPaise: 10000000,
        budgetUsedPct: 50,
        totalMqls: 120,
        contactFormLeads: 5,
        blendedCacPaise: 250000,
        channelRoas: 4.2,
        attributedArrPaise: 21000000,
        demosBooked: 20,
        demoConvRatePct: 16.7,
        costPerDemoPaise: 250000,
      },
      opsStrip: {
        couponRedemptionsCount: 3,
        totalDiscountPaise: 150000,
        organicMqlSharePct: 4.2,
        avgSpeedToLeadMinutes: 12,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", spendPaise: 5000000, attributedArrPaise: 21000000 },
      ],
      sixMonthBlendedRoas: 4.2,
      channelBreakdown: [
        { channel: "Google Ads", mqlCount: 115, sharePct: 95.8, spendPaise: 5000000, attributedArrPaise: 21000000, demosBooked: 20, cacPaise: 250000, roas: 4.2 },
      ],
      topPromos: [{ id: "cp-1", code: "BTS20", title: "Back to School 20%", redemptions: 3, revenuePaise: 900000, discountPaise: 150000 }],
      landingPages: [{ path: "/pricing", leadsCount: 115, demosCount: 20, cvrPct: 17.4, channelHint: "Google Ads" }],
      campaigns: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "cmp-1",
            campaignCode: "CMP-2026-104",
            name: "CBSE School ERP Search",
            channel: "Google Ads",
            segment: "CBSE / ICSE",
            status: "ACTIVE",
            spendPaise: 5000000,
            budgetPaise: 10000000,
            mqlCount: 115,
            demosBooked: 20,
            attributedArrPaise: 21000000,
            roas: 4.2,
            cacPaise: 250000,
            landingPage: "/pricing",
            promoCode: null,
            origin: "AD_TRACKED",
            createdAt: "2026-12-20T00:00:00.000Z",
            revision: 1,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/marketing/campaigns")) {
          return new Response(JSON.stringify({ success: true, data: { campaignCode: "CMP-2026-NEW7" } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/marketing")) {
          return new Response(JSON.stringify({ success: true, data: mktPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "marketing" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Spend vs Attributed ARR & Channel CAC", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("MQLs by Channel")).toBeTruthy();
    expect(screen.getByText("Top Landing Pages & Promo Codes")).toBeTruthy();
    expect(screen.getByText("CMP-2026-104")).toBeTruthy();

    // Switch Spend vs ARR -> CAC by Channel
    fireEvent.click(screen.getByRole("button", { name: "CAC by Channel" }));
    expect(screen.getByText(/4.2x ROAS/i)).toBeTruthy();

    // Inspect modal opens & closes
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Campaign Performance Details" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close campaign modal" }));

    // Log Campaign modal submits POST /api/platform/marketing/campaigns
    fireEvent.click(screen.getByRole("button", { name: /Log Campaign/i }));
    expect(screen.getByRole("dialog", { name: "Log Marketing Campaign" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Campaign Name *"), { target: { value: "Meta Lead Gen Q4" } });
    fireEvent.change(screen.getByLabelText("Spend (INR) *"), { target: { value: "25000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Campaign" }));
    expect(await screen.findByText(/CMP-2026-NEW7/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/marketing/campaigns",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Product Analytics with DAU/Persona switch and Feature Inspect modal", async () => {
    const prdPayload = {
      generatedAtIso: "2026-12-30T10:50:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", persona: "ALL", plan: "ALL", platform: "ALL", category: "ALL", q: "" },
      telemetryConnected: { sessionsDb: true, pushTokensDb: true, usageCountersDb: true, clientSdkCrashTracking: false },
      kpis: {
        dau: 120,
        mau: 240,
        totalRegisteredUsers: 500,
        stickinessPct: 50,
        avgSessionDurationLabel: "—",
        featureAdoptionPct: 80,
        coreModuleCount: 5,
        onboardingCompletionPct: 75,
        onboardingCompletedCount: 3,
        scopedSchoolCount: 4,
      },
      telemetryStrip: {
        mobileSharePct: 60,
        androidDevices: 40,
        iosDevices: 20,
        webDevices: 40,
        dbLatencyMs: 14,
        avgApiResponseMs: 28,
        npsScore: 60,
        avgRating: 4.6,
        ratedTicketsCount: 5,
        trackedUsageEvents: 12500,
        usageReportingSchools: 4,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", dauEstimate: 120, mau: 240 },
      ],
      sixMonthDauGrowthPct: 20,
      personaMix: [
        { key: "PARENTS_STUDENTS", label: "Parents & Students", count: 300, sharePct: 60 },
        { key: "TEACHERS", label: "Teachers & Faculty", count: 120, sharePct: 24 },
      ],
      coreModules: [
        {
          id: "attendance",
          code: "MOD-ATT-01",
          key: "attendance",
          name: "Daily Attendance & Alerts",
          primaryPersona: "Teachers",
          personaKey: "TEACHERS",
          planTierLabel: "Essential+",
          platformLabel: "Mobile App",
          platformKey: "MOBILE",
          category: "CORE",
          categoryLabel: "Core ERP",
          enabledSchools: 4,
          totalSchools: 4,
          adoptionPct: 100,
          usageNotes: "1,240 live records processed",
        },
      ],
      onboardingMilestones: [
        { key: "s1", label: "School Profile & Academic Year", completedCount: 4, totalSchools: 4, pct: 100 },
      ],
      modules: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "attendance",
            code: "MOD-ATT-01",
            key: "attendance",
            name: "Daily Attendance & Alerts",
            primaryPersona: "Teachers",
            personaKey: "TEACHERS",
            planTierLabel: "Essential+",
            platformLabel: "Mobile App",
            platformKey: "MOBILE",
            category: "CORE",
            categoryLabel: "Core ERP",
            enabledSchools: 4,
            totalSchools: 4,
            adoptionPct: 100,
            usageNotes: "1,240 live records processed",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/platform/analytics/product")) {
          return new Response(JSON.stringify({ success: true, data: prdPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "product" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Active User Engagement & Persona Mix", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Core Module Adoption")).toBeTruthy();
    expect(screen.getByText("Onboarding Milestones")).toBeTruthy();
    expect(screen.getByText("MOD-ATT-01")).toBeTruthy();

    // Switch DAU / MAU Trend -> By Persona
    fireEvent.click(screen.getByRole("button", { name: "By Persona" }));
    expect(screen.getByText(/300 users • 60%/i)).toBeTruthy();

    // Open Inspect modal & close
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Feature Telemetry Details" })).toBeTruthy();
    expect(screen.getByText("1,240 live records processed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close feature modal" }));
  });

  it("renders Geographic Analytics with Zone/Tier switch and Market Inspect modal", async () => {
    const geoPayload = {
      generatedAtIso: "2026-12-30T11:30:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "All Active Footprint", startIso: "1970-01-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "all", zone: "ALL", tier: "ALL", plan: "ALL", q: "" },
      kpis: {
        statesCount: 2,
        internationalCount: 1,
        citiesCount: 3,
        topStateName: "Maharashtra",
        topStateArrPaise: 9598800,
        topStateSharePct: 66.7,
        fastestZoneName: "West India",
        fastestZoneNewSchools: 2,
        tier23SharePct: 33.3,
        tier23SchoolsCount: 1,
        avgRegionalArpaPaise: 7199400,
        totalArrPaise: 14398800,
        totalSchoolsCount: 3,
      },
      zones: [
        { zone: "West India", arrPaise: 9598800, mrrPaise: 799900, schoolsCount: 1, activePayingCount: 1, trialCount: 0, studentCount: 400, sharePct: 66.7, avgArpaPaise: 9598800 },
        { zone: "International", arrPaise: 4800000, mrrPaise: 400000, schoolsCount: 1, activePayingCount: 1, trialCount: 0, studentCount: 250, sharePct: 33.3, avgArpaPaise: 4800000 },
      ],
      tiers: [
        { tier: "TIER_1", label: "Tier-1 Metro", schoolsCount: 2, arrPaise: 14398800, sharePct: 66.7 },
        { tier: "TIER_2", label: "Tier-2 Hub", schoolsCount: 1, arrPaise: 0, sharePct: 33.3 },
      ],
      hotspots: [
        { key: "hs-north", label: "North India", zone: "North India", pipelinePaise: 6000000, trialsCount: 1, openDealsCount: 1 },
      ],
      economics: {
        bestRetentionZone: "West India",
        bestRetentionPct: 100,
        topArpaZone: "West India",
        topArpaPaise: 9598800,
        supportedCurrencies: ["INR"],
      },
      markets: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "mkt-mh",
            marketCode: "GEO-MA-01",
            state: "Maharashtra",
            citiesLabel: "Mumbai & Pune",
            cityCount: 2,
            zone: "West India",
            tier: "TIER_1",
            tierLabel: "Tier-1 Metro",
            dominantPlan: "ENTERPRISE",
            schoolsCount: 1,
            activePayingCount: 1,
            trialCount: 0,
            studentCount: 400,
            mrrPaise: 799900,
            arrPaise: 9598800,
            sharePct: 66.7,
            collectedPaise: 1000000,
            sampleSchoolNames: ["Mumbai High"],
            notes: "1 paying • 0 trial • ENTERPRISE dominant",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/platform/analytics/geography")) {
          return new Response(JSON.stringify({ success: true, data: geoPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "geography" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Regional ARR Performance & City Tier Mix", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Top Zones & States")).toBeTruthy();
    expect(screen.getByText("Expansion Hotspots")).toBeTruthy();
    expect(screen.getByText("GEO-MA-01")).toBeTruthy();

    // Switch ARR by Zone -> City Tier Mix
    fireEvent.click(screen.getByRole("button", { name: "City Tier Mix" }));
    expect(screen.getByText(/2 Schools • 66.7%/i)).toBeTruthy();

    // Open Inspect modal & close
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Regional Market Details" })).toBeTruthy();
    expect(screen.getByText("1 paying • 0 trial • ENTERPRISE dominant")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close market modal" }));
  });

  it("renders Churn & Retention with NRR/Cohort switch and Save-Play modal", async () => {
    const retPayload = {
      generatedAtIso: "2026-12-30T11:45:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", plan: "ALL", csm: "ALL", reason: "ALL", status: "ALL", q: "" },
      availableCsms: ["Unassigned"],
      availableDrivers: ["Dunning"],
      kpis: {
        nrrPct: 66.7,
        grrPct: 66.7,
        logoChurnPct: 50,
        churnedSchoolsCount: 1,
        churnedMrrPaise: 199900,
        expansionMrrPaise: 0,
        hasExpansionLedger: false,
        atRiskArrPaise: 4798800,
        atRiskSchoolsCount: 1,
      },
      opsStrip: {
        avgTenantLifespanMonths: 4.5,
        renewalRatePct: 66.7,
        savePlaySuccessPct: null,
        savedCount: 0,
        totalSavePlaysCount: 0,
        involuntaryChurnPct: 0,
        savedArrTotalPaise: 0,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", grrPct: 66.7, nrrPct: 66.7 },
      ],
      sixMonthAvgGrrPct: 66.7,
      cohorts: [
        { key: "2026-Q4", label: "Q4 2026 Cohort (2 Schools)", totalSchools: 2, retainedSchools: 1, retainedPct: 50 },
      ],
      riskDrivers: [
        { driver: "Dunning", count: 1, arrAtStakePaise: 4798800, sharePct: 100 },
      ],
      savePlays: [
        { play: "Auto-Dunning Retry", totalCount: 0, savedCount: 0, savedArrPaise: 0, successPct: null },
      ],
      earlyWarnings: {
        totalAlerts: 1,
        incompleteOnboardingCount: 1,
        openEscalationsCount: 1,
        overdueInvoicesCount: 1,
      },
      accounts: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "s-risk",
            schoolId: "s-risk",
            schoolCode: "SNX-R",
            schoolName: "At Risk School",
            plan: "PROFESSIONAL",
            planLabel: "Professional",
            csmOwner: "Unassigned",
            riskDriver: "Dunning",
            status: "CRITICAL_RISK",
            healthScore: 35,
            arrAtStakePaise: 4798800,
            mrrAtStakePaise: 399900,
            savePlay: null,
            actionNotes: "Health: 35/100 • Immediate CSM outreach",
            updatedAt: "2026-12-30T00:00:00.000Z",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/retention/actions")) {
          return new Response(JSON.stringify({ success: true, data: { status: "SAVED" } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/retention")) {
          return new Response(JSON.stringify({ success: true, data: retPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "retention" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Retention Trend & Cohort Survival", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("CSM Save-Play Outcomes")).toBeTruthy();
    expect(screen.getByText("Early-Warning Health Signals")).toBeTruthy();
    expect(screen.getByText("SNX-R")).toBeTruthy();

    // Switch NRR vs GRR -> Cohort Survival
    fireEvent.click(screen.getByRole("button", { name: "Cohort Survival" }));
    expect(screen.getByText(/Q4 2026 Cohort/i)).toBeTruthy();

    // Inspect modal & Save Play action
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Account Retention Details" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("CSM Owner *"), { target: { value: "CSM Lead" } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "SAVED" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Play" }));
    expect(await screen.findByText(/Updated retention play for At Risk School/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/retention/actions",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renders Unit Economics with Ratio/Payback switch, What-If simulator & Cohort modal", async () => {
    const uePayload = {
      generatedAtIso: "2026-12-30T11:55:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", plan: "ALL", channel: "ALL", region: "ALL", status: "ALL", q: "" },
      availableChannels: ["Paid Search", "Blended Portfolio"],
      availableRegions: ["West India", "All Regions"],
      dataFlags: { hasMarketingSpend: true, hasCogsVouchers: true, hasChurnHistory: true },
      kpis: {
        blendedCacPaise: 2500000,
        avgSchoolLtvPaise: 15000000,
        ltvToCacRatio: 6,
        cacPaybackMonths: 3.1,
        magicNumber: 1.4,
        monthlyArpuPaise: 1000000,
        activePayingSchools: 4,
      },
      efficiencyStrip: {
        smSpendPaise: 5000000,
        newSchoolsInWindow: 2,
        grossMarginPct: 80,
        cogsSharePct: 20,
        monthlyLogoChurnPct: 2,
        annualContractValuePaise: 12000000,
      },
      monthlySeries: [
        { key: "2026-11", label: "Nov 2026", shortLabel: "Nov", ltvToCac: 5.2, paybackMonths: 3.8 },
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", ltvToCac: 6, paybackMonths: 3.1 },
      ],
      costComposition: [
        { channel: "Paid Search", spendPaise: 5000000, sharePct: 100, avgPerSchoolPaise: 2500000 },
      ],
      planTiers: [
        {
          plan: "PROFESSIONAL",
          label: "Professional",
          schoolsCount: 4,
          payingCount: 4,
          arpuPaise: 1000000,
          cacPaise: 2500000,
          ltvPaise: 15000000,
          ltvToCac: 6,
          paybackMonths: 3.1,
          status: "OPTIMAL",
        },
      ],
      cohorts: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "cmp-ue-1",
            channel: "Paid Search",
            plan: "ALL",
            planLabel: "K-12",
            region: "All Regions",
            schoolsCount: 2,
            cacPaise: 2500000,
            ltvPaise: 15000000,
            ltvToCac: 6,
            paybackMonths: 3.1,
            status: "OPTIMAL",
            note: "Tracked campaign UE-1: Winter Search Push",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/platform/analytics/unit-economics")) {
          return new Response(JSON.stringify({ success: true, data: uePayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "unit-economics" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("LTV:CAC & Payback Trajectory", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("CAC Cost Composition")).toBeTruthy();
    expect(screen.getByText("Unit Economics by Plan Tier")).toBeTruthy();
    expect(screen.getByText("Interactive Unit Economics Simulator")).toBeTruthy();
    expect(screen.getByText("K-12")).toBeTruthy();

    // Switch Ratio -> Payback (Mos)
    fireEvent.click(screen.getByRole("button", { name: "Payback (Mos)" }));
    expect(screen.getByRole("img", { name: /6-month CAC payback months chart/i })).toBeTruthy();

    // Adjust What-If Simulator slider & verify output updates
    const arpuSlider = screen.getByLabelText("Monthly ARPU (₹)");
    fireEvent.change(arpuSlider, { target: { value: "20000" } });
    // LTV = (20,000 * 0.8) / 0.02 = 800,000
    expect(screen.getByTestId("sim-out-ltv").textContent).toContain("8,00,000");

    // Inspect Cohort Breakdown Modal & close
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Cohort Breakdown" })).toBeTruthy();
    expect(screen.getByText(/Winter Search Push/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(screen.queryByRole("dialog", { name: "Cohort Breakdown" })).toBeNull();
  });

  it("renders Employee Performance with Quota/Rev-FTE toggle, 1:1 coaching & Scorecard modal", async () => {
    const empPayload = {
      generatedAtIso: "2026-12-30T12:00:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", department: "ALL", region: "ALL", tier: "ALL", q: "" },
      availableDepartments: ["Enterprise Sales"],
      availableRegions: ["East & NE"],
      dataFlags: {
        hasHrEmployees: true,
        hasMonthlyQuota: true,
        hasCrmDeals: true,
        hasTicketRatings: true,
        hasEnpsSurvey: false,
      },
      kpis: {
        revenuePerFtePaise: 12000000,
        totalArrPaise: 12000000,
        activeFteCount: 1,
        teamQuotaAttainmentPct: 75,
        repsAtTargetCount: 0,
        salesRepsTotal: 1,
        avgCsmRetentionPct: null,
        managedSchoolsTotal: 0,
        supportSlaPct: 96,
        avgResolutionHours: 4.2,
        onboardingCompletionPct: 100,
        totalSchoolsCount: 1,
        employeeEnps: null,
      },
      efficiencyStrip: {
        totalHeadcount: 1,
        onLeaveCount: 0,
        mfaAdoptedAdmins: 1,
        totalAdmins: 1,
        avgDealCycleDays: 12,
        ticketsInWindow: 5,
        ticketsResolvedInWindow: 5,
        avgTicketRating: 4.8,
      },
      monthlySeries: [
        { key: "2026-11", label: "Nov 2026", shortLabel: "Nov", quotaAttainmentPct: 68, revenuePerFtePaise: 10000000 },
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", quotaAttainmentPct: 75, revenuePerFtePaise: 12000000 },
      ],
      departments: [
        {
          department: "Enterprise Sales",
          totalCount: 1,
          activeCount: 1,
          onLeaveCount: 0,
          sharePct: 100,
          goalLabel: "75% Quota",
          barPct: 100,
        },
      ],
      topPerformers: [
        {
          id: "emp-1",
          employeeCode: "EMP001",
          name: "Riya Synthetic",
          initials: "RS",
          role: "Account Executive",
          department: "Enterprise Sales",
          region: "East & NE",
          status: "ACTIVE",
          source: "EMPLOYEE",
          primaryOutputLabel: "₹75,000 ARR",
          attainmentLabel: "75%",
          attainmentPct: 75,
          qualityLabel: "50% Win Rate",
          tier: "COACHING",
          wonArrPaise: 7500000,
          wonDealsCount: 1,
          managedSchoolsCount: 0,
          savedSchoolsCount: 0,
          mfaEnabled: true,
          reviewNote: "1/2 deals won in Last 30 Days.",
          coachingStatus: null,
        },
      ],
      coachingQueue: [
        {
          id: "rec-emp-1",
          employeeId: "emp-1",
          employeeName: "Riya Synthetic",
          topic: "Discovery Conversion",
          reason: "1/2 deals won in Last 30 Days.",
          status: "RECOMMENDED",
          notes: "",
          updatedAt: null,
        },
      ],
      employees: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "emp-1",
            employeeCode: "EMP001",
            name: "Riya Synthetic",
            initials: "RS",
            role: "Account Executive",
            department: "Enterprise Sales",
            region: "East & NE",
            status: "ACTIVE",
            source: "EMPLOYEE",
            primaryOutputLabel: "₹75,000 ARR",
            attainmentLabel: "75%",
            attainmentPct: 75,
            qualityLabel: "50% Win Rate",
            tier: "COACHING",
            wonArrPaise: 7500000,
            wonDealsCount: 1,
            managedSchoolsCount: 0,
            savedSchoolsCount: 0,
            mfaEnabled: true,
            reviewNote: "1/2 deals won in Last 30 Days.",
            coachingStatus: null,
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/employees/coaching")) {
          return new Response(JSON.stringify({ success: true, data: { status: "SCHEDULED" } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/employees")) {
          return new Response(JSON.stringify({ success: true, data: empPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "employees" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Team Attainment & Productivity", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Department Performance Index")).toBeTruthy();
    expect(screen.getByText("Top Performers Spotlight")).toBeTruthy();
    expect(screen.getByText("Coaching & Enablement Focus")).toBeTruthy();
    expect(screen.getByText(/EMP001/i)).toBeTruthy();

    // Switch Quota (%) -> Rev / FTE
    fireEvent.click(screen.getByRole("button", { name: "Rev / FTE" }));
    expect(screen.getByRole("img", { name: /6-month revenue per FTE trend chart/i })).toBeTruthy();

    // Schedule 1:1 hits POST /api/platform/employees/coaching
    fireEvent.click(screen.getByRole("button", { name: "Schedule 1:1" }));
    expect(await screen.findByText(/1:1 coaching scheduled for Riya Synthetic/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/employees/coaching",
      expect.objectContaining({ method: "POST" }),
    );

    // Inspect Scorecard Modal & save coaching plan
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Employee Scorecard" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save 1:1 Plan" }));
    expect(await screen.findByText(/Saved coaching plan for Riya Synthetic/i, {}, { timeout: 10000 })).toBeTruthy();
  });

  it("renders Support Analytics with Volume/SLA switch, Acknowledge & Ticket update modal", async () => {
    const supPayload = {
      generatedAtIso: "2026-12-30T12:10:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", module: "ALL", priority: "ALL", source: "ALL", status: "ALL", q: "" },
      availableModules: ["Fees"],
      dataFlags: {
        hasResolvedTimestamps: true,
        hasRatings: true,
        hasFirstResponseTelemetry: false,
        hasBotDeflectionTelemetry: false,
      },
      kpis: {
        totalTickets: 2,
        resolvedCount: 1,
        openBacklogCount: 1,
        slaCompliancePct: 100,
        firstResponseMinutes: null,
        avgResolutionHours: 2,
        fcrRatePct: null,
        csatPct: 100,
        avgRating: 5,
        ratedCount: 1,
      },
      opsStrip: {
        activeSchoolsCount: 2,
        activeUrgentHighCount: 1,
        botDeflectionPct: null,
        reopenRatePct: null,
        costPerTicketPaise: null,
      },
      monthlySeries: [
        { key: "2026-11", label: "Nov 2026", shortLabel: "Nov", totalTickets: 3, resolvedTickets: 3, slaCompliancePct: 90, csatPct: 95 },
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", totalTickets: 2, resolvedTickets: 1, slaCompliancePct: 100, csatPct: 100 },
      ],
      modules: [{ module: "Fees", count: 2, openCount: 1, sharePct: 100 }],
      channels: [
        { source: "PORTAL_SUPPORT", label: "In-App Portal", count: 2, sharePct: 100, avgResolutionHours: 2, csatPct: 100 },
        { source: "CONTACT_FORM", label: "Website Contact", count: 0, sharePct: 0, avgResolutionHours: null, csatPct: null },
        { source: "FEEDBACK_FORM", label: "Feedback Form", count: 0, sharePct: 0, avgResolutionHours: null, csatPct: null },
      ],
      escalations: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          referenceCode: "TKT-901",
          schoolId: "s-1",
          schoolName: "Delta Public School",
          subject: "Payment webhook lag",
          message: "Delay in receipts",
          module: "Fees",
          category: "BILLING",
          priority: "URGENT",
          source: "PORTAL_SUPPORT",
          channelLabel: "In-App Portal",
          status: "OPEN",
          rating: null,
          sentiment: "NEGATIVE",
          slaTargetHours: 4,
          ageHours: 3.5,
          isSlaRisk: true,
          isSlaBreached: false,
          slaRemainingMinutes: 30,
          resolutionNotes: null,
          resolvedAt: null,
          createdAt: "2026-12-30T08:00:00.000Z",
        },
      ],
      tickets: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            referenceCode: "TKT-901",
            schoolId: "s-1",
            schoolName: "Delta Public School",
            subject: "Payment webhook lag",
            message: "Delay in receipts",
            module: "Fees",
            category: "BILLING",
            priority: "URGENT",
            source: "PORTAL_SUPPORT",
            channelLabel: "In-App Portal",
            status: "OPEN",
            rating: null,
            sentiment: "NEGATIVE",
            slaTargetHours: 4,
            ageHours: 3.5,
            isSlaRisk: true,
            isSlaBreached: false,
            slaRemainingMinutes: 30,
            resolutionNotes: null,
            resolvedAt: null,
            createdAt: "2026-12-30T08:00:00.000Z",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/platform/support") {
          return new Response(JSON.stringify({ success: true, ticket: { id: "11111111-1111-4111-8111-111111111111" } }), { status: 200 });
        }
        if (url.includes("/api/platform/analytics/support")) {
          return new Response(JSON.stringify({ success: true, data: supPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "support" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Ticket Volume & SLA Trend", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Support Hotspots by Module")).toBeTruthy();
    expect(screen.getByText("Active Priority Escalation Watch")).toBeTruthy();
    expect(screen.getByText("TKT-901")).toBeTruthy();

    // Switch Volume -> SLA & CSAT
    fireEvent.click(screen.getByRole("button", { name: "SLA & CSAT" }));
    expect(screen.getByRole("img", { name: /6-month SLA compliance and CSAT trend chart/i })).toBeTruthy();

    // Acknowledge calls PATCH /api/platform/support
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    expect(await screen.findByText(/Acknowledged TKT-901/i, {}, { timeout: 10000 })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/platform/support",
      expect.objectContaining({ method: "PATCH" }),
    );

    // Inspect modal & update ticket
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: /Ticket Detail — TKT-901/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Update Ticket" }));
    expect(await screen.findByText(/Updated ticket TKT-901/i, {}, { timeout: 10000 })).toBeTruthy();
  });

  it("renders Custom Reports Studio with Preview/Chart switch, Save, Run Now, Pause & Inspect modal", async () => {
    const previewPayload = {
      domain: "REVENUE_BILLING",
      domainLabel: "Revenue & Billing",
      groupBy: "region",
      metrics: ["schools", "mrr", "nrr", "growth"],
      executionMs: 12,
      stats: { totalRowsLabel: "2", primaryValueLabel: "₹8.0K MRR", rateLabel: "100% Paid" },
      headers: ["Segment", "Count", "Value (INR)", "Rate / SLA", "Share / Win"],
      csvRows: [["West India", "2", "₹8,000", "100% Paid", "100%"]],
      segments: [
        {
          segment: "West India",
          schools: "2",
          mrr: "₹8,000",
          nrr: "100% Paid",
          growth: "100%",
          health: "100% Live",
          chartValue: 800000,
          chartDisplay: "₹8,000",
          pctOfMax: 100,
        },
      ],
    };

    const crPayload = {
      generatedAtIso: "2026-12-30T12:20:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", domain: "ALL", format: "ALL", status: "ALL", q: "" },
      kpis: {
        savedReportsCount: 1,
        scheduledCount: 1,
        exportsInWindow: 2,
        avgRunMs: 15,
        uniqueRecipientsCount: 1,
        hasScheduledWorker: false,
      },
      defaultPreview: previewPayload,
      reports: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "rep-1",
            reportCode: "REP-1001",
            name: "Monthly Board Pack",
            domain: "REVENUE_BILLING",
            domainLabel: "Revenue & Billing",
            groupBy: "region",
            metrics: ["schools", "mrr", "nrr", "growth"],
            schedule: "MONTHLY_1ST",
            scheduleLabel: "Monthly (1st 09:00 IST)",
            format: "CSV",
            status: "SCHEDULED",
            ownerName: "Founder Admin",
            recipients: "board@scholonix.example",
            querySummary: "Dataset: Revenue & Billing • Group by: Region / Segment",
            lastRunAt: "2026-12-30T10:00:00.000Z",
            runCount: 2,
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        if (url.includes("/api/platform/reports/rep-1") && method === "PATCH") {
          const parsedBody = JSON.parse(String(init?.body ?? "{}")) as { action?: string };
          if (parsedBody.action === "RUN_NOW") {
            return new Response(
              JSON.stringify({ success: true, data: { report: crPayload.reports.rows[0], preview: { ...previewPayload, csvRows: [] } } }),
              { status: 200 },
            );
          }
          return new Response(JSON.stringify({ success: true, data: { ...crPayload.reports.rows[0], status: "PAUSED" } }), { status: 200 });
        }
        if (url === "/api/platform/reports" && method === "PUT") {
          return new Response(JSON.stringify({ success: true, data: previewPayload }), { status: 200 });
        }
        if (url === "/api/platform/reports" && method === "POST") {
          return new Response(JSON.stringify({ success: true, data: { ...crPayload.reports.rows[0], name: "Q4 Revenue Pack" } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/reports")) {
          return new Response(JSON.stringify({ success: true, data: crPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "reports" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Report Builder Studio", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Saved & Scheduled Reports Library")).toBeTruthy();
    expect(screen.getByText("Monthly Board Pack")).toBeTruthy();

    // Toggle Table -> Chart
    fireEvent.click(screen.getByRole("button", { name: "Chart" }));
    expect(screen.getByRole("img", { name: "Custom report preview bar chart" })).toBeTruthy();

    // Run Preview & Save Report
    fireEvent.click(screen.getByRole("button", { name: "Run Preview" }));
    expect(await screen.findByText(/Preview refreshed/i, {}, { timeout: 10000 })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Report Title"), { target: { value: "Q4 Revenue Pack" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Report" }));
    expect(await screen.findByText(/Saved "Q4 Revenue Pack"/i, {}, { timeout: 10000 })).toBeTruthy();

    // Run Now & Pause
    fireEvent.click(screen.getByRole("button", { name: "Run Now" }));
    expect(await screen.findByText(/Executed "Monthly Board Pack"/i, {}, { timeout: 10000 })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(await screen.findByText(/marked PAUSED/i, {}, { timeout: 10000 })).toBeTruthy();

    // Inspect Modal
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Monthly Board Pack" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(screen.queryByRole("dialog", { name: "Monthly Board Pack" })).toBeNull();
  });

  it("renders Forecasting with ARR/Schools toggle, Scenario cards, Driver simulator & Quarter modal", async () => {
    const fcPayload = {
      generatedAtIso: "2026-12-30T12:25:00.000Z",
      timezone: "Asia/Kolkata",
      filters: { horizon: "12m", scenario: "base", plan: "ALL", status: "ALL", q: "" },
      horizonMonths: 12,
      horizonLabel: "Next 12 Months",
      dataFlags: {
        hasPayingSchools: true,
        hasObservedNewRate: true,
        hasObservedChurn: false,
        hasOpenPipeline: true,
        hasCashBalance: false,
        hasGrossMargin: false,
      },
      currentBaseline: {
        currentArrPaise: 12000000,
        currentMrrPaise: 1000000,
        currentSchools: 2,
        avgAcvPaise: 6000000,
        observedNewPerMonth: 1,
        observedMonthlyChurnPct: 0,
        weightedPipelinePaise: 5000000,
        openPipelineDealsCount: 2,
        grossMarginPct: null,
      },
      kpis: {
        projectedArrPaise: 84000000,
        projectedGrowthPct: 600,
        projectedSchools: 14,
        netNewSchools: 12,
        expectedBookingsPaise: 5000000,
        runwayMonths: null,
        confidenceLabel: "Low Sample Size",
        projectedNrrPct: 100,
      },
      assumptionsStrip: {
        weightedPipelinePaise: 5000000,
        openDealsCount: 2,
        grossMarginPct: null,
        monthlyBurnPaise: null,
      },
      projectionSeries: [
        { key: "actual", label: "Dec 26 Actual", shortLabel: "Dec", arrPaise: 12000000, schools: 2, isActual: true },
        { key: "m-12", label: "Dec 2027", shortLabel: "Dec 27", arrPaise: 84000000, schools: 14, isActual: false },
      ],
      scenarios: [
        { scenario: "bull", label: "Bull Case", projectedArrPaise: 102000000, projectedSchools: 17, yoyGrowthPct: 750, assumptionsLabel: "+25% new rate", expectedBookingsPaise: 6000000 },
        { scenario: "base", label: "Base Case", projectedArrPaise: 84000000, projectedSchools: 14, yoyGrowthPct: 600, assumptionsLabel: "Observed pace", expectedBookingsPaise: 5000000 },
        { scenario: "bear", label: "Bear Case", projectedArrPaise: 66000000, projectedSchools: 11, yoyGrowthPct: 450, assumptionsLabel: "-25% new rate", expectedBookingsPaise: 4000000 },
      ],
      quarters: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "q-2027-1",
            quarter: "Q1 2027 (Jan–Mar)",
            planFocus: "All Plans",
            startingArrPaise: 12000000,
            newAndExpansionPaise: 18000000,
            churnedArrPaise: 0,
            endingArrPaise: 30000000,
            status: "HIGH_CONFIDENCE",
            note: "Near-term baseline projection.",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/platform/analytics/forecasting")) {
          return new Response(JSON.stringify({ success: true, data: fcPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "forecasting" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Scenario Comparison", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Interactive Forecast Driver Simulator")).toBeTruthy();
    expect(screen.getByText("Q1 2027 (Jan–Mar)")).toBeTruthy();

    // Switch ARR -> Schools (use pressed:false to distinguish from sidebar "Schools" nav item)
    fireEvent.click(screen.getByRole("button", { name: "Schools", pressed: false }));
    expect(screen.getByRole("img", { name: "Projected active schools trend chart" })).toBeTruthy();

    // Adjust simulator slider
    fireEvent.change(screen.getByLabelText("New Schools / Mo"), { target: { value: "5" } });
    expect(screen.getByTestId("fc-sim-out-schools").textContent).toBe("62");

    // Inspect Quarter modal & close
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Q1 2027 (Jan–Mar)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(screen.queryByRole("dialog", { name: "Q1 2027 (Jan–Mar)" })).toBeNull();
  });

  it("renders Infrastructure Costs with Spend/Unit toggle, Set Budget, FinOps queue & Service modal", async () => {
    const infPayload = {
      generatedAtIso: "2026-12-30T12:30:00.000Z",
      timezone: "Asia/Kolkata",
      window: { label: "Last 30 Days", startIso: "2026-12-01T00:00:00.000Z", endIso: "2026-12-30T23:59:59.000Z" },
      filters: { range: "30", category: "ALL", status: "ALL", q: "" },
      dataFlags: { hasInfraVouchers: true, hasMonthlyBudget: true, hasExternalCloudApi: false },
      kpis: {
        totalCloudSpendPaise: 800000,
        monthlyBudgetPaise: 1000000,
        costPerSchoolPaise: 800000,
        activeSchoolsCount: 1,
        infraPctOfRevenue: 8,
        computeSpendPaise: 0,
        messagingSpendPaise: 300000,
        finopsSavingsAppliedCount: 0,
      },
      telemetry: {
        databaseConnected: true,
        dbLatencyMs: 14,
        redisConfigured: true,
        redisLatencyMs: 3,
        commsCallsTotal: 12,
        commsCallDurationMinutes: 45.2,
        commsMessagesTotal: 200,
        usageCounters: [],
        outboxCount: 1,
        webhooksCount: 2,
      },
      monthlySeries: [
        { key: "2026-12", label: "Dec 2026", shortLabel: "Dec", spendPaise: 800000, costPerSchoolPaise: 800000 },
      ],
      layers: [
        { category: "Database & Cache", spendPaise: 500000, sharePct: 62.5, voucherCount: 1 },
        { category: "Messaging Gateways", spendPaise: 300000, sharePct: 37.5, voucherCount: 1 },
      ],
      finopsQueue: [
        {
          id: "rightsize-staging",
          actionKey: "rightsize-staging",
          title: "Rightsize Idle Staging Compute",
          description: "Auto-pause outside business hours.",
          status: "AVAILABLE",
          updatedAt: null,
        },
      ],
      services: {
        totalInScope: 1,
        matchingCount: 1,
        rows: [
          {
            id: "v-1",
            voucherCode: "VCH-INF-1",
            name: "Neon Postgres Cloud",
            category: "Database & Cache",
            postingDate: "2026-12-28T00:00:00.000Z",
            costPaise: 500000,
            shareOfTotalPct: 62.5,
            status: "NEAR_BUDGET",
            note: "Logged from voucher VCH-INF-1",
          },
        ],
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/platform/infrastructure/finops") {
          return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 201 });
        }
        if (url.includes("/api/platform/analytics/infrastructure")) {
          return new Response(JSON.stringify({ success: true, data: infPayload }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "analytics", schoolId: null, schoolSubTab: "all", studentId: null, analyticsSection: "infrastructure" }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Cloud Spend & Unit Cost Trajectory", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Spend by Infrastructure Layer")).toBeTruthy();
    expect(screen.getByText("FinOps Optimization Queue")).toBeTruthy();
    expect(screen.getByText("Neon Postgres Cloud")).toBeTruthy();

    // Switch Total Spend -> Cost / School
    fireEvent.click(screen.getByRole("button", { name: "Cost / School" }));
    expect(screen.getByRole("img", { name: "6-month infrastructure cost per school chart" })).toBeTruthy();

    // Apply FinOps action
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText(/updated to QUEUED/i, {}, { timeout: 10000 })).toBeTruthy();

    // Set Budget modal
    fireEvent.click(screen.getByRole("button", { name: "Set Budget" }));
    expect(screen.getByRole("dialog", { name: "Set Monthly Infra Budget" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Monthly Budget Cap (INR) *"), { target: { value: "25000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Budget" }));
    expect(await screen.findByText(/budget set to ₹25,000/i, {}, { timeout: 10000 })).toBeTruthy();

    // Inspect Service Modal
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(screen.getByRole("dialog", { name: "Neon Postgres Cloud" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(screen.queryByRole("dialog", { name: "Neon Postgres Cloud" })).toBeNull();
  });

  it("renders Tasks & Projects workspace with Quick Create drawer, Chart toggle, Approval workflow & Kanban Board", async () => {
    const tasksSnap = {
      generatedAtIso: "2026-12-31T04:00:00.000Z",
      timezone: "Asia/Kolkata",
      timeframe: "Weekly",
      badges: { myTasks: 1, allTasks: 2, pendingApprovals: 1, overdueTasks: 0 },
      kpis: {
        totalTasks: 2,
        recurringCount: 0,
        toDoCount: 0,
        inProgressCount: 0,
        changesRequestedCount: 0,
        underReviewCount: 1,
        completedCount: 1,
        onTimeRatePct: 100,
        overdueCount: 0,
        escalatedOverdueCount: 0,
      },
      chartSeries: [{ label: "W-Now", created: 2, completed: 1, overdue: 0 }],
      statusDistribution: [
        { status: "COMPLETED", label: "Completed", count: 1, pct: 50 },
        { status: "UNDER_REVIEW", label: "Under Review", count: 1, pct: 50 },
      ],
      todaysTasks: [
        {
          id: "t-1",
          code: "TSK-1001",
          title: "Verify billing invoice queue",
          description: "Check failed UPI mandates",
          department: "Finance",
          projectId: null,
          projectName: null,
          assigneeId: "pa-1",
          assigneeName: "Founder Admin",
          createdById: "pa-1",
          createdByName: "Founder Admin",
          priority: "HIGH",
          status: "UNDER_REVIEW",
          approvalRequired: true,
          recurrence: "NONE",
          estimatedHours: 4,
          dueDate: "2026-12-31",
          submittedAt: "2026-12-31T03:00:00.000Z",
          completedAt: null,
          lastReviewNote: null,
          isOverdue: false,
          createdAt: "2026-12-31T02:00:00.000Z",
          updatedAt: "2026-12-31T03:00:00.000Z",
        },
      ],
      upcomingDeadlines: [],
      pendingApprovals: [
        {
          id: "t-1",
          code: "TSK-1001",
          title: "Verify billing invoice queue",
          description: "Check failed UPI mandates",
          department: "Finance",
          projectId: null,
          projectName: null,
          assigneeId: "pa-1",
          assigneeName: "Founder Admin",
          createdById: "pa-1",
          createdByName: "Founder Admin",
          priority: "HIGH",
          status: "UNDER_REVIEW",
          approvalRequired: true,
          recurrence: "NONE",
          estimatedHours: 4,
          dueDate: "2026-12-31",
          submittedAt: "2026-12-31T03:00:00.000Z",
          completedAt: null,
          lastReviewNote: null,
          isOverdue: false,
          createdAt: "2026-12-31T02:00:00.000Z",
          updatedAt: "2026-12-31T03:00:00.000Z",
        },
      ],
      workload: [
        {
          assigneeId: "pa-1",
          assigneeName: "Founder Admin",
          department: "Finance",
          activeTasks: 1,
          assignedHours: 4,
          capacityHours: 40,
          utilizationPct: 10,
          loadLabel: "Available",
        },
      ],
      departmentPerformance: [
        { department: "Finance", totalTasks: 2, completedTasks: 1, onTimeTasks: 1, onTimeRatePct: 100 },
      ],
      recentActivity: [],
      tasks: [
        {
          id: "t-1",
          code: "TSK-1001",
          title: "Verify billing invoice queue",
          description: "Check failed UPI mandates",
          department: "Finance",
          projectId: null,
          projectName: null,
          assigneeId: "pa-1",
          assigneeName: "Founder Admin",
          createdById: "pa-1",
          createdByName: "Founder Admin",
          priority: "HIGH",
          status: "UNDER_REVIEW",
          approvalRequired: true,
          recurrence: "NONE",
          estimatedHours: 4,
          dueDate: "2026-12-31",
          submittedAt: "2026-12-31T03:00:00.000Z",
          completedAt: null,
          lastReviewNote: null,
          isOverdue: false,
          createdAt: "2026-12-31T02:00:00.000Z",
          updatedAt: "2026-12-31T03:00:00.000Z",
        },
      ],
      projects: [],
      assignees: [{ id: "pa-1", name: "Founder Admin", department: "Management", roleLabel: "Admin" }],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/platform/tasks/t-1") && init?.method === "PATCH") {
          return new Response(
            JSON.stringify({ success: true, data: { ...tasksSnap.tasks[0], status: "COMPLETED" } }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/tasks")) {
          return new Response(JSON.stringify({ success: true, data: tasksSnap }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true, data: mockOverview }), { status: 200 });
      }),
    );

    render(
      <ThemeProvider>
        <CompanyAdminPanel
          adminUser={{ id: "pa-1", name: "Founder Admin", email: "f@example.com", platformRole: "SUPER_ADMIN", twoFactorEnabled: true }}
          initialOverview={mockOverview}
          initialSchools={mockSchools}
          initialRoute={{ tab: "tasks", schoolId: null, schoolSubTab: "all", studentId: null }}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("Task Completion Overview", {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText("Task Status Distribution")).toBeTruthy();
    expect(screen.getByText("Employee Workload")).toBeTruthy();
    expect(screen.getByText("Department Performance")).toBeTruthy();

    // Switch chart timeframe
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(screen.getByText(/Monthly view/i)).toBeTruthy();

    // Approve pending task
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByText(/Updated TSK-1001 to Completed/i, {}, { timeout: 10000 })).toBeTruthy();

    // Open Kanban Board tab
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    expect(screen.getByText("Verify billing invoice queue")).toBeTruthy();

    // Open Quick Create drawer
    const createBtns = screen.getAllByRole("button", { name: "Create Task" });
    fireEvent.click(createBtns[createBtns.length - 1]!);
    expect(screen.getByRole("dialog", { name: "Quick Create Task" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close drawer" }));
  });
});
