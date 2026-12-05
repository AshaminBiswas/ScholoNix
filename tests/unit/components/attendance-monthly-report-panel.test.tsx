// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceMonthlyReportPanel } from "@/modules/attendance/components/attendance-monthly-report-panel";
import type { MonthlyAttendanceReportData } from "@/modules/attendance/types";

const mockReport: MonthlyAttendanceReportData = {
  month: "2026-12",
  className: "ALL",
  sectionName: "ALL",
  sessionsCount: 10,
  overallPresentPct: 90,
  rows: [
    {
      studentId: "s1",
      admissionNumber: "STU0001",
      studentName: "Aarav Sharma",
      rollNumber: "1",
      presentCount: 9,
      absentCount: 1,
      lateCount: 0,
      leaveCount: 0,
      halfDayCount: 0,
      excusedCount: 0,
      totalMarkedDays: 10,
      attendancePct: 90,
    },
    {
      studentId: "s2",
      admissionNumber: "STU0002",
      studentName: "Ananya Das",
      rollNumber: "2",
      presentCount: 6,
      absentCount: 4,
      lateCount: 0,
      leaveCount: 0,
      halfDayCount: 0,
      excusedCount: 0,
      totalMarkedDays: 10,
      attendancePct: 60,
    },
  ],
};

describe("AttendanceMonthlyReportPanel", () => {
  it("renders KPI strip, charts, insights, defaulter filtering, and custom report generator", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ report: mockReport }),
      })),
    );

    render(
      <AttendanceMonthlyReportPanel
        availableClasses={[{ name: "Class V", sections: ["A"] }]}
        canExport={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    });

    expect(screen.getByText("Attendance Trend (This Month)")).toBeTruthy();
    expect(screen.getByText("Attendance Distribution")).toBeTruthy();
    expect(screen.getByText("Key Insights")).toBeTruthy();
    expect(screen.getByText("Generate Custom Report")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Defaulter Report" }));
    expect(screen.queryByText("Aarav Sharma")).toBeNull();
    expect(screen.getByText("Ananya Das")).toBeTruthy();
  });
});
