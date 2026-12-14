// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicYearsUnifiedPanel } from "@/modules/academics/components/academic-years-unified-panel";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

const mockSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolSlug: "demo-academy",
  schoolName: "Demo Academy",
  activeAcademicYear: "2026-2027",
  sessions: [
    {
      id: "sess-1",
      schoolId: "school-1",
      name: "2025-2026",
      startDate: "2025-04-01",
      endDate: "2026-03-31",
      isCurrent: false,
      status: "ARCHIVED",
      createdAt: "2025-01-01T00:00:00Z",
    },
    {
      id: "sess-2",
      schoolId: "school-1",
      name: "2026-2027",
      startDate: "2026-04-01",
      endDate: "2027-03-31",
      isCurrent: true,
      status: "ACTIVE",
      createdAt: "2026-01-01T00:00:00Z",
    },
  ],
  terms: [
    {
      id: "term-1",
      schoolId: "school-1",
      academicYear: "2026-2027",
      name: "Term 1",
      code: "T1",
      startDate: "2026-04-01",
      endDate: "2026-09-30",
      status: "ACTIVE",
      isCurrent: true,
    },
    {
      id: "term-2",
      schoolId: "school-1",
      academicYear: "2026-2027",
      name: "Term 2",
      code: "T2",
      startDate: "2026-10-01",
      endDate: "2027-03-31",
      status: "UPCOMING",
      isCurrent: false,
    },
  ],
  classes: [],
  subjects: [],
  subjectGroups: [],
  teacherAssignments: [],
  timetableSlots: [],
  timetablePublication: {
    status: "DRAFT",
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [],
  },
  roomResources: [],
  workingDaysConfig: {
    workingDays: ["MON", "TUE", "WED", "THU", "FRI"],
    alternateSaturdaysOff: false,
    periodsPerDay: 8,
    holidays: [],
  },
  kpis: {
    totalClasses: 12,
    totalSections: 24,
    totalSubjects: 14,
    totalStudents: 480,
    assignedTeachers: 18,
    unassignedClassSubjects: 0,
  },
};

describe("AcademicYearsUnifiedPanel", () => {
  afterEach(() => {
    cleanup();
  });
  it("renders unified single-page Academic Year & Terms workspace with inline KPIs and timeline", () => {
    const onSelectAcademicYear = vi.fn(async () => {});
    const onMutate = vi.fn(async () => {});

    render(
      <AcademicYearsUnifiedPanel
        snapshot={mockSnapshot}
        canManageSettings={true}
        busy={false}
        onSelectAcademicYear={onSelectAcademicYear}
        onMutate={onMutate}
      />,
    );

    expect(screen.getByRole("heading", { name: "2026-2027" })).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("480")).toBeInTheDocument();
    expect(screen.getByLabelText("Academic year term timeline")).toBeInTheDocument();
    expect(screen.getByText("Term 1")).toBeInTheDocument();
    expect(screen.getByText("Term 2")).toBeInTheDocument();
  });

  it("switches years via horizontal pill strip and filters by search", () => {
    const onSelectAcademicYear = vi.fn(async () => {});
    const onMutate = vi.fn(async () => {});

    render(
      <AcademicYearsUnifiedPanel
        snapshot={mockSnapshot}
        canManageSettings={true}
        busy={false}
        onSelectAcademicYear={onSelectAcademicYear}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /2025-2026/i }));
    expect(onSelectAcademicYear).toHaveBeenCalledWith("2025-2026");

    const search = screen.getByPlaceholderText("Search academic year...");
    fireEvent.change(search, { target: { value: "2025" } });
    expect(screen.queryByRole("button", { name: /2026-2027/i })).not.toBeInTheDocument();
  });

  it("creates a new academic year and adds a term inline", async () => {
    const onSelectAcademicYear = vi.fn(async () => {});
    const onMutate = vi.fn(async () => {});

    render(
      <AcademicYearsUnifiedPanel
        snapshot={mockSnapshot}
        canManageSettings={true}
        busy={false}
        onSelectAcademicYear={onSelectAcademicYear}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /New Year/i }));
    fireEvent.change(screen.getByPlaceholderText("2027-2028"), {
      target: { value: "2027-2028" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Year/i }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CREATE_SESSION",
          name: "2027-2028",
        }),
        expect.any(String),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Add Term/i }));
    fireEvent.change(screen.getByPlaceholderText(/Term Name/i), {
      target: { value: "Annual Term" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Term/i }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "UPSERT_TERM",
          academicYear: "2026-2027",
          name: "Annual Term",
        }),
        expect.any(String),
      );
    });
  });

  it("includes dark mode classes on the unified container", () => {
    render(
      <AcademicYearsUnifiedPanel
        snapshot={mockSnapshot}
        canManageSettings={true}
        busy={false}
        onSelectAcademicYear={vi.fn(async () => {})}
        onMutate={vi.fn(async () => {})}
      />,
    );

    const section = screen.getByRole("region", { name: "Academic Year and Terms" });
    expect(section.className).toContain("dark:bg-[#0D1326]");
    expect(section.className).toContain("dark:border-[#1E293B]");
  });
});
