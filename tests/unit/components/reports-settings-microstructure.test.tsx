// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ReportsWorkspace } from "@/modules/reports/components/reports-workspace";
import { SchoolSettingsWorkspace } from "@/modules/settings/components/school-settings-workspace";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import { DEFAULT_WORKING_DAYS_CONFIG } from "@/modules/academics/calendar-utils";
import type { ReportsWorkspaceSnapshot } from "@/modules/reports/types";
import type { SchoolSettingsWorkspaceSnapshot } from "@/modules/settings/types";

function buildReportsSnapshot(): ReportsWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Horizon Global School",
    schoolSlug: "horizon",
    month: "2026-12",
    viewerRole: "SCHOOL_ADMIN",
    canExportReports: true,
    permittedDomains: ["STUDENTS", "FEES"],
    sections: {
      STUDENTS: {
        domain: "STUDENTS",
        title: "Student Enrolment Report",
        subtitle: "Roster summary",
        kpis: [{ label: "Total Students", value: "25" }],
        columns: ["Admission No", "Student Name", "Class", "Status"],
        rows: [["ADM-001", "Aarav Sinha", "Class X", "ACTIVE"]],
      },
      ATTENDANCE: null,
      EXAMINATIONS: null,
      FEES: {
        domain: "FEES",
        title: "Fee Collection & Dues Report",
        subtitle: "Collection summary",
        kpis: [{ label: "Net Collected", value: "INR 50000.00" }],
        columns: ["Admission No", "Student Name", "Paid"],
        rows: [["ADM-001", "Aarav Sinha", "INR 12000.00"]],
      },
      STAFF: null,
    },
  };
}

function buildSettingsSnapshot(): SchoolSettingsWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolSlug: "horizon",
    viewerRole: "SCHOOL_ADMIN",
    canEditSettings: true,
    canManageUsersAndRbac: true,
    canViewAudit: true,
    schoolProfile: {
      id: "sch-1",
      name: "Horizon International",
      slug: "horizon",
      code: "HI-101",
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      govtRegistrationNo: null,
      udiseCode: "36050101012",
      contactPhone: "+919900011223",
      contactEmail: "office@horizon.scholonix.example",
      website: "https://horizon.scholonix.example",
      addressLine: "14 Jubilee Hills Road",
      city: "Hyderabad",
      state: "Telangana",
      pinCode: "500033",
      country: "India",
      logoUrl: null,
    },
    academicDefaults: {
      currentAcademicYear: "2026 – 2027",
      attendanceGraceMinutes: 10,
      minimumAttendancePct: 75,
      workingDaysConfig: { ...DEFAULT_WORKING_DAYS_CONFIG },
    },
    gradingScale: createDefaultGradingScale(),
    rolePermissionsMatrix: [
      {
        role: "TEACHER",
        permissions: ["students:read", "attendance:read", "reports:view"],
        defaultPermissions: ["students:read", "attendance:read", "reports:view"],
        isCustomized: false,
      },
    ],
    availablePermissions: ["students:read", "attendance:read", "reports:view", "library:write"],
    schoolUsers: [
      {
        id: "usr-2",
        name: "Mr. Karthik Iyer",
        email: "karthik@scholonix.example",
        phone: null,
        role: "TEACHER",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: true,
        createdAt: "2026-12-01T09:00:00.000Z",
      },
    ],
    securityPosture: {
      tenantIsolation: "PostgreSQL RLS (app.current_school_id) + API Tenant Middleware",
      sessionCookiePolicy: "HttpOnly · SameSite=Lax · Signed Session Token",
      rbacEnforced: true,
      auditTrailEnabled: true,
      recentAuditEvents: [
        {
          id: "aud-1",
          action: "SCHOOL_PROFILE_SETTINGS_UPDATED",
          entityType: "school",
          entityId: "sch-1",
          actorId: "adm-1",
          createdAt: "2026-12-02T10:00:00.000Z",
        },
      ],
    },
  };
}

describe("Reports & Settings Micro-Structure UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders Reports workspace in light/dark tokens, switches permitted tabs & builds PDF/Excel export links", async () => {
    const initial = buildReportsSnapshot();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <ReportsWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />,
    );

    expect(screen.getByText("Reports & Exports – Core")).toBeTruthy();
    expect(container.querySelector(".dark\\:bg-\\[\\#0F172A\\]\\/95")).toBeTruthy();
    expect(container.querySelector(".dark\\:text-\\[\\#F8FAFC\\]")).toBeTruthy();

    expect(screen.getByRole("link", { name: "Export PDF" }).getAttribute("href")).toBe(
      "/api/school/reports/export?domain=STUDENTS&format=pdf&month=2026-12",
    );

    fireEvent.click(screen.getByRole("tab", { name: "Fees & Dues" }));
    expect(screen.getByRole("link", { name: "Export Excel" }).getAttribute("href")).toBe(
      "/api/school/reports/export?domain=FEES&format=excel&month=2026-12",
    );

    fireEvent.change(screen.getByLabelText("Report Month"), { target: { value: "2026-11" } });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/school/reports?month=2026-11",
        expect.objectContaining({ cache: "no-store" }),
      ),
    );
  });

  it("renders Settings & Security workspace and persists profile, academic defaults & grading updates", async () => {
    const initial = buildSettingsSnapshot();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, snapshot: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <SchoolSettingsWorkspace initialSnapshot={initial} planTier="ESSENTIAL" />,
    );

    expect(screen.getByText("Settings & Security – Core")).toBeTruthy();
    expect(container.querySelector(".dark\\:bg-\\[\\#0F172A\\]\\/95")).toBeTruthy();

    // 1. Save School Profile
    fireEvent.change(screen.getByLabelText("School Name"), {
      target: { value: "Horizon Global School" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Profile Settings" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_SCHOOL_PROFILE",
      name: "Horizon Global School",
    });

    // 2. Academic Defaults
    fireEvent.click(screen.getByRole("tab", { name: "Academic Defaults" }));
    fireEvent.change(screen.getByLabelText("Active Academic Year"), {
      target: { value: "2027 – 2028" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Academic Defaults" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_ACADEMIC_DEFAULTS",
      currentAcademicYear: "2027 – 2028",
    });

    // 3. Grading Settings
    fireEvent.click(screen.getByRole("tab", { name: "Grading Settings" }));
    fireEvent.change(screen.getByLabelText("Overall Pass Percentage (%)"), {
      target: { value: "40" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Grading Settings" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_GRADING_SCALE",
      overallPassPercentage: 40,
    });

    // 4. Roles & User Accounts tab
    fireEvent.click(screen.getByRole("tab", { name: "Roles & User Accounts" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Role Permissions" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_ROLE_PERMISSIONS",
      role: "TEACHER",
    });

    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    expect(JSON.parse(String(fetchMock.mock.calls[4]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_SCHOOL_USER",
      userId: "usr-2",
      status: "SUSPENDED",
      revokeSessions: true,
    });

    // 5. Security & Audit tab
    fireEvent.click(screen.getByRole("tab", { name: "Security & Audit" }));
    expect(screen.getByText("SCHOOL_PROFILE_SETTINGS_UPDATED")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Export Audit CSV" }).getAttribute("href")).toBe(
      "/api/school/settings/audit?format=csv",
    );
  });
});
