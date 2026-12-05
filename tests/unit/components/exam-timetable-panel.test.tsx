// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ExamTimetablePanel } from "@/modules/exams/components/exam-timetable-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Demo Academy",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025 – 2026",
  terms: ["Term 1", "Term 2"],
  classes: [
    { className: "Class V", sections: ["A", "B"], subjects: ["English", "Mathematics"] },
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
      startDate: "2026-03-10",
      endDate: "2026-03-24",
      description: null,
      status: "DRAFT",
      publishedAt: null,
      publishedByName: null,
      createdByName: "School Admin",
      createdAt: "2025-11-01T10:00:00Z",
      updatedAt: "2025-11-01T10:00:00Z",
    },
  ],
  papers: [
    {
      id: "p1",
      examId: "exam-1",
      className: "Class V",
      sectionName: "A",
      subjectName: "English",
      examDate: "2026-03-10",
      startTime: "09:00",
      endTime: "11:00",
      roomName: "Room 101",
      invigilatorName: "Mr. S. Roy",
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

describe("ExamTimetablePanel", () => {
  it("renders KPIs, timetable table with invigilator, Date/Subject Wise view, details, and quick actions", () => {
    const onSelectExamId = vi.fn();
    const onUpsertPaper = vi.fn().mockResolvedValue(true);
    const onDeletePaper = vi.fn().mockResolvedValue(undefined);
    const onPublishTimetable = vi.fn().mockResolvedValue(undefined);
    const onCopyTimetable = vi.fn().mockResolvedValue(true);

    render(
      <ExamTimetablePanel
        workspace={MOCK_WORKSPACE}
        selectedExamId="exam-1"
        onSelectExamId={onSelectExamId}
        canManageStructure={true}
        busy={false}
        onUpsertPaper={onUpsertPaper}
        onDeletePaper={onDeletePaper}
        onPublishTimetable={onPublishTimetable}
        onCopyTimetable={onCopyTimetable}
      />,
    );

    expect(screen.getByText("Total Exams")).toBeTruthy();
    expect(screen.getByText("Total Schedules")).toBeTruthy();
    expect(screen.getByText("Avg. Exam Duration")).toBeTruthy();
    expect(screen.getByText("Mr. S. Roy")).toBeTruthy();
    expect(screen.getByText("Room 101")).toBeTruthy();
    expect(screen.getByText("Timetable Details")).toBeTruthy();
    expect(screen.getByText("Timetable View")).toBeTruthy();

    // Switch view mode
    fireEvent.click(screen.getByRole("button", { name: "Subject Wise" }));

    // Publish Timetable quick action
    fireEvent.click(screen.getByRole("button", { name: /Publish Timetable/i }));
    expect(onPublishTimetable).toHaveBeenCalledWith("exam-1");

    // Open Create Timetable form and submit
    fireEvent.click(screen.getByRole("button", { name: /Create Timetable/i }));
    fireEvent.change(screen.getByLabelText("Invigilator"), {
      target: { value: "Ms. P. Das" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Paper/i }));
    expect(onUpsertPaper).toHaveBeenCalledTimes(1);
  });
});
