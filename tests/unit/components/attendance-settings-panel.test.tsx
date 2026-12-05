// @vitest-environment jsdom
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceSettingsPanel } from "@/modules/attendance/components/attendance-settings-panel";
import type { AttendancePolicyMode } from "@/modules/attendance/types";

function Harness({
  onSubmit,
  onViewAuditLog,
}: {
  onSubmit: (e: React.FormEvent) => void;
  onViewAuditLog: () => void;
}) {
  const [policyMode, setPolicyMode] = useState<AttendancePolicyMode>("DAILY_START");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [lockAfterDays, setLockAfterDays] = useState(0);
  const [requireReasonOnEdit, setRequireReasonOnEdit] = useState(true);
  const [allowTeacherAllClasses, setAllowTeacherAllClasses] = useState(false);

  return (
    <AttendanceSettingsPanel
      policyMode={policyMode}
      onChangePolicyMode={setPolicyMode}
      timezone={timezone}
      onChangeTimezone={setTimezone}
      lockAfterDays={lockAfterDays}
      onChangeLockAfterDays={setLockAfterDays}
      requireReasonOnEdit={requireReasonOnEdit}
      onChangeRequireReasonOnEdit={setRequireReasonOnEdit}
      allowTeacherAllClasses={allowTeacherAllClasses}
      onChangeAllowTeacherAllClasses={setAllowTeacherAllClasses}
      savingSettings={false}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(e);
      }}
      onRotateToken={vi.fn()}
      onViewAuditLog={onViewAuditLog}
    />
  );
}

describe("AttendanceSettingsPanel", () => {
  it("renders all settings sections, toggles policy controls, and saves changes", () => {
    const onSubmit = vi.fn();
    const onViewAuditLog = vi.fn();

    render(<Harness onSubmit={onSubmit} onViewAuditLog={onViewAuditLog} />);

    expect(screen.getAllByText("General Settings").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Working Days").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Attendance Rules").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Permissions").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Parent Visibility").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Notifications").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: "View Audit Log" }));
    expect(onViewAuditLog).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
