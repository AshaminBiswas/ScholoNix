// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceDashboardPanel } from "@/modules/attendance/components/attendance-dashboard-panel";
import type { AttendanceAnalytics, AttendanceWorkspaceSnapshot } from "@/modules/attendance/types";

const mockSnapshot: AttendanceWorkspaceSnapshot = {
  schoolId: "00000000-0000-0000-0000-000000000001",
  schoolName: "Oakridge Public School",
  schoolSlug: "oakridge",
  academicYear: "2026-2027",
  selectedDate: "2026-12-05",
  setting: {
    id: "set-1",
    schoolId: "00000000-0000-0000-0000-000000000001",
    attendanceMode: "DAILY_START",
    schoolTimezone: "Asia/Kolkata",
    requireReasonOnEdit: true,
    allowTeacherAllClasses: false,
    lockAfterDays: 7,
    calendarFeedToken: "tok",
  },
  googleOAuthConfigured: false,
  teacherRestrictedView: false,
  teacherName: null,
  assignedSlots: [],
  availableClasses: [
    { name: "Class I", sections: ["A", "B"], subjects: ["English"] },
    { name: "Class II", sections: ["A"], subjects: ["Mathematics"] },
  ],
  students: [
    { id: "s1", admissionNumber: "ADM-1", studentName: "Aarav", currentGrade: "Class I", currentSection: "A", rollNumber: "1" },
    { id: "s2", admissionNumber: "ADM-2", studentName: "Diya", currentGrade: "Class I", currentSection: "B", rollNumber: "2" },
    { id: "s3", admissionNumber: "ADM-3", studentName: "Kabir", currentGrade: "Class II", currentSection: "A", rollNumber: "3" },
  ],
  sessionsOnDate: [
    {
      id: "sess-1",
      schoolId: "00000000-0000-0000-0000-000000000001",
      academicYear: "2026-2027",
      attendanceDate: "2026-12-05",
      mode: "DAILY_START",
      className: "Class I",
      sectionName: "A",
      subjectName: "Day-Start Roll Call",
      periodLabel: "Morning",
      teacherProfileId: null,
      teacherName: null,
      markedByName: "Admin",
      totalStudents: 40,
      presentCount: 36,
      absentCount: 2,
      lateCount: 1,
      leaveCount: 1,
      status: "SUBMITTED",
      updatedAt: "2026-12-05T04:00:00.000Z",
    },
  ],
  recentSessions: [
    {
      id: "sess-prev",
      schoolId: "00000000-0000-0000-0000-000000000001",
      academicYear: "2026-2027",
      attendanceDate: "2026-12-04",
      mode: "DAILY_START",
      className: "Class I",
      sectionName: "A",
      subjectName: "Day-Start Roll Call",
      periodLabel: "Morning",
      teacherProfileId: null,
      teacherName: null,
      markedByName: "Admin",
      totalStudents: 40,
      presentCount: 35,
      absentCount: 3,
      lateCount: 1,
      leaveCount: 1,
      status: "SUBMITTED",
      updatedAt: "2026-12-04T04:00:00.000Z",
    },
  ],
  corrections: [],
  calendarEvents: [],
};

const mockAnalytics: AttendanceAnalytics = {
  totalSessionsOnDate: 1,
  dailyStartSessionsCount: 1,
  subjectSessionsCount: 0,
  studentsMarkedOnDate: 40,
  presentRatePct: 90,
  absentCount: 2,
  correctionsCount: 0,
  upcomingHolidaysCount: 0,
  isSelectedDateHoliday: false,
  selectedDateHolidayTitle: null,
};

describe("AttendanceDashboardPanel", () => {
  it("renders KPI cards, class-wise attendance table, charts, parent visibility, and quick actions", () => {
    const onNavigate = vi.fn();
    const onSelectClassSection = vi.fn();

    render(
      <AttendanceDashboardPanel
        snapshot={mockSnapshot}
        analytics={mockAnalytics}
        onNavigate={onNavigate}
        onSelectClassSection={onSelectClassSection}
      />,
    );

    expect(screen.getByText("Class-wise Attendance (Today)")).toBeTruthy();
    expect(screen.getByText("Today's Attendance")).toBeTruthy();
    expect(screen.getByText("Parent Visibility")).toBeTruthy();
    expect(screen.getByText("Enabled")).toBeTruthy();
    expect(screen.getByText("92.5%")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Mark attendance for Class I A"));
    expect(onSelectClassSection).toHaveBeenCalledWith("Class I", "A", "mark");

    fireEvent.click(screen.getByLabelText("View register for Class I A"));
    expect(onSelectClassSection).toHaveBeenCalledWith("Class I", "A", "sessions");

    fireEvent.change(screen.getByLabelText("Search class"), { target: { value: "Class II" } });
    expect(screen.queryByText("Class I – A")).toBeNull();
    expect(screen.getByText("Class II – A")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Correction Requests" }));
    expect(onNavigate).toHaveBeenCalledWith("corrections");
  });
});
