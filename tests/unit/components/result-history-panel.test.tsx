// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ResultHistoryPanel } from "@/modules/exams/components/result-history-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Public School",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025 – 2026",
  terms: ["Annual"],
  classes: [
    { className: "Class V", sections: ["A"], subjects: ["English"] },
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
  ],
  exams: [
    {
      id: "exam-1",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Annual Examination",
      examType: "FINAL_EXAM",
      academicYear: "2025 – 2026",
      term: "Annual",
      classScope: "ALL",
      startDate: "2026-03-01",
      endDate: "2026-03-15",
      description: null,
      status: "PUBLISHED",
      publishedAt: "2026-03-20T10:00:00Z",
      publishedByName: "School Admin",
      createdByName: "School Admin",
      createdAt: "2026-02-01T10:00:00Z",
      updatedAt: "2026-03-20T10:00:00Z",
    },
  ],
  papers: [],
  marks: [],
  gradingScale: createDefaultGradingScale(),
  recentChanges: [
    {
      id: "c1",
      examId: "exam-1",
      paperId: "p1",
      subjectName: "English",
      studentId: "stu-1",
      studentName: "Aarav Sharma",
      previousMarks: 88,
      nextMarks: 92,
      previousAbsent: false,
      nextAbsent: false,
      changedByName: "School Admin",
      changedAt: "2026-03-18T10:00:00Z",
      reason: "Re-totaling correction",
    },
  ],
  calculatedResultsByExam: {
    "exam-1": [
      {
        examId: "exam-1",
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX1001",
        className: "Class V",
        sectionName: "A",
        totalMaxMarks: 600,
        totalObtainedMarks: 552,
        percentage: 92,
        grade: "A+",
        gradePoint: 10,
        overallStatus: "PASS",
        subjectsCount: 6,
        evaluatedCount: 6,
        passedSubjects: 6,
        failedSubjects: 0,
        absentSubjects: 0,
        classRank: 1,
        subjects: [],
      },
    ],
  },
  studentHistory: [],
  selectedStudentId: "stu-1",
};

describe("ResultHistoryPanel", () => {
  it("renders 6 KPIs, history table, summary chart, student timeline, and correction log", () => {
    const onNavigateTab = vi.fn();

    render(
      <ResultHistoryPanel
        workspace={MOCK_WORKSPACE}
        selectedStudentId="stu-1"
        onSelectStudentId={vi.fn()}
        onNavigateTab={onNavigateTab}
      />,
    );

    expect(screen.getByText("Published Results")).toBeTruthy();
    expect(screen.getByText("Total Result Records")).toBeTruthy();
    expect(screen.getByText("Result History Summary")).toBeTruthy();
    expect(screen.getByText("Student Result History")).toBeTruthy();
    expect(screen.getByText("Examination Timeline")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma")).toBeTruthy();

    // Open Correction Log
    fireEvent.click(screen.getByRole("button", { name: /Correction Log/i }));
    expect(screen.getByText(/Re-totaling correction/i)).toBeTruthy();

    // Navigate via View Result
    fireEvent.click(screen.getByRole("button", { name: /View Result/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("results", "exam-1");
  });
});
