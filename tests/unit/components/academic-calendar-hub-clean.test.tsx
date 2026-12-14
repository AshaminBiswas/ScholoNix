// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcademicCalendarHub } from "@/modules/academics/components/academic-calendar-hub";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";

const mockSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolSlug: "demo-academy",
  schoolName: "Demo Academy",
  activeAcademicYear: "2026-2027",
  sessions: [],
  terms: [],
  classes: [],
  subjects: [],
  subjectGroups: [],
  timetable: {
    status: "DRAFT",
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [],
  },
  workingDaysConfig: {
    workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI"],
    alternateSaturdaysOff: false,
    periodsPerDay: 8,
    periodDurationMinutes: 45,
    schoolStartTime: "08:00",
  },
  kpis: {
    totalClasses: 0,
    totalSections: 0,
    totalSubjects: 0,
    totalStudents: 0,
    totalLinkedGuardians: 0,
  },
};

const today = new Date();
const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
  today.getDate(),
).padStart(2, "0")}`;

const mockEvents: SchoolCalendarEventRecord[] = [
  {
    id: "ev-1",
    schoolId: "school-1",
    title: "Annual Sports Day",
    eventType: "ACTIVITY",
    startDate: todayYmd,
    endDate: todayYmd,
    isAllDay: true,
    startTime: null,
    endTime: null,
    venue: null,
    classScope: null,
    description: null,
    audienceRoles: ["TEACHERS", "STUDENTS", "PARENTS"],
    googleEventId: null,
    syncStatus: "LOCAL_ONLY",
    googleTemplateUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
  },
];

describe("AcademicCalendarHub", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders Month/List calendar, event filter pills, and Connected Modules links", () => {
    render(
      <AcademicCalendarHub
        snapshot={mockSnapshot}
        canManageSettings={true}
        canWrite={true}
        busy={false}
        events={mockEvents}
        loadingEvents={false}
        onEventsChange={vi.fn()}
        onMutateStructure={vi.fn(async () => {})}
      />,
    );

    expect(screen.getByRole("heading", { name: "Academic Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Month" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "List" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Attendance & Holidays/i })).toHaveAttribute(
      "href",
      "/demo-academy/attendance",
    );
    expect(screen.getByRole("link", { name: /Class Timetable/i })).toHaveAttribute(
      "href",
      "/demo-academy/academics/timetable",
    );
    expect(screen.getAllByText("Annual Sports Day").length).toBeGreaterThan(0);
  });

  it("creates an event via POST /api/school/attendance/calendar", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        event: {
          ...mockEvents[0],
          id: "ev-new",
          title: "Winter Break",
          eventType: "HOLIDAY",
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const onEventsChange = vi.fn();
    render(
      <AcademicCalendarHub
        snapshot={mockSnapshot}
        canManageSettings={true}
        canWrite={true}
        busy={false}
        events={mockEvents}
        loadingEvents={false}
        onEventsChange={onEventsChange}
        onMutateStructure={vi.fn(async () => {})}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add Event \/ Holiday/i }));
    fireEvent.change(screen.getByPlaceholderText(/Event title/i), {
      target: { value: "Winter Break" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Event/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/school/attendance/calendar",
        expect.objectContaining({ method: "POST" }),
      );
      expect(onEventsChange).toHaveBeenCalled();
    });
  });

  it("includes dark mode classes on the calendar container", () => {
    render(
      <AcademicCalendarHub
        snapshot={mockSnapshot}
        canManageSettings={true}
        canWrite={true}
        busy={false}
        events={mockEvents}
        loadingEvents={false}
        onEventsChange={vi.fn()}
        onMutateStructure={vi.fn(async () => {})}
      />,
    );

    const section = screen.getByRole("region", { name: "Academic Calendar" });
    expect(section.className).toContain("dark:bg-[#0D1326]/95");
    expect(section.className).toContain("dark:border-[#1E293B]");
  });

  it("supports Week view, Holidays tab, and Calendar Settings persistence", async () => {
    const onMutateStructure = vi.fn(async () => {});
    render(
      <AcademicCalendarHub
        snapshot={mockSnapshot}
        canManageSettings={true}
        canWrite={true}
        busy={false}
        events={mockEvents}
        loadingEvents={false}
        onEventsChange={vi.fn()}
        onMutateStructure={onMutateStructure}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Week" }));
    expect(screen.getAllByText("Annual Sports Day").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: /Holidays/i }));
    expect(screen.getByPlaceholderText(/Republic Day/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByRole("heading", { name: "Calendar Settings" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Save Calendar Settings/i }));

    await waitFor(() => {
      expect(onMutateStructure).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "SAVE_WORKING_DAYS",
          extended: expect.objectContaining({
            calVisParents: true,
            calVisStudents: true,
            calSyncAutoUpdate: true,
          }),
        }),
        expect.any(String),
      );
    });
  });
});
