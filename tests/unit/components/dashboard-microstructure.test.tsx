// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SchoolDashboard } from "@/modules/school/components/school-dashboard";
import { resolveEffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { SchoolDashboardData } from "@/modules/school/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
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
      badgeBg: "bg-[#EDE7FF]",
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
    expect(screen.getByText("2026 – 2027")).toBeTruthy();
    expect(screen.getByLabelText(/Parents: 380 \(Linked family accounts\)/i)).toBeTruthy();
    expect(screen.getByText("380")).toBeTruthy();
    expect(screen.getByText("30")).toBeTruthy();
    expect(screen.getByText("Today's Attendance")).toBeTruthy();
    expect(screen.getByText("94.5%")).toBeTruthy();
    expect(screen.getByText(/Class Strength/i)).toBeTruthy();
    expect(screen.getByText("Fee Collection")).toBeTruthy();
    expect(screen.getByText("Upcoming Examinations")).toBeTruthy();
    expect(screen.getByText("Mid-Term Mathematics Exam")).toBeTruthy();
    expect(screen.getByText("Calendar & Events")).toBeTruthy();
    expect(screen.getByText("Annual Sports Meet")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Notices & Circulars" })).toBeTruthy();
    expect(screen.getByText("Recent School Activities")).toBeTruthy();
    expect(screen.getByText("Pending Approvals")).toBeTruthy();
    expect(screen.getByText("6 Admissions waiting review")).toBeTruthy();
    expect(screen.getByText("Unread Notifications")).toBeTruthy();
    expect(screen.getByText("Quick Links")).toBeTruthy();

    // Verify compact grid & responsive KPI layout and dark-mode semantic tokens exist
    const kpiRegion = screen.getByLabelText("Campus strength summaries");
    expect(kpiRegion.className).toContain("grid-cols-2");
    expect(kpiRegion.className).toContain("lg:grid-cols-4");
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
    expect(screen.getByText("Upcoming Examinations")).toBeTruthy();
    expect(screen.getByText("Calendar & Events")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Notices & Circulars" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Fee Collection" })).toBeNull();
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
    expect(screen.queryByRole("heading", { name: "Fee Collection" })).toBeNull();
  });
});
