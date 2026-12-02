// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AcademicsManagementWorkspace } from "@/modules/academics/components/academics-management-workspace";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

const mockAcademicSnapshot: AcademicWorkspaceSnapshot = {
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
    {
      id: "sub-2",
      schoolId: "school-1",
      code: "MATH",
      name: "Mathematics",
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
      subjects: [
        {
          id: "csa-1",
          schoolId: "school-1",
          classId: "cls-5",
          subjectId: "sub-1",
          subjectCode: "ENG",
          subjectName: "English",
          subjectCategory: "CORE",
          academicYear: "2026-2027",
          teacherName: "Priya Nair",
          weeklyPeriods: 5,
          maxMarks: 100,
          passMarks: 33,
          isCompulsory: true,
          isActive: true,
        },
      ],
      sections: [
        {
          id: "sec-5a",
          schoolId: "school-1",
          classId: "cls-5",
          academicYear: "2026-2027",
          name: "A",
          capacity: 40,
          roomNumber: "204",
          classTeacherName: "Ravi Kumar",
          status: "ACTIVE",
          students: [
            {
              id: "stu-1",
              admissionNumber: "ADM-101",
              studentName: "Kabir Demo",
              rollNumber: "1",
              gender: "Male",
              status: "ACTIVE",
              grade: "Class V",
              section: "A",
              academicYear: "2026-2027",
              guardians: [
                {
                  id: "g-1",
                  fullName: "Vikram Demo",
                  relation: "Father",
                  phone: "+91 9810001001",
                  email: "vikram@example.test",
                  isPrimary: true,
                  canPickup: true,
                  isFeePayer: true,
                  restrictedContact: false,
                  portalStatus: "ACTIVE",
                  siblingNames: ["Ananya Demo (Class II)"],
                },
              ],
            },
          ],
        },
      ],
      studentCount: 1,
      guardianCount: 1,
    },
  ],
  kpis: {
    totalClasses: 1,
    totalSections: 1,
    totalSubjects: 2,
    totalStudents: 1,
    totalLinkedGuardians: 1,
  },
};

describe("AcademicsManagementWorkspace Tree Explorer & Light/Dark mode", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
  });

  it("renders redesigned Academic Structure tree and Class Overview bento (Subjects, Sections, Students, Parents)", () => {
    render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    expect(screen.getByText("Academic Structure")).toBeInTheDocument();
    expect(screen.getByText("Class V Overview")).toBeInTheDocument();
    expect(screen.getByText("Subjects (1)")).toBeInTheDocument();
    expect(screen.getByText("Sections (1)")).toBeInTheDocument();
    expect(screen.getByText(/Students \(Class V - A\)/i)).toBeInTheDocument();
    expect(screen.getByText("Parents & Guardians")).toBeInTheDocument();

    expect(screen.getAllByText("Kabir Demo").length).toBeGreaterThan(0);
    expect(screen.getByText("Vikram Demo")).toBeInTheDocument();
    expect(screen.getByText(/Siblings: Ananya Demo \(Class II\)/i)).toBeInTheDocument();

    // Expand tree node reveals child section
    fireEvent.click(screen.getByRole("button", { name: "Expand Class V" }));
    expect(screen.getAllByText("Section A").length).toBeGreaterThan(1);

    // Inline Add Section toggle
    fireEvent.click(screen.getByRole("button", { name: /Add Section/i }));
    expect(screen.getByLabelText("New section name")).toBeInTheDocument();

    // Switch across tabs
    fireEvent.click(screen.getByRole("tab", { name: "Classes & Subjects" }));
    expect(screen.getByPlaceholderText("Search subject...")).toBeInTheDocument();
    expect(screen.getByText("English")).toBeInTheDocument();

    // Open Add Subject panel inside Classes & Subjects
    fireEvent.click(screen.getByRole("button", { name: /Add Subject/i }));
    const classSelect = screen.getByLabelText("Select class for subject") as HTMLSelectElement;
    expect(classSelect).toBeInTheDocument();
    expect(Array.from(classSelect.options).map((o) => o.text)).toContain("Class V");

    // Switch to Class Details sub-tab & verify Subject Catalog
    fireEvent.click(screen.getByRole("tab", { name: "Class Details" }));
    expect(screen.getByText(/Subject Catalog/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Sections & Teachers" }));
    expect(screen.getByPlaceholderText("Search section...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Section A" })).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Section A" }));
    expect(screen.getByLabelText("Edit teacher for Section A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Teachers" }));
    expect(screen.getByText(/Class & Subject Teachers/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Academic Years & Terms" }));
    expect(screen.getByPlaceholderText("Search academic year...")).toBeInTheDocument();
    expect(screen.getByText("Year Information")).toBeInTheDocument();
    expect(screen.getByText("Year Summary")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Set as Current Academic Year" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Promotion Rules" }));
    expect(screen.getByText(/Student Promotion & Session Rollover Rules/i)).toBeInTheDocument();
  });

  it("supports dark mode classes across cards and controls", () => {
    document.documentElement.classList.add("dark");
    const { container } = render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );
    expect(container.innerHTML).toContain("dark:bg-[#141731]");
    expect(container.innerHTML).toContain("dark:bg-[#10142C]");
  });
});
