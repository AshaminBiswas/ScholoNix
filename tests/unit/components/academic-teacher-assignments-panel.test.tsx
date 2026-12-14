// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicTeacherAssignmentsPanel } from "@/modules/academics/components/academic-subjects-assignments-panels";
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
      subjects: [
        {
          id: "map-1",
          schoolId: "school-1",
          classId: "cls-1",
          subjectId: "11111111-1111-1111-1111-111111111111",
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
      id: "11111111-1111-1111-1111-111111111111",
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
    totalClasses: 1,
    totalSections: 1,
    totalSubjects: 1,
    totalStudents: 35,
    totalLinkedGuardians: 30,
  },
};

describe("AcademicTeacherAssignmentsPanel", () => {
  afterEach(() => {
    cleanup();
  });

  it("updates a section class teacher via UPDATE_SECTION", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicTeacherAssignmentsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Change/i }));
    fireEvent.change(
      screen.getByLabelText("Assign class teacher for Class V Section A"),
      { target: { value: "Priya Nair" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "UPDATE_SECTION",
          sectionId: "sec-1",
          classTeacherName: "Priya Nair",
        }),
        expect.any(String),
      );
    });
  });

  it("assigns a subject teacher and weekly periods via ASSIGN_CLASS_SUBJECT", async () => {
    const onMutate = vi.fn(async () => {});
    render(
      <AcademicTeacherAssignmentsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /Subject Teachers/i }));
    fireEvent.click(
      screen.getByRole("button", { name: "Edit teacher for Class V Mathematics" }),
    );
    fireEvent.change(
      screen.getByLabelText("Assign subject teacher for Class V Mathematics"),
      { target: { value: "Anil Verma" } },
    );
    fireEvent.change(
      screen.getByLabelText("Weekly periods for Class V Mathematics"),
      { target: { value: "6" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ASSIGN_CLASS_SUBJECT",
          classId: "cls-1",
          subjectId: "11111111-1111-1111-1111-111111111111",
          teacherName: "Anil Verma",
          weeklyPeriods: 6,
        }),
        expect.any(String),
      );
    });
  });

  it("includes dark mode classes on the unified container", () => {
    render(
      <AcademicTeacherAssignmentsPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={vi.fn(async () => {})}
      />,
    );

    const section = screen.getByRole("region", { name: "Teacher Assignments" });
    expect(section.className).toContain("dark:bg-[#0D1326]/95");
    expect(section.className).toContain("dark:border-[#1E293B]");
  });
});
