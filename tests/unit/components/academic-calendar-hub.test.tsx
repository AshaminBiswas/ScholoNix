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
  it("renders streamlined 3-tab calendar hub, Month/Week/List views, events, and creates events", async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const createdPayloads: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        if (init?.method === "POST" && init.body) {
          const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
          createdPayloads.push(parsed);
          return new Response(
            JSON.stringify({
              success: true,
              event: {
                id: "ev-created-1",
                schoolId: "school-cal-1",
                academicYear: "2026-2027",
                title: parsed.title,
                eventType: parsed.eventType,
                startDate: parsed.startDate,
                endDate: parsed.endDate,
                isAllDay: true,
                startTime: null,
                endTime: null,
                venue: null,
                description: null,
                classScope: null,
                audienceRoles: ["ALL"],
                googleEventId: null,
                syncStatus: "LOCAL_ONLY",
                googleTemplateUrl: "",
              },
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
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
                academicYear: "2026-2027",
                title: "Unit Test - I",
                eventType: "EXAM",
                startDate: todayIso,
                endDate: todayIso,
                isAllDay: true,
                startTime: null,
                endTime: null,
                venue: "Exam Hall",
                description: "Midterm test",
                classScope: null,
                audienceRoles: ["ALL"],
                googleEventId: null,
                syncStatus: "LOCAL_ONLY",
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

    expect(screen.getByRole("tab", { name: "Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Holidays \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Settings" })).toBeInTheDocument();

    expect(screen.getByRole("tab", { name: "Month" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Week" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "List" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText("Session Start Assembly").length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole("tab", { name: "List" }));
    expect(screen.getAllByText("Unit Test - I").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: "Month" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Event / Holiday" }));
    fireEvent.change(screen.getByPlaceholderText("Event title (e.g. Diwali Break, Unit Test)"), {
      target: { value: "Science Exhibition" },
    });
    fireEvent.change(screen.getByLabelText("Event type"), { target: { value: "ACADEMIC" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Event" }));

    await waitFor(() => {
      expect(createdPayloads).toHaveLength(1);
      expect(createdPayloads[0]).toMatchObject({
        title: "Science Exhibition",
        eventType: "ACADEMIC",
      });
    });
  });

  it("manages holidays in the Holidays tab including adding and deleting a holiday", async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const apiActions: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/school/attendance/calendar")) {
        if (init?.method === "POST" && init.body) {
          const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
          apiActions.push(`POST:${String(parsed.title)}`);
          return new Response(
            JSON.stringify({
              success: true,
              event: {
                id: "hol-new",
                schoolId: "school-cal-1",
                academicYear: "2026-2027",
                title: parsed.title,
                eventType: "HOLIDAY",
                startDate: parsed.startDate,
                endDate: parsed.startDate,
                isAllDay: true,
                startTime: null,
                endTime: null,
                venue: null,
                description: null,
                classScope: null,
                audienceRoles: ["ALL"],
                googleEventId: null,
                syncStatus: "LOCAL_ONLY",
                googleTemplateUrl: "",
              },
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "DELETE") {
          apiActions.push(`DELETE:${url}`);
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            success: true,
            events: [
              {
                id: "hol-1",
                schoolId: "school-cal-1",
                academicYear: "2026-2027",
                title: "Founder Day Holiday",
                eventType: "HOLIDAY",
                startDate: todayIso,
                endDate: todayIso,
                isAllDay: true,
                startTime: null,
                endTime: null,
                venue: null,
                description: null,
                classScope: null,
                audienceRoles: ["ALL"],
                googleEventId: null,
                syncStatus: "LOCAL_ONLY",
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

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Holidays (1)" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("tab", { name: "Holidays (1)" }));
    expect(screen.getByText("Founder Day Holiday")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Holiday Name"), {
      target: { value: "Winter Break" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Holiday" }));

    await waitFor(() => {
      expect(apiActions).toContain("POST:Winter Break");
      expect(screen.getByText("Winter Break")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete holiday Founder Day Holiday" }));
    await waitFor(() => {
      expect(apiActions.some((a) => a.startsWith("DELETE:"))).toBe(true);
    });
  });

  it("renders Calendar Settings tab and persists SAVE_WORKING_DAYS", async () => {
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

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByRole("heading", { name: "Calendar Settings" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Default Calendar View"), { target: { value: "week" } });
    fireEvent.click(screen.getByLabelText("SMS Alerts"));
    fireEvent.change(screen.getByLabelText("Who Can Delete"), {
      target: { value: "ADMIN_PRINCIPAL" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Calendar Settings" }));

    await waitFor(() => {
      const savePayload = mutations.find((m) => m.action === "SAVE_WORKING_DAYS");
      expect(savePayload).toBeDefined();
      const extPayload = savePayload?.extended as Record<string, unknown>;
      expect(extPayload.calDefaultView).toBe("week");
      expect(extPayload.calNotifChannelSms).toBe(true);
      expect(extPayload.calPermDelete).toBe("ADMIN_PRINCIPAL");
    });
  });
});
