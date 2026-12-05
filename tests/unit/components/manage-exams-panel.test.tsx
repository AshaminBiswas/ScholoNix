// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ManageExamsPanel } from "@/modules/exams/components/manage-exams-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Demo Academy",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025 – 2026",
  terms: ["Term 1", "Term 2"],
  classes: [
    { className: "Class V", sections: ["A"], subjects: ["Mathematics", "Science"] },
  ],
  students: [],
  exams: [
    {
      id: "exam-1",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Annual Examination",
      examType: "FINAL_EXAM",
      academicYear: "2025 – 2026",
      term: "Term 2",
      classScope: "ALL",
      startDate: "2099-03-10",
      endDate: "2099-03-25",
      description: "Final examination of the academic year.",
      status: "SCHEDULED",
      publishedAt: null,
      publishedByName: null,
      createdByName: "School Admin",
      createdAt: "2025-11-01T10:00:00Z",
      updatedAt: "2025-11-01T10:00:00Z",
    },
    {
      id: "exam-2",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Half Yearly Examination",
      examType: "TERM_EXAM",
      academicYear: "2025 – 2026",
      term: "Term 1",
      classScope: "Class V",
      startDate: "2025-09-01",
      endDate: "2025-09-15",
      description: "Mid-term comprehensive exam.",
      status: "PUBLISHED",
      publishedAt: "2025-09-20T10:00:00Z",
      publishedByName: "School Admin",
      createdByName: "School Admin",
      createdAt: "2025-08-20T10:00:00Z",
      updatedAt: "2025-09-20T10:00:00Z",
    },
  ],
  papers: [
    {
      id: "p1",
      examId: "exam-1",
      className: "Class V",
      sectionName: "A",
      subjectName: "Mathematics",
      examDate: "2099-03-11",
      startTime: "09:00",
      endTime: "12:00",
      roomName: "Hall A",
      maxMarks: 100,
      passingMarks: 33,
      sortOrder: 1,
    },
  ],
  marks: [],
  gradingScale: createDefaultGradingScale(),
  recentChanges: [],
  calculatedResultsByExam: {},
  studentHistory: [],
  selectedStudentId: null,
};

describe("ManageExamsPanel", () => {
  it("renders KPIs, filters, exam table, Exam Details, Quick Actions, and supports edit/navigation", () => {
    const onCreateExam = vi.fn().mockResolvedValue(true);
    const onUpdateExam = vi.fn().mockResolvedValue(true);
    const onDeleteExams = vi.fn().mockResolvedValue(undefined);
    const onNavigateTab = vi.fn();

    render(
      <ManageExamsPanel
        workspace={MOCK_WORKSPACE}
        canManageStructure={true}
        canWriteMarks={true}
        busy={false}
        onCreateExam={onCreateExam}
        onUpdateExam={onUpdateExam}
        onDeleteExams={onDeleteExams}
        onNavigateTab={onNavigateTab}
      />,
    );

    expect(screen.getByText("Total Exams")).toBeTruthy();
    expect(screen.getByText("Exam Types")).toBeTruthy();
    expect(screen.getByText("Exam Details")).toBeTruthy();
    expect(screen.getAllByText("Annual Examination").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Half Yearly Examination")).toBeTruthy();

    // Filter by search
    fireEvent.change(screen.getByPlaceholderText(/Search exam by name or type/i), {
      target: { value: "Half Yearly" },
    });
    expect(screen.queryByText("Half Yearly Examination")).toBeTruthy();

    // Quick Action navigation
    fireEvent.click(screen.getByRole("button", { name: /Set Timetable/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("timetable", "exam-1");

    // Edit selected exam
    fireEvent.click(screen.getByTitle("Edit Selected Exam"));
    expect(screen.getByText("Edit Examination")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Update Exam/i }));
    expect(onUpdateExam).toHaveBeenCalledTimes(1);
  });
});
