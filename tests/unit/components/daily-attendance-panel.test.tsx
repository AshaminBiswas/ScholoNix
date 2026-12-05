// @vitest-environment jsdom
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyAttendancePanel } from "@/modules/attendance/components/daily-attendance-panel";
import type {
  AttendanceAnalytics,
  AttendanceWorkspaceSnapshot,
  StudentMarkStatus,
} from "@/modules/attendance/types";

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
  recentSessions: [],
  corrections: [],
  calendarEvents: [],
};

const mockAnalytics: AttendanceAnalytics = {
  totalSessionsOnDate: 0,
  dailyStartSessionsCount: 0,
  subjectSessionsCount: 0,
  studentsMarkedOnDate: 0,
  presentRatePct: 100,
  absentCount: 0,
  correctionsCount: 0,
  upcomingHolidaysCount: 0,
  isSelectedDateHoliday: false,
  selectedDateHolidayTitle: null,
};

function Harness({ onSubmit }: { onSubmit: (e: React.FormEvent) => void }) {
  const [marks, setMarks] = useState<
    Record<string, { status: StudentMarkStatus; remarks: string }>
  >({
    s1: { status: "PRESENT", remarks: "" },
    s2: { status: "PRESENT", remarks: "" },
  });
  const [reason, setReason] = useState("");

  return (
    <DailyAttendancePanel
      snapshot={mockSnapshot}
      analytics={mockAnalytics}
      selectedDate="2026-12-05"
      onChangeDate={vi.fn()}
      sessionMode="DAILY_START"
      onChangeSessionMode={vi.fn()}
      selectedClass="Class V"
      onChangeClass={vi.fn()}
      selectedSection="A"
      onChangeSection={vi.fn()}
      selectedSubject="Mathematics"
      onChangeSubject={vi.fn()}
      periodLabel="P1"
      onChangePeriodLabel={vi.fn()}
      activeClassTeacher="Mrs. Verma"
      isCurrentUserClassTeacher={false}
      classStudents={mockSnapshot.students}
      marksDraft={marks}
      onChangeMarksDraft={setMarks}
      existingSession={null}
      correctionReason={reason}
      onChangeCorrectionReason={setReason}
      overrideHoliday={false}
      onChangeOverrideHoliday={vi.fn()}
      saveError={null}
      savingMarks={false}
      canWrite={true}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(e);
      }}
    />
  );
}

describe("DailyAttendancePanel", () => {
  it("renders roster, bulk actions, live summary donut, quick actions, notes, and submits", () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);

    expect(screen.getByText("Students (2)")).toBeTruthy();
    expect(screen.getByText("STU0001")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    expect(screen.getByText("Attendance Summary")).toBeTruthy();
    expect(screen.getByText("Quick Actions")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();

    // Mark all absent via Quick Action -> summary updates to 0% Present
    fireEvent.click(screen.getByRole("button", { name: "Mark All Absent" }));
    expect(screen.getByText("0%")).toBeTruthy();

    // Reset back to Present
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("100%")).toBeTruthy();

    // Submit form
    fireEvent.click(screen.getByRole("button", { name: "Save Attendance" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
