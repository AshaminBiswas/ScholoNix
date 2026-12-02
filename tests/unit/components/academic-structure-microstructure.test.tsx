// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DEFAULT_WORKING_DAYS_CONFIG,
  calculateWorkingDaysSummary,
  isCalendarEventVisibleToRole,
} from "@/modules/academics/calendar-utils";
import { AcademicPlanMicroStrip } from "@/modules/academics/components/academic-plan-micro-strip";
import { AcademicTimetablePanel } from "@/modules/academics/components/academic-timetable-panel";
import {
  PortalTimetableWidget,
  PortalUpcomingEventsWidget,
} from "@/modules/school/components/portals/portal-events-timetable-widgets";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

const sampleSnapshot: AcademicWorkspaceSnapshot = {
  schoolId: "sch-acad-1",
  schoolName: "Synthetic Model School",
  schoolSlug: "synthetic-model-school",
  activeAcademicYear: "2026 – 2027",
  sessions: [
    {
      id: "sess-1",
      schoolId: "sch-acad-1",
      name: "2026 – 2027",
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
      schoolId: "sch-acad-1",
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
      id: "cls-1",
      schoolId: "sch-acad-1",
      academicYear: "2026 – 2027",
      name: "Class V",
      code: "C5",
      department: "Primary",
      displayOrder: 1,
      status: "ACTIVE",
      subjects: [],
      sections: [
        {
          id: "sec-1",
          schoolId: "sch-acad-1",
          classId: "cls-1",
          academicYear: "2026 – 2027",
          name: "A",
          capacity: 40,
          roomNumber: "101",
          classTeacherName: "Meera Nair",
          status: "ACTIVE",
          students: [],
        },
      ],
      studentCount: 28,
      guardianCount: 26,
    },
  ],
  terms: [
    {
      id: "term-1",
      schoolId: "sch-acad-1",
      academicYear: "2026 – 2027",
      name: "Term 1",
      code: "T1",
      startDate: "2026-04-01",
      endDate: "2026-09-30",
      status: "ACTIVE",
      isCurrent: true,
    },
  ],
  subjectGroups: [],
  workingDaysConfig: DEFAULT_WORKING_DAYS_CONFIG,
  timetable: {
    status: "PUBLISHED",
    version: 2,
    publishedAt: "2026-04-02T10:00:00.000Z",
    publishedByName: "Principal",
    slots: [
      {
        id: "slot-1",
        academicYear: "2026 – 2027",
        className: "Class V",
        sectionName: "A",
        dayOfWeek: "MON",
        periodNumber: 1,
        startTime: "08:30",
        endTime: "09:15",
        subjectName: "Mathematics",
        subjectCode: "MATH",
        teacherName: "Meera Nair",
        roomNumber: "101",
      },
    ],
  },
  kpis: {
    totalClasses: 1,
    totalSections: 1,
    totalSubjects: 1,
    totalStudents: 28,
    totalLinkedGuardians: 26,
  },
};

describe("Starter Plan 3: Academic Structure, Timetable & Calendar", () => {
  afterEach(() => {
    cleanup();
  });

  it("calculates working days, weekend offs, and holidays accurately", () => {
    // 2026-12-01 (Tue) .. 2026-12-14 (Mon) = 14 days
    // Sundays: Dec 6, Dec 13 (2 weekend offs when Mon-Sat working)
    // 2nd Saturday: Dec 12 (1 alt Sat off)
    // Holiday: Dec 10 (1 holiday) -> 14 - 2 - 1 - 1 = 10 working days
    const summary = calculateWorkingDaysSummary({
      startDateIso: "2026-12-01",
      endDateIso: "2026-12-14",
      config: {
        ...DEFAULT_WORKING_DAYS_CONFIG,
        alternateSaturdaysOff: true,
      },
      holidayEvents: [
        { startDate: "2026-12-10", endDate: "2026-12-10", eventType: "HOLIDAY" },
      ],
    });
    expect(summary.totalDays).toBe(14);
    expect(summary.weekendOffDays).toBe(3);
    expect(summary.holidayDays).toBe(1);
    expect(summary.workingDays).toBe(10);
  });

  it("enforces calendar event role and classScope audience visibility", () => {
    expect(
      isCalendarEventVisibleToRole({
        audienceRoles: ["TEACHERS"],
        viewerRole: "STUDENT",
      }),
    ).toBe(false);

    expect(
      isCalendarEventVisibleToRole({
        audienceRoles: ["TEACHERS"],
        viewerRole: "TEACHER",
      }),
    ).toBe(true);

    expect(
      isCalendarEventVisibleToRole({
        audienceRoles: ["STUDENTS", "PARENTS"],
        classScope: "Class X",
        viewerRole: "PARENT",
        viewerClassNames: ["Class V"],
      }),
    ).toBe(false);

    expect(
      isCalendarEventVisibleToRole({
        audienceRoles: ["STUDENTS", "PARENTS"],
        classScope: "Class X",
        viewerRole: "PARENT",
        viewerClassNames: ["Class X"],
      }),
    ).toBe(true);
  });

  it("renders AcademicPlanMicroStrip, AcademicTimetablePanel, and Portal Events & Timetable widgets", () => {
    const onSelectSection = vi.fn();
    render(
      <>
        <AcademicPlanMicroStrip
          snapshot={sampleSnapshot}
          activeSection="timetable"
          onSelectSection={onSelectSection}
        />
        <AcademicTimetablePanel
          snapshot={sampleSnapshot}
          canWrite
          canManageSettings
          busy={false}
          onMutate={vi.fn().mockResolvedValue(undefined)}
        />
        <PortalUpcomingEventsWidget
          events={[
            {
              id: "ev-1",
              title: "Science Symposium",
              eventType: "ACTIVITY",
              startDate: "2026-12-18T00:00:00.000Z",
              startTime: "10:00",
              endTime: "13:00",
              venue: "Main Auditorium",
              description: "Inter-class science project showcase",
            },
          ]}
        />
        <PortalTimetableWidget
          slots={[
            {
              id: "slot-1",
              dayOfWeek: "MON",
              periodNumber: 1,
              startTime: "08:30",
              endTime: "09:15",
              subjectName: "Mathematics",
              teacherName: "Meera Nair",
              roomNumber: "101",
            },
          ]}
        />
      </>,
    );

    expect(screen.getByText(/AY: 2026 – 2027 · Term 1/i)).toBeTruthy();
    expect(screen.getByText(/Timetable: Published v2/i)).toBeTruthy();
    expect(screen.getByText("Science Symposium")).toBeTruthy();
    expect(screen.getByText(/Main Auditorium/i)).toBeTruthy();
    expect(screen.getByText(/MON · Period 1/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Calendar & Events" }));
    expect(onSelectSection).toHaveBeenCalledWith("calendar");
  });
});
