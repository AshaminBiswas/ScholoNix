// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StaffDirectoryCoreMicroStrip } from "@/modules/staff/components/staff-directory-core-micro-strip";
import { TeacherProfileDossier } from "@/modules/teachers/components/teacher-profile-dossier";
import { OrganizationBranchesPanel } from "@/modules/staff/components/staff-enterprise-panels";
import type { TeacherRecord } from "@/modules/teachers/types";

describe("Starter Plan 7: Teacher & Staff Directory Core UI & Micro-Structure", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders StaffDirectoryCoreMicroStrip with Light/Dark classes and Add Teacher link", () => {
    const { container } = render(
      <StaffDirectoryCoreMicroStrip
        schoolSlug="green-valley"
        mode="staff"
        totalStaffCount={14}
        teachersCount={8}
        activeAccountsCount={10}
        departmentsCount={4}
      />,
    );

    expect(screen.getByText(/Teacher & Staff Directory/i)).toBeTruthy();
    expect(container.innerHTML).toContain("dark:from-[#0F172A]");
    const wizardLink = screen.getByRole("link", { name: /\+ Add Teacher Wizard/i });
    expect(wizardLink.getAttribute("href")).toBe("/green-valley/teachers/new");
  });

  it("renders TeacherProfileDossier qualification/employment details, live timetable slots, and uploaded documents vault", () => {
    const teacher: TeacherRecord = {
      id: "tch-1",
      schoolId: "sch-1",
      userId: "usr-1",
      employeeCode: "TCH-104",
      fullName: "Dr. Kavita Iyer",
      phone: "+919811122334",
      email: "kavita@scholonix.example",
      gender: "Female",
      department: "Science",
      designation: "PGT Physics",
      qualification: "M.Sc. Physics, B.Ed.",
      experienceYears: 8,
      joiningDate: "2024-06-15",
      subjects: ["Physics"],
      allocations: [
        {
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          isClassTeacher: true,
          weeklyPeriods: 6,
        },
      ],
      weeklyLoadPeriods: 6,
      portalStatus: "ACTIVE",
      status: "ACTIVE",
      notes: null,
      studentLinks: [],
      guardianLinks: [],
      employmentDetails: {
        employmentType: "Full Time",
        specialization: "Applied Physics",
        institution: "Delhi University",
        yearOfPassing: "2016",
        percentageOrCgpa: "8.9 CGPA",
        workLocation: "Main Campus",
        previousOrganization: null,
        teacherRole: "Subject Teacher",
        hodDepartment: null,
        timetableGroup: null,
      },
      timetableSlots: [
        {
          id: "slot-1",
          className: "Class V",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 2,
          startTime: "09:15",
          endTime: "10:00",
          subjectName: "Physics",
          roomNumber: "Lab 2",
        },
      ],
      documents: [
        {
          id: "doc-1",
          teacherId: "tch-1",
          title: "M.Sc. Degree Certificate",
          category: "QUALIFICATION_CERTIFICATE",
          fileName: "degree.pdf",
          mimeType: "application/pdf",
          sizeBytes: 42000,
          uploadedByName: "Principal Rao",
          uploadedAt: "2026-06-01T10:00:00.000Z",
        },
      ],
      createdAt: "2024-06-15T00:00:00.000Z",
      updatedAt: "2026-06-01T00:00:00.000Z",
    };

    render(
      <TeacherProfileDossier
        teacher={teacher}
        schoolSlug="green-valley"
        permissions={{ canWrite: true, canAssign: true, canPortal: true }}
        portalBusy={false}
        onBack={() => {}}
        onEdit={() => {}}
        onOpenAssign={() => {}}
        onPortalAction={() => {}}
      />,
    );

    expect(screen.getByText(/Delhi University \(2016\)/i)).toBeTruthy();
    expect(screen.getByText(/Full Time · Main Campus/i)).toBeTruthy();
    expect(screen.getByText(/MON P2 · Physics/i)).toBeTruthy();
    expect(screen.getByText("M.Sc. Degree Certificate")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Get" }).getAttribute("href")).toBe(
      "/api/school/teachers/tch-1/documents?documentId=doc-1&download=1",
    );
    expect(screen.getByRole("button", { name: "Suspend Portal" })).toBeTruthy();
  });

  it("renders OrganizationBranchesPanel Department & Designation Records catalog", () => {
    render(
      <OrganizationBranchesPanel
        branches={[]}
        shifts={[]}
        departmentBreakdown={[]}
        departmentCatalog={[
          {
            id: "d1",
            schoolId: "sch-1",
            departmentName: "Academics & Faculty",
            designations: ["Principal", "PGT Teacher"],
            headOfDepartment: "Dr. Sharma",
            description: null,
            updatedAt: "",
          },
        ]}
        canWrite
        onBranchSaved={() => {}}
        onOpenNewShift={() => {}}
      />,
    );

    expect(screen.getByText("Staff Department & Designation Records")).toBeTruthy();
    expect(screen.getByText("Academics & Faculty")).toBeTruthy();
    expect(screen.getByText("PGT Teacher")).toBeTruthy();
    expect(screen.getByText("Head: Dr. Sharma")).toBeTruthy();
  });
});
