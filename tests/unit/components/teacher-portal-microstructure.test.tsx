// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TeacherPortalView } from "@/modules/school/components/portals/teacher-portal-view";
import type { TeacherPortalPayload } from "@/modules/school/portals";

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

  it("renders dashboard, assigned classes, searchable roster, and full Light/Dark theme classes", () => {
    const { container } = render(
      <TeacherPortalView schoolSlug="sunrise" data={buildTeacherPayload()} />,
    );

    expect(screen.getByText("Sunrise Public School · CBSE")).toBeTruthy();
    expect(screen.getByText("Dr. Kavita Iyer")).toBeTruthy();
    expect(screen.getByText("Rohan Mehta")).toBeTruthy();
    expect(screen.getByText("Sneha Nair")).toBeTruthy();
    expect(screen.getByText("Science Symposium")).toBeTruthy();

    // Filter student roster search
    fireEvent.change(screen.getByLabelText("Search roster students"), {
      target: { value: "Sneha" },
    });
    expect(screen.queryByText("Rohan Mehta")).toBeNull();
    expect(screen.getByText("Sneha Nair")).toBeTruthy();

    // Verify dual light/dark mode tokens across surface and text elements
    const html = container.innerHTML;
    expect(html).toContain("dark:bg-[#141731]/95");
    expect(html).toContain("dark:text-[#F3F5FF]");
  });

  it("supports personal timetable, class attendance marking, exam marks entry, and leave request submission", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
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

    // 1. Personal Timetable tab
    fireEvent.click(screen.getByRole("tab", { name: /My Timetable/i }));
    expect(screen.getByText("My Personal Teaching Timetable")).toBeTruthy();
    expect(screen.getByText(/Lab 2/)).toBeTruthy();

    // 2. Class Attendance Marking tab -> mark Sneha Absent & save
    fireEvent.click(screen.getByRole("tab", { name: /Mark Attendance/i }));
    const snehaGroup = screen.getByRole("group", { name: "Status for Sneha Nair" });
    fireEvent.click(snehaGroup.querySelector("button:nth-child(2)")!);
    fireEvent.click(screen.getByRole("button", { name: /Save Class Attendance/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain("MARK_CLASS_ATTENDANCE");

    // 3. Exam Marks Entry tab -> enter 92 for Rohan & save
    fireEvent.click(screen.getByRole("tab", { name: /Marks Entry/i }));
    fireEvent.change(screen.getByLabelText("Marks for Rohan Mehta"), {
      target: { value: "92" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Subject Marks/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(String(fetchMock.mock.calls[1]?.[1]?.body)).toContain("SAVE_EXAM_MARKS");

    // 4. Notices, Calendar & Leave tab -> submit leave + mark notifications read
    fireEvent.click(screen.getByRole("tab", { name: /Notices, Calendar & Leave/i }));
    expect(screen.getByText("Faculty Meeting")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText("Reason for leave request..."), {
      target: { value: "Medical appointment scheduled." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Leave Request/i }));

    await waitFor(() => expect(screen.getByText("PENDING")).toBeTruthy());
    expect(String(fetchMock.mock.calls[2]?.[1]?.body)).toContain("SUBMIT_LEAVE_REQUEST");
  });
});
