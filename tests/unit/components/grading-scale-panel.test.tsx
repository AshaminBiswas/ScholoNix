// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GradingScalePanel } from "@/modules/exams/components/grading-scale-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";

describe("GradingScalePanel", () => {
  it("renders KPIs, grade table, preview, settings, calculation rules, and saves changes", () => {
    const onSaveGradingScale = vi.fn().mockResolvedValue(true);
    const onErrorBanner = vi.fn();

    render(
      <GradingScalePanel
        gradingScale={createDefaultGradingScale()}
        canManageStructure={true}
        busy={false}
        onSaveGradingScale={onSaveGradingScale}
        onErrorBanner={onErrorBanner}
      />,
    );

    expect(screen.getByText("Total Grades")).toBeTruthy();
    expect(screen.getByText("Passing Criteria")).toBeTruthy();
    expect(screen.getByText("Highest Grade Point")).toBeTruthy();
    expect(screen.getByText("Grading Scale Preview")).toBeTruthy();
    expect(screen.getByText("Grading Settings")).toBeTruthy();
    expect(screen.getByText("Result Calculation Rules")).toBeTruthy();

    // Toggle a calculation rule
    const gpaToggle = screen.getByRole("switch", {
      name: /Calculate grade point \(GPA\)/i,
    });
    fireEvent.click(gpaToggle);

    // Save
    fireEvent.click(screen.getByRole("button", { name: /Save Grading Scale/i }));
    expect(onSaveGradingScale).toHaveBeenCalledTimes(1);
    const arg = onSaveGradingScale.mock.calls[0]![0];
    expect(arg.settings.calculateGpa).toBe(false);
  });
});
