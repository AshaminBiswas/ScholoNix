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

    // Subjects & Groups via Overview card
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getByRole("button", { name: /Subjects & Groups/i }));
    expect(screen.getByText(/Subjects Catalog \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();

    // Teacher Assignments via Overview card
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Teacher Assignments/i })[0]!);
    expect(screen.getByText(/Section Class Teachers \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();

    // Academic Year & Terms via Overview card
    fireEvent.click(screen.getByRole("button", { name: "Academics" }));
    fireEvent.click(screen.getByRole("button", { name: /Academic Year & Terms/i }));
    expect(screen.getByPlaceholderText("Search academic year...")).toBeInTheDocument();
    expect(screen.getByText("Year Information")).toBeInTheDocument();
    expect(screen.getByText("Year Summary")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Set as Current Academic Year" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Promotion Rules" }));
    expect(screen.getByText(/Student Promotion & Session Rollover Rules/i)).toBeInTheDocument();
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
