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

const calendarSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-cal-1",
  schoolName: "Sunrise Academy",
  schoolSlug: "sunrise-academy",
  activeAcademicYear: "2026-2027",
  sessions: [
    {
      id: "sess-1",
      schoolId: "school-cal-1",
      name: "2026-2027",
      startDate: "2026-04-01",
      endDate: "2027-03-31",
      isCurrent: true,
      status: "ACTIVE",
      createdAt: "2026-04-01T00:00:00.000Z",
    },
  ],
  subjects: [],
  classes: [],
  terms: [
    {
      id: "term-1",
      schoolId: "school-cal-1",
      academicYear: "2026-2027",
      name: "Term 1",
      code: "T1",
      startDate: "2026-04-01",
      endDate: "2026-09-30",
      status: "ACTIVE",
      isCurrent: true,
    },
  ],
  workingDaysConfig: {
    workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
    alternateSaturdaysOff: false,
    periodsPerDay: 7,
    periodDurationMinutes: 45,
    schoolStartTime: "08:00",
  },
  kpis: {
    totalClasses: 2,
    totalSections: 4,
    totalSubjects: 6,
    totalStudents: 120,
    totalLinkedGuardians: 110,
  },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Academic Calendar Hub UI", () => {
  it("renders the 7 navigation tabs, 5 KPI strip cards, month/week/list views, and upcoming events", async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        return new Response(
          JSON.stringify({
            success: true,
            events: [
              {
                id: "ev-1",
                schoolId: "school-cal-1",
                academicYear: "2026-2027",
                title: "Session Start Assembly",
                eventType: "ACADEMIC",
                startDate: todayIso,
                endDate: todayIso,
                isAllDay: true,
                startTime: null,
                endTime: null,
                venue: "Main Lawn",
                description: "Opening convocation",
                classScope: null,
                audienceRoles: ["ALL"],
                googleEventId: null,
                syncStatus: "SYNCED",
                googleTemplateUrl: "",
              },
              {
                id: "ev-2",
                schoolId: "school-cal-1",
                title: "Unit Test - I",
                eventType: "EXAM",
                startDate: todayIso,
                endDate: todayIso,
                isAllDay: false,
                startTime: "09:00",
                endTime: "11:00",
                venue: "Exam Hall",
                description: "First term unit test",
                classScope: "Class V",
                audienceRoles: ["STUDENTS", "PARENTS"],
                googleEventId: null,
                syncStatus: "SYNCED",
                googleTemplateUrl: "",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ success: true, snapshot: calendarSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={calendarSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Academic Calendar", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Calendar Overview" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Academic Year" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Terms & Sessions" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Holidays" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Examinations" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Events & Activities" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Calendar Settings" })).toBeInTheDocument();

    expect(screen.getByText("Total Working Days")).toBeInTheDocument();
    expect(screen.getByText("Instructional Days")).toBeInTheDocument();
    expect(screen.getAllByText("Holidays").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Examination Days")).toBeInTheDocument();
    expect(screen.getByText("School Events")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText("Session Start Assembly").length).toBeGreaterThanOrEqual(1);
    });

    // View mode switching: Week & List
    fireEvent.click(screen.getByRole("button", { name: "week" }));
    expect(screen.getAllByText("Session Start Assembly").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: "list" }));
    expect(screen.getAllByText("Unit Test - I").length).toBeGreaterThanOrEqual(1);

    // Import / Export popover
    fireEvent.click(screen.getByRole("button", { name: /Import \/ Export/i }));
    expect(screen.getByRole("link", { name: /Download Calendar PDF/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/api/school/academics/timetable/pdf?scope=calendar"),
    );

    // Open Add Event modal and publish a new Holiday
    fireEvent.click(screen.getByRole("button", { name: "Add Holiday" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          event: {
            id: "ev-holiday-1",
            schoolId: "school-cal-1",
            academicYear: "2026-2027",
            title: "Foundation Day Holiday",
            eventType: "HOLIDAY",
            startDate: todayIso,
            endDate: todayIso,
            isAllDay: true,
            startTime: null,
            endTime: null,
            venue: "Campus",
            description: "Founders day",
            classScope: null,
            audienceRoles: ["ALL"],
            googleEventId: null,
            syncStatus: "SYNCED",
            googleTemplateUrl: "",
          },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );

    fireEvent.change(
      screen.getByPlaceholderText("e.g. Unit Test - I or Independence Day Holiday"),
      { target: { value: "Foundation Day Holiday" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Publish Event" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("Foundation Day Holiday").length).toBeGreaterThanOrEqual(1);

    // Sub-tab navigation: Holidays, Terms, Settings
    fireEvent.click(screen.getByRole("tab", { name: "Holidays" }));
    expect(screen.getByText("Institutional Holidays & Vacations")).toBeInTheDocument();
    expect(screen.getAllByText("Foundation Day Holiday").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: "Terms & Sessions" }));
    expect(screen.getByText("Term 1 (T1)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Calendar Settings" }));
    expect(screen.getByRole("heading", { name: "General Settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
  });

  it("renders Academic Year tab with details form, Terms & Key Dates tables, Working Days checkboxes, Settings toggles, and Save Changes", async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const mutations: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              success: true,
              events: [
                {
                  id: "kd-1",
                  schoolId: "school-cal-1",
                  title: "Session Start",
                  eventType: "ACADEMIC",
                  startDate: "2026-04-01",
                  endDate: "2026-04-01",
                  isAllDay: true,
                  startTime: null,
                  endTime: null,
                  venue: "Main Campus",
                  description: "Opening Day",
                  classScope: null,
                  audienceRoles: ["ALL"],
                  googleEventId: null,
                  syncStatus: "ICS_READY",
                  googleTemplateUrl: "",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            event: {
              id: "kd-1",
              schoolId: "school-cal-1",
              title: "Session Start Revised",
              eventType: "ACADEMIC",
              startDate: todayIso,
              endDate: todayIso,
              isAllDay: true,
              startTime: null,
              endTime: null,
              venue: "Main Campus",
              description: "Revised opening",
              classScope: null,
              audienceRoles: ["ALL"],
              googleEventId: null,
              syncStatus: "ICS_READY",
              googleTemplateUrl: "",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: calendarSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={calendarSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Academic Year" }));

    expect(screen.getByText("Active Academic Year")).toBeInTheDocument();
    expect(screen.getByText("Session Start Date")).toBeInTheDocument();
    expect(screen.getByText("Session End Date")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Academic Year Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Terms / Semesters" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Key Dates" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Working Days Configuration" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Session Start")).toBeInTheDocument();
    });

    // Edit Key Date triggers PATCH
    fireEvent.click(screen.getByRole("button", { name: "Edit key date Session Start" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Session Start or Annual Exam Start"), {
      target: { value: "Session Start Revised" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Key Date" }));

    await waitFor(() => {
      expect(screen.getByText("Session Start Revised")).toBeInTheDocument();
    });

    // Toggle Working Days preset to 5 Days & Save Changes
    fireEvent.change(screen.getByLabelText(/Weekly Working Days/i), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(mutations.some((m) => m.action === "UPDATE_SESSION")).toBe(true);
      expect(mutations.some((m) => m.action === "SAVE_WORKING_DAYS")).toBe(true);
    });
  });

  it("renders Terms & Sessions tab with KPIs, Session Details, Terms table, Term Configuration, Session Workflow, and Publish Session", async () => {
    const mutations: Array<Record<string, unknown>> = [];
    const termsMultiSnapshot: AcademicWorkspaceSnapshot = {
      ...calendarSnapshot,
      terms: [
        {
          id: "term-1",
          schoolId: "school-cal-1",
          academicYear: "2026-2027",
          name: "Term 1",
          code: "T1",
          startDate: "2026-07-02",
          endDate: "2026-11-30",
          status: "ACTIVE",
          isCurrent: true,
        },
        {
          id: "term-2",
          schoolId: "school-cal-1",
          academicYear: "2026-2027",
          name: "Term 2",
          code: "T2",
          startDate: "2026-12-01",
          endDate: "2027-04-30",
          status: "COMPLETED",
          isCurrent: false,
        },
      ],
    };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        return new Response(JSON.stringify({ success: true, events: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: termsMultiSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={termsMultiSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Terms & Sessions" }));

    expect(screen.getByText("Total Terms")).toBeInTheDocument();
    expect(screen.getByText("First Term Start")).toBeInTheDocument();
    expect(screen.getByText("Final Term End")).toBeInTheDocument();
    expect(screen.getByText("Active Session")).toBeInTheDocument();
    expect(screen.getByText("Total Instructional Days")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Session Details" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Terms / Semesters" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Term Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Session Workflow" })).toBeInTheDocument();

    // Completed term is locked by default ("Lock a term after completion" = true)
    expect(screen.getByText("Term 1 (T1)")).toBeInTheDocument();
    expect(screen.getByText("Term 2 (T2)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit term Term 2" })).toBeDisabled();

    // Disabling "Lock a term after completion" unlocks Completed term edit button
    fireEvent.click(screen.getByRole("switch", { name: "Lock a term after completion" }));
    expect(screen.getByRole("button", { name: "Edit term Term 2" })).not.toBeDisabled();

    // Edit Term 1 opens modal and submits UPSERT_TERM
    fireEvent.click(screen.getByRole("button", { name: "Edit term Term 1" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Term Name"), { target: { value: "Term 1 Revised" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Term" }));

    await waitFor(() => {
      expect(
        mutations.some((m) => m.action === "UPSERT_TERM" && m.name === "Term 1 Revised"),
      ).toBe(true);
    });

    // Click Publish Session workflow step persists session & extended config with sessionPublished=true
    fireEvent.click(screen.getByRole("button", { name: /Publish Session/i }));

    await waitFor(() => {
      expect(
        mutations.some(
          (m) =>
            m.action === "SAVE_WORKING_DAYS" &&
            (m.extended as Record<string, unknown> | undefined)?.sessionPublished === true,
        ),
      ).toBe(true);
    });
  });

  it("renders Holidays tab with 5 KPIs, Add/Edit Holiday form, searchable/filterable Holidays List, Configuration toggles, Categories, and Save Changes", async () => {
    const mutations: Array<Record<string, unknown>> = [];
    const calendarRequests: Array<{ method: string; body: Record<string, unknown> }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return new Response(
            JSON.stringify({
              success: true,
              events: [
                {
                  id: "hol-1",
                  schoolId: "school-cal-1",
                  title: "Independence Day",
                  eventType: "HOLIDAY",
                  startDate: "2026-08-15",
                  endDate: "2026-08-15",
                  isAllDay: true,
                  startTime: null,
                  endTime: null,
                  venue: "Public Holiday",
                  description: "National holiday",
                  classScope: "All Classes",
                  audienceRoles: ["ALL"],
                  holidayCategory: "PUBLIC",
                  googleEventId: null,
                  syncStatus: "ICS_READY",
                  googleTemplateUrl: "",
                },
                {
                  id: "hol-2",
                  schoolId: "school-cal-1",
                  title: "Winter Break",
                  eventType: "HOLIDAY",
                  startDate: "2026-12-24",
                  endDate: "2026-12-31",
                  isAllDay: true,
                  startTime: null,
                  endTime: null,
                  venue: "School Holiday",
                  description: "Winter break",
                  classScope: "All Classes",
                  audienceRoles: ["ALL"],
                  holidayCategory: "SCHOOL",
                  googleEventId: null,
                  syncStatus: "ICS_READY",
                  googleTemplateUrl: "",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        const parsed = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        calendarRequests.push({ method, body: parsed });
        return new Response(
          JSON.stringify({
            success: true,
            event: {
              id: method === "PATCH" ? String(parsed.id) : "hol-3",
              schoolId: "school-cal-1",
              title: String(parsed.title ?? "State Foundation Day"),
              eventType: "HOLIDAY",
              startDate: String(parsed.startDate ?? "2026-11-01"),
              endDate: String(parsed.endDate ?? "2026-11-01"),
              isAllDay: true,
              startTime: null,
              endTime: null,
              venue: String(parsed.venue ?? "Regional Holiday"),
              description: (parsed.description as string | null) ?? null,
              classScope: (parsed.classScope as string | null) ?? "All Classes",
              audienceRoles: (parsed.audienceRoles as string[]) ?? ["ALL"],
              holidayCategory: (parsed.holidayCategory as string) ?? "REGIONAL",
              googleEventId: null,
              syncStatus: "ICS_READY",
              googleTemplateUrl: "",
            },
          }),
          { status: method === "POST" ? 201 : 200, headers: { "content-type": "application/json" } },
        );
      }

      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: calendarSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={calendarSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Holidays" }));

    expect(screen.getByText("Total Holidays")).toBeInTheDocument();
    expect(screen.getByText("Public Holidays")).toBeInTheDocument();
    expect(screen.getByText("School Holidays")).toBeInTheDocument();
    expect(screen.getByText("Regional Holidays")).toBeInTheDocument();
    expect(screen.getByText("Custom Holidays")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Add Holiday" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Holidays List" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Holiday Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Holiday Categories" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Independence Day")).toBeInTheDocument();
      expect(screen.getByText("Winter Break")).toBeInTheDocument();
    });

    // Add a Regional Holiday via the left form
    fireEvent.change(screen.getByLabelText(/Holiday Name/i), {
      target: { value: "State Foundation Day" },
    });
    fireEvent.change(screen.getByLabelText(/Holiday Date/i), {
      target: { value: "2026-11-01" },
    });
    fireEvent.change(screen.getByLabelText(/Holiday Type/i), {
      target: { value: "REGIONAL" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Holiday" }));

    await waitFor(() => {
      expect(screen.getByText("State Foundation Day")).toBeInTheDocument();
    });
    expect(
      calendarRequests.some(
        (r) => r.method === "POST" && r.body.holidayCategory === "REGIONAL",
      ),
    ).toBe(true);

    // Search filter narrows down the list
    fireEvent.change(screen.getByLabelText("Search holidays"), {
      target: { value: "Winter" },
    });
    expect(screen.getByText("Winter Break")).toBeInTheDocument();
    expect(screen.queryByText("Independence Day")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search holidays"), { target: { value: "" } });

    // Edit Independence Day triggers PATCH
    fireEvent.click(screen.getByRole("button", { name: "Edit holiday Independence Day" }));
    fireEvent.change(screen.getByLabelText(/Holiday Name/i), {
      target: { value: "Independence Day National" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Holiday" }));

    await waitFor(() => {
      expect(screen.getByText("Independence Day National")).toBeInTheDocument();
    });
    expect(calendarRequests.some((r) => r.method === "PATCH")).toBe(true);

    // Toggle Holiday Configuration & Save Changes syncs extended settings + additionalHolidays
    fireEvent.click(
      screen.getByRole("switch", { name: "Exclude from instructional days count" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(
        mutations.some(
          (m) =>
            m.action === "SAVE_WORKING_DAYS" &&
            (m.extended as Record<string, unknown> | undefined)
              ?.holidayExcludeFromInstructionalDays === false,
        ),
      ).toBe(true);
    });
  });

  it("renders Examinations tab with 5 KPIs, Add/Edit Examination form linked to terms/classes, searchable list, Configuration, Assessment Settings, and Save Changes", async () => {
    const mutations: Array<Record<string, unknown>> = [];
    const calendarRequests: Array<{ method: string; body: Record<string, unknown> }> = [];
    const examSnapshot: AcademicWorkspaceSnapshot = {
      ...calendarSnapshot,
      terms: [
        {
          id: "term-1",
          schoolId: "school-cal-1",
          academicYear: "2026-2027",
          name: "Term 1",
          code: "T1",
          startDate: "2026-07-01",
          endDate: "2026-11-30",
          status: "ACTIVE",
          isCurrent: true,
        },
        {
          id: "term-2",
          schoolId: "school-cal-1",
          academicYear: "2026-2027",
          name: "Term 2",
          code: "T2",
          startDate: "2026-12-01",
          endDate: "2027-04-30",
          status: "UPCOMING",
          isCurrent: false,
        },
      ],
      classes: [
        {
          id: "cls-1",
          schoolId: "school-cal-1",
          academicYear: "2026-2027",
          name: "Class VIII",
          code: "VIII",
          department: "Middle",
          displayOrder: 8,
          status: "ACTIVE",
          sections: [],
          subjects: [],
          studentCount: 0,
          guardianCount: 0,
        },
      ],
    };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return new Response(
            JSON.stringify({
              success: true,
              events: [
                {
                  id: "ex-1",
                  schoolId: "school-cal-1",
                  title: "Unit Test - I",
                  eventType: "EXAM",
                  startDate: "2026-09-10",
                  endDate: "2026-09-15",
                  isAllDay: true,
                  startTime: null,
                  endTime: null,
                  venue: "Term 1",
                  description: "First unit test for Term 1",
                  classScope: "All Classes",
                  audienceRoles: ["STUDENTS", "TEACHERS", "PARENTS"],
                  examCategory: "UNIT_TEST",
                  examTermName: "Term 1",
                  googleEventId: null,
                  syncStatus: "ICS_READY",
                  googleTemplateUrl: "",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        const parsed = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        calendarRequests.push({ method, body: parsed });
        return new Response(
          JSON.stringify({
            success: true,
            event: {
              id: method === "PATCH" ? String(parsed.id) : "ex-2",
              schoolId: "school-cal-1",
              title: String(parsed.title ?? "Half Yearly Exam"),
              eventType: "EXAM",
              startDate: String(parsed.startDate ?? "2026-10-10"),
              endDate: String(parsed.endDate ?? "2026-10-20"),
              isAllDay: true,
              startTime: null,
              endTime: null,
              venue: String(parsed.venue ?? "Term 1"),
              description: (parsed.description as string | null) ?? null,
              classScope: (parsed.classScope as string | null) ?? "All Classes",
              audienceRoles: (parsed.audienceRoles as string[]) ?? ["ALL"],
              examCategory: (parsed.examCategory as string) ?? "MID_TERM",
              examTermName: (parsed.examTermName as string) ?? "Term 1",
              googleEventId: null,
              syncStatus: "ICS_READY",
              googleTemplateUrl: "",
            },
          }),
          { status: method === "POST" ? 201 : 200, headers: { "content-type": "application/json" } },
        );
      }

      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: examSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={examSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Examinations" }));

    expect(screen.getByText("Total Examinations")).toBeInTheDocument();
    expect(screen.getByText("Ongoing Exams")).toBeInTheDocument();
    expect(screen.getByText("Completed Exam")).toBeInTheDocument();
    expect(screen.getByText("Classes / Sections")).toBeInTheDocument();
    expect(screen.getByText("Exam Schedules")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Add Examination" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Examinations List" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Examination Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Assessment Settings" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Unit Test - I")).toBeInTheDocument();
    });

    // Add a Half Yearly Exam linked to Term 1 + Class VIII
    fireEvent.change(screen.getByLabelText(/Examination Name/i), {
      target: { value: "Half Yearly Exam" },
    });
    fireEvent.change(screen.getByLabelText(/Examination Type/i), {
      target: { value: "MID_TERM" },
    });
    fireEvent.click(screen.getByLabelText("Selected Classes"));
    fireEvent.click(screen.getByRole("button", { name: "Class VIII" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Examination" }));

    await waitFor(() => {
      expect(screen.getByText("Half Yearly Exam")).toBeInTheDocument();
    });
    expect(
      calendarRequests.some(
        (r) =>
          r.method === "POST" &&
          r.body.examCategory === "MID_TERM" &&
          r.body.classScope === "Class VIII",
      ),
    ).toBe(true);

    // Edit Unit Test - I triggers PATCH
    fireEvent.click(screen.getByRole("button", { name: "Edit examination Unit Test - I" }));
    fireEvent.change(screen.getByLabelText(/Examination Name/i), {
      target: { value: "Unit Test - I Revised" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Examination" }));

    await waitFor(() => {
      expect(screen.getByText("Unit Test - I Revised")).toBeInTheDocument();
    });
    expect(calendarRequests.some((r) => r.method === "PATCH")).toBe(true);

    // Change Assessment Settings + Save Changes persists SAVE_WORKING_DAYS
    fireEvent.change(screen.getByLabelText("Exam Grading System"), {
      target: { value: "CGPA_10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(
        mutations.some(
          (m) =>
            m.action === "SAVE_WORKING_DAYS" &&
            (m.extended as Record<string, unknown> | undefined)?.examGradingSystem ===
              "CGPA_10",
        ),
      ).toBe(true);
    });
  });

  it("renders Events & Activities tab with 5 KPIs, Add/Edit Event form, Event Categories CRUD modal, Configuration toggles, and Save Changes", async () => {
    const mutations: Array<Record<string, unknown>> = [];
    const calendarRequests: Array<{ method: string; body: Record<string, unknown> }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return new Response(
            JSON.stringify({
              success: true,
              events: [
                {
                  id: "ev-act-1",
                  schoolId: "school-cal-1",
                  title: "Orientation Program",
                  eventType: "ACADEMIC",
                  startDate: "2026-07-07",
                  endDate: "2026-07-07",
                  isAllDay: true,
                  startTime: null,
                  endTime: null,
                  venue: "Auditorium",
                  description: "Welcome assembly",
                  classScope: "All Classes",
                  audienceRoles: ["STUDENTS", "PARENTS"],
                  eventCategory: "Academic",
                  eventSubType: "SCHOOL_EVENT",
                  googleEventId: null,
                  syncStatus: "ICS_READY",
                  googleTemplateUrl: "",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        const parsed = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        calendarRequests.push({ method, body: parsed });
        return new Response(
          JSON.stringify({
            success: true,
            event: {
              id: method === "PATCH" ? String(parsed.id) : "ev-act-2",
              schoolId: "school-cal-1",
              title: String(parsed.title ?? "Annual Sports Day"),
              eventType: String(parsed.eventType ?? "ACTIVITY"),
              startDate: String(parsed.startDate ?? "2026-11-10"),
              endDate: String(parsed.endDate ?? "2026-11-11"),
              isAllDay: true,
              startTime: null,
              endTime: null,
              venue: (parsed.venue as string | null) ?? "School Ground",
              description: (parsed.description as string | null) ?? null,
              classScope: (parsed.classScope as string | null) ?? "All Classes",
              audienceRoles: (parsed.audienceRoles as string[]) ?? ["STUDENTS"],
              eventCategory: (parsed.eventCategory as string) ?? "Sports",
              eventSubType: (parsed.eventSubType as string) ?? "COMPETITION",
              googleEventId: null,
              syncStatus: "ICS_READY",
              googleTemplateUrl: "",
            },
          }),
          { status: method === "POST" ? 201 : 200, headers: { "content-type": "application/json" } },
        );
      }

      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: calendarSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={calendarSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Events & Activities" }));

    expect(screen.getByText("Total Events")).toBeInTheDocument();
    expect(screen.getByText("Upcoming Events")).toBeInTheDocument();
    expect(screen.getByText("Completed Events")).toBeInTheDocument();
    expect(screen.getByText("Total Participants")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Add Event / Activity" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Events & Activities List" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Event Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Event Categories" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Orientation Program")).toBeInTheDocument();
    });

    // Add a new Category first and verify it persists & updates category dropdown
    fireEvent.click(screen.getByRole("button", { name: "Add Category" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Category Name"), {
      target: { value: "Science" },
    });
    fireEvent.change(screen.getByLabelText("Description", { selector: "#cat-modal-desc" }), {
      target: { value: "STEM fairs and science exhibitions" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Category" }));

    await waitFor(() => {
      expect(
        mutations.some(
          (m) =>
            m.action === "SAVE_WORKING_DAYS" &&
            Array.isArray((m.extended as Record<string, unknown> | undefined)?.eventCategories),
        ),
      ).toBe(true);
    });

    // Add Annual Sports Day via Add Event / Activity form
    fireEvent.change(screen.getByLabelText(/Event Name/i), {
      target: { value: "Annual Sports Day" },
    });
    fireEvent.change(screen.getByLabelText(/Event Category/i), {
      target: { value: "Science" },
    });
    fireEvent.click(screen.getByLabelText("Competition"));
    fireEvent.click(screen.getByRole("button", { name: "Add Event" }));

    await waitFor(() => {
      expect(screen.getByText("Annual Sports Day")).toBeInTheDocument();
    });
    expect(
      calendarRequests.some(
        (r) =>
          r.method === "POST" &&
          r.body.eventCategory === "Science" &&
          r.body.eventSubType === "COMPETITION",
      ),
    ).toBe(true);

    // Edit Orientation Program triggers PATCH
    fireEvent.click(screen.getByRole("button", { name: "Edit event Orientation Program" }));
    fireEvent.change(screen.getByLabelText(/Event Name/i), {
      target: { value: "Orientation Program Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Event" }));

    await waitFor(() => {
      expect(screen.getByText("Orientation Program Updated")).toBeInTheDocument();
    });
    expect(calendarRequests.some((r) => r.method === "PATCH")).toBe(true);

    // Toggle Lock event after completion & Save Changes
    fireEvent.click(screen.getByRole("switch", { name: "Lock event after completion" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(
        mutations.some(
          (m) =>
            m.action === "SAVE_WORKING_DAYS" &&
            (m.extended as Record<string, unknown> | undefined)?.eventLockAfterCompletion ===
              true,
        ),
      ).toBe(true);
    });
  });

  it("renders Calendar Settings tab with 5 banner cards, all 7 settings panels, and persists SAVE_WORKING_DAYS", async () => {
    const mutations: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        return new Response(JSON.stringify({ success: true, events: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (init?.method === "POST" && init.body) {
        mutations.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(JSON.stringify({ success: true, snapshot: calendarSnapshot }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicsManagementWorkspace
        initialSnapshot={calendarSnapshot}
        initialSection="calendar"
        permissions={{ canWrite: true, canManageSettings: true }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Calendar Settings" }));

    expect(screen.getByText("Visibility")).toBeInTheDocument();
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getAllByText("Synchronization").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Display & Format").length).toBeGreaterThanOrEqual(2);

    expect(screen.getByRole("heading", { name: "General Settings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Visibility & Access" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Event & Holiday Rules" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Notifications & Reminders" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Display & Format" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Synchronization" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Permissions" })).toBeInTheDocument();

    // Update Default View, Color Theme, SMS notifications, and Delete permission
    fireEvent.change(screen.getByLabelText("Default View"), { target: { value: "week" } });
    fireEvent.change(screen.getByLabelText("Calendar Color Theme"), {
      target: { value: "BLUE" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Send via SMS (Optional)" }));
    fireEvent.change(screen.getByLabelText("Delete Events"), {
      target: { value: "ADMIN_PRINCIPAL" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      const savePayload = mutations.find((m) => m.action === "SAVE_WORKING_DAYS");
      expect(savePayload).toBeDefined();
      const extPayload = savePayload?.extended as Record<string, unknown>;
      expect(extPayload.calDefaultView).toBe("week");
      expect(extPayload.calColorTheme).toBe("BLUE");
      expect(extPayload.calNotifChannelSms).toBe(true);
      expect(extPayload.calPermDelete).toBe("ADMIN_PRINCIPAL");
    });
  });
});
