// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TeachersManagementWorkspace } from "@/modules/teachers/components/teachers-management-workspace";
import { computeTeacherAnalytics } from "@/modules/teachers/analytics";
import type { TeacherRecord, TeacherWorkspaceSnapshot } from "@/modules/teachers/types";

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
    subjects: ["Mathematics", "Calculus"],
    allocations: [
      {
        className: "Grade 10",
        sectionName: "A",
        subjectName: "Mathematics",
        isClassTeacher: true,
        weeklyPeriods: 14,
      },
      {
        className: "Grade 9",
        sectionName: "B",
        subjectName: "Calculus",
        isClassTeacher: false,
        weeklyPeriods: 10,
      },
    ],
    weeklyLoadPeriods: 24,
    portalStatus: "ACTIVE",
    status: "ACTIVE",
    notes: "Olympiad coordinator",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "tch-102",
    schoolId: "school-1",
    userId: null,
    employeeCode: "TCH-2026-002",
    fullName: "Ms. Kavya Synthetic",
    phone: "9810009002",
    email: "kavya.tch@synthetic.test",
    gender: "Female",
    department: "Science",
    designation: "TGT Science",
    qualification: "M.Sc. Physics",
    experienceYears: 4,
    joiningDate: "2022-04-01T00:00:00.000Z",
    subjects: ["Physics"],
    allocations: [],
    weeklyLoadPeriods: 20,
    portalStatus: "NOT_INVITED",
    status: "ON_LEAVE",
    notes: null,
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const sampleSnapshot: TeacherWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Synthetic Demo Academy",
  schoolSlug: "synthetic-demo-academy",
  teachers: sampleTeachers,
  availableClasses: ["Grade 9", "Grade 10"],
  availableSections: ["A", "B"],
  availableSubjects: ["Mathematics", "Physics", "Calculus"],
  departments: ["Mathematics", "Science"],
};

describe("TeachersManagementWorkspace", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
    vi.restoreAllMocks();
  });

  it("renders faculty KPIs, charts, directory table, and filters client-side", () => {
    const analytics = computeTeacherAnalytics(sampleTeachers);
    render(
      <TeachersManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{ canWrite: true, canAssign: true, canPortal: true, canExport: true }}
      />,
    );

    expect(screen.getByText("Teachers Management")).toBeTruthy();
    expect(screen.getByText("Total Faculty")).toBeTruthy();
    expect(screen.getByText("Faculty by Department")).toBeTruthy();
    expect(screen.getByText("Prof. Aarav Synthetic")).toBeTruthy();
    expect(screen.getByText("Ms. Kavya Synthetic")).toBeTruthy();

    // Filter to Class Teachers only
    fireEvent.click(screen.getByLabelText("Class Teachers"));
    expect(screen.getByText("Prof. Aarav Synthetic")).toBeTruthy();
    expect(screen.queryByText("Ms. Kavya Synthetic")).toBeNull();
  });

  it("switches between Assignments, Workload, and Teacher 360° dossier tabs client-side", () => {
    const analytics = computeTeacherAnalytics(sampleTeachers);
    render(
      <TeachersManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{ canWrite: true, canAssign: true, canPortal: true, canExport: true }}
      />,
    );

    // Switch to Class & Subject Assignments tab
    fireEvent.click(screen.getByRole("tab", { name: /Class & Subject Assignments/i }));
    expect(screen.getByText("Faculty Class Allocations")).toBeTruthy();
    expect(screen.getByText("Class Coverage Map")).toBeTruthy();

    // Switch to Workload & Departments tab
    fireEvent.click(screen.getByRole("tab", { name: /Workload & Departments/i }));
    expect(screen.getByText("Department Teaching Load")).toBeTruthy();

    // Back to Directory and open 360° profile dossier
    fireEvent.click(screen.getByRole("tab", { name: /Teacher Directory/i }));
    fireEvent.click(screen.getByRole("button", { name: "Prof. Aarav Synthetic" }));
    expect(screen.getByText("Assigned Classes & Timetable Load")).toBeTruthy();
    expect(screen.getByText("Olympiad coordinator")).toBeTruthy();
  });

  it("opens Add Teacher and Assign Classes modals cleanly with dark mode classes present", () => {
    document.documentElement.classList.add("dark");
    const analytics = computeTeacherAnalytics(sampleTeachers);
    render(
      <TeachersManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{ canWrite: true, canAssign: true, canPortal: true, canExport: true }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add Teacher/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Add New Teacher")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    // Open allocation modal from directory row action
    const assignBtns = screen.getAllByTitle("Assign classes & subjects");
    expect(assignBtns[0]).toBeTruthy();
    fireEvent.click(assignBtns[0]!);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Class & Subject Allocations")).toBeTruthy();
  });
});
