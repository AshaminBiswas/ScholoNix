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
    expect(screen.queryByText(/Seats/i)).toBeNull();
    expect(
      screen.queryByText(
        /Manage students, admissions, profiles, documents, and related records in one place\./i,
      ),
    ).toBeNull();
    expect(screen.queryByRole("group", { name: "Student information workflows" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Student List" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Admission Enquiries" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Admission Checklist" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Admission Checklist" })).toBeNull();
    expect(screen.queryByRole("button", { name: "ID Cards" })).toBeNull();
    expect(screen.queryByRole("button", { name: "History" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Document Repository" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Document Repository" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Download Report" })).toBeNull();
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
    expect(screen.queryByText(/Admitted Cohort & Fees/i)).toBeNull();
    expect(screen.queryByText(/Archive & Audit History/i)).toBeNull();
    expect(screen.queryByText(/Open Transfer Certificates/i)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Admitted Students" })).toBeNull();
    expect(
      screen.queryByText(/View and manage all confirmed admissions for the selected academic year\./i),
    ).toBeNull();
    const sisHeadingRow = screen.getByRole("heading", { name: "Student Information System", level: 1 }).closest("div")?.parentElement;
    expect(sisHeadingRow).toBeTruthy();
    if (sisHeadingRow) {
      const headerScope = within(sisHeadingRow);
      expect(headerScope.getByRole("button", { name: "+ Admit Student" })).toBeTruthy();
      expect(headerScope.getByRole("button", { name: "Import Admitted List" })).toBeTruthy();
      expect(headerScope.getByRole("button", { name: "Download Report" })).toBeTruthy();
    }
    expect(screen.getAllByRole("button", { name: "+ Admit Student" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Import Admitted List" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Download Report" })).toHaveLength(1);

    await actor.click(primaryNav.getByRole("link", { name: "Admission Settings" }));
    expect(screen.getByRole("heading", { name: "Admission Settings", level: 1 })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Student Information System", level: 1 })).toBeNull();
    expect(document.querySelector("#admissions-download-report-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download Report" })).toBeNull();
    // Preserved core controls alongside streamlined admission sections
    expect(screen.getByLabelText(/Current Academic Year/i)).toBeTruthy();
    expect(screen.getByLabelText(/Application ID Prefix/i)).toBeTruthy();
    expect(screen.getByText(/Grades Open for Admission/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Seat & Quota Settings" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Document Requirements" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Admission Approval Workflow" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Admission Notifications" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Classwise Fee Structure" })).toBeTruthy();

    // Non-admission clutter removed cleanly
    expect(screen.queryByRole("heading", { name: "Additional Settings" })).toBeNull();
    expect(screen.queryByText("CRM Integration")).toBeNull();
    expect(screen.queryByText("Referral Code")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Classwise Subject Structure" })).toBeNull();

    // Quick section filter tabs work without losing settings
    await actor.click(screen.getByRole("tab", { name: "Fees & Alerts" }));
    expect(screen.getByRole("heading", { name: "Classwise Fee Structure" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Document Requirements" })).toBeNull();
    await actor.click(screen.getByRole("tab", { name: "All Settings" }));
    expect(screen.getByRole("heading", { name: "Document Requirements" })).toBeTruthy();

    // Custom class creation + customizable classwise fees
    await actor.type(screen.getByLabelText("Custom class name"), "Playgroup");
    await actor.click(screen.getByRole("button", { name: "Add Class" }));
    expect(screen.getAllByText("Playgroup").length).toBeGreaterThanOrEqual(1);

    await actor.click(screen.getByRole("button", { name: /Load Starter Fee Plan/i }));
    expect(screen.getByDisplayValue("Admission Fee")).toBeTruthy();
    expect(screen.getByDisplayValue("Tuition Fee")).toBeTruthy();
    await actor.click(screen.getByRole("button", { name: /Add Fee Head/i }));
    expect(screen.getByDisplayValue("Custom Fee Head")).toBeTruthy();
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
    expect(screen.queryByText(/Admitted Cohort & Fees/i)).toBeNull();
    expect(screen.queryByText(/Archive & Audit History/i)).toBeNull();
    expect(screen.queryByText(/Open Transfer Certificates/i)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Admitted Students" })).toBeNull();
    expect(
      screen.queryByText(/View and manage all confirmed admissions for the selected academic year\./i),
    ).toBeNull();
    const sisHeadingRow = screen.getByRole("heading", { name: "Student Information System", level: 1 }).closest("div")?.parentElement;
    expect(sisHeadingRow).toBeTruthy();
    if (sisHeadingRow) {
      const headerScope = within(sisHeadingRow);
      expect(headerScope.getByRole("button", { name: "+ Admit Student" })).toBeTruthy();
      expect(headerScope.getByRole("button", { name: "Import Admitted List" })).toBeTruthy();
      expect(headerScope.getByRole("button", { name: "Download Report" })).toBeTruthy();
    }
    expect(screen.getAllByRole("button", { name: "+ Admit Student" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Import Admitted List" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Download Report" })).toHaveLength(1);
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

  it("allows inspecting and editing applications directly from Student List without Admission Checklist tab", async () => {
    const actor = userEvent.setup();
    const populatedOverview: AdmissionsOverviewData = {
      ...emptyOverview,
      kpis: {
        totalApplications: { value: 1, previousValue: 0, deltaPercent: null },
        shortlisted: { value: 0, previousValue: 0, deltaPercent: null },
        admitted: { value: 0, previousValue: 0, deltaPercent: null },
        conversionRate: { rate: 0, previousRate: 0, deltaPercentagePoints: null },
      },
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
    };

    render(
      <AdmissionsWorkspace
        school={school}
        user={user}
        initialData={populatedOverview}
        initialTab="overview"
      />,
    );

    expect(screen.queryByRole("link", { name: "Admission Checklist" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Admission Checklist" })).toBeNull();
    expect(screen.getByText("APP2026-0001")).toBeTruthy();

    // Clicking View opens details modal cleanly
    await actor.click(screen.getByLabelText("View Synthetic Aarav"));
    expect(screen.getByText(/1\. Student Details & Residential Address/i)).toBeTruthy();
    await actor.click(screen.getByLabelText("Close application details"));

    // Clicking Edit opens the 4-step New Admission form pre-filled with Synthetic Aarav
    await actor.click(screen.getByLabelText("Edit Synthetic Aarav"));
    expect(screen.getByRole("heading", { name: /Edit Application \(APP2026-0001\)/i, level: 2 })).toBeTruthy();
    expect((screen.getByLabelText(/Full Name/i) as HTMLInputElement).value).toBe("Synthetic Aarav");
  });
});
