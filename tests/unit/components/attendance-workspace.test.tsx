// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AttendanceManagementWorkspace } from "@/modules/attendance/components/attendance-management-workspace";
import { computeAttendanceAnalytics } from "@/modules/attendance/calendar-utils";
import type { AttendanceWorkspaceSnapshot } from "@/modules/attendance/types";

const sampleSnapshot: AttendanceWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Synthetic Demo Academy",
  schoolSlug: "synthetic-demo-academy",
  academicYear: "2026-2027",
  selectedDate: "2026-11-28",
  setting: {
    id: "set-1",
    schoolId: "school-1",
    attendanceMode: "BOTH",
    schoolTimezone: "Asia/Kolkata",
    requireReasonOnEdit: true,
    allowTeacherAllClasses: false,
    lockAfterDays: 7,
    calendarFeedToken: "feed-tok-123",
  },
  googleOAuthConfigured: false,
  teacherRestrictedView: true,
  teacherName: "Prof. Aarav Synthetic",
  assignedSlots: [
    {
      className: "Grade 10",
      sectionName: "A",
      subjectName: "Mathematics",
      isClassTeacher: true,
      weeklyPeriods: 6,
    },
  ],
  availableClasses: [
    {
      name: "Grade 10",
      sections: ["A"],
      subjects: ["Mathematics"],
      classTeacherBySection: { A: "Prof. Aarav Synthetic" },
    },
  ],
  students: [
    {
      id: "stu-1",
      admissionNumber: "ADM-101",
      studentName: "Riya Synthetic Student",
      currentGrade: "Grade 10",
      currentSection: "A",
      rollNumber: "01",
    },
  ],
  sessionsOnDate: [],
  recentSessions: [],
  corrections: [],
  calendarEvents: [
    {
      id: "evt-1",
      schoolId: "school-1",
      title: "Winter Break",
      eventType: "HOLIDAY",
      startDate: "2026-12-25",
      endDate: "2026-12-31",
      isAllDay: true,
      startTime: null,
      endTime: null,
      description: "School closed",
      classScope: null,
      googleEventId: null,
      syncStatus: "ICS_READY",
      googleTemplateUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
    },
  ],
};

describe("AttendanceManagementWorkspace", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
    vi.restoreAllMocks();
  });

  it("renders Day-Start and Every Class & Subject mode toggle along with assigned class students", () => {
    const analytics = computeAttendanceAnalytics(sampleSnapshot);
    render(
      <AttendanceManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="mark"
        permissions={{
          canWrite: true,
          canManageSettings: true,
          canManageCalendar: true,
        }}
      />,
    );

    expect(screen.getByRole("button", { name: "Day-Start Roll Call" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Every Class & Subject" })).toBeTruthy();
    expect(screen.getByText("Prof. Aarav Synthetic")).toBeTruthy();
    expect(screen.getByText("Your Class")).toBeTruthy();

    const studentProfileLink = screen.getByRole("link", { name: /Riya Synthetic Student/i });
    expect(studentProfileLink.getAttribute("href")).toBe(
      "/synthetic-demo-academy/students/profile/stu-1?tab=attendance",
    );
    expect(screen.getByText("Riya Synthetic Student")).toBeTruthy();

    // Switch mode toggle from Day-Start to Every Class & Subject
    fireEvent.click(screen.getByRole("button", { name: /Every Class & Subject/i }));
    expect(screen.getByLabelText("Select subject")).toBeTruthy();
    expect(screen.getByLabelText("Select period")).toBeTruthy();
  });

  it("renders Calendar & Google Sync and Attendance Policy sections cleanly in dark mode", () => {
    document.documentElement.classList.add("dark");
    const analytics = computeAttendanceAnalytics(sampleSnapshot);
    const { rerender } = render(
      <AttendanceManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="calendar"
        permissions={{
          canWrite: true,
          canManageSettings: true,
          canManageCalendar: true,
        }}
      />,
    );

    expect(screen.getByText(/Free Google Calendar/i)).toBeTruthy();
    expect(screen.getByText("Winter Break")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Copy Google Calendar URL/i })).toBeTruthy();

    rerender(
      <AttendanceManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="settings"
        permissions={{
          canWrite: true,
          canManageSettings: true,
          canManageCalendar: true,
        }}
      />,
    );
    expect(screen.getByText("Daily (Class-wise)")).toBeTruthy();
    expect(screen.getByText("Every Class & Subject")).toBeTruthy();
    expect(screen.getByText("Flexible (Both Modes)")).toBeTruthy();
  });
});
