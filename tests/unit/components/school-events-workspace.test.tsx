// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AcademicCalendarEventsPanel } from "@/modules/academics/components/academic-calendar-events-panel";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import {
  DEFAULT_SCHOOL_EVENT_SETTINGS,
  type SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";

const academicSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "school-ev-ui-1",
  schoolName: "ScholoNix Model School",
  schoolSlug: "scholonix-model-school",
  activeAcademicYear: "2026 – 2027",
  sessions: [
    {
      id: "sess-1",
      schoolId: "school-ev-ui-1",
      name: "2026 – 2027",
      startDate: "2026-04-01",
      endDate: "2027-03-31",
      isCurrent: true,
      status: "ACTIVE",
      createdAt: "2026-04-01T00:00:00.000Z",
    },
  ],
  subjects: [],
  classes: [
    {
      id: "cls-1",
      schoolId: "school-ev-ui-1",
      academicYear: "2026 – 2027",
      name: "Grade 8",
      code: "G8",
      department: "Middle School",
      displayOrder: 8,
      status: "ACTIVE",
      subjects: [],
      sections: [],
      studentCount: 40,
      guardianCount: 38,
    },
  ],
  rooms: [
    {
      id: "room-1",
      schoolId: "school-ev-ui-1",
      name: "Main Auditorium",
      type: "Other Resource",
      capacity: 500,
      location: "Block A",
      status: "Active",
    },
  ],
  kpis: {
    totalClasses: 1,
    totalSections: 2,
    totalSubjects: 6,
    totalStudents: 40,
    totalLinkedGuardians: 38,
  },
};

function makeEventsSnapshot(): SchoolEventsWorkspaceSnapshot {
  return {
    schoolId: "school-ev-ui-1",
    academicYear: "2026 – 2027",
    categories: [
      {
        id: "cat-1",
        schoolId: "school-ev-ui-1",
        name: "Sports",
        description: "Athletics & House Meets",
        color: "emerald",
        icon: "Trophy",
        status: "ACTIVE",
        eventsCount: 1,
      },
      {
        id: "cat-2",
        schoolId: "school-ev-ui-1",
        name: "Academic",
        description: "Exhibitions & Seminars",
        color: "violet",
        icon: "Calendar",
        status: "ACTIVE",
        eventsCount: 1,
      },
    ],
    events: [
      {
        id: "ev-1",
        schoolId: "school-ev-ui-1",
        categoryId: "cat-1",
        calendarEventId: "cal-1",
        roomId: "room-1",
        academicYear: "2026 – 2027",
        title: "Annual Sports Day",
        categoryName: "Sports",
        eventType: "SCHOOL_EVENT",
        startDate: "2026-11-10",
        endDate: "2026-11-10",
        startTime: "09:00",
        endTime: "16:00",
        isAllDay: false,
        venueName: "School Ground",
        classScope: "All Classes",
        audienceRoles: ["ALL"],
        organizerName: "Sports Department",
        maxCapacity: 800,
        expectedParticipants: 420,
        registeredParticipantsCount: 1,
        budgetPaise: 2500000,
        spentPaise: 500000,
        bannerTheme: "violet",
        isFeatured: true,
        syncToCalendar: true,
        status: "UPCOMING",
        description: "Flagship annual athletic meet.",
      },
    ],
    schedules: [
      {
        id: "sch-1",
        schoolId: "school-ev-ui-1",
        eventId: "ev-1",
        eventTitle: "Annual Sports Day",
        sessionTitle: "Torch Lighting & March Past",
        scheduleDate: "2026-11-10",
        startTime: "09:00",
        endTime: "10:00",
        venueName: "School Ground",
        coordinatorName: "Coach Rao",
        status: "SCHEDULED",
        notes: null,
      },
    ],
    participants: [
      {
        id: "pax-1",
        schoolId: "school-ev-ui-1",
        eventId: "ev-1",
        eventTitle: "Annual Sports Day",
        studentId: null,
        participantName: "Aarav Verma",
        role: "STUDENT",
        className: "Grade 8",
        houseOrTeam: "Ruby House",
        attendanceStatus: "REGISTERED",
        remarks: null,
      },
    ],
    competitions: [
      {
        id: "comp-1",
        schoolId: "school-ev-ui-1",
        eventId: "ev-1",
        eventTitle: "Annual Sports Day",
        name: "Inter-House 4x100m Relay",
        competitionType: "INTER_HOUSE",
        teamName: "Ruby Sprint Squad",
        houseName: "Ruby House",
        categoryTier: "Senior",
        judgeName: "Coach Rao",
        winnerName: null,
        scorePoints: 30,
        status: "UPCOMING",
      },
    ],
    venues: [
      {
        id: "ven-1",
        schoolId: "school-ev-ui-1",
        roomId: "room-1",
        eventId: "ev-1",
        eventTitle: "Annual Sports Day",
        name: "School Ground",
        venueType: "Ground",
        capacity: 800,
        location: "Main Campus",
        resourcesSummary: "PA System & Scoreboard",
        bookingDate: "2026-11-10",
        bookingSlot: "09:00 – 16:00",
        status: "BOOKED",
      },
    ],
    expenses: [
      {
        id: "exp-1",
        schoolId: "school-ev-ui-1",
        eventId: "ev-1",
        eventTitle: "Annual Sports Day",
        title: "Medals & Trophies",
        expenseCategory: "Awards",
        vendorName: "Star Trophies",
        amountPaise: 500000,
        expenseDate: "2026-11-01",
        paymentStatus: "PAID",
        notes: null,
      },
    ],
    settings: DEFAULT_SCHOOL_EVENT_SETTINGS,
    kpis: {
      totalEvents: 1,
      upcomingEvents: 1,
      completedEvents: 0,
      totalParticipants: 420,
      competitionsCount: 1,
      totalBudgetPaise: 2500000,
      totalSpentPaise: 500000,
    },
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("School Events 11-Tab Workspace UI", () => {
  it("renders all 11 tabs, Overview dashboard sections, and supports switching tabs + mutations", async () => {
    let snapshotState = makeEventsSnapshot();

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/school/events") && (!init || init.method !== "POST")) {
        return new Response(JSON.stringify({ success: true, snapshot: snapshotState }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "/api/school/events" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        if (body.action === "UPSERT_EVENT") {
          snapshotState = {
            ...snapshotState,
            events: [
              ...snapshotState.events,
              {
                id: "ev-2",
                schoolId: snapshotState.schoolId,
                categoryId: body.categoryId ?? null,
                calendarEventId: "cal-2",
                roomId: body.roomId ?? null,
                academicYear: body.academicYear,
                title: body.title,
                categoryName: body.categoryName,
                eventType: body.eventType,
                startDate: body.startDate,
                endDate: body.endDate,
                startTime: body.startTime ?? null,
                endTime: body.endTime ?? null,
                isAllDay: body.isAllDay,
                venueName: body.venueName ?? null,
                classScope: body.classScope ?? null,
                audienceRoles: body.audienceRoles,
                organizerName: body.organizerName ?? null,
                maxCapacity: body.maxCapacity ?? null,
                expectedParticipants: body.expectedParticipants,
                registeredParticipantsCount: 0,
                budgetPaise: body.budgetPaise,
                spentPaise: 0,
                bannerTheme: body.bannerTheme,
                isFeatured: body.isFeatured,
                syncToCalendar: body.syncToCalendar,
                status: body.status,
                description: body.description ?? null,
              },
            ],
            kpis: { ...snapshotState.kpis, totalEvents: 2 },
          };
        }
        return new Response(JSON.stringify({ success: true, snapshot: snapshotState }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/school/attendance/calendar")) {
        return new Response(JSON.stringify({ success: true, events: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    vi.stubGlobal("fetch", mockFetch);

    render(
      <AcademicCalendarEventsPanel
        snapshot={academicSnapshot}
        canManageSettings
        canWrite
        busy={false}
        onMutateStructure={vi.fn(async () => {})}
        sharedEvents={[]}
        sharedLoadingEvents={false}
        onSharedEventsChange={vi.fn()}
        focusMode="events"
      />,
    );

    // Wait for workspace load
    await waitFor(() => {
      expect(screen.getAllByText("Annual Sports Day").length).toBeGreaterThan(0);
    });

    // Verify all 11 tabs are rendered
    const expectedTabLabels = [
      "Overview",
      "All Events",
      "Create Event",
      "Categories",
      "Event Schedule",
      "Participants",
      "Teams & Competitions",
      "Venue & Resources",
      "Expenses & Budget",
      "Reports",
      "Settings",
    ];
    for (const label of expectedTabLabels) {
      expect(screen.getByRole("tab", { name: label })).toBeTruthy();
    }

    // Overview dashboard landmarks
    expect(screen.getByText("Quick Actions")).toBeTruthy();
    expect(screen.getByText("Event Calendar")).toBeTruthy();
    expect(screen.getByText("Recent Events")).toBeTruthy();

    // Open Event Detail Modal from View Details
    fireEvent.click(screen.getByRole("button", { name: /View Details/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close event details/i }));

    // Navigate across every remaining tab to verify zero runtime crashes
    fireEvent.click(screen.getByRole("tab", { name: "All Events" }));
    expect(screen.getByText(/Showing 1 of 1 school events/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Categories" }));
    expect(screen.getByText(/Event Categories \(2\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Event Schedule" }));
    expect(screen.getByText("Torch Lighting & March Past")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Participants" }));
    expect(screen.getByText("Aarav Verma")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Teams & Competitions" }));
    expect(screen.getByText("House & Team Points Leaderboard")).toBeTruthy();
    expect(screen.getByText("Inter-House 4x100m Relay")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Venue & Resources" }));
    expect(screen.getByText(/Allocated Venues & Campus Logistics/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Expenses & Budget" }));
    expect(screen.getByText("Medals & Trophies")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Reports" }));
    expect(screen.getByText(/Export Events CSV/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByText("Event Governance & Module Rules")).toBeTruthy();

    // Create a new event via Create Event tab
    fireEvent.click(screen.getByRole("tab", { name: "Create Event" }));
    const titleInput = screen.getByPlaceholderText(/Annual Sports Day 2026/i);
    fireEvent.change(titleInput, { target: { value: "Science & Robotics Day" } });
    fireEvent.click(screen.getByRole("button", { name: /Publish Event/i }));

    await waitFor(() => {
      expect(screen.getByText("Science & Robotics Day")).toBeTruthy();
    });
  });
});
