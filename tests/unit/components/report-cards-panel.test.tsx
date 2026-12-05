// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReportCardsPanel } from "@/modules/exams/components/report-cards-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Public School",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025 – 2026",
  terms: ["Half Yearly"],
  classes: [
    { className: "Class V", sections: ["A"], subjects: ["English", "Mathematics"] },
  ],
  students: [],
  exams: [
    {
      id: "exam-1",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Half Yearly Examination",
      examType: "TERM_EXAM",
      academicYear: "2025 – 2026",
      term: "Half Yearly",
      classScope: "ALL",
      startDate: "2025-09-01",
      endDate: "2025-09-15",
      description: null,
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
      subjectName: "English",
      examDate: "2025-09-02",
      startTime: "09:00",
      endTime: "12:00",
      roomName: "Hall A",
      invigilatorName: "Mr. S. Roy",
      maxMarks: 100,
      passingMarks: 33,
      sortOrder: 1,
    },
  ],
  marks: [],
  gradingScale: createDefaultGradingScale(),
  recentChanges: [],
  calculatedResultsByExam: {
    "exam-1": [
      {
        examId: "exam-1",
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX1001",
        className: "Class V",
        sectionName: "A",
        totalMaxMarks: 100,
        totalObtainedMarks: 92,
        percentage: 92,
        grade: "A+",
        gradePoint: 10,
        overallStatus: "PASS",
        subjectsCount: 1,
        evaluatedCount: 1,
        passedSubjects: 1,
        failedSubjects: 0,
        absentSubjects: 0,
        classRank: 1,
        subjects: [
          {
            paperId: "p1",
            subjectName: "English",
            examDate: "2025-09-02",
            maxMarks: 100,
            passingMarks: 33,
            marksObtained: 92,
            isAbsent: false,
            percentage: 92,
            grade: "A+",
            status: "PASS",
            remarks: null,
          },
        ],
      },
    ],
  },
  studentHistory: [],
  selectedStudentId: "stu-1",
};

describe("ReportCardsPanel", () => {
  it("renders 6 KPIs, generation table, live report card preview, template toggle, and PDF link", () => {
    const onGenerateFeedback = vi.fn();

    render(
      <ReportCardsPanel
        workspace={MOCK_WORKSPACE}
        selectedExamId="exam-1"
        onSelectExamId={vi.fn()}
        selectedStudentId="stu-1"
        onSelectStudentId={vi.fn()}
        onGenerateFeedback={onGenerateFeedback}
      />,
    );

    expect(screen.getByText("Total Students")).toBeTruthy();
    expect(screen.getByText("Report Cards Generated")).toBeTruthy();
    expect(screen.getByText("Pending Generation")).toBeTruthy();
    expect(screen.getByText("Pass Percentage")).toBeTruthy();
    expect(screen.getByText("Report Card Preview")).toBeTruthy();
    expect(screen.getAllByText("Aarav Sharma").length).toBeGreaterThanOrEqual(2);

    const pdfLink = screen.getByRole("link", { name: /Download Report Card PDF/i });
    expect(pdfLink.getAttribute("href")).toContain(
      "/api/school/exams/report-card/pdf?examId=exam-1&studentId=stu-1",
    );

    // Edit Template toggle
    fireEvent.click(screen.getByRole("button", { name: /Edit Template/i }));
    expect(screen.getByText("School Header")).toBeTruthy();

    // Generate Report Cards
    fireEvent.click(screen.getByRole("button", { name: /Generate Report Cards/i }));
    expect(onGenerateFeedback).toHaveBeenCalledWith("Generated report cards for 1 student(s).");
  });
});
