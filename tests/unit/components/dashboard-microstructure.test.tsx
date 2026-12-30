// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { SchoolDashboard } from "@/modules/school/components/school-dashboard";
import { resolveEffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { SchoolDashboardData } from "@/modules/school/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/sc_demo1234",
  useSearchParams: () => new URLSearchParams(),
}));

const sampleData: SchoolDashboardData = {
  school: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "ScholoNix Horizon School",
    slug: "sc_demo1234",
    code: "SHS-01",
    affiliationBoard: "CBSE",
    city: "Kolkata",
    state: "West Bengal",
  },
  currentUser: {
    name: "Asha Mehta",
    role: "Principal",
    avatarInitials: "AM",
  },
  academicSession: {
    currentDate: "Tue, Dec 2, 2026",
    year: "2026 – 2027",
    term: "Term 2",
    workingDaysLeft: 80,
  },
  kpis: {
    totalStudents: { value: 420, change: 4 },
    totalStaff: { value: 42, change: 2 },
    pendingAdmissions: { value: 6, change: 0 },
    feeDues: { value: 125000, change: 0 },
  },
  strengthSummaries: {
    students: 420,
    parents: 380,
    teachers: 30,
    staff: 42,
  },
  studentOverview: { total: 420, sections: [] },
  attendanceToday: { rate: 94.5, present: 397, absent: 23, notMarked: 0 },
  todayTasks: [],
  feeCollection: {
    collectedAmount: 875000,
    collectionRate: 87.5,
    totalFee: 1000000,
    pendingFee: 125000,
    overdueFee: 0,
    monthlyTrends: [],
  },
  upcomingExaminations: [
    {
      id: "ex-1",
      title: "Mid-Term Mathematics Exam",
      date: "14 Dec 2026",
      classScope: "Grade 10",
      eventType: "EXAM",
    },
  ],
  upcomingEvents: [
    {
      id: "ev-1",
      date: "18 Dec 2026",
      day: "18",
      month: "Dec",
      title: "Annual Sports Meet",
      time: "All Day",
      category: "Sports",
      badgeBg: "bg-[#F6F2FF]",
      badgeText: "text-[#5B21B6]",
    },
  ],
  recentAdmissions: [],
  recentActivities: [
    {
      id: "act-1",
      description: "Marked attendance for Grade 10-A",
      timestamp: "09:15 AM",
      type: "admission",
    },
  ],
  classStrength: [
    { range: "Grade 10", count: 90 },
    { range: "Grade 9", count: 85 },
  ],
  academicPerformance: { overallPassRate: 0, trendVsLastTerm: 0, termTrends: [], topClasses: [] },
  admissionFunnel: {
    enquiries: 0,
    applications: 0,
    shortlisted: 0,
    admitted: 0,
    conversionRate: 0,
    trendVsLastYear: 0,
  },
  staffOverview: {
    total: 42,
    teaching: 30,
    teachingPercentage: 71,
    nonTeaching: 12,
    nonTeachingPercentage: 29,
    administrative: 0,
    adminPercentage: 0,
  },
  genderBreakdown: { total: 420, boys: 220, boysPercentage: 52, girls: 200, girlsPercentage: 48 },
  keyInsights: [],
  notices: [
    {
      id: "n-1",
      title: "Winter Schedule Update",
      summary: "Morning assembly shifts to 8:30 AM from Dec 10.",
      date: "02 Dec 2026",
      iconType: "bell",
    },
  ],
  communicationSummary: { noticesSent: 4, smsDelivered: 120, emailsDelivered: 300 },
  pendingApprovals: [
    {
      id: "ap-1",
      title: "6 Admissions waiting review",
      category: "Admissions",
      count: 6,
      href: "/sc_demo1234/admissions?tab=overview",
    },
  ],
  unreadNotifications: [
    {
      id: "un-1",
      title: "Pending Admission Reviews",
      message: "6 student applications await verification.",
      timeLabel: "Active",
      severity: "warning",
      unread: true,
      href: "/sc_demo1234/admissions?tab=overview",
    },
  ],
};

describe("SchoolDashboard Role-Specific & Plan-Aware Micro-Structure", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders all micro-widgets cleanly for Principal on Essential plan", () => {
    const essentialEntitlements = resolveEffectiveTenantEntitlements({
      planTier: "ESSENTIAL",
      planCode: "essential",
      planName: "Essential",
    });

    render(
      <SchoolDashboard
        initialData={sampleData}
        entitlements={essentialEntitlements}
        user={{
          id: "u-1",
          name: "Asha Mehta",
          email: "principal@school.test",
          phone: "+919900001122",
          role: "PRINCIPAL",
        }}
      />,
    );

    expect(screen.queryByText("Principal Overview")).toBeNull();
    expect(screen.queryByText("Role:")).toBeNull();
    expect(screen.getAllByText("2026 – 2027").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Total Students")).toBeTruthy();
    const kpiMetrics = screen.getByLabelText("Key school metrics");
    expect(within(kpiMetrics).getByText("30")).toBeTruthy();
    expect(screen.getByText("Today's Attendance")).toBeTruthy();
    expect(screen.getAllByText("94.5%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { name: "Student Strength" })).toBeTruthy();
    expect(screen.getByText("Fee Collection")).toBeTruthy();
    expect(screen.getByText("Pending Fees")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Recent Admissions" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeTruthy();
    expect(screen.getAllByText("Annual Sports Meet").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { name: "Latest Notices" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Quick Actions" })).toBeTruthy();

    // Verify compact grid & responsive 6-card KPI layout and dark-mode semantic tokens exist
    const kpiRegion = screen.getByLabelText("Key school metrics");
    expect(kpiRegion.className).toContain("grid-cols-1");
    expect(kpiRegion.className).toContain("2xl:grid-cols-6");
    expect(screen.getByRole("heading", { name: "Financial Overview" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Fee Collection Summary" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Attendance Overview" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Today's Schedule" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "School Calendar" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Recent Fee Payments" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "School Account Overview" })).toBeTruthy();
  });

  it("renders strictly role-scoped widgets for TEACHER and hides admin-only Fee Summary", () => {
    const essentialEntitlements = resolveEffectiveTenantEntitlements({
      planTier: "ESSENTIAL",
      planCode: "essential",
      planName: "Essential",
    });

    render(
      <SchoolDashboard
        initialData={sampleData}
        entitlements={essentialEntitlements}
        user={{
          id: "u-2",
          name: "Rohan Das",
          email: "teacher@school.test",
          phone: "+919900001133",
          role: "TEACHER",
        }}
      />,
    );

    expect(screen.queryByText("Faculty Overview")).toBeNull();
    expect(screen.queryByText("Role:")).toBeNull();
    expect(screen.getByText("Today's Attendance")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Latest Notices" })).toBeTruthy();
    expect(screen.queryByText("Fee Collection")).toBeNull();
    expect(screen.queryByText("Pending Fees")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Financial Overview" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Recent Fee Payments" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "School Account Overview" })).toBeNull();
  });

  it("respects Feature Engine overrides by hiding disabled feeLedgers widget", () => {
    const customLocked = resolveEffectiveTenantEntitlements({
      planTier: "CUSTOM",
      planCode: "custom",
      planName: "Custom",
      schoolFeatureOverrides: { feeLedgers: false },
    });

    render(
      <SchoolDashboard
        initialData={sampleData}
        entitlements={customLocked}
        user={{
          id: "u-3",
          name: "School Admin",
          email: "admin@school.test",
          phone: "+919900001144",
          role: "SCHOOL_ADMIN",
        }}
      />,
    );

    expect(screen.queryByText("School Admin Overview")).toBeNull();
    expect(screen.queryByText("Role:")).toBeNull();
    expect(
      screen.queryByText(/Central institution health across students, parents, teachers, staff, and finance\./i),
    ).toBeNull();
    expect(screen.queryByText("Fee Collection")).toBeNull();
    expect(screen.queryByText("Pending Fees")).toBeNull();
  });
});
