// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AttendanceRegisterPanel } from "@/modules/attendance/components/attendance-register-panel";
import type { AttendanceWorkspaceSnapshot } from "@/modules/attendance/types";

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
    { name: "Class V", sections: ["A"], subjects: ["Mathematics"] },
  ],
  students: [
    { id: "s1", admissionNumber: "STU0001", studentName: "Aarav Sharma", currentGrade: "Class V", currentSection: "A", rollNumber: "1" },
    { id: "s2", admissionNumber: "STU0002", studentName: "Ananya Das", currentGrade: "Class V", currentSection: "A", rollNumber: "2" },
  ],
  sessionsOnDate: [],
  recentSessions: [
    {
      id: "sess-1",
      schoolId: "00000000-0000-0000-0000-000000000001",
      academicYear: "2026-2027",
      attendanceDate: "2026-12-03",
      mode: "DAILY_START",
      className: "Class V",
      sectionName: "A",
      subjectName: "Day-Start Roll Call",
      periodLabel: "Morning",
      teacherProfileId: null,
      teacherName: null,
      markedByName: "Admin",
      totalStudents: 2,
      presentCount: 1,
      absentCount: 1,
      lateCount: 0,
      leaveCount: 0,
      status: "SUBMITTED",
      updatedAt: "2026-12-03T04:00:00.000Z",
      entries: [
        {
          id: "e1",
          schoolId: "00000000-0000-0000-0000-000000000001",
          sessionId: "sess-1",
          studentId: "s1",
          studentName: "Aarav Sharma",
          admissionNumber: "STU0001",
          rollNumber: "1",
          status: "PRESENT",
          remarks: null,
          markedByName: "Admin",
        },
        {
          id: "e2",
          schoolId: "00000000-0000-0000-0000-000000000001",
          sessionId: "sess-1",
          studentId: "s2",
          studentName: "Ananya Das",
          admissionNumber: "STU0002",
          rollNumber: "2",
          status: "ABSENT",
          remarks: null,
          markedByName: "Admin",
        },
      ],
    },
  ],
  corrections: [],
  calendarEvents: [],
};

describe("AttendanceRegisterPanel", () => {
  it("renders day-by-day attendance matrix, summary cards, and toggles to Summary View", () => {
    render(
      <AttendanceRegisterPanel
        snapshot={mockSnapshot}
        initialClassName="Class V"
        initialSectionName="A"
        canExport={true}
      />,
    );

    expect(screen.getByText(/Attendance Register — Class V - A/)).toBeTruthy();
    expect(screen.getByText("Class Attendance Summary")).toBeTruthy();
    expect(screen.getByText("Student Summary")).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    expect(screen.getByText("Ananya Das")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Summary View" }));
    expect(screen.getByText("100.0%")).toBeTruthy();
    expect(screen.getByText("0.0%")).toBeTruthy();
  });
});
