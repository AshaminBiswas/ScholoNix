// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AcademicsManagementWorkspace } from "@/modules/academics/components/academics-management-workspace";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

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
    vi.unstubAllGlobals();
    document.documentElement.classList.remove("dark");
  });

  it("renders redesigned Academics Overview dashboard and navigates cleanly across all 7 Academic sections", () => {
    render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    // Default Overview Dashboard matching design (without redundant subtitle or top pill tabs)
    expect(screen.getByRole("heading", { name: "Academics", level: 1 })).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Manage academic year, classes, subjects, teacher assignments, timetable, calendar and school events.",
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Academics workspace sections" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Academic Management" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "School Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent Academic Setup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quick Actions" })).toBeInTheDocument();
    expect(screen.getByText("1 Classes, 1 Sections")).toBeInTheDocument();

    // Open Classes & Sections -> verify 5 KPIs, Classes master-detail, Sections table & tabs
    fireEvent.click(screen.getByRole("button", { name: /Classes & Sections/i }));
    expect(screen.getByRole("heading", { name: "Classes & Sections", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Total Classes")).toBeInTheDocument();
    expect(screen.getByText("Total Sections")).toBeInTheDocument();
    expect(screen.getByText("Avg. Sections / Class")).toBeInTheDocument();
    expect(screen.getByText("Assigned Teachers")).toBeInTheDocument();
    expect(screen.getByText("Total Students")).toBeInTheDocument();
    expect(screen.getByText("Classes (1)")).toBeInTheDocument();
    expect(screen.getByText("Sections of Class V (1)")).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("204")).toBeInTheDocument();

    // Micro-interactions: inline edit section, quick-assign teacher, Sections directory & Matrix
    fireEvent.click(screen.getByRole("button", { name: "Edit Section A" }));
    expect(screen.getByLabelText("Edit room for Section A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Assign teacher to Section A" }));
    expect(screen.getByLabelText("Edit teacher for Section A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Class-Section Matrix" }));
    expect(screen.getByRole("heading", { name: "Class-Section Matrix" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Matrix Summary" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quick Actions" })).toBeInTheDocument();
    expect(screen.getByText("Overall Utilization")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import Sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export Matrix" })).toBeInTheDocument();
    // Confirm Academic Structure Tree tab was removed and test redesigned Sections tab page
    expect(screen.queryByRole("button", { name: "Academic Structure Tree" })).not.toBeInTheDocument();
    expect(screen.queryByText("Academic Structure Tree")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Sections" }));
    expect(screen.getByRole("heading", { name: "Filter Sections" })).toBeInTheDocument();
    expect(screen.getByLabelText("Class")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply Filter" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sections (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Section" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Class V" })).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("204")).toBeInTheDocument();

    // Filter Reset interaction
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "ARCHIVED" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(screen.getByText("No sections match your filter.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();

    // Confirm horizontal workspace tablist is omitted on sub-pages, navigate via breadcrumb -> Overview cards
    expect(screen.queryByRole("tablist", { name: "Academics workspace sections" })).not.toBeInTheDocument();

    // Subjects & Groups via Overview card -> verify redesigned split UI, KPIs, tabs & micro-interactions
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getByRole("button", { name: /Subjects & Groups/i }));
    expect(screen.getByRole("heading", { name: "Subjects & Groups", level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Create and manage subjects, organize them into groups, and assign to classes.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Total Subjects")).toBeInTheDocument();
    expect(screen.getAllByText("Subject Groups").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Classes Assigned")).toBeInTheDocument();
    expect(screen.getByText("Subject Assignments")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subject Groups (0)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subjects (2)" })).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.getByText("ENG")).toBeInTheDocument();

    // Micro-interactions: search filter, Add Subject drawer, Edit Subject, Assign Classes, Bulk select, Groups tab
    fireEvent.change(screen.getByLabelText("Search subject"), { target: { value: "Math" } });
    expect(screen.queryByText("English")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search subject"), { target: { value: "" } });
    expect(screen.getByText("English")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add Subject" }));
    expect(screen.getByRole("heading", { name: "Add Subject", level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Back to Subjects & Groups/i }));

    fireEvent.click(screen.getByRole("button", { name: "Edit subject Mathematics" }));
    expect(screen.getByRole("heading", { name: "Edit Subject Details" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close subject form" }));

    fireEvent.click(screen.getByRole("button", { name: "Assign classes for Mathematics" }));
    expect(
      screen.getByRole("region", { name: "Assign Mathematics to classes and groups" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close assignment panel" }));

    fireEvent.click(screen.getByLabelText("Select subject Mathematics"));
    expect(screen.getByText("1 subject(s) selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));

    fireEvent.click(screen.getByRole("tab", { name: "Subject Groups" }));
    expect(screen.getByText("Total Groups")).toBeInTheDocument();
    expect(screen.getByText("Active Groups")).toBeInTheDocument();
    expect(screen.getByText("Inactive Groups")).toBeInTheDocument();
    expect(screen.getByLabelText("Search groups")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Starter Groups" })).toBeInTheDocument();

    // Teacher Assignments via Overview card
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Teacher Assignments/i })[0]!);
    expect(screen.getByText(/Section Class Teachers \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();

    // Academic Year & Terms via Overview card (Unified single-page view)
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getByRole("button", { name: /Academic Year & Terms/i }));
    expect(screen.getByPlaceholderText("Search academic year...")).toBeInTheDocument();
    expect(screen.getByText(/Terms & Semesters/i)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Set as Current Academic Year" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /New Year/i }));
    expect(screen.getByText(/Create New Academic Year/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add Term/i }));
    expect(screen.getByPlaceholderText(/Term Name/i)).toBeInTheDocument();
  });

  it("opens the 4-step Add Class wizard and creates a class with custom sections", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === "GET") {
        return {
          ok: true,
          json: async () => ({ success: true, events: [], snapshot: mockAcademicSnapshot }),
        } as unknown as Response;
      }
      const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      if (payload.action === "CREATE_CLASS") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            snapshot: {
              ...mockAcademicSnapshot,
              classes: [
                ...mockAcademicSnapshot.classes,
                {
                  id: "cls-new",
                  schoolId: "school-1",
                  academicYear: "2026-2027",
                  name: "Class VI",
                  code: "CL06",
                  department: "English · Special",
                  displayOrder: 2,
                  status: "ACTIVE",
                  sections: [],
                },
              ],
            },
          }),
        } as unknown as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, snapshot: mockAcademicSnapshot }),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Classes & Sections/i }));
    fireEvent.click(screen.getByRole("button", { name: "Add Class" }));

    expect(screen.getByRole("heading", { name: "Add Class", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back to Classes & Sections/i })).toBeInTheDocument();

    // Validation requires class name & medium before advancing
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/select or enter a class name/i);

    fireEvent.change(screen.getByLabelText(/Class Name/i), { target: { value: "Class VI" } });
    fireEvent.change(screen.getByLabelText(/Class Code/i), { target: { value: "cl06" } });
    fireEvent.change(screen.getByLabelText(/Medium of Instruction/i), {
      target: { value: "English" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Special/i }));
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Science stem group" },
    });
    expect(screen.getByText("18 / 250")).toBeInTheDocument();

    // Step 2: Sections (4 KPI cards, table, Auto Create, + Add Section, summary strip)
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByRole("heading", { name: "Sections", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Add Sections" })).toBeInTheDocument();
    expect(screen.getAllByText("120").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByDisplayValue("VI-A")).toBeInTheDocument();
    expect(screen.getByDisplayValue("VI-C")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Previous/i })).toBeInTheDocument();

    // Test Auto Create (A, B, C...) preset and + Add Section
    fireEvent.click(screen.getByRole("button", { name: /Auto Create/i }));
    fireEvent.click(screen.getByRole("button", { name: /2 \(A–B\)/i }));
    expect(screen.queryByDisplayValue("VI-C")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add Section" }));
    expect(screen.getByDisplayValue("VI-C")).toBeInTheDocument();
    expect(screen.getByLabelText("Section #3 Name *")).toBeInTheDocument();

    // Step 3: Class Teacher (Main Class Teacher + Section Teacher table + View Profile preview)
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByRole("heading", { name: "Class Teacher", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Class Teacher (Main)")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Section Teacher (Optional)" })).toBeInTheDocument();
    expect(screen.getByText("VI-A")).toBeInTheDocument();
    expect(screen.getByText("VI-C")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Main class teacher"), {
      target: { value: "Priya Nair" },
    });
    fireEvent.change(screen.getByLabelText("Class teacher for Section A"), {
      target: { value: "__CUSTOM__" },
    });
    fireEvent.change(screen.getByLabelText("Class teacher for Section A"), {
      target: { value: "Ananya Das" },
    });
    fireEvent.click(screen.getByRole("button", { name: "View profile for Section A teacher" }));
    expect(screen.getByRole("region", { name: "Teacher profile preview" })).toHaveTextContent(
      "Ananya Das",
    );
    fireEvent.click(screen.getByRole("button", { name: "Close teacher preview" }));

    // Step 4: Review & Create (Class Details card, Sections table, Teacher Assignment card, Edit jump)
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByRole("heading", { name: "Review & Create", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Class Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sections (3)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Teacher Assignment" })).toBeInTheDocument();
    expect(screen.getByText("CL06")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();
    expect(screen.getByText("Ananya Das")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit teacher assignment" }));
    expect(screen.getByRole("heading", { name: "Class Teacher", level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByRole("heading", { name: "Review & Create", level: 2 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(4);
    });
    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    const firstBody = JSON.parse(String(postCalls[0]?.[1]?.body));
    expect(firstBody).toMatchObject({
      action: "CREATE_CLASS",
      name: "Class VI",
      code: "CL06",
      department: "English · Special",
      status: "ACTIVE",
      defaultSections: [],
    });
    const secondBody = JSON.parse(String(postCalls[1]?.[1]?.body));
    expect(secondBody).toMatchObject({
      action: "CREATE_SECTION",
      classId: "cls-new",
      name: "A",
      classTeacherName: "Ananya Das",
    });

    // Celebration Confirmation Screen
    expect(
      screen.getByRole("heading", { name: "Class Created Successfully!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/has been created with 3 sections and a total capacity of 120 students\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Another Class" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to Academics" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View Classes" }));
    expect(screen.queryByRole("heading", { name: "Class Created Successfully!" })).not.toBeInTheDocument();
  });

  it("renders Subject Groups tab with KPIs, filters, status toggle, assign panel & edit modal", () => {
    const withGroupsSnapshot: AcademicWorkspaceSnapshot = {
      ...mockAcademicSnapshot,
      subjectGroups: [
        {
          id: "grp-1",
          schoolId: "school-1",
          academicYear: "2026-2027",
          name: "Core Subjects",
          code: "CORE-GRP",
          category: "CORE",
          subjectIds: ["sub-1", "sub-2"],
          classNames: ["Class V"],
          description: "Main subjects for all classes",
          status: "ACTIVE",
        },
        {
          id: "grp-2",
          schoolId: "school-1",
          academicYear: "2026-2027",
          name: "Optional Subjects",
          code: "OPT-GRP",
          category: "ELECTIVE",
          subjectIds: [],
          classNames: [],
          description: "Optional subjects group",
          status: "INACTIVE",
        },
      ],
    };

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={withGroupsSnapshot}
        initialSection="subjects"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Subject Groups" }));
    expect(screen.getByText("Total Groups")).toBeInTheDocument();
    expect(screen.getByText("Active Groups")).toBeInTheDocument();
    expect(screen.getByText("Inactive Groups")).toBeInTheDocument();
    expect(screen.getByText("Core Subjects")).toBeInTheDocument();
    expect(screen.getByText("Main subjects for all classes")).toBeInTheDocument();
    expect(screen.getByText("Optional Subjects")).toBeInTheDocument();

    // Filter by Status -> Inactive
    fireEvent.change(screen.getByLabelText("Filter groups by status"), {
      target: { value: "INACTIVE" },
    });
    expect(screen.queryByText("Core Subjects")).not.toBeInTheDocument();
    expect(screen.getByText("Optional Subjects")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter groups by status"), {
      target: { value: "ALL" },
    });

    // Open Edit Group and Assign Subjects drawers
    fireEvent.click(screen.getByRole("button", { name: "Edit group Core Subjects" }));
    expect(screen.getByRole("heading", { name: "Edit Subject Group" })).toBeInTheDocument();
    expect(screen.getByLabelText("Group status")).toHaveValue("ACTIVE");
    fireEvent.click(screen.getByRole("button", { name: "Close group form" }));

    fireEvent.click(screen.getByRole("button", { name: "Assign subjects for group Core Subjects" }));
    expect(
      screen.getByRole("region", { name: "Assign subjects for group Core Subjects" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close assign subjects panel" }));
  });

  it("opens the Add Subject page, configures icon, classes, teachers & settings, and persists subject + mappings + group", async () => {
    const withGroupSnapshot: AcademicWorkspaceSnapshot = {
      ...mockAcademicSnapshot,
      subjectGroups: [
        {
          id: "grp-1",
          schoolId: "school-1",
          academicYear: "2026-2027",
          name: "Science",
          code: "SCI-GRP",
          category: "STREAM",
          subjectIds: [],
          classNames: ["Class V"],
          description: "Science stream subjects",
          status: "ACTIVE",
        },
      ],
    };

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === "GET") {
        return {
          ok: true,
          json: async () => ({ success: true, events: [], snapshot: withGroupSnapshot }),
        } as unknown as Response;
      }
      const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      if (payload.action === "CREATE_SUBJECT") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            snapshot: {
              ...withGroupSnapshot,
              subjects: [
                ...withGroupSnapshot.subjects,
                {
                  id: "sub-new",
                  schoolId: "school-1",
                  code: "PHY",
                  name: "Physics",
                  category: "CORE",
                  defaultMaxMarks: 100,
                  defaultPassMarks: 33,
                  status: "ARCHIVED",
                },
              ],
            },
          }),
        } as unknown as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, snapshot: withGroupSnapshot }),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={withGroupSnapshot}
        initialSection="subjects"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Subject" }));
    expect(screen.getByRole("heading", { name: "Add Subject", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subject Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Class Assignment" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Teacher Assignment" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Additional Settings" })).toBeInTheDocument();

    // Validation requires Subject Name
    fireEvent.click(screen.getByRole("button", { name: "Save Subject" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Subject Name/i);

    fireEvent.change(screen.getByLabelText(/Subject Name/i), { target: { value: "Physics" } });
    fireEvent.change(screen.getByLabelText(/Subject Code/i), { target: { value: "phy" } });
    fireEvent.change(screen.getByLabelText(/Subject Group/i), { target: { value: "grp-1" } });
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: "Science" } });
    fireEvent.change(screen.getByLabelText(/Medium/i), { target: { value: "English" } });

    // Select All Classes -> Class V checked
    fireEvent.click(screen.getByLabelText("Select All"));
    expect(screen.getByLabelText("Assign Class V")).toBeChecked();

    // Test Different Teacher mode & Same Teacher mode
    fireEvent.click(screen.getByRole("radio", { name: "Different Teacher for Each Class" }));
    expect(screen.getByLabelText("Teacher for Class V")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Same Teacher for All Selected Classes" }));
    fireEvent.change(screen.getByLabelText("Assign teacher for all classes"), {
      target: { value: "Priya Nair" },
    });

    // Pick Science lab icon, toggle status switch, and add description
    fireEvent.click(screen.getByRole("button", { name: "Science lab icon" }));
    expect(screen.getByRole("button", { name: "Science lab icon" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("switch", { name: "Subject active status" }));
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Core high school physics" },
    });
    expect(screen.getByText("24 / 250")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Subject" }));
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(3);
    });
    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(JSON.parse(String(postCalls[0]?.[1]?.body))).toMatchObject({
      action: "CREATE_SUBJECT",
      code: "PHY",
      name: "Physics",
      status: "ARCHIVED",
    });
    expect(JSON.parse(String(postCalls[1]?.[1]?.body))).toMatchObject({
      action: "ASSIGN_CLASS_SUBJECT",
      subjectId: "sub-new",
      teacherName: "Priya Nair",
    });
    expect(JSON.parse(String(postCalls[2]?.[1]?.body))).toMatchObject({
      action: "UPSERT_SUBJECT_GROUP",
      id: "grp-1",
      subjectIds: ["sub-new"],
    });
  });

  it("opens the Add Subject Group page, configures details, icon, color, status & settings, and persists group", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === "GET") {
        return {
          ok: true,
          json: async () => ({ success: true, events: [], snapshot: mockAcademicSnapshot }),
        } as unknown as Response;
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          snapshot: {
            ...mockAcademicSnapshot,
            subjectGroups: [
              ...(mockAcademicSnapshot.subjectGroups ?? []),
              {
                id: "grp-new",
                schoolId: "school-1",
                academicYear: "2026-2027",
                name: "Humanities",
                code: "HUM-GRP",
                category: "STREAM",
                subjectIds: [],
                classNames: ["Class V"],
                description: "History & civics stream",
                status: "INACTIVE",
              },
            ],
          },
        }),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        initialSection="subjects"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Group" }));
    expect(
      screen.getByRole("heading", { name: "Add Subject Group", level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Group Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Applicable Classes" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Default Teacher Assignment (Optional)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Group Icon & Color" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Group Settings" })).toBeInTheDocument();

    // Validation requires Group Name
    fireEvent.click(screen.getByRole("button", { name: "Save Group" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Group Name/i);

    fireEvent.change(screen.getByLabelText(/Group Name/i), {
      target: { value: "Humanities" },
    });
    fireEvent.change(screen.getByLabelText(/Group Code/i), {
      target: { value: "hum-grp" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Social Science" }));
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "History & civics stream" },
    });
    expect(screen.getByText("23 / 250")).toBeInTheDocument();

    // Select All Classes -> Class V checked
    fireEvent.click(screen.getByLabelText("Select All Classes"));
    expect(screen.getByLabelText("Assign Class V")).toBeChecked();

    // Icon picker & Color swatches
    fireEvent.click(screen.getByRole("button", { name: "Change Icon" }));
    fireEvent.click(screen.getByRole("button", { name: "Compass icon" }));
    fireEvent.click(screen.getByRole("button", { name: "Select Green color" }));
    expect(screen.getByRole("button", { name: "Select Green color" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Toggle status switch to Inactive
    fireEvent.click(screen.getByRole("switch", { name: "Group Status Active" }));
    expect(screen.getByText("Inactive")).toBeInTheDocument();

    // Group Settings micro-interactions
    fireEvent.click(screen.getByLabelText(/Enable marks & assessment settings/i));
    expect(screen.getByLabelText("Default Marks")).toBeInTheDocument();
    expect(screen.getByLabelText("Passing Marks (%)")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Use as default group/i));

    // Default Teacher
    fireEvent.change(screen.getByLabelText("Default Teacher"), {
      target: { value: "Priya Nair" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Group" }));
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(1);
    });
    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(JSON.parse(String(postCalls[0]?.[1]?.body))).toMatchObject({
      action: "UPSERT_SUBJECT_GROUP",
      name: "Humanities",
      code: "HUM-GRP",
      category: "STREAM",
      classNames: ["Class V"],
      description: "History & civics stream",
      status: "INACTIVE",
    });
  });

  it("renders redesigned 7-tab Timetable menubar, Overview analytics & filters, and persists slot & settings mutations", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === "GET") {
        return {
          ok: true,
          json: async () => ({ success: true, events: [], snapshot: mockAcademicSnapshot }),
        } as unknown as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, snapshot: mockAcademicSnapshot }),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        initialSection="timetable"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    // Header & 7 Menubar Tabs
    expect(screen.getByRole("heading", { name: "Timetable", level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText("Create, manage and publish class, teacher and school timetables."),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Timetable views" });
    expect(nav).toBeInTheDocument();

    for (const tabLabel of [
      "Overview",
      "Create Timetable",
      "Manage Timetables",
      "Teacher Timetable",
      "Class Timetable",
      "Room/Resource",
      "Settings",
    ]) {
      expect(screen.getByRole("tab", { name: tabLabel })).toBeInTheDocument();
    }

    // Overview KPIs, Donut Card, Quick Actions, Guidelines & Filters
    expect(screen.getByText("Total Timetables")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Timetable by Type" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quick Actions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Timetable Guidelines" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Timetable List" })).toBeInTheDocument();
    expect(screen.getByLabelText("Search timetables")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter by timetable type")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter by status")).toBeInTheDocument();

    // Check Conflicts quick action reveals clean diagnostics
    fireEvent.click(screen.getByRole("button", { name: "Check Conflicts" }));
    expect(
      screen.getByRole("region", { name: "Timetable Conflict Diagnostics" }),
    ).toHaveTextContent(/0 Conflicts Detected/i);

    // Switch through Manage, Teacher, Class, Room, and Settings tabs
    fireEvent.click(screen.getByRole("tab", { name: "Manage Timetables" }));
    expect(screen.getByRole("heading", { name: "Manage Timetable", level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(
        "View, edit, duplicate, publish or archive timetables for classes, teachers and rooms.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Drafts")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Inactive/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Filter manage timetables by class")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter manage timetables by section")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter manage timetables by term")).toBeInTheDocument();
    expect(screen.getByLabelText("Search manage timetables")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More actions for Class V Timetable" }));
    expect(screen.getByRole("button", { name: "View Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Duplicate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Archived "Class V Timetable"/i);

    fireEvent.click(screen.getByRole("tab", { name: "Teacher Timetable" }));
    expect(
      screen.getByRole("heading", { name: "Teacher Timetable", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Total Teachers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Not Assigned/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Weekly Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Period List" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Workload" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Conflicts \(0\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Workload" }));
    expect(screen.getByText("Periods per Weekday")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Weekly Timetable" }));

    fireEvent.click(screen.getByRole("tab", { name: "Class Timetable" }));
    expect(
      screen.getByRole("heading", { name: "Class Timetable", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Total Classes")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Select Class & Section/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Weekly Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Subject List" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Teacher Allocation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Room Allocation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Conflicts \(0\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Subject List" }));
    expect(screen.getByRole("columnheader", { name: "Assigned Teacher(s)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Teacher Allocation" }));
    expect(screen.getByRole("columnheader", { name: "Periods Assigned" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Room Allocation" }));
    expect(screen.getByRole("columnheader", { name: "Room / Resource" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Weekly Timetable" }));

    fireEvent.click(screen.getByRole("tab", { name: "Room/Resource" }));
    expect(
      screen.getByRole("heading", { name: "Room/Resource", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Total Rooms")).toBeInTheDocument();
    expect(screen.getByText("Laboratories")).toBeInTheDocument();
    expect(screen.getByText("Computer Labs")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Room / Resource" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Rooms & Resources/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Room Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Allocation List" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Utilization" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Conflicts \(0\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add Room / Resource" }));
    fireEvent.change(screen.getByLabelText("Room / Resource Name"), {
      target: { value: "Physics Lab" },
    });
    fireEvent.change(screen.getByLabelText("Modal resource type"), {
      target: { value: "Laboratory" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Resource" }));
    expect(screen.getByRole("heading", { name: "Physics Lab" })).toBeInTheDocument();
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole("tab", { name: "Utilization" }));
    expect(screen.getByText("Occupancy by Weekday")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Room Timetable" }));

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(
      screen.getByRole("heading", { name: "Timetable Settings", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Breaks (Short + Lunch)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "General Settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Period Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Break & Lunch" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Timetable Rules" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conflict Settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Auto Assignment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Display & Print" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Advanced" })).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Enable Room / Resource Allocation" }),
    ).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Period Configuration" }));
    expect(screen.getByText("School Timing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy from Term" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Period" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Period Name" })).toBeInTheDocument();
    expect(screen.getByText("Period 1")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Toggle Period 1 status" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Add Period" }));
    fireEvent.change(screen.getByLabelText("New period name"), {
      target: { value: "Robotics Lab" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Add Period" }));
    expect(screen.getByText("Robotics Lab")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Break & Lunch" }));
    expect(screen.getByText("Break & Lunch Configuration")).toBeInTheDocument();
    expect(screen.getByText("Total Breaks")).toBeInTheDocument();
    expect(screen.getByText("Total Break Time (Daily)")).toBeInTheDocument();
    expect(screen.getByText("Break & Lunch Options")).toBeInTheDocument();
    expect(screen.getByText("Rules & Validation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Break / Lunch" })).toBeInTheDocument();

    const includeBreaksSwitch = screen.getByRole("switch", {
      name: "Include Breaks in Period Count",
    });
    const wasIncludeBreaksChecked = includeBreaksSwitch.getAttribute("aria-checked") === "true";
    fireEvent.click(includeBreaksSwitch);

    fireEvent.click(screen.getByRole("button", { name: "Add Break / Lunch" }));
    fireEvent.change(screen.getByLabelText("Break or lunch name"), {
      target: { value: "Short Break 2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Add Break" }));
    expect(screen.getByText("Short Break 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Working Days" }));
    expect(screen.getByText("Working Days Configuration")).toBeInTheDocument();
    expect(screen.getByText("Working Days / Week")).toBeInTheDocument();
    expect(screen.getByText("School Working Days")).toBeInTheDocument();
    expect(screen.getAllByText("Weekly Holiday").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Additional Holidays")).toBeInTheDocument();
    expect(screen.getByText("Select Working Days (Weekly)")).toBeInTheDocument();
    expect(screen.getByText("Class-specific Working Days")).toBeInTheDocument();
    expect(screen.getByText("Public / Additional Holidays")).toBeInTheDocument();
    expect(screen.getByText("Working Days Rules")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply to Classes" })).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Enable Rotational Holiday" }),
    ).toHaveAttribute("aria-checked", "false");

    const allowClassWiseSwitch = screen.getByRole("switch", {
      name: "Allow Class-wise Customization",
    });
    const wasAllowClassWiseChecked = allowClassWiseSwitch.getAttribute("aria-checked") === "true";
    fireEvent.click(allowClassWiseSwitch);
    fireEvent.click(screen.getByRole("button", { name: "Apply to Classes" }));

    fireEvent.click(screen.getByRole("button", { name: "Add Holiday" }));
    fireEvent.change(screen.getByLabelText("New holiday name"), {
      target: { value: "Independence Day" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Add Holiday" }));
    expect(screen.getByText("Independence Day")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Conflict Settings" }));
    expect(screen.getByText("Active Conflicts")).toBeInTheDocument();
    expect(screen.getByText("Conflict Checks Enabled")).toBeInTheDocument();
    expect(screen.getByText("Conflict Detection Rules")).toBeInTheDocument();
    expect(screen.getByText("Conflict Check Mode")).toBeInTheDocument();
    expect(screen.getByText("Conflict Actions")).toBeInTheDocument();
    expect(screen.getByText("Quick Summary")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Conflict Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Validation Options" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Conflict View" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Resolution Preferences" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /On Save/i }));
    const suggestionsSwitch = screen.getByRole("switch", {
      name: "Show Conflict Suggestions",
    });
    const wasSuggestionsChecked = suggestionsSwitch.getAttribute("aria-checked") === "true";
    fireEvent.click(suggestionsSwitch);
    fireEvent.click(screen.getByRole("tab", { name: "Conflict View" }));
    expect(
      screen.getByRole("region", { name: "Live timetable conflict scan" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Timetable Rules" }));
    expect(screen.getByText("Active Rules")).toBeInTheDocument();
    expect(screen.getByText("Rule Conflicts")).toBeInTheDocument();
    expect(screen.getByText("Rule Configuration")).toBeInTheDocument();
    expect(screen.getByText("Quick Rules Summary")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Assignment Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Workload Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Subject Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Consecutive Periods" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Room/Resource Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Custom Rules" })).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "One Teacher – One Class – One Time" }),
    ).toHaveAttribute("aria-checked", "true");
    fireEvent.change(screen.getByLabelText(/Max Periods per Teacher per Week/i), {
      target: { value: "28" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Custom Rules" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Custom Rule" }));
    fireEvent.change(screen.getByLabelText("New custom rule name"), {
      target: { value: "No Heavy Labs After 2 PM" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Custom Rule" }));
    expect(screen.getByText("No Heavy Labs After 2 PM")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Auto Assignment" }));
    expect(screen.getByText("Generated Timetables")).toBeInTheDocument();
    expect(screen.getByText("Teachers Available")).toBeInTheDocument();
    expect(screen.getByText("Periods to Assign")).toBeInTheDocument();
    expect(screen.getByText("Assignment Configuration")).toBeInTheDocument();
    expect(screen.getByText("Generation Options")).toBeInTheDocument();
    expect(screen.getByText("Assignment Scope")).toBeInTheDocument();
    expect(screen.getByText("Generation Summary (Preview)")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Constraints & Preferences" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Teacher Availability" })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Include Rooms / Resources"));
    fireEvent.click(screen.getByRole("button", { name: "Preview Assignment" }));
    expect(screen.getByText(/Dry-run preview ready:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Display & Print" }));
    expect(screen.getByText("Display & Print Settings")).toBeInTheDocument();
    expect(screen.getByText("Display Templates")).toBeInTheDocument();
    expect(screen.getByText("Print Formats")).toBeInTheDocument();
    expect(screen.getByText("Display Configuration")).toBeInTheDocument();
    expect(screen.getByText("Print Configuration")).toBeInTheDocument();
    expect(screen.getByText("Timetable Preview (Class-wise)")).toBeInTheDocument();
    expect(screen.getByText("Quick Options")).toBeInTheDocument();
    expect(screen.getByLabelText("Live timetable print preview")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Display Settings" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Print Settings" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Templates" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Headers & Footer" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Layout & Style" })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Signature Section"));
    fireEvent.click(screen.getByRole("switch", { name: "Watermark on Print" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText(/Showing live classic grid preview/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("Notification Settings")).toBeInTheDocument();
    expect(screen.getAllByText("Notification Events").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Channels Enabled")).toBeInTheDocument();
    expect(screen.getByText("Notification Channels")).toBeInTheDocument();
    expect(screen.getByText("Recipient Settings")).toBeInTheDocument();
    expect(screen.getByText("Automation & Preferences")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Notification Rules" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Templates" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Schedule & Automation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "History & Logs" })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Channel SMS (Optional)"));
    fireEvent.click(screen.getByRole("switch", { name: "Batch Notifications" }));
    fireEvent.click(screen.getByRole("button", { name: "Test Notification" }));
    expect(screen.getByText(/Test notification queued via/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(screen.getByText("Advanced Settings")).toBeInTheDocument();
    expect(screen.getByText("Advanced Rules")).toBeInTheDocument();
    expect(screen.getByText("System Configuration")).toBeInTheDocument();
    expect(screen.getByText("Automation Settings")).toBeInTheDocument();
    expect(screen.getByText("Data & Performance")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "System Settings" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Audit & Logs" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Maintenance" })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Exam \/ Assessment/i));
    fireEvent.change(screen.getByLabelText("Data Retention"), {
      target: { value: "24" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Clear Timetable Cache/i }));
    expect(screen.getByText(/Cleared temporary timetable cache/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(2);
    });
    const postPayloads = fetchMock.mock.calls
      .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
      .map(([, init]) => JSON.parse(String(init?.body)));
    expect(postPayloads[0]).toMatchObject({
      action: "UPSERT_ROOM_RESOURCE",
      name: "Physics Lab",
      type: "Laboratory",
    });
    expect(postPayloads[1]).toMatchObject({
      action: "SAVE_WORKING_DAYS",
      extended: {
        enableRoomAllocation: true,
        allowConflictsCheck: true,
        enableTeacherWorkload: true,
        enableAutoSaveDraft: true,
        includeBreaksInPeriodCount: !wasIncludeBreaksChecked,
        allowClassWiseWorkingDays: !wasAllowClassWiseChecked,
        conflictCheckMode: "ON_SAVE",
        showConflictSuggestions: !wasSuggestionsChecked,
        maxPeriodsTeacherPerWeek: 28,
        autoIncludeRooms: true,
        printIncludeSignature: true,
        watermarkOnPrint: true,
        notifChannelSms: true,
        notifBatchNotifications: true,
        advIntExams: true,
        dataRetentionMonths: 24,
      },
    });
    expect(
      (postPayloads[1] as { extended: { customRules: Array<{ name: string }> } }).extended
        .customRules.some((r) => r.name === "No Heavy Labs After 2 PM"),
    ).toBe(true);
    expect(
      (postPayloads[1] as { extended: { periodItems: Array<{ name: string }> } }).extended
        .periodItems.some((p) => p.name === "Robotics Lab"),
    ).toBe(true);
    expect(
      (postPayloads[1] as { extended: { periodItems: Array<{ name: string }> } }).extended
        .periodItems.some((p) => p.name === "Short Break 2"),
    ).toBe(true);
    expect(
      (postPayloads[1] as { extended: { additionalHolidays: Array<{ name: string }> } }).extended
        .additionalHolidays.some((h) => h.name === "Independence Day"),
    ).toBe(true);

    // Switch to 4-step Create Timetable Wizard & persist staged slot
    fireEvent.click(screen.getByRole("tab", { name: "Create Timetable" }));
    expect(screen.getByRole("heading", { name: "Create Timetable", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Basic Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Timetable Summary" })).toBeInTheDocument();
    expect(screen.getByText("Next Step")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Teacher Timetable/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Room Timetable/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Class Timetable/i })).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Next: Period Setup/i }));
    expect(screen.getByRole("heading", { name: "Period Setup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Period Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Period Schedule/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back: Basic Details/i })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Include Break" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Include Lunch Break" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Increase periods per day" }));
    expect(screen.getByLabelText(/Number of Periods per Day/i)).toHaveValue(8);
    fireEvent.click(screen.getByRole("button", { name: "Decrease periods per day" }));
    expect(screen.getByLabelText(/Number of Periods per Day/i)).toHaveValue(7);

    fireEvent.click(screen.getByRole("button", { name: /Next: Assign Subjects/i }));
    expect(screen.getByRole("heading", { name: "Assign Subjects" })).toBeInTheDocument();
    expect(screen.getByLabelText("Class and section selector")).toBeInTheDocument();
    expect(screen.getByLabelText("Working day selector")).toHaveValue("MON");
    expect(screen.getByLabelText("Copy from day")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Auto Assign" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear Day" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back: Period Setup/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Subject for Period 1"), {
      target: { value: "Mathematics" },
    });
    fireEvent.change(screen.getByLabelText("Teacher for Period 1"), {
      target: { value: "Priya Nair" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Next: Review & Create/i }));
    expect(screen.getByRole("heading", { name: "Review Timetable" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Class View" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Teacher View" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Room View" })).toBeInTheDocument();
    expect(screen.getByLabelText("Review week days")).toHaveValue("MON_SAT");
    for (const dayCol of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
      expect(screen.getByRole("columnheader", { name: dayCol })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /Check Conflicts/i })).toHaveTextContent(/No Conflicts/i);
    expect(screen.getByRole("button", { name: /Print \/ Export/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as Draft" })).toBeInTheDocument();

    // Switch to Teacher View & verify Teacher summary banner + 3-line cell
    fireEvent.click(screen.getByRole("button", { name: "Teacher View" }));
    fireEvent.change(screen.getByLabelText("Review teacher selector"), {
      target: { value: "Priya Nair" },
    });
    const teacherBanner = screen.getByRole("region", { name: "Teacher review summary" });
    expect(teacherBanner).toHaveTextContent(/Priya Nair/i);
    expect(teacherBanner).toHaveTextContent(/Subjects:.*Mathematics/i);
    expect(teacherBanner).toHaveTextContent(/Total Periods:\s*1/i);
    expect(screen.getByText("Class V (A)")).toBeInTheDocument();

    // Switch to Room View & verify Room summary banner
    fireEvent.click(screen.getByRole("button", { name: "Room View" }));
    expect(screen.getByRole("region", { name: "Room review summary" })).toHaveTextContent(
      /Booked Periods:\s*1/i,
    );

    fireEvent.click(screen.getByRole("button", { name: "Create & Publish" }));
    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(4);
    });
    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(JSON.parse(String(postCalls[2]?.[1]?.body))).toMatchObject({
      action: "UPSERT_TIMETABLE_SLOT",
      className: "Class V",
      periodNumber: 1,
      subjectName: "Mathematics",
      teacherName: "Priya Nair",
    });
    expect(JSON.parse(String(postCalls[3]?.[1]?.body))).toMatchObject({
      action: "PUBLISH_TIMETABLE",
      status: "PUBLISHED",
    });
  });

  it("supports dark mode classes across cards and controls", () => {
    document.documentElement.classList.add("dark");
    const { container } = render(
      <AcademicsManagementWorkspace
        initialSnapshot={mockAcademicSnapshot}
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");
    expect(container.innerHTML).toContain("dark:bg-[#0B1222]");
  });
});
