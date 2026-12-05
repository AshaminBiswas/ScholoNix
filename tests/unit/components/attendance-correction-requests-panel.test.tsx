// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceCorrectionRequestsPanel } from "@/modules/attendance/components/attendance-correction-requests-panel";
import type { AttendanceCorrectionRequestRecord } from "@/modules/attendance/types";

const mockRequests: AttendanceCorrectionRequestRecord[] = [
  {
    id: "req-11111111",
    schoolId: "00000000-0000-0000-0000-000000000001",
    sessionId: "sess-1",
    studentId: "s1",
    studentName: "Aarav Sharma",
    className: "Class V",
    sectionName: "A",
    attendanceDate: "2026-12-05",
    previousStatus: "ABSENT",
    requestedStatus: "PRESENT",
    reason: "Student was present in class; marked absent by mistake.",
    requestedById: "u1",
    requestedByName: "Ms. Priya Sen",
    status: "PENDING",
    reviewedByName: null,
    reviewNote: null,
    createdAt: "2026-12-05T05:30:00.000Z",
    reviewedAt: null,
  },
];

describe("AttendanceCorrectionRequestsPanel", () => {
  it("renders 5 KPI cards, table, Request Details panel, and approves a request", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return {
          ok: true,
          json: async () => ({
            request: { ...mockRequests[0], status: "APPROVED", reviewedByName: "Principal" },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ requests: mockRequests }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const onApplied = vi.fn();
    render(
      <AttendanceCorrectionRequestsPanel
        sessions={[]}
        auditTrail={[]}
        canSubmitRequest={true}
        canApproveRequests={true}
        onCorrectionApplied={onApplied}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Request Details")).toBeTruthy();
    });
    expect(screen.getByText("Total Requests")).toBeTruthy();
    expect(screen.getByText("Avg. Resolution Time")).toBeTruthy();
    expect(screen.getByText("Student was present in class; marked absent by mistake.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(onApplied).toHaveBeenCalledTimes(1);
    });
  });
});
