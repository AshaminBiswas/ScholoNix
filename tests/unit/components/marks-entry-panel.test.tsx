// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MarksEntryPanel } from "@/modules/exams/components/marks-entry-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Demo Academy",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025 – 2026",
  terms: ["Term 1"],
  classes: [
    { className: "Class V", sections: ["A"], subjects: ["Mathematics"] },
  ],
  students: [
    {
      id: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX1001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
    },
    {
      id: "stu-2",
      studentName: "Isha Verma",
      admissionNumber: "SNX1002",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
    },
  ],
  exams: [
    {
      id: "exam-1",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Half Yearly Examination",
      examType: "TERM_EXAM",
      academicYear: "2025 – 2026",
      term: "Term 1",
      classScope: "ALL",
      startDate: "2025-09-01",
      endDate: "2025-09-15",
      description: null,
      status: "SCHEDULED",
      publishedAt: null,
      publishedByName: null,
      createdByName: "School Admin",
      createdAt: "2025-08-20T10:00:00Z",
      updatedAt: "2025-08-20T10:00:00Z",
    },
  ],
  papers: [
    {
      id: "paper-1",
      examId: "exam-1",
      className: "Class V",
      sectionName: "A",
      subjectName: "Mathematics",
      examDate: "2025-09-05",
      startTime: "09:00",
      endTime: "12:00",
      roomName: "Room 101",
      invigilatorName: "Ms. P. Das",
      maxMarks: 100,
      passingMarks: 33,
      sortOrder: 1,
    },
  ],
  marks: [
    {
      id: "m-1",
      examId: "exam-1",
      paperId: "paper-1",
      studentId: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX1001",
      className: "Class V",
      sectionName: "A",
      subjectName: "Mathematics",
      maxMarks: 100,
      passingMarks: 33,
      marksObtained: 92,
      isAbsent: false,
      remarks: null,
      updatedByName: "School Admin",
      updatedAt: "2025-09-10T10:00:00Z",
    },
  ],
  gradingScale: createDefaultGradingScale(),
  recentChanges: [],
  calculatedResultsByExam: {},
  studentHistory: [],
  selectedStudentId: null,
};

describe("MarksEntryPanel", () => {
  it("renders 6 KPIs, marks table, absent toggle, progress bar, and saves marks", () => {
    const onSaveMarks = vi.fn().mockResolvedValue(true);
    const onNavigateTab = vi.fn();
    const onErrorBanner = vi.fn();

    render(
      <MarksEntryPanel
        workspace={MOCK_WORKSPACE}
        selectedExamId="exam-1"
        onSelectExamId={vi.fn()}
        canWriteMarks={true}
        busy={false}
        onSaveMarks={onSaveMarks}
        onNavigateTab={onNavigateTab}
        onErrorBanner={onErrorBanner}
      />,
    );

    expect(screen.getByText("Total Students")).toBeTruthy();
    expect(screen.getByText("Marks Entered")).toBeTruthy();
    expect(screen.getByText("Class Average")).toBeTruthy();
    expect(screen.getByText("Marks Entry Progress")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    expect(screen.getByText("Isha Verma")).toBeTruthy();

    // Update marks for Isha Verma
    fireEvent.change(screen.getByLabelText("Marks for Isha Verma"), {
      target: { value: "84" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Marks/i }));
    expect(onSaveMarks).toHaveBeenCalledWith({
      examId: "exam-1",
      paperId: "paper-1",
      entries: [
        { studentId: "stu-1", marksObtained: 92, isAbsent: false, remarks: null },
        { studentId: "stu-2", marksObtained: 84, isAbsent: false, remarks: null },
      ],
    });
  });
});
