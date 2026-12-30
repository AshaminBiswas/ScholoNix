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
      "Projects",
      "Tasks",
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
        if (String(input).includes("/api/platform/analytics")) {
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

    // Switch to Custom Reports submenu item
    fireEvent.click(screen.getByRole("button", { name: "Custom Reports" }));
    expect(window.location.pathname).toBe("/admin/analytics/reports");
    expect(await screen.findByText("Executive KPI Summary", {}, { timeout: 10000 })).toBeTruthy();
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
});
