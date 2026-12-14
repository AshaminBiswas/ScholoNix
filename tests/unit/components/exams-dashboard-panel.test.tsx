// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ExamsDashboardPanel } from "@/modules/exams/components/exams-dashboard-panel";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";

const MOCK_WORKSPACE: ExamsWorkspaceSnapshot = {
  schoolId: "00000000-0000-4000-8000-000000000001",
  schoolName: "ScholoNix Demo Academy",
  schoolSlug: "demo-academy",
  currentAcademicYear: "2025-2026",
  terms: ["Term 1", "Term 2"],
  classes: [
    { className: "Class V", sections: ["A"], subjects: ["Mathematics", "Science"] },
  ],
  students: [
    {
      id: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "STU0001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025-2026",
    },
    {
      id: "stu-2",
      studentName: "Ananya Das",
      admissionNumber: "STU0002",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025-2026",
    },
  ],
  exams: [
    {
      id: "exam-1",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Half Yearly Examination",
      examType: "TERM_EXAM",
      academicYear: "2025-2026",
      term: "Term 1",
      classScope: "Class V",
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
    {
      id: "exam-2",
      schoolId: "00000000-0000-4000-8000-000000000001",
      title: "Annual Examination",
      examType: "FINAL_EXAM",
      academicYear: "2025-2026",
      term: "Term 2",
      classScope: "ALL",
      startDate: "2099-03-10",
      endDate: "2099-03-25",
      description: null,
      status: "SCHEDULED",
      publishedAt: null,
      publishedByName: null,
      createdByName: "School Admin",
      createdAt: "2025-11-01T10:00:00Z",
      updatedAt: "2025-11-01T10:00:00Z",
    },
  ],
  papers: [
    {
      id: "paper-1",
      examId: "exam-1",
      className: "Class V",
      sectionName: "A",
      subjectName: "Mathematics",
      examDate: "2025-09-02",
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
  calculatedResultsByExam: {
    "exam-1": [
      {
        examId: "exam-1",
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "STU0001",
        className: "Class V",
        sectionName: "A",
        totalMaxMarks: 100,
        totalObtainedMarks: 94,
        percentage: 94,
        grade: "A+",
        gradePoint: 10,
        overallStatus: "PASS",
        subjectsCount: 1,
        evaluatedCount: 1,
        passedSubjects: 1,
        failedSubjects: 0,
        absentSubjects: 0,
        classRank: 1,
        subjects: [],
      },
      {
        examId: "exam-1",
        studentId: "stu-2",
        studentName: "Ananya Das",
        admissionNumber: "STU0002",
        className: "Class V",
        sectionName: "A",
        totalMaxMarks: 100,
        totalObtainedMarks: 28,
        percentage: 28,
        grade: "F",
        gradePoint: 0,
        overallStatus: "FAIL",
        subjectsCount: 1,
        evaluatedCount: 1,
        passedSubjects: 0,
        failedSubjects: 1,
        absentSubjects: 0,
        classRank: 2,
        subjects: [],
      },
    ],
  },
  studentHistory: [],
  selectedStudentId: "stu-1",
};

describe("ExamsDashboardPanel", () => {
  it("renders all 5 KPIs, charts, schedules, quick actions, and recent exams", () => {
    const onNavigateTab = vi.fn();

    render(
      <ExamsDashboardPanel
        workspace={MOCK_WORKSPACE}
        canManageStructure={true}
        canWriteMarks={true}
        onNavigateTab={onNavigateTab}
      />,
    );

    expect(screen.getByText("Total Exams")).toBeTruthy();
    expect(screen.getByText("Ongoing Exams")).toBeTruthy();
    expect(screen.getByText("Upcoming Exam")).toBeTruthy();
    expect(screen.getByText("Completed Exam")).toBeTruthy();
    expect(screen.getByText("Total Students")).toBeTruthy();

    expect(screen.getByText(/Result Overview/)).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Exam Schedule/)).toBeTruthy();
    expect(screen.getByText("Quick Actions")).toBeTruthy();
    expect(screen.getByText("Exam Performance Trend")).toBeTruthy();
    expect(screen.getByText(/Grade Distribution/)).toBeTruthy();
    expect(screen.getByText("Class-wise Result Summary")).toBeTruthy();
    expect(screen.getByText("Recent Exams")).toBeTruthy();
    expect(screen.getByText("Half Yearly Examination")).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: /Create Exam/i })[0]!);
    expect(onNavigateTab).toHaveBeenCalledWith("manage", { openCreate: true });

    fireEvent.click(screen.getByRole("button", { name: /Set Timetable/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("timetable");
  });
});
