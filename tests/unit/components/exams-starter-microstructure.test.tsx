// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  calculateExamResultsForExam,
  createDefaultGradingScale,
  validateGradingBands,
} from "@/modules/exams/calculator";
import { ExamsPlanMicroStrip } from "@/modules/exams/components/exams-plan-micro-strip";
import { ExamsManagementWorkspace } from "@/modules/exams/components/exams-management-workspace";
import { StudentPortalView } from "@/modules/school/components/portals/student-portal-view";
import type { ExamsWorkspaceSnapshot } from "@/modules/exams/types";
import type { StudentPortalPayload } from "@/modules/school/portals";

function buildWorkspaceSnapshot(): ExamsWorkspaceSnapshot {
  const scale = createDefaultGradingScale("Principal Rao");
  const papers = [
    {
      id: "paper-math",
      examId: "exam-1",
      className: "Class V",
      sectionName: "ALL",
      subjectName: "Mathematics",
      examDate: "2026-09-15",
      startTime: "09:00",
      endTime: "12:00",
      roomName: "Hall A",
      maxMarks: 100,
      passingMarks: 33,
      sortOrder: 1,
    },
  ];
  const marks = [
    {
      id: "mark-1",
      examId: "exam-1",
      paperId: "paper-math",
      studentId: "stu-1",
      studentName: "Aarav Learner",
      admissionNumber: "ADM-2026-001",
      className: "Class V",
      sectionName: "A",
      subjectName: "Mathematics",
      maxMarks: 100,
      passingMarks: 33,
      marksObtained: 91,
      isAbsent: false,
      remarks: "Consistent accuracy",
      updatedByName: "Ms. Verma",
      updatedAt: "2026-09-16T10:00:00.000Z",
    },
  ];
  const students = [
    {
      id: "stu-1",
      studentName: "Aarav Learner",
      admissionNumber: "ADM-2026-001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2026 – 2027",
    },
  ];
  const calculated = calculateExamResultsForExam({
    examId: "exam-1",
    papers,
    marks,
    students,
    gradingScale: scale,
  });

  return {
    schoolId: "sch-1",
    schoolName: "Green Valley Public School",
    schoolSlug: "green-valley",
    currentAcademicYear: "2026 – 2027",
    terms: ["Mid-Term", "Final Term"],
    classes: [{ className: "Class V", sections: ["A"], subjects: ["Mathematics", "Science"] }],
    students,
    exams: [
      {
        id: "exam-1",
        schoolId: "sch-1",
        title: "Mid-Term 2026",
        academicYear: "2026 – 2027",
        term: "Mid-Term",
        classScope: "Class V",
        startDate: "2026-09-14",
        endDate: "2026-09-22",
        description: null,
        status: "PUBLISHED",
        publishedAt: "2026-09-23T12:00:00.000Z",
        publishedByName: "Principal Rao",
        createdByName: "Principal Rao",
        createdAt: "2026-09-01T10:00:00.000Z",
        updatedAt: "2026-09-23T12:00:00.000Z",
      },
    ],
    papers,
    marks,
    gradingScale: scale,
    recentChanges: [],
    calculatedResultsByExam: { "exam-1": calculated },
    studentHistory: [
      {
        examId: "exam-1",
        examTitle: "Mid-Term 2026",
        academicYear: "2026 – 2027",
        term: "Mid-Term",
        publishedAt: "2026-09-23T12:00:00.000Z",
        totalMaxMarks: 100,
        totalObtainedMarks: 91,
        percentage: 91,
        grade: "A+",
        overallStatus: "PASS",
        classRank: 1,
        subjects: calculated[0]!.subjects,
      },
    ],
    selectedStudentId: "stu-1",
  };
}

describe("Starter Plan 5: Examinations & Results Micro-Structure UI & Calculator", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("handles rounding, absent failure, tie competition rankings, and overlapping grade band rejection", () => {
    const scale = createDefaultGradingScale();
    const err = validateGradingBands([
      { id: "1", grade: "A", minPercentage: 80, maxPercentage: 100, gradePoint: 9, remark: "High", isPassing: true },
      { id: "2", grade: "B", minPercentage: 60, maxPercentage: 82, gradePoint: 7, remark: "Overlap", isPassing: true },
    ]);
    expect(err).toContain("overlap");

    const results = calculateExamResultsForExam({
      examId: "e1",
      papers: [
        {
          id: "p1",
          examId: "e1",
          className: "Class V",
          sectionName: "ALL",
          subjectName: "Math",
          examDate: "2026-09-15",
          startTime: "09:00",
          endTime: "12:00",
          roomName: null,
          maxMarks: 100,
          passingMarks: 33,
          sortOrder: 1,
        },
      ],
      marks: [
        {
          id: "m1", examId: "e1", paperId: "p1", studentId: "s1", studentName: "Riya",
          admissionNumber: "1", className: "Class V", sectionName: "A", subjectName: "Math",
          maxMarks: 100, passingMarks: 33, marksObtained: 90, isAbsent: false, remarks: null,
          updatedByName: "T", updatedAt: "",
        },
        {
          id: "m2", examId: "e1", paperId: "p1", studentId: "s2", studentName: "Dev",
          admissionNumber: "2", className: "Class V", sectionName: "A", subjectName: "Math",
          maxMarks: 100, passingMarks: 33, marksObtained: 90, isAbsent: false, remarks: null,
          updatedByName: "T", updatedAt: "",
        },
        {
          id: "m3", examId: "e1", paperId: "p1", studentId: "s3", studentName: "Neha",
          admissionNumber: "3", className: "Class V", sectionName: "A", subjectName: "Math",
          maxMarks: 100, passingMarks: 33, marksObtained: null, isAbsent: true, remarks: null,
          updatedByName: "T", updatedAt: "",
        },
      ],
      students: [
        { id: "s1", studentName: "Riya", admissionNumber: "1", className: "Class V", sectionName: "A", academicYear: "2026" },
        { id: "s2", studentName: "Dev", admissionNumber: "2", className: "Class V", sectionName: "A", academicYear: "2026" },
        { id: "s3", studentName: "Neha", admissionNumber: "3", className: "Class V", sectionName: "A", academicYear: "2026" },
      ],
      gradingScale: scale,
    });

    const r1 = results.find((r) => r.studentId === "s1")!;
    const r2 = results.find((r) => r.studentId === "s2")!;
    const r3 = results.find((r) => r.studentId === "s3")!;
    expect(r1.classRank).toBe(1);
    expect(r2.classRank).toBe(1);
    expect(r3.classRank).toBe(3);
    expect(r3.overallStatus).toBe("FAIL");
    expect(r3.absentSubjects).toBe(1);
  });

  it("renders ExamsPlanMicroStrip with light/dark classes and switches tabs", () => {
    const onSelectTab = vi.fn();
    const { container } = render(
      <ExamsPlanMicroStrip
        planTier="Starter"
        examsCount={2}
        papersCount={6}
        publishedCount={1}
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText(/Starter Plan Module/i)).toBeTruthy();
    expect(container.innerHTML).toContain("dark:from-[#0F172A]");
    fireEvent.click(screen.getByRole("button", { name: /Report Card PDF/i }));
    expect(onSelectTab).toHaveBeenCalledWith("report-cards");
  });

  it("renders ExamsManagementWorkspace across Timetable, Results History, Grading Scale, and Report Cards PDF", () => {
    const snap = buildWorkspaceSnapshot();
    render(
      <ExamsManagementWorkspace
        initialWorkspace={snap}
        actorRole="SCHOOL_ADMIN"
        planTier="Starter"
        initialTab="timetable"
      />,
    );

    expect(screen.getAllByText(/Exam Timetable/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Mathematics").length).toBeGreaterThanOrEqual(1);

    // Switch to Results & Publishing view inside 2. Marks & Results
    fireEvent.click(screen.getByRole("tab", { name: /2\. Marks & Results/i }));
    fireEvent.click(screen.getByRole("button", { name: "Results & Publishing" }));
    expect(screen.getByText("Calculated Results & Class Rankings")).toBeTruthy();
    expect(screen.getByText("Student Published Result History")).toBeTruthy();

    // Switch to Grading Scale view inside 3. Grading & Settings
    fireEvent.click(screen.getByRole("tab", { name: /3\. Grading & Settings/i }));
    fireEvent.click(screen.getByRole("button", { name: "Grading Scale" }));
    expect(screen.getByText(/Grade Configuration/i)).toBeTruthy();

    // Switch to Report Cards view inside 2. Marks & Results
    fireEvent.click(screen.getByRole("tab", { name: /2\. Marks & Results/i }));
    fireEvent.click(screen.getByRole("button", { name: "Report Cards" }));
    const pdfLink = screen.getByRole("link", { name: /Download Report Card PDF/i });
    expect(pdfLink.getAttribute("href")).toContain(
      "/api/school/exams/report-card/pdf?examId=exam-1&studentId=stu-1",
    );
  });

  it("renders Report Card PDF download link in StudentPortalView when published exam results exist", () => {
    const payload: StudentPortalPayload = {
      linked: true,
      isPreviewMode: false,
      student: {
        id: "stu-1",
        studentName: "Aarav Learner",
        admissionNumber: "ADM-2026-001",
        currentGrade: "Class V",
        currentSection: "A",
        currentAcademicYear: "2026 – 2027",
        currentRollNumber: "12",
        status: "ACTIVE",
        guardianName: "Rajesh Learner",
        guardianPhone: "+919000012345",
      },
      attendanceSummary: {
        presentDays: 19,
        absentDays: 1,
        lateDays: 0,
        leaveDays: 0,
        attendancePct: 95,
        recent: [],
      },
      subjects: [],
      homework: [],
      examResults: [
        {
          id: "res-1",
          term: "Mid-Term",
          subject: "Mathematics",
          marksObtained: 91,
          maxMarks: 100,
          grade: "A+",
        },
      ],
      feeSummary: {
        totalFeePaise: 0,
        concessionPaise: 0,
        paidPaise: 0,
        outstandingPaise: 0,
        recentReceipts: [],
      },
      notices: [],
    };

    render(<StudentPortalView schoolSlug="green-valley" data={payload} />);

    const downloadLink = screen.getByRole("link", { name: /Report Card PDF/i });
    expect(downloadLink.getAttribute("href")).toContain(
      "/api/school/exams/report-card/pdf?studentId=stu-1&term=Mid-Term",
    );
  });
});
