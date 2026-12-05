// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ExamSettingsPanel } from "@/modules/exams/components/exam-settings-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";

describe("ExamSettingsPanel", () => {
  it("renders 6 KPIs, all 6 settings cards, Exam Types CRUD, and saves settings", () => {
    const onSaveSettings = vi.fn().mockResolvedValue(true);

    render(
      <ExamSettingsPanel
        examSettings={{
          allowTeacherMarksEntry: true,
          requireApprovalBeforePublish: true,
          lockMarksAfterPublish: true,
          showRankOnReportCard: true,
          showClassAverage: true,
          notifyParentsOnPublish: true,
        }}
        examTypes={[
          {
            id: "t1",
            name: "Unit Test",
            description: "Short assessment",
            weightage: 20,
            isActive: true,
            sortOrder: 1,
          },
        ]}
        gradingScale={createDefaultGradingScale()}
        canManageStructure={true}
        busy={false}
        onSaveSettings={onSaveSettings}
      />,
    );

    expect(screen.getByText("Setting Categories")).toBeTruthy();
    expect(screen.getByText("Configuration Status")).toBeTruthy();
    expect(screen.getByText("General Examination Settings")).toBeTruthy();
    expect(screen.getAllByText("Exam Types").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Marks & Validation Rules")).toBeTruthy();
    expect(screen.getByText("Report Card Settings")).toBeTruthy();
    expect(screen.getByText("Notifications")).toBeTruthy();

    // Add an Exam Type
    fireEvent.click(screen.getByRole("button", { name: /Add Exam Type/i }));
    fireEvent.change(screen.getByLabelText("Exam Type Name"), {
      target: { value: "Practical Exam" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Type" }));
    expect(screen.getAllByText("Practical Exam").length).toBeGreaterThanOrEqual(1);

    // Save Settings
    fireEvent.click(screen.getByRole("button", { name: /Save Settings/i }));
    expect(onSaveSettings).toHaveBeenCalledTimes(1);
    const payload = onSaveSettings.mock.calls[0]![0];
    expect(payload.examTypes).toHaveLength(2);
    expect(payload.extended.defaultMaxMarks).toBe(100);
  });
});
