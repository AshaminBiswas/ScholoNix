// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TeacherPortalView } from "@/modules/school/components/portals/teacher-portal-view";
import type { TeacherPortalPayload } from "@/modules/school/portals";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function buildTeacherPayload(): TeacherPortalPayload {
  return {
    linked: true,
    isPreviewMode: false,
    schoolInfo: {
      name: "Sunrise Public School",
      code: "SPS-01",
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
    },
    teacher: {
      id: "tch-1",
      employeeCode: "EMP-PHY-101",
      fullName: "Dr. Kavita Iyer",
      email: "kavita@scholonix.example",
      phone: "+919811122334",
      department: "Science",
      designation: "Senior PGT Physics",
      weeklyLoadPeriods: 22,
      subjects: ["Physics"],
      assignedClasses: ["Class V"],
    },
    classAssignments: [
      {
        id: "alloc-1",
        className: "Class V",
        sectionName: "A",
        subjectName: "Physics",
        academicYear: "2026 – 2027",
        weeklyPeriods: 6,
        isClassTeacher: true,
      },
    ],
    linkedStudents: [],
    rosterStudents: [
      {
        id: "stu-1",
        studentId: "11111111-1111-4111-8111-111111111111",
        admissionNumber: "ADM-2026-01",
        studentName: "Rohan Mehta",
        className: "Class V",
        sectionName: "A",
        rollNumber: "101",
        guardianName: "Sanjay Mehta",
        guardianPhone: "+919000011111",
        subjectName: "Physics",
        isClassTeacher: true,
      },
      {
        id: "stu-2",
        studentId: "22222222-2222-4222-8222-222222222222",
        admissionNumber: "ADM-2026-02",
        studentName: "Sneha Nair",
        className: "Class V",
        sectionName: "A",
        rollNumber: "102",
        guardianName: "Meera Nair",
        guardianPhone: "+919000022222",
        subjectName: "Physics",
        isClassTeacher: true,
      },
    ],
    linkedGuardians: [
      {
        id: "g-1",
        guardianId: "guard-1",
        guardianName: "Sanjay Mehta",
        phone: "+919000011111",
        relationType: "Father",
        canCommunicate: true,
      },
    ],
    upcomingEvents: [
      {
        id: "ev-1",
        title: "Science Symposium",
        eventType: "ACADEMIC",
        startDate: "2026-12-18T00:00:00.000Z",
        startTime: "10:00",
        endTime: "12:00",
        venue: "Main Auditorium",
        description: "Department showcase",
        classScope: "ALL",
      },
    ],
    timetableSlots: [
      {
        id: "slot-1",
        className: "Class V",
        sectionName: "A",
        dayOfWeek: "MON",
        periodNumber: 2,
        startTime: "09:15",
        endTime: "10:00",
        subjectName: "Physics",
        roomNumber: "Lab 2",
      },
    ],
    attendanceDate: "2026-12-02",
    todayAttendanceSessions: [],
    assignedExamPapers: [
      {
        examId: "exam-1",
        examTitle: "Mid-Term Assessment",
        examStatus: "SCHEDULED",
        term: "Term 1",
        academicYear: "2026 – 2027",
        paperId: "paper-1",
        className: "Class V",
        sectionName: "A",
        subjectName: "Physics",
        examDate: "2026-12-15",
        startTime: "09:00",
        endTime: "11:00",
        maxMarks: 100,
        passingMarks: 35,
      },
    ],
    existingExamMarks: [],
    notices: [
      {
        id: "notice-1",
        title: "Faculty Meeting",
        body: "All subject teachers meet in Staff Room at 3:30 PM.",
        date: "2026-12-02T08:00:00.000Z",
        type: "ACADEMIC",
      },
    ],
    notifications: [
      {
        id: "notif-1",
        title: "Timetable Published",
        message: "Term 1 personal timetable is live.",
        category: "TIMETABLE",
        createdAt: "2026-12-02T07:00:00.000Z",
        isRead: false,
      },
    ],
    leaveRequests: [],
  };
}

describe("Starter Plan 9: Teacher Portal Core Micro-Structure & Light/Dark UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders redesigned workspace shell, KPI dashboard, roster search, and canonical Light/Dark theme classes", () => {
    const { container } = render(
      <TeacherPortalView schoolSlug="sunrise" data={buildTeacherPayload()} />,
    );

    expect(screen.getAllByText(/Sunrise Public School/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Dr. Kavita Iyer").length).toBeGreaterThan(0);
    expect(screen.getByText("Science Symposium")).toBeTruthy();

    // Navigate to Classes & Roster section via workspace sidebar
    fireEvent.click(screen.getAllByRole("button", { name: /Classes & Roster/i })[0]!);
    expect(screen.getByText("Rohan Mehta")).toBeTruthy();
    expect(screen.getByText("Sneha Nair")).toBeTruthy();

    // Filter student roster search
    fireEvent.change(screen.getByLabelText("Search roster students"), {
      target: { value: "Sneha" },
    });
    expect(screen.queryByText("Rohan Mehta")).toBeNull();
    expect(screen.getByText("Sneha Nair")).toBeTruthy();

    // Verify canonical dual Light/Dark mode tokens across surface, border, and text elements
    const html = container.innerHTML;
    expect(html).toContain("dark:bg-[#111827]");
    expect(html).toContain("dark:bg-[#0B0F24]");
    expect(html).toContain("dark:border-[#2E2A69]");
    expect(html).toContain("dark:text-[#F8FAFC]");
  });

  it("supports daily & weekly classes, mock exams, question papers, attendance, exam marks, and leave requests", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (body.action === "LOG_DAILY_CLASS") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            dailyClassLog: {
              id: "dlog-1",
              schoolId: "sch-1",
              teacherId: "tch-1",
              teacherName: "Dr. Kavita Iyer",
              sessionDate: body.sessionDate,
              periodNumber: body.periodNumber,
              className: body.className,
              sectionName: body.sectionName,
              subjectName: body.subjectName,
              topicTaught: body.topicTaught,
              summary: body.summary ?? null,
              homeworkNote: body.homeworkNote ?? null,
              createdAt: "2026-12-02T10:00:00.000Z",
              updatedAt: "2026-12-02T10:00:00.000Z",
            },
          }),
        } as Response;
      }
      if (body.action === "SAVE_MOCK_EXAM") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            mockExam: {
              id: "mock-1",
              schoolId: "sch-1",
              teacherId: "tch-1",
              teacherName: "Dr. Kavita Iyer",
              title: body.title,
              className: body.className,
              sectionName: body.sectionName,
              subjectName: body.subjectName,
              scheduledDate: body.scheduledDate,
              durationMinutes: body.durationMinutes,
              totalMarks: body.totalMarks,
              passingMarks: body.passingMarks,
              instructions: body.instructions ?? null,
              status: body.status,
              questions: (body.questions ?? []).map(
                (q: Record<string, unknown>, idx: number) => ({
                  id: `mq-${idx + 1}`,
                  ...q,
                }),
              ),
              marks: [],
              createdAt: "2026-12-02T10:00:00.000Z",
              updatedAt: "2026-12-02T10:00:00.000Z",
            },
          }),
        } as Response;
      }
      if (body.action === "SAVE_QUESTION_PAPER") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            questionPaper: {
              id: "qp-1",
              schoolId: "sch-1",
              teacherId: "tch-1",
              teacherName: "Dr. Kavita Iyer",
              examId: body.examId ?? null,
              paperId: body.paperId ?? null,
              title: body.title,
              term: body.term,
              academicYear: body.academicYear,
              className: body.className,
              sectionName: body.sectionName,
              subjectName: body.subjectName,
              durationMinutes: body.durationMinutes,
              maxMarks: body.maxMarks,
              instructions: body.instructions ?? null,
              status: body.status,
              sections: (body.sections ?? []).map(
                (sec: Record<string, unknown>, sIdx: number) => ({
                  id: `sec-${sIdx + 1}`,
                  ...sec,
                }),
              ),
              createdAt: "2026-12-02T10:00:00.000Z",
              updatedAt: "2026-12-02T10:00:00.000Z",
            },
          }),
        } as Response;
      }
      if (body.action === "SUBMIT_LEAVE_REQUEST") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            leaveRequest: {
              id: "leave-1",
              schoolId: "sch-1",
              teacherId: "tch-1",
              teacherName: "Dr. Kavita Iyer",
              requesterUserId: "u-1",
              leaveType: body.leaveType,
              fromDate: body.fromDate,
              toDate: body.toDate,
              daysCount: 1,
              reason: body.reason,
              status: "PENDING",
              reviewerNote: null,
              createdAt: "2026-12-02T10:00:00.000Z",
              updatedAt: "2026-12-02T10:00:00.000Z",
            },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true }),
      } as Response;
    });

    render(<TeacherPortalView schoolSlug="sunrise" data={buildTeacherPayload()} />);

    // 1. Daily Classes session logging
    fireEvent.click(screen.getAllByRole("button", { name: /Daily Classes/i })[0]!);
    fireEvent.change(screen.getByLabelText("Topic Taught"), {
      target: { value: "Chapter 1: Kinematics & Motion" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Daily Class Log/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain("LOG_DAILY_CLASS");

    // 2. Weekly Classes Timetable
    fireEvent.click(screen.getAllByRole("button", { name: /Weekly Classes/i })[0]!);
    expect(screen.getByText("Weekly Classes Timetable")).toBeTruthy();
    expect(screen.getAllByText(/Lab 2/).length).toBeGreaterThan(0);

    // 3. Mock Exams Builder
    fireEvent.click(screen.getAllByRole("button", { name: /Mock Exams/i })[0]!);
    fireEvent.change(screen.getByLabelText("Mock Exam Title"), {
      target: { value: "Unit 2 Kinematics Mock" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter question prompt..."), {
      target: { value: "State Newton's second law of motion." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Mock Exam/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(String(fetchMock.mock.calls[1]?.[1]?.body)).toContain("SAVE_MOCK_EXAM");

    // 4. Term Exam Question Paper Builder
    fireEvent.click(screen.getAllByRole("button", { name: /Question Papers/i })[0]!);
    fireEvent.change(screen.getByLabelText("Question Paper Title"), {
      target: { value: "Term 1 Physics Question Paper" },
    });
    fireEvent.change(screen.getAllByPlaceholderText("Question prompt...")[0]!, {
      target: { value: "Derive the third equation of motion." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Term Question Paper/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(String(fetchMock.mock.calls[2]?.[1]?.body)).toContain("SAVE_QUESTION_PAPER");

    // 5. Class Attendance Marking -> unmarked students must be explicitly marked before saving
    fireEvent.click(screen.getAllByRole("button", { name: /Mark Attendance/i })[0]!);
    const snehaGroup = screen.getByRole("group", { name: "Status for Sneha Nair" });
    fireEvent.click(snehaGroup.querySelector("button:nth-child(2)")!);
    fireEvent.click(screen.getByRole("button", { name: /Save Class Attendance/i }));
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const rohanGroup = screen.getByRole("group", { name: "Status for Rohan Mehta" });
    fireEvent.click(rohanGroup.querySelector("button:nth-child(1)")!);
    fireEvent.click(screen.getByRole("button", { name: /Save Class Attendance/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(String(fetchMock.mock.calls[3]?.[1]?.body)).toContain("MARK_CLASS_ATTENDANCE");

    // 6. Official Exam Marks Entry -> enter 92 for Rohan & save
    fireEvent.click(screen.getAllByRole("button", { name: /Marks Entry/i })[0]!);
    fireEvent.change(screen.getByLabelText("Marks for Rohan Mehta"), {
      target: { value: "92" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Subject Marks/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    expect(String(fetchMock.mock.calls[4]?.[1]?.body)).toContain("SAVE_EXAM_MARKS");

    // 7. Leave Requests -> submit teacher leave
    fireEvent.click(screen.getAllByRole("button", { name: /Leave Requests/i })[0]!);
    fireEvent.change(screen.getByPlaceholderText("Reason for leave request..."), {
      target: { value: "Medical appointment scheduled." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Leave Request/i }));
    await waitFor(() => expect(screen.getByText("PENDING")).toBeTruthy());
    expect(String(fetchMock.mock.calls[5]?.[1]?.body)).toContain("SUBMIT_LEAVE_REQUEST");

    // 8. Notices & Calendar
    fireEvent.click(screen.getAllByRole("button", { name: /Notices & Calendar/i })[0]!);
    expect(screen.getByText("Faculty Meeting")).toBeTruthy();
  });
});
