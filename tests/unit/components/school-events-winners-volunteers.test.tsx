// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SchoolEventsVolunteersPanel,
  SchoolEventsWinnersPanel,
} from "@/modules/school-events/components/school-events-winners-volunteers";
import {
  DEFAULT_SCHOOL_EVENT_SETTINGS,
  type SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";

const mockSnapshot: SchoolEventsWorkspaceSnapshot = {
  schoolId: "school-1",
  academicYear: "2026-2027",
  categories: [],
  events: [
    {
      id: "evt-1",
      schoolId: "school-1",
      categoryId: null,
      calendarEventId: null,
      roomId: null,
      academicYear: "2026-2027",
      title: "Science Fair",
      categoryName: "Academic",
      eventType: "COMPETITION",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      startTime: null,
      endTime: null,
      isAllDay: true,
      venueName: "Main Hall",
      classScope: "All",
      audienceRoles: ["ALL"],
      organizerName: null,
      maxCapacity: null,
      expectedParticipants: 50,
      budgetPaise: 0,
      bannerTheme: "violet",
      isFeatured: true,
      syncToCalendar: false,
      status: "UPCOMING",
      description: null,
    },
  ],
  schedules: [],
  participants: [],
  competitions: [
    {
      id: "comp-1",
      schoolId: "school-1",
      eventId: "evt-1",
      name: "Robotics Challenge",
      competitionType: "TEAM",
      teamName: null,
      houseName: null,
      categoryTier: null,
      judgeName: null,
      winnerName: null,
      scorePoints: 10,
      status: "COMPLETED",
    },
  ],
  winners: [],
  volunteers: [],
  venues: [],
  expenses: [],
  settings: DEFAULT_SCHOOL_EVENT_SETTINGS,
  kpis: {
    totalEvents: 1,
    upcomingEvents: 1,
    completedEvents: 0,
    totalParticipants: 0,
    competitionsCount: 1,
    totalBudgetPaise: 0,
    totalSpentPaise: 0,
  },
};

describe("SchoolEventsWinnersPanel & SchoolEventsVolunteersPanel", () => {
  afterEach(() => {
    cleanup();
  });

  it("records a winner with publish flag via UPSERT_WINNER", async () => {
    const onMutate = vi.fn(async () => true);
    render(
      <SchoolEventsWinnersPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    expect(screen.getByRole("button", { name: /Winners Excel/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Filter winners by event")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Winner Name"), {
      target: { value: "Rohan Das" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "UPSERT_WINNER",
          eventId: "evt-1",
          winnerName: "Rohan Das",
          position: "1ST",
          isPublished: true,
        }),
        expect.any(String),
      );
    });
  });

  it("assigns a volunteer via UPSERT_VOLUNTEER", async () => {
    const onMutate = vi.fn(async () => true);
    render(
      <SchoolEventsVolunteersPanel
        snapshot={mockSnapshot}
        canWrite={true}
        busy={false}
        onMutate={onMutate}
      />,
    );

    expect(screen.getByRole("button", { name: /Volunteers Excel/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Filter volunteers by event")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Volunteer Name"), {
      target: { value: "Sunita Verma" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Duty/i), {
      target: { value: "Registration Desk" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(onMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "UPSERT_VOLUNTEER",
          eventId: "evt-1",
          volunteerName: "Sunita Verma",
          dutyTitle: "Registration Desk",
          role: "TEACHER",
        }),
        expect.any(String),
      );
    });
  });
});
