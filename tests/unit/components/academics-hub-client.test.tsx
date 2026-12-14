// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SchoolAcademicsHubClient } from "@/modules/academics/components/school-academics-hub-client";
import { computeTeacherAnalytics } from "@/modules/teachers/analytics";
import { computeStudentAnalytics } from "@/modules/students/analytics";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { StudentWorkspaceSnapshot } from "@/modules/students/types";
import type { TeacherRecord, TeacherWorkspaceSnapshot } from "@/modules/teachers/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/sunrise-test/academics",
  useSearchParams: () => new URLSearchParams(),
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

const sampleStudentSnapshot: StudentWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Sunrise Test Academy",
  schoolSlug: "sunrise-test",
  academicYears: ["2026-2027"],
  grades: ["Class V"],
  sections: ["A"],
  pendingAdmittedCount: 0,
  settings: {
    schoolId: "school-1",
    defaultSections: ["A"],
    sectionsByGrade: {},
    rollNumberMode: "AUTO_ALPHA",
    requireTcOnTransfer: true,
    idCardConfig: {
      showBloodGroup: true,
      showGuardianPhone: true,
      showEmergencyContact: true,
      motto: "Excellence in Learning",
    },
    promotionConfig: {
      finalGradeForAlumni: "Class XII",
      autoAssignRollNumbers: true,
    },
  },
  groups: [],
  activities: [],
  students: [
    {
      id: "stu-101",
      schoolId: "school-1",
      applicationId: null,
      admissionNumber: "ADM-2026-001",
      studentIdNumber: "STU-101",
      studentName: "Rohan Synthetic",
      gender: "Male",
      dateOfBirth: "2016-04-10",
      bloodGroup: "O+",
      nationality: "Indian",
      photoKey: null,
      email: "rohan.stu@synthetic.test",
      phone: null,
      address: null,
      guardianName: "Suresh Synthetic",
      guardianRelation: "Father",
      guardianPhone: "9810009002",
      guardianEmail: null,
      guardianDetails: null,
      previousSchool: null,
      academicDetails: null,
      medicalNotes: null,
      admissionType: "NEW_ADMISSION",
      admissionDate: "2026-04-01T00:00:00.000Z",
      status: "ACTIVE",
      currentAcademicYear: "2026-2027",
      currentGrade: "Class V",
      currentSection: "A",
      currentRollNumber: "1",
      graduationYear: null,
      inactiveReason: null,
      groupIds: [],
      enrollments: [],
      transfers: [],
      feeSummary: {
        totalFeePaise: 100000,
        paidPaise: 100000,
        outstandingPaise: 0,
      },
      createdAt: "2026-04-01T00:00:00.000Z",
      updatedAt: "2026-04-01T00:00:00.000Z",
    },
  ],
};

const sampleStudentAnalytics = computeStudentAnalytics(sampleStudentSnapshot.students);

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
      if (url.includes("/api/school/students/overview")) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            snapshot: sampleStudentSnapshot,
            analytics: sampleStudentAnalytics,
          }),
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
          students: {
            canCreate: true,
            canEdit: true,
            canPromote: true,
            canTransfer: true,
            canExport: true,
            canManageSettings: true,
          },
          parents: null,
        }}
        academicsData={{
          snapshot: sampleAcademicSnapshot,
          initialSection: "overview",
          permissions: { canWrite: true, canManageSettings: true },
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Academic Management" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Recent Academic Setup" })).toBeTruthy();

    const studentsCallsBefore = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/api/school/students/overview"),
    ).length;
    expect(studentsCallsBefore).toBe(0);

    const studentsLink = screen.getByRole("link", { name: "Students" });
    fireEvent.click(studentsLink);

    expect(pushStateSpy).toHaveBeenCalledWith(null, "", "/sunrise-test/students");
    expect(window.location.pathname).toBe("/sunrise-test/students");

    await waitFor(() => {
      expect(screen.getByText("Rohan Synthetic")).toBeTruthy();
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/school/students/overview")).length,
    ).toBe(1);

    // Switch via Academics dropdown link without page reload
    if (!screen.queryByRole("link", { name: "Classes & Sections" })) {
      fireEvent.click(screen.getByRole("button", { name: "Toggle Academics menu" }));
    }
    fireEvent.click(screen.getByRole("link", { name: "Classes & Sections" }));
    expect(pushStateSpy).toHaveBeenCalledWith(null, "", "/sunrise-test/academics/classes");
    expect(window.location.pathname).toBe("/sunrise-test/academics/classes");

    // Return to Students — stays mounted with zero re-fetch
    fireEvent.click(studentsLink);
    expect(window.location.pathname).toBe("/sunrise-test/students");
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/school/students/overview")).length,
    ).toBe(1);
  });
});
