// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicSubjectsGroupsHub } from "@/modules/academics/components/academic-subjects-groups-hub";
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
      sections: [],
      subjects: [
        {
          id: "map-1",
          schoolId: "school-1",
          classId: "cls-1",
          subjectId: "sub-1",
          subjectCode: "MATH101",
          subjectName: "Mathematics",
          subjectCategory: "CORE",
          academicYear: "2026-2027",
          teacherName: null,
          weeklyPeriods: 5,
          maxMarks: 100,
          passMarks: 35,
          isCompulsory: true,
          isActive: true,
        },
      ],
    },
  ],
  subjects: [
    {
      id: "sub-1",
      schoolId: "school-1",
      code: "MATH101",
      name: "Mathematics",
      category: "CORE",
      defaultMaxMarks: 100,
      defaultPassMarks: 35,
      status: "ACTIVE",
    },
    {
      id: "sub-2",
      schoolId: "school-1",
      code: "SCI102",
      name: "Physics Lab",
      category: "LAB",
      defaultMaxMarks: 50,
      defaultPassMarks: 18,
      status: "ACTIVE",
    },
  ],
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
    totalClasses: 1,
    totalSections: 0,
    totalSubjects: 2,
    totalStudents: 35,
    assignedTeachers: 0,
    unassignedClassSubjects: 0,
  },
};

describe("AcademicSubjectsGroupsHub", () => {
  afterEach(() => {
    cleanup();
  });

  it("removes KPI cards, Subject Groups, Import, Export and renders colorful subject cards", () => {
    render(
      <AcademicSubjectsGroupsHub
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
        onNavigateSection={vi.fn()}
      />,
    );

    expect(screen.queryByText("Total Subjects")).not.toBeInTheDocument();
    expect(screen.queryByText("Subject Groups")).not.toBeInTheDocument();
    expect(screen.queryByText("Classes Assigned")).not.toBeInTheDocument();
    expect(screen.queryByText("Subject Assignments")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Import/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Export/i })).not.toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Subjects" })).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.getByText("MATH101")).toBeInTheDocument();
    expect(screen.getByText("Physics Lab")).toBeInTheDocument();
    expect(screen.getByText("SCI102")).toBeInTheDocument();
  });

  it("filters subjects by category pill and search", () => {
    render(
      <AcademicSubjectsGroupsHub
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
        onNavigateSection={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Lab" }));
    expect(screen.queryByText("Mathematics")).not.toBeInTheDocument();
    expect(screen.getByText("Physics Lab")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All Categories" }));
    fireEvent.change(screen.getByPlaceholderText(/Search subject or code/i), {
      target: { value: "MATH" },
    });
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.queryByText("Physics Lab")).not.toBeInTheDocument();
  });

  it("assigns classes and deletes a subject", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicSubjectsGroupsHub
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
        onNavigateSection={vi.fn()}
      />,
    );

    const assignBtns = screen.getAllByRole("button", { name: /Assign Classes/i });
    fireEvent.click(assignBtns[1]!);
    fireEvent.click(screen.getByRole("button", { name: "Class V" }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ASSIGN_CLASS_SUBJECT",
          classId: "cls-1",
          subjectId: "sub-2",
        }),
        expect.any(String),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete Physics Lab" }));
    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "DELETE_SUBJECT",
          subjectId: "sub-2",
        }),
        expect.any(String),
      );
    });
  });

  it("includes dark mode classes on subject cards", () => {
    render(
      <AcademicSubjectsGroupsHub
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
        onNavigateSection={vi.fn()}
      />,
    );

    const cards = screen.getAllByRole("article");
    expect(cards[0]!.className).toContain("dark:bg-[#0D1326]");
    expect(cards[0]!.className).toContain("dark:border-[#1E293B]");
  });
});
