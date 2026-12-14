// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AttendancePlanMicroStrip } from "@/modules/attendance/components/attendance-plan-micro-strip";
import { AttendanceMonthlyReportPanel } from "@/modules/attendance/components/attendance-monthly-report-panel";
import { ParentPortalView } from "@/modules/school/components/portals/parent-portal-view";
import type { ParentPortalPayload } from "@/modules/school/portals";

describe("Starter Plan 4: Attendance Micro-Structure & Parent Visibility UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders AttendancePlanMicroStrip and triggers micro-section switching", () => {
    const onSelectSection = vi.fn();
    render(
      <AttendancePlanMicroStrip
        activeSection="mark"
        analytics={{
          totalSessionsOnDate: 2,
          dailyStartSessionsCount: 2,
          subjectSessionsCount: 0,
          studentsMarkedOnDate: 40,
          presentRatePct: 92.5,
          absentCount: 2,
          correctionsCount: 1,
          upcomingHolidaysCount: 1,
          isSelectedDateHoliday: false,
          selectedDateHolidayTitle: null,
        }}
        canManageSettings
        onSelectSection={onSelectSection}
      />,
    );

    expect(screen.getByText(/Essential Plan · Attendance/i)).toBeTruthy();
    expect(screen.getByText(/Today: 92.5% Present/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Monthly Report & %" }));
    expect(onSelectSection).toHaveBeenCalledWith("reports");
  });

  it("loads Monthly Report & % table and provides CSV Export link", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        report: {
          month: "2026-12",
          className: "Class V",
          sectionName: "A",
          sessionsCount: 4,
          overallPresentPct: 87.5,
          rows: [
            {
              studentId: "stu-1",
              admissionNumber: "ADM2026-0001",
              studentName: "Synthetic Aarav",
              rollNumber: "1",
              presentCount: 3,
              absentCount: 1,
              lateCount: 0,
              leaveCount: 0,
              halfDayCount: 0,
              excusedCount: 0,
              totalMarkedDays: 4,
              attendancePct: 75,
            },
          ],
        },
      }),
    } as unknown as Response);

    render(
      <AttendanceMonthlyReportPanel
        availableClasses={[{ name: "Class V", sections: ["A", "B"] }]}
        canExport
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Synthetic Aarav")).toBeTruthy();
    });
    expect(screen.getAllByText("87.5%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("75%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: /Export Excel/i }).getAttribute("href")).toContain(
      "format=csv",
    );
  });

  it("displays Published Daily Attendance Register with breakdown inside ParentPortalView", () => {
    const payload: ParentPortalPayload = {
      linked: true,
      isPreviewMode: false,
      guardian: {
        id: "g-1",
        fullName: "Synthetic Guardian",
        phone: "+919000000111",
        email: "guardian@scholonix.example",
      },
      children: [
        {
          studentId: "stu-1",
          studentName: "Synthetic Maya",
          admissionNumber: "ADM2026-0009",
          grade: "Class V",
          section: "A",
          relation: "Mother",
        },
      ],
      selectedChild: {
        id: "stu-1",
        admissionNumber: "ADM2026-0009",
        studentName: "Synthetic Maya",
        currentGrade: "Class V",
        currentSection: "A",
        currentAcademicYear: "2026 – 2027",
        currentRollNumber: "9",
        status: "ACTIVE",
        guardianName: "Synthetic Guardian",
        guardianPhone: "+919000000111",
      },
      attendanceSummary: {
        presentDays: 18,
        absentDays: 1,
        lateDays: 1,
        leaveDays: 1,
        attendancePct: 90.5,
        publishedToParents: true,
        recent: [
          {
            id: "att-1",
            date: "2026-12-01T00:00:00.000Z",
            status: "LATE",
            remarks: "Arrived 10m after assembly",
          },
        ],
      },
      examResults: [],
      homework: [],
      feeSummary: {
        totalFeePaise: 500000,
        concessionPaise: 0,
        paidPaise: 500000,
        outstandingPaise: 0,
        recentReceipts: [],
      },
      communications: [],
      teachers: [],
      upcomingEvents: [],
      timetableSlots: [],
    };

    render(<ParentPortalView schoolSlug="synthetic-school" data={payload} />);

    expect(screen.getByText(/Published Daily Attendance Register \(Synthetic Maya\)/i)).toBeTruthy();
    expect(screen.getByText("90.5% Overall Attendance")).toBeTruthy();
    expect(screen.getByText("LATE")).toBeTruthy();
    expect(screen.getByText(/18 present · 1 late · 1 leave · 1 absent/i)).toBeTruthy();
  });
});
