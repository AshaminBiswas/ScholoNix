// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdmissionsWorkspace } from "@/modules/school/admissions/components/admissions-workspace";
import { DEFAULT_ADMISSION_GRADES, type AdmissionsOverviewData } from "@/modules/school/admissions/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("AdmissionsWorkspace zero-state and interactive tabs", () => {
  afterEach(() => {
    cleanup();
  });

  const school = {
    id: "11111111-1111-1111-1111-111111111111",
    name: "Synthetic Horizon School",
    slug: "synthetic-horizon-school",
    code: "SHS-1",
    affiliationBoard: "CBSE",
  };
  const user = {
    id: "22222222-2222-2222-2222-222222222222",
    name: "Synthetic Admin",
    displayRole: "Principal",
    avatarInitials: "SA",
    email: "admin@scholonix.example",
    phone: "+919000000001",
  };

  const emptyOverview: AdmissionsOverviewData = {
    schoolId: school.id,
    filters: {
      academicYear: "2026 – 2027",
      grade: "all",
      status: "all",
      verificationStatus: "all",
      datePreset: "all",
      from: "",
      to: "",
      granularity: "month",
      search: "",
      page: 1,
      pageSize: 10,
    },
    availableAcademicYears: ["2026 – 2027"],
    availableGrades: [...DEFAULT_ADMISSION_GRADES],
    settings: {
      schoolId: school.id,
      currentAcademicYear: "2026 – 2027",
      applicationDeadline: null,
      applicationPrefix: "APP",
      enabledGrades: [...DEFAULT_ADMISSION_GRADES],
      updatedAt: "2026-04-01T00:00:00.000Z",
    },
    kpis: {
      totalApplications: { value: 0, previousValue: 0, deltaPercent: null },
      shortlisted: { value: 0, previousValue: 0, deltaPercent: null },
      admitted: { value: 0, previousValue: 0, deltaPercent: null },
      conversionRate: { rate: 0, previousRate: 0, deltaPercentagePoints: null },
    },
    funnel: {
      enquiries: 0,
      applications: 0,
      shortlistedPipeline: 0,
      admitted: 0,
      conversionRate: 0,
      deltaPercentagePoints: null,
    },
    trend: [],
    byGrade: [],
    statusBreakdown: [
      { status: "UNDER_REVIEW", label: "Under Review", count: 0, percentage: 0, color: "#8B5CF6" },
      {
        status: "DOCUMENTS_PENDING",
        label: "Documents Pending",
        count: 0,
        percentage: 0,
        color: "#F59E0B",
      },
      { status: "SHORTLISTED", label: "Shortlisted", count: 0, percentage: 0, color: "#38BDF8" },
      { status: "ADMITTED", label: "Admitted", count: 0, percentage: 0, color: "#22C55E" },
      { status: "REJECTED", label: "Rejected", count: 0, percentage: 0, color: "#F472B6" },
    ],
    applications: [],
    pagination: { total: 0, page: 1, pageSize: 10, totalPages: 1 },
    enquiries: [],
    admittedStudents: [],
    activities: [],
    reminders: [],
    permissions: { canWrite: true, canVerify: true, canExport: true, canManageSettings: true },
  };

  it("renders real empty states without hardcoded dummy records and switches SIS tabs cleanly under Starter Plan", async () => {
    const actor = userEvent.setup();
    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={emptyOverview}
        initialTab="overview"
      />,
    );

    expect(screen.getByRole("heading", { name: "Student Information System", level: 1 })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();
    expect(screen.getByText(/Starter \(Essential\) Plan/i)).toBeTruthy();
    const workflowsGroup = within(
      screen.getByRole("group", { name: "Student information workflows" }),
    );
    expect(workflowsGroup.getByRole("button", { name: "Student List" })).toBeTruthy();
    expect(workflowsGroup.getByRole("button", { name: "Admission Enquiries" })).toBeTruthy();
    expect(workflowsGroup.getByRole("button", { name: "New Admission" })).toBeTruthy();
    expect(workflowsGroup.getByRole("button", { name: "Admission Checklist" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ID Cards" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "History" })).toBeTruthy();
    expect(screen.getByText(/No matching students or applicants found/i)).toBeTruthy();
    expect(document.querySelector("#school-portal-help-btn")).toBeNull();

    // Switch via sidebar Admissions dropdown links
    const primaryNav = within(screen.getByRole("navigation", { name: "Primary school navigation" }));
    await actor.click(primaryNav.getByRole("link", { name: "Admission Enquiries" }));
    expect(screen.getByText(/No enquiries recorded yet/i)).toBeTruthy();

    await actor.click(primaryNav.getByRole("link", { name: "New Admission" }));
    expect(screen.getByRole("heading", { name: "Application Form", level: 2 })).toBeTruthy();

    await actor.click(primaryNav.getByRole("link", { name: "ID Card Generation" }));
    expect(screen.getByRole("heading", { name: "ID Card Generation Studio", level: 2 })).toBeTruthy();

    await actor.click(primaryNav.getByRole("link", { name: "Student Archive & History" }));
    expect(screen.getByText(/No admitted students yet/i)).toBeTruthy();

    await actor.click(primaryNav.getByRole("link", { name: "Admission Settings" }));
    expect(screen.getByRole("heading", { name: "Admission Settings", level: 1 })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Student Information System", level: 1 })).toBeNull();
    expect(document.querySelector("#admissions-download-report-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download Report" })).toBeNull();
    // Preserved core controls alongside new customizable sections
    expect(screen.getByLabelText(/Current Academic Year/i)).toBeTruthy();
    expect(screen.getByLabelText(/Application ID Prefix/i)).toBeTruthy();
    expect(screen.getByText(/Grades Open for Admission/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Seat & Quota Settings" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Document Requirements" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Admission Approval Workflow" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Additional Settings" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Classwise Fee Structure" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Classwise Subject Structure" })).toBeTruthy();

    // Custom class creation + customizable classwise fees & subjects
    await actor.type(screen.getByLabelText("Custom class name"), "Playgroup");
    await actor.click(screen.getByRole("button", { name: "Add Class" }));
    expect(screen.getAllByText("Playgroup").length).toBeGreaterThanOrEqual(1);

    await actor.click(screen.getByRole("button", { name: /Load Starter Fee Plan/i }));
    expect(screen.getByDisplayValue("Admission Fee")).toBeTruthy();
    expect(screen.getByDisplayValue("Tuition Fee")).toBeTruthy();
    await actor.click(screen.getByRole("button", { name: /Add Fee Head/i }));
    expect(screen.getByDisplayValue("Custom Fee Head")).toBeTruthy();

    await actor.click(screen.getByRole("button", { name: /Load Starter Subjects/i }));
    await actor.click(screen.getByRole("button", { name: /Add Subject/i }));
    expect(screen.getByDisplayValue("New Subject")).toBeTruthy();
  });

  it("does not render New Application button on Student Information System overview", () => {
    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={emptyOverview}
        initialTab="overview"
      />,
    );

    expect(document.querySelector("#admissions-new-application-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "New Application" })).toBeNull();
  });

  it("switches tabs instantaneously via left sidebar Admissions dropdown links without refetching", async () => {
    const actor = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    window.history.replaceState({ __NA: true, tree: ["root"] }, "", "/synthetic-horizon-school/admissions?tab=overview");

    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={emptyOverview}
        initialTab="overview"
      />,
    );

    // Submenu is open automatically while on admissions routes
    const primaryNav = within(screen.getByRole("navigation", { name: "Primary school navigation" }));
    await actor.click(primaryNav.getByRole("link", { name: "Admission Enquiries" }));
    expect(screen.getByText(/No enquiries recorded yet/i)).toBeTruthy();
    expect(
      primaryNav.getByRole("link", { name: "Admission Enquiries" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(window.history.state).toEqual({ __NA: true, tree: ["root"] });

    await actor.click(primaryNav.getByRole("link", { name: "Student Archive & History" }));
    expect(screen.getByText(/No admitted students yet/i)).toBeTruthy();
    expect(
      primaryNav.getByRole("link", { name: "Student Archive & History" }).getAttribute("aria-current"),
    ).toBe("page");

    await actor.click(primaryNav.getByRole("link", { name: "Admission Settings" }));
    expect(screen.getByRole("heading", { name: "Admission Settings", level: 1 })).toBeTruthy();
    expect(
      primaryNav.getByRole("link", { name: "Admission Settings" }).getAttribute("aria-current"),
    ).toBe("page");

    // Client-side instant switching must not issue slow network round-trips
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("combines enrolled Students and Admission Applicants into one fast filterable table with zero network lag", async () => {
    const actor = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const mixedOverview: AdmissionsOverviewData = {
      ...emptyOverview,
      applications: [
        {
          id: "app-2026-1",
          schoolId: school.id,
          applicationCode: "APP-2026-01",
          admissionNumber: null,
          enquiryId: null,
          studentName: "Ritvik Applicant",
          gender: "Male",
          dateOfBirth: "2016-03-11",
          gradeApplied: "Class VII",
          academicYear: "2026 – 2027",
          guardianName: "Subho Guardian",
          guardianRelation: "Father",
          guardianPhone: "+919000000010",
          guardianEmail: null,
          previousSchool: null,
          status: "UNDER_REVIEW",
          verificationStatus: "PENDING",
          verificationNotes: null,
          documentsChecklist: [],
          appliedAt: "2026-04-02T10:00:00.000Z",
          shortlistedAt: null,
          admittedAt: null,
          rejectedAt: null,
          verifiedAt: null,
          createdAt: "2026-04-02T10:00:00.000Z",
          updatedAt: "2026-04-02T10:00:00.000Z",
        },
      ],
      admittedStudents: [
        {
          id: "stu-2026-1",
          schoolId: school.id,
          applicationCode: "APP-2026-00",
          admissionNumber: "ADM-2026-0001",
          enquiryId: null,
          studentName: "Aarav Active",
          gender: "Male",
          dateOfBirth: "2014-05-09",
          gradeApplied: "Class X",
          academicYear: "2026 – 2027",
          guardianName: "Rohit Guardian",
          guardianRelation: "Father",
          guardianPhone: "+919000000011",
          guardianEmail: null,
          previousSchool: null,
          status: "ADMITTED",
          verificationStatus: "VERIFIED",
          verificationNotes: null,
          documentsChecklist: [],
          enrollmentStatus: "ACTIVE",
          appliedAt: "2026-04-01T10:00:00.000Z",
          shortlistedAt: null,
          admittedAt: "2026-04-03T10:00:00.000Z",
          rejectedAt: null,
          verifiedAt: null,
          createdAt: "2026-04-01T10:00:00.000Z",
          updatedAt: "2026-04-03T10:00:00.000Z",
        },
      ],
    };

    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={mixedOverview}
        initialTab="overview"
      />,
    );

    expect(screen.getByText("Aarav Active")).toBeTruthy();
    expect(screen.getByText("Ritvik Applicant")).toBeTruthy();

    // Clicking "Applicants" KPI card filters instantly to Applicants without network fetch
    await actor.click(screen.getByRole("button", { name: /Applicants/i }));
    expect(screen.queryByText("Aarav Active")).toBeNull();
    expect(screen.getByText("Ritvik Applicant")).toBeTruthy();

    // Selecting row reveals bulk selection bar for ID Cards & Export
    await actor.click(screen.getByLabelText("Select Ritvik Applicant"));
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Generate ID Cards" })).toBeTruthy();

    await actor.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Aarav Active")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("renders Application Management view with 5 KPI cards, horizontally scrollable workflow pills, view toggle, and analytics without Import Applications buttons", async () => {
    const actor = userEvent.setup();
    const populatedOverview: AdmissionsOverviewData = {
      ...emptyOverview,
      kpis: {
        totalApplications: { value: 2, previousValue: 1, deltaPercent: 100 },
        shortlisted: { value: 1, previousValue: 0, deltaPercent: null },
        admitted: { value: 0, previousValue: 0, deltaPercent: null },
        conversionRate: { rate: 0, previousRate: 0, deltaPercentagePoints: null },
      },
      byGrade: [{ grade: "Class I", shortLabel: "I", count: 2 }],
      statusBreakdown: [
        { status: "UNDER_REVIEW", label: "Under Review", count: 1, percentage: 50, color: "#8B5CF6" },
        { status: "DOCUMENTS_PENDING", label: "Documents Pending", count: 0, percentage: 0, color: "#F59E0B" },
        { status: "SHORTLISTED", label: "Shortlisted", count: 1, percentage: 50, color: "#38BDF8" },
        { status: "ADMITTED", label: "Admitted", count: 0, percentage: 0, color: "#22C55E" },
        { status: "REJECTED", label: "Rejected", count: 0, percentage: 0, color: "#F472B6" },
      ],
      applications: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          schoolId: school.id,
          applicationCode: "APP2026-0001",
          admissionNumber: null,
          enquiryId: null,
          studentName: "Synthetic Aarav",
          gender: "Male",
          dateOfBirth: "2019-04-10",
          gradeApplied: "Class I",
          academicYear: "2026 – 2027",
          guardianName: "Synthetic Guardian",
          guardianRelation: "Parent",
          guardianPhone: "+919000000001",
          guardianEmail: "guardian@scholonix.example",
          previousSchool: null,
          status: "UNDER_REVIEW",
          verificationStatus: "PENDING",
          verificationNotes: null,
          documentsChecklist: [],
          appliedAt: "2026-04-01T10:00:00.000Z",
          shortlistedAt: null,
          admittedAt: null,
          rejectedAt: null,
          verifiedAt: null,
          createdAt: "2026-04-01T10:00:00.000Z",
          updatedAt: "2026-04-01T10:00:00.000Z",
        },
      ],
      pagination: { total: 2, page: 1, pageSize: 10, totalPages: 1 },
    };

    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={populatedOverview}
        initialTab="applications"
      />,
    );

    expect(screen.getByRole("heading", { name: "Application Management", level: 1 })).toBeTruthy();
    expect(document.querySelector("#admissions-import-applications-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "Import Applications" })).toBeNull();
    expect(document.querySelector("#admissions-new-application-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "New Application" })).toBeNull();
    expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Document Verification" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Shortlisting" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Admission Approvals" })).toBeTruthy();

    const workflowGroup = screen.getByRole("group", { name: "Application management workflows" });
    expect(workflowGroup.className).toContain("overflow-x-auto");
    expect(workflowGroup.className).toContain("flex-nowrap");
    expect(workflowGroup.className).toContain("no-scrollbar");

    expect(screen.getByRole("heading", { name: "Filter Applications" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Application Progress" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Grade-wise Applications" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Recently Added Applications" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Quick Actions" })).toBeTruthy();

    expect(screen.getByText("APP2026-0001")).toBeTruthy();
    expect(screen.getByLabelText("Inspect Synthetic Aarav")).toBeTruthy();
    expect(screen.getByLabelText("Edit Synthetic Aarav")).toBeTruthy();

    // Open three-dot action menu -> must portal cleanly outside table region div
    const tableRegion = screen.getByRole("region", { name: /All Applications/i });
    const moreActionsBtn = screen.getByLabelText("More actions for Synthetic Aarav");
    await actor.click(moreActionsBtn);
    const portalMenu = screen.getByRole("menu", { name: "Actions for Synthetic Aarav" });
    expect(portalMenu).toBeTruthy();
    expect(tableRegion.contains(portalMenu)).toBe(false);
    expect(portalMenu.style.position).toBe("fixed");
    expect(screen.getByRole("menuitem", { name: /Download A4 PDF/i })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Shortlist Applicant/i })).toBeTruthy();

    // Pressing Escape dismisses the floating menu cleanly
    await actor.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "Actions for Synthetic Aarav" })).toBeNull();

    // Toggle Card grid view (also has three-dot menu) and back to Table list view
    await actor.click(screen.getByRole("button", { name: "Card grid view" }));
    expect(screen.getAllByText("Synthetic Aarav").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText("More actions for Synthetic Aarav")).toBeTruthy();
    await actor.click(screen.getByRole("button", { name: "Table list view" }));
    expect(screen.getByRole("table")).toBeTruthy();

    // Switch inline workflow to 4-step Application Form wizard and back
    const appFormButtons = screen.getAllByRole("button", { name: "Application Form" });
    await actor.click(appFormButtons[0]!);
    expect(screen.getByRole("heading", { name: "Application Form", level: 2 })).toBeTruthy();
    expect(screen.getByText("25%")).toBeTruthy();
    await actor.click(screen.getByRole("button", { name: /View Applications/i }));
    expect(screen.getByText("Filter Applications")).toBeTruthy();

    // Clicking Inspect shows all admission details & only uploaded documents (no checklist rows)
    await actor.click(screen.getByLabelText("Inspect Synthetic Aarav"));
    expect(screen.getByText(/1\. Student Details & Residential Address/i)).toBeTruthy();
    expect(screen.getByText(/2\. Parent \/ Guardian Information/i)).toBeTruthy();
    expect(screen.getByText(/3\. Academic Details/i)).toBeTruthy();
    expect(screen.getByText(/Uploaded Documents \(0\)/i)).toBeTruthy();
    expect(screen.queryByText("Document Checklist")).toBeNull();
    await actor.click(screen.getByLabelText("Close application details"));

    // Clicking Edit opens the full 4-step admission form pre-filled with Synthetic Aarav
    await actor.click(screen.getByLabelText("Edit Synthetic Aarav"));
    expect(screen.getByRole("heading", { name: /Edit Application \(APP2026-0001\)/i, level: 2 })).toBeTruthy();
    expect((screen.getByLabelText(/Full Name/i) as HTMLInputElement).value).toBe("Synthetic Aarav");
  });
});
