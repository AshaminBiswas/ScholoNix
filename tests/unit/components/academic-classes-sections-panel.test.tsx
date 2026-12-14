// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicClassesSectionsPanel } from "@/modules/academics/components/academic-classes-sections-panel";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

const mockSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolSlug: "demo-academy",
  schoolName: "Demo Academy",
  activeAcademicYear: "2026-2027",
  sessions: [],
  terms: [],
  classes: [
    {
      id: "cls-1",
      schoolId: "school-1",
      academicYear: "2026-2027",
      name: "Class V",
      code: "CL05",
      department: "Primary",
      displayOrder: 1,
      status: "ACTIVE",
      studentCount: 35,
      guardianCount: 30,
      sections: [
        {
          id: "sec-1",
          schoolId: "school-1",
          classId: "cls-1",
          academicYear: "2026-2027",
          name: "A",
          capacity: 40,
          roomNumber: "204",
          classTeacherName: "Ravi Kumar",
          status: "ACTIVE",
          students: [],
        },
      ],
      subjects: [],
    },
    {
      id: "cls-2",
      schoolId: "school-1",
      academicYear: "2026-2027",
      name: "Class VI",
      code: "CL06",
      department: "Middle",
      displayOrder: 2,
      status: "ACTIVE",
      studentCount: 30,
      guardianCount: 25,
      sections: [],
      subjects: [],
    },
  ],
  subjects: [],
  subjectGroups: [],
  timetable: {
    status: "DRAFT",
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [],
  },
  rooms: [],
  workingDaysConfig: {
    workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI"],
    alternateSaturdaysOff: false,
    periodsPerDay: 8,
    periodDurationMinutes: 45,
    schoolStartTime: "08:00",
  },
  kpis: {
    totalClasses: 2,
    totalSections: 1,
    totalSubjects: 0,
    totalStudents: 65,
    totalLinkedGuardians: 55,
  },
};

describe("AcademicClassesSectionsPanel", () => {
  afterEach(() => {
    cleanup();
  });

  it("removes KPI cards, Class-Section Matrix, and Quick Actions and renders unified single-page layout", () => {
    render(
      <AcademicClassesSectionsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
        onNavigateSection={vi.fn()}
      />,
    );

    expect(screen.queryByText("Total Classes")).not.toBeInTheDocument();
    expect(screen.queryByText("Total Sections")).not.toBeInTheDocument();
    expect(screen.queryByText("Avg. Sections / Class")).not.toBeInTheDocument();
    expect(screen.queryByText("Assigned Teachers")).not.toBeInTheDocument();
    expect(screen.queryByText("Total Students")).not.toBeInTheDocument();
    expect(screen.queryByText("Class-Section Matrix")).not.toBeInTheDocument();
    expect(screen.queryByText("Quick Actions")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Import/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export Excel/i })).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Class V" })).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("204")).toBeInTheDocument();
  });

  it("switches classes via horizontal pill strip and adds a section inline", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicClassesSectionsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
        onNavigateSection={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Class VI/i }));
    expect(screen.getByRole("heading", { name: "Class VI" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add Section/i }));
    fireEvent.change(screen.getByPlaceholderText("Section (e.g. A)"), {
      target: { value: "B" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Section/i }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CREATE_SECTION",
          classId: "cls-2",
          name: "B",
        }),
        expect.any(String),
      );
    });
  });

  it("supports Sections directory view and dark mode classes", () => {
    render(
      <AcademicClassesSectionsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
        onNavigateSection={vi.fn()}
      />,
    );

    const section = screen.getByRole("region", { name: "Classes and Sections" });
    expect(section.className).toContain("dark:bg-[#0D1326]");
    expect(section.className).toContain("dark:border-[#1E293B]");

    fireEvent.click(screen.getByRole("tab", { name: "Sections" }));
    expect(screen.getByRole("heading", { name: "All Sections Directory" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Class V" })).toBeInTheDocument();
  });
});
