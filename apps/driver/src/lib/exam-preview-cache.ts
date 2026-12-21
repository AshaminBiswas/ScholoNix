import type { QueryClient } from "@tanstack/react-query";
import type {
  ExamSubmissionExamOption,
  ExamSubmissionSource,
  TeacherPortalPayload,
} from "@scholonix/mobile-shared";

export function resolveCachedExamPreview(
  queryClient: QueryClient,
  token: string | null,
  selectedExamId?: string,
  selectedExamSource?: ExamSubmissionSource,
): {
  selectedExam: ExamSubmissionExamOption | null;
  availableExams: ExamSubmissionExamOption[];
} {
  if (!token) {
    return { selectedExam: null, availableExams: [] };
  }

  const portal = queryClient.getQueryData<TeacherPortalPayload>(["teacher-portal", token]);
  if (!portal) {
    return { selectedExam: null, availableExams: [] };
  }

  const availableExams: ExamSubmissionExamOption[] = [
    ...(portal.mockExams ?? []).map(
      (m): ExamSubmissionExamOption => ({
        id: m.id,
        source: "mock",
        examId: m.id,
        paperId: null,
        title: m.title,
        subjectName: m.subjectName,
        className: m.className,
        sectionName: m.sectionName,
        examType: m.examType?.trim() || "Mock Exam",
        status: m.status,
        scheduledDate: m.scheduledDate,
        startTime: m.startTime ?? null,
        endTime: m.endTime ?? null,
        totalMarks: m.totalMarks,
        passingMarks: m.passingMarks,
        totalQuestions: m.questions.length,
        acceptingSubmissions: m.status === "PUBLISHED",
      }),
    ),
    ...(portal.assignedExamPapers ?? []).map(
      (p): ExamSubmissionExamOption => ({
        id: p.paperId || p.examId,
        source: "paper",
        examId: p.examId,
        paperId: p.paperId,
        title: p.examTitle,
        subjectName: p.subjectName,
        className: p.className,
        sectionName: p.sectionName,
        examType: p.examTypeLabel?.trim() || p.examType?.trim() || p.term?.trim() || "Exam Paper",
        status: p.paperStatus || p.examStatus || "PUBLISHED",
        scheduledDate: p.examDate || new Date().toISOString().slice(0, 10),
        startTime: p.startTime ?? null,
        endTime: p.endTime ?? null,
        totalMarks: p.maxMarks,
        passingMarks: p.passingMarks ?? Math.round(p.maxMarks * 0.35),
        totalQuestions: 0,
        acceptingSubmissions: (p.paperStatus || p.examStatus) !== "COMPLETED",
      }),
    ),
  ];

  if (availableExams.length === 0) {
    return { selectedExam: null, availableExams: [] };
  }

  const matched =
    (selectedExamId
      ? availableExams.find(
          (item) =>
            (item.id === selectedExamId || item.examId === selectedExamId || item.paperId === selectedExamId) &&
            (!selectedExamSource || item.source === selectedExamSource),
        )
      : undefined) ?? availableExams[0];

  return {
    selectedExam: matched ?? null,
    availableExams,
  };
}
