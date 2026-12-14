// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudentPortalView } from "@/modules/school/components/portals/student-portal-view";
import { ParentPortalView } from "@/modules/school/components/portals/parent-portal-view";
import type { ParentPortalPayload, StudentPortalPayload } from "@/modules/school/portals";

describe("Starter Plan 8: Parent & Student Portals Micro-Structure & Dark Mode UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders StudentPortalView with School Info, Timetable, Exam Schedule/PDF, Fee Receipts/PDF, Notifications & Helpdesk form", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        ticket: {
          id: "tkt-1",
          schoolId: "sch-1",
          requesterUserId: "u-1",
          requesterRole: "STUDENT",
          requesterName: "Aarav",
          studentId: "stu-1",
          studentName: "Aarav",
          category: "GENERAL",
          subject: "Bus Stop Update",
          message: "Please confirm Route 4 morning pickup time.",
          status: "OPEN",
          replyNote: null,
          createdAt: "2026-12-02T10:00:00.000Z",
          updatedAt: "2026-12-02T10:00:00.000Z",
        },
      }),
    } as Response);

    const payload: StudentPortalPayload = {
      linked: true,
      isPreviewMode: false,
      schoolInfo: {
        name: "Sunrise Public School",
        code: "SPS-01",
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Jaipur",
        state: "Rajasthan",
      },
      student: {
        id: "stu-1",
        admissionNumber: "ADM-2026-001",
        studentName: "Aarav",
        currentGrade: "Class V",
        currentSection: "A",
        currentAcademicYear: "2026 – 2027",
        currentRollNumber: "12",
        status: "ACTIVE",
        guardianName: "Rajesh",
        guardianPhone: "+919000011111",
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
          term: "Term 1",
          subject: "Mathematics",
          marksObtained: 94,
          maxMarks: 100,
          grade: "A+",
        },
      ],
      publishedExamSchedules: [
        {
          id: "p1",
          examId: "e1",
          examTitle: "Mid-Term Exam",
          term: "Term 1",
          subjectName: "Mathematics",
          examDate: "2026-09-15",
          startTime: "09:00",
          endTime: "12:00",
          roomName: "Hall A",
          maxMarks: 100,
        },
      ],
      feeSummary: {
        totalFeePaise: 1_000_000,
        concessionPaise: 0,
        paidPaise: 600_000,
        outstandingPaise: 400_000,
        recentReceipts: [
          {
            id: "pay-1",
            receiptNumber: "REC-2026-0001",
            feeHead: "Tuition Fee",
            amountPaise: 600_000,
            paymentDate: "2026-12-02",
            paymentMode: "UPI",
          },
        ],
      },
      notices: [],
      notifications: [
        {
          id: "n-1",
          title: "Term 1 Results Published",
          message: "Download your report card PDF now.",
          category: "EXAMS",
          createdAt: "2026-12-02T09:00:00.000Z",
          isRead: false,
        },
      ],
      helpdeskRequests: [],
    };

    const { container } = render(
      <StudentPortalView schoolSlug="sunrise-public" data={payload} />,
    );

    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");
    expect(screen.getByText(/Welcome back, Aarav/i)).toBeTruthy();
    expect(screen.getByText(/Class V · Section A · Roll 12/i)).toBeTruthy();
    expect(screen.getByText("Published Exam Schedule (1)")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Report Card PDF/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Receipt PDF/i }).getAttribute("href")).toBe(
      "/api/school/fees/receipt/pdf?receiptNumber=REC-2026-0001",
    );
    expect(screen.getByText("In-App Notifications (1 unread)")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Request subject/i), {
      target: { value: "Bus Stop Update" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Describe your request/i), {
      target: { value: "Please confirm Route 4 morning pickup time." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Request/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/school/portals/student",
        expect.objectContaining({ method: "POST" }),
      );
      expect(screen.getByText("Bus Stop Update")).toBeTruthy();
    });
  });

  it("renders ParentPortalView multi-child switcher, receipts, exam schedule, and helpdesk", () => {
    const payload: ParentPortalPayload = {
      linked: true,
      isPreviewMode: false,
      schoolInfo: {
        name: "Sunrise Public School",
        code: "SPS-01",
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Jaipur",
        state: "Rajasthan",
      },
      guardian: { id: "g1", fullName: "Rajesh Sharma", phone: "+919000011111", email: null },
      children: [
        {
          studentId: "stu-1",
          studentName: "Aarav Sharma",
          admissionNumber: "ADM-1",
          grade: "Class V",
          section: "A",
          relation: "Father",
        },
        {
          studentId: "stu-2",
          studentName: "Anika Sharma",
          admissionNumber: "ADM-2",
          grade: "Class VI",
          section: "A",
          relation: "Father",
        },
      ],
      selectedChild: {
        id: "stu-1",
        admissionNumber: "ADM-1",
        studentName: "Aarav Sharma",
        currentGrade: "Class V",
        currentSection: "A",
        currentAcademicYear: "2026 – 2027",
        currentRollNumber: "12",
        status: "ACTIVE",
        guardianName: "Rajesh Sharma",
        guardianPhone: "+919000011111",
      },
      attendanceSummary: {
        presentDays: 18,
        absentDays: 2,
        lateDays: 0,
        leaveDays: 0,
        attendancePct: 90,
        recent: [],
      },
      examResults: [],
      publishedExamSchedules: [],
      homework: [],
      feeSummary: {
        totalFeePaise: 1_000_000,
        concessionPaise: 0,
        paidPaise: 600_000,
        outstandingPaise: 400_000,
        recentReceipts: [],
      },
      communications: [],
      teachers: [],
      notifications: [],
      helpdeskRequests: [],
    };

    render(<ParentPortalView schoolSlug="sunrise-public" data={payload} />);
    expect(screen.getByText("2 linked students")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Anika Sharma \(Class VI-A\)/i }).getAttribute("href")).toBe(
      "/sunrise-public/parent?studentId=stu-2",
    );
    expect(screen.getByText("Published Exam Schedule (0)")).toBeTruthy();
    expect(screen.getByText("School Helpdesk & Contact Request")).toBeTruthy();
  });
});
