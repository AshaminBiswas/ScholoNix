// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicTimetablePanel } from "@/modules/academics/components/academic-timetable-panel";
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
  ],
  subjectGroups: [],
  timetable: {
    status: "DRAFT",
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [
      {
        id: "slot-1",
        academicYear: "2026-2027",
        className: "Class V",
        sectionName: "A",
        dayOfWeek: "MON",
        periodNumber: 1,
        startTime: "08:00",
        endTime: "08:45",
        subjectName: "Mathematics",
        subjectCode: "MATH101",
        teacherName: "Ravi Kumar",
        roomNumber: "204",
      },
    ],
  },
  rooms: [],
  workingDaysConfig: {
    workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI"],
    alternateSaturdaysOff: false,
    periodsPerDay: 4,
    periodDurationMinutes: 45,
    schoolStartTime: "08:00",
  },
  kpis: {
    totalClasses: 1,
    totalSections: 1,
    totalSubjects: 1,
    totalStudents: 35,
    totalLinkedGuardians: 30,
  },
};

describe("AcademicTimetablePanel", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders simple 3-tab Timetable with interactive weekly grid", () => {
    render(
      <AcademicTimetablePanel
        snapshot={mockSnapshot}
        canWrite={true}
        canManageSettings={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
      />,
    );

    expect(screen.getByRole("heading", { name: "Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Class Schedule" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Teacher Schedule" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download PDF/i })).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
  });

  it("adds a slot by clicking an empty cell and publishes timetable", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicTimetablePanel
        snapshot={mockSnapshot}
        canWrite={true}
        canManageSettings={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add slot TUE Period 1" }));
    fireEvent.change(screen.getByPlaceholderText(/Subject/i), {
      target: { value: "Science" },
    });
    const saveBtn = screen.getByRole("button", { name: /Save Slot/i });
    expect(saveBtn).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/Teacher \(required\)/i), {
      target: { value: "Priya Nair" },
    });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "UPSERT_TIMETABLE_SLOT",
          className: "Class V",
          sectionName: "A",
          dayOfWeek: "TUE",
          periodNumber: 1,
          subjectName: "Science",
          teacherName: "Priya Nair",
        }),
        expect.any(String),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Publish/i }));
    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PUBLISH_TIMETABLE",
          status: "PUBLISHED",
        }),
        expect.any(String),
      );
    });
  });

  it("switches to Teacher Schedule and includes dark mode classes", () => {
    render(
      <AcademicTimetablePanel
        snapshot={mockSnapshot}
        canWrite={true}
        canManageSettings={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
      />,
    );

    const section = screen.getByRole("region", { name: "Timetable" });
    expect(section.className).toContain("dark:bg-[#0D1326]/95");
    expect(section.className).toContain("dark:border-[#1E293B]");

    fireEvent.click(screen.getByRole("tab", { name: "Teacher Schedule" }));
    expect(screen.getByText("Class V – A")).toBeInTheDocument();
  });

  it("clears all timetable slots after confirmation via CLEAR_TIMETABLE", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicTimetablePanel
        snapshot={mockSnapshot}
        canWrite={true}
        canManageSettings={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Clear All/i }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        { action: "CLEAR_TIMETABLE" },
        expect.any(String),
      );
    });
  });

  it("renders clean Timetable Settings and saves working days config", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicTimetablePanel
        snapshot={mockSnapshot}
        canWrite={true}
        canManageSettings={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByRole("heading", { name: "Timetable Settings" })).toBeInTheDocument();
    expect(screen.getByLabelText("Allow Parents to View Class Routine")).toBeInTheDocument();
    expect(screen.getByLabelText("Allow Students to View Class Routine")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Periods Per Day"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Settings/i }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "SAVE_WORKING_DAYS",
          periodsPerDay: 6,
          extended: expect.objectContaining({
            calVisParents: true,
            calVisStudents: true,
          }),
        }),
        expect.any(String),
      );
    });
  });
});
