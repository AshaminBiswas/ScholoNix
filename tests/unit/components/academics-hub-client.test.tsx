// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SchoolAcademicsHubClient } from "@/modules/academics/components/school-academics-hub-client";
import { computeTeacherAnalytics } from "@/modules/teachers/analytics";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { TeacherRecord, TeacherWorkspaceSnapshot } from "@/modules/teachers/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const sampleAcademicSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Sunrise Test Academy",
  schoolSlug: "sunrise-test",
  activeAcademicYear: "2026-2027",
  sessions: [
    {
      id: "sess-1",
      schoolId: "school-1",
      name: "2026-2027",
      startDate: "2026-04-01",
      endDate: "2027-03-31",
      isCurrent: true,
      status: "ACTIVE",
      createdAt: "2026-04-01T00:00:00.000Z",
    },
  ],
  subjects: [
    {
      id: "sub-1",
      schoolId: "school-1",
      code: "ENG",
      name: "English",
      category: "CORE",
      defaultMaxMarks: 100,
      defaultPassMarks: 33,
      status: "ACTIVE",
    },
  ],
  classes: [
    {
      id: "cls-5",
      schoolId: "school-1",
      academicYear: "2026-2027",
      name: "Class V",
      code: "CLSV",
      department: "Middle",
      displayOrder: 1,
      status: "ACTIVE",
      subjects: [],
      sections: [],
      studentCount: 0,
      guardianCount: 0,
    },
  ],
  kpis: {
    totalClasses: 1,
    totalSubjects: 1,
    totalSections: 0,
    totalStudents: 0,
    totalLinkedGuardians: 0,
  },
};

const sampleTeachers: TeacherRecord[] = [
  {
    id: "tch-101",
    schoolId: "school-1",
    userId: null,
    employeeCode: "TCH-2026-001",
    fullName: "Prof. Aarav Synthetic",
    phone: "9810009001",
    email: "aarav.tch@synthetic.test",
    gender: "Male",
    department: "Mathematics",
    designation: "Senior PGT",
    qualification: "M.Sc., B.Ed.",
    experienceYears: 8,
    joiningDate: "2020-06-15T00:00:00.000Z",
    subjects: ["Mathematics"],
    allocations: [],
    weeklyLoadPeriods: 24,
    portalStatus: "ACTIVE",
    status: "ACTIVE",
    notes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const sampleTeacherSnapshot: TeacherWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Sunrise Test Academy",
  schoolSlug: "sunrise-test",
  teachers: sampleTeachers,
  departments: ["Mathematics"],
  availableClasses: ["Class V"],
  availableSections: ["A", "B"],
  availableSubjects: ["English"],
};

describe("SchoolAcademicsHubClient zero-reload navigation & URL updates", () => {
  beforeEach(() => {
    window.history.replaceState({ __NA: true }, "", "/sunrise-test/academics");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("updates browser URL with null state, lazy-loads peer module inside the shell, and keeps visited tabs mounted", async () => {
    const pushStateSpy = vi.spyOn(window.history, "pushState");
    const teacherAnalytics = computeTeacherAnalytics(sampleTeachers);
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/school/attendance/calendar")) {
        return {
          ok: true,
          json: async () => ({ success: true, events: [] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          snapshot: sampleTeacherSnapshot,
          analytics: teacherAnalytics,
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SchoolAcademicsHubClient
        school={{
          id: "school-1",
          name: "Sunrise Test Academy",
          slug: "sunrise-test",
          code: "SUN",
          affiliationBoard: "CBSE",
        }}
        user={{
          id: "u-1",
          name: "Synthetic Principal",
          displayRole: "Principal",
          avatarInitials: "SP",
          email: null,
          phone: null,
        }}
        initialModule="academics"
        modulePermissions={{
          academics: { canWrite: true, canManageSettings: true },
          teachers: { canWrite: true, canAssign: true, canPortal: true, canExport: true },
          students: null,
          parents: null,
        }}
        academicsData={{
          snapshot: sampleAcademicSnapshot,
          initialSection: "overview",
          permissions: { canWrite: true, canManageSettings: true },
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Academics", level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Academic Management" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Recent Academic Setup" })).toBeTruthy();

    const teachersCallsBefore = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/api/school/teachers"),
    ).length;
    expect(teachersCallsBefore).toBe(0);

    const teachersLink = screen.getByRole("link", { name: "Teachers" });
    fireEvent.click(teachersLink);

    expect(pushStateSpy).toHaveBeenCalledWith(null, "", "/sunrise-test/teachers");
    expect(window.location.pathname).toBe("/sunrise-test/teachers");

    await waitFor(() => {
      expect(screen.getByText("Prof. Aarav Synthetic")).toBeTruthy();
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/school/teachers")).length,
    ).toBe(1);

    // Switch via Academics dropdown link without page reload
    fireEvent.click(screen.getByRole("link", { name: "Classes & Sections" }));
    expect(pushStateSpy).toHaveBeenCalledWith(null, "", "/sunrise-test/academics/classes");
    expect(window.location.pathname).toBe("/sunrise-test/academics/classes");

    // Return to Teachers — stays mounted with zero re-fetch
    fireEvent.click(teachersLink);
    expect(window.location.pathname).toBe("/sunrise-test/teachers");
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/school/teachers")).length,
    ).toBe(1);
  });
});
