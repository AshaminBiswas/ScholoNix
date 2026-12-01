// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StaffManagementWorkspace } from "@/modules/staff/components/staff-management-workspace";
import { computeStaffAnalytics } from "@/modules/staff/analytics";
import type {
  PayrollRunRecord,
  StaffLeaveRequestRecord,
  StaffMemberRecord,
  StaffWorkspaceSnapshot,
} from "@/modules/staff/types";

const sampleStaff: StaffMemberRecord[] = [
  {
    id: "stf-101",
    schoolId: "school-1",
    userId: null,
    teacherProfileId: null,
    branchId: null,
    branchName: null,
    shiftId: "shift-1",
    shiftName: "General Morning Shift",
    reportingManagerId: null,
    employeeCode: "ADM-2026-001",
    fullName: "Rajesh Synthetic Admin",
    phone: "9810008001",
    email: "rajesh@synthetic.test",
    gender: "Male",
    staffCategory: "ADMIN",
    department: "Leadership & Admin",
    designation: "Administrative Officer",
    employmentType: "FULL_TIME",
    qualification: "MBA",
    experienceYears: 10,
    joiningDate: "2021-01-10",
    emergencyContactName: "Priya Synthetic",
    emergencyContactPhone: "9810008099",
    bankName: "HDFC Bank",
    bankAccountMasked: "XXXX-7788",
    ifscCode: "HDFC0000123",
    panMasked: "XXXXX9999K",
    portalStatus: "ACTIVE",
    status: "ACTIVE",
    exitDate: null,
    exitReason: null,
    notes: null,
    salaryNetPaise: 4_300_000,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "stf-102",
    schoolId: "school-1",
    userId: null,
    teacherProfileId: null,
    branchId: null,
    branchName: null,
    shiftId: "shift-1",
    shiftName: "General Morning Shift",
    reportingManagerId: null,
    employeeCode: "TRN-2026-002",
    fullName: "Mohan Synthetic Driver",
    phone: "9810008002",
    email: null,
    gender: "Male",
    staffCategory: "TRANSPORT",
    department: "Transport",
    designation: "Route Driver",
    employmentType: "FULL_TIME",
    qualification: "Heavy Vehicle License",
    experienceYears: 6,
    joiningDate: "2023-04-01",
    emergencyContactName: null,
    emergencyContactPhone: null,
    bankName: null,
    bankAccountMasked: null,
    ifscCode: null,
    panMasked: null,
    portalStatus: "NOT_INVITED",
    status: "ACTIVE",
    exitDate: null,
    exitReason: null,
    notes: null,
    salaryNetPaise: 2_200_000,
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const sampleLeaves: StaffLeaveRequestRecord[] = [
  {
    id: "lv-101",
    schoolId: "school-1",
    staffId: "stf-102",
    staffName: "Mohan Synthetic Driver",
    employeeCode: "TRN-2026-002",
    department: "Transport",
    leaveTypeId: "lt-cl",
    leaveTypeCode: "CL",
    leaveTypeName: "Casual Leave",
    fromDate: "2026-11-28",
    toDate: "2026-11-28",
    halfDaysCount: 2,
    reason: "Personal errand",
    status: "PENDING",
    reviewedBy: null,
    reviewRemarks: null,
    reviewedAt: null,
    createdAt: "2026-11-28T00:00:00.000Z",
  },
];

const samplePayrollRuns: PayrollRunRecord[] = [
  {
    id: "run-101",
    schoolId: "school-1",
    year: 2026,
    month: 11,
    idempotencyKey: "PAY-2026-11",
    status: "APPROVED",
    workingDays: 26,
    totalStaff: 1,
    totalGrossPaise: 4_500_000,
    totalDeductionPaise: 200_000,
    totalNetPaise: 4_300_000,
    approvedByName: "Principal A",
    approvedAt: "2026-11-28T00:00:00.000Z",
    paidAt: null,
    notes: null,
    createdAt: "2026-11-28T00:00:00.000Z",
    payslips: [
      {
        id: "ps-101",
        schoolId: "school-1",
        payrollRunId: "run-101",
        staffId: "stf-101",
        staffName: "Rajesh Synthetic Admin",
        employeeCode: "ADM-2026-001",
        department: "Leadership & Admin",
        designation: "Administrative Officer",
        workingDays: 26,
        presentHalfDays: 52,
        lopHalfDays: 0,
        grossPaise: 4_500_000,
        deductionPaise: 200_000,
        netPaise: 4_300_000,
        breakdownJson: {
          basicPaise: 3_000_000,
          hraPaise: 1_000_000,
          allowancesPaise: 500_000,
          fixedDeductionsPaise: 200_000,
          lopDeductionPaise: 0,
        },
        status: "APPROVED",
        paymentRef: null,
        paidAt: null,
      },
    ],
  },
];

const sampleSnapshot: StaffWorkspaceSnapshot = {
  schoolId: "school-1",
  schoolName: "Synthetic Demo Academy",
  schoolSlug: "synthetic-demo-academy",
  maxStaffLimit: 50,
  attendanceDate: "2026-11-28",
  staff: sampleStaff,
  shifts: [
    {
      id: "shift-1",
      schoolId: "school-1",
      name: "General Morning Shift",
      startTime: "08:00",
      endTime: "15:30",
      graceMinutes: 15,
      workingDaysMask: "1111110",
      isDefault: true,
    },
  ],
  todayAttendance: [],
  leaveTypes: [
    {
      id: "lt-cl",
      schoolId: "school-1",
      code: "CL",
      name: "Casual Leave",
      annualQuota: 12,
      isPaid: true,
      carryForward: false,
    },
  ],
  leaveBalances: [],
  leaveRequests: sampleLeaves,
  salaryStructures: [],
  payrollRuns: samplePayrollRuns,
  departments: ["Leadership & Admin", "Transport"],
};

describe("StaffManagementWorkspace", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
    vi.restoreAllMocks();
  });

  it("renders Staff KPIs, category/portal charts, and filters across categories", () => {
    const analytics = computeStaffAnalytics({
      staff: sampleStaff,
      maxStaffLimit: 50,
      leaveRequests: sampleLeaves,
      payrollRuns: samplePayrollRuns,
    });

    render(
      <StaffManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{
          canWrite: true,
          canPortal: true,
          canAttendanceWrite: true,
          canLeaveApprove: true,
          canPayrollRead: true,
          canPayrollWrite: true,
          canPayrollApprove: true,
          canExport: true,
        }}
      />,
    );

    expect(screen.getByText("Staff Management")).toBeTruthy();
    expect(screen.getByText("Staff by Category")).toBeTruthy();
    expect(screen.getByText("Rajesh Synthetic Admin")).toBeTruthy();
    expect(screen.getByText("Mohan Synthetic Driver")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by category"), {
      target: { value: "TRANSPORT" },
    });
    expect(screen.getByText("Mohan Synthetic Driver")).toBeTruthy();
    expect(screen.queryByText("Rajesh Synthetic Admin")).toBeNull();
  });

  it("switches across Departments, Attendance, Leaves, Payroll, and 360° Dossier zero-reload", () => {
    const analytics = computeStaffAnalytics({
      staff: sampleStaff,
      maxStaffLimit: 50,
      leaveRequests: sampleLeaves,
      payrollRuns: samplePayrollRuns,
    });

    render(
      <StaffManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{
          canWrite: true,
          canPortal: true,
          canAttendanceWrite: true,
          canLeaveApprove: true,
          canPayrollRead: true,
          canPayrollWrite: true,
          canPayrollApprove: true,
          canExport: true,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /Departments & Shifts/i }));
    expect(screen.getByText("Department Headcount Matrix")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Attendance/i }));
    expect(screen.getByText("Daily Staff Attendance Register")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Leave Requests/i }));
    expect(screen.getByText("Leave Management & Approval Queue")).toBeTruthy();
    expect(screen.getByText(/Personal errand/)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Payroll & Payslips/i }));
    expect(screen.getByText("Monthly Payroll Runs")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Rajesh Synthetic Admin:/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Salary Payslip/i)).toBeTruthy();
  });

  it("opens Add Staff modal in dark mode and navigates to Staff 360° dossier", () => {
    document.documentElement.classList.add("dark");
    const analytics = computeStaffAnalytics({
      staff: sampleStaff,
      maxStaffLimit: 50,
      leaveRequests: sampleLeaves,
      payrollRuns: samplePayrollRuns,
    });

    render(
      <StaffManagementWorkspace
        initialSnapshot={sampleSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{
          canWrite: true,
          canPortal: true,
          canAttendanceWrite: true,
          canLeaveApprove: true,
          canPayrollRead: true,
          canPayrollWrite: true,
          canPayrollApprove: true,
          canExport: true,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add Staff/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Add Staff Member")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Rajesh Synthetic Admin" }));
    expect(screen.getByText("Contact, Credentials & Banking")).toBeTruthy();
  });

  it("renders Enterprise HRMS modules: Branches, QR Attendance, Leave Ledger, Growth & Exit modal in dark mode", () => {
    document.documentElement.classList.add("dark");
    const enterpriseSnapshot: StaffWorkspaceSnapshot = {
      ...sampleSnapshot,
      branches: [
        {
          id: "br-1",
          schoolId: "school-1",
          name: "Main Academic Campus",
          code: "MAIN",
          city: "Jaipur",
          isMain: true,
          status: "ACTIVE",
        },
      ],
      leaveTransactions: [
        {
          id: "lt-tx-1",
          schoolId: "school-1",
          staffId: "stf-102",
          staffName: "Mohan Synthetic Driver",
          leaveTypeCode: "CCL",
          year: 2026,
          transactionType: "APPROVED_DEBIT",
          deltaHalf: -2,
          balanceAfterHalf: 22,
          referenceId: "lv-101",
          remarks: "Compensatory casual leave approved",
          createdAt: "2026-11-28T09:00:00.000Z",
        },
      ],
      tasks: [
        {
          id: "tsk-1",
          schoolId: "school-1",
          staffId: "stf-101",
          staffName: "Rajesh Synthetic Admin",
          title: "Verify NAAC Staff Accreditation Records",
          description: null,
          priority: "HIGH",
          dueDate: "2026-12-05",
          status: "PENDING",
          assignedByName: "Principal",
          completedAt: null,
        },
      ],
      trainingRecords: [
        {
          id: "tr-1",
          schoolId: "school-1",
          staffId: "stf-101",
          staffName: "Rajesh Synthetic Admin",
          recordType: "FDP",
          title: "Modern Educational Leadership FDP",
          organizer: "CBSE Centre of Excellence",
          completedAt: "2026-11-20",
          hoursOrCount: 16,
          referenceUrl: null,
          status: "COMPLETED",
        },
      ],
      performanceReviews: [
        {
          id: "rev-1",
          schoolId: "school-1",
          staffId: "stf-101",
          staffName: "Rajesh Synthetic Admin",
          reviewPeriod: "2026-H2",
          rating: 5,
          reviewerName: "Principal",
          goals: "Streamline 20k campus onboarding",
          feedback: "Exceeded operational SLAs",
          status: "COMPLETED",
          createdAt: "2026-11-25T00:00:00.000Z",
        },
      ],
      statusHistory: [
        {
          id: "hist-1",
          schoolId: "school-1",
          staffId: "stf-101",
          oldStatus: "INACTIVE",
          newStatus: "ACTIVE",
          reason: "Reinstated from sabbatical",
          clearanceDone: true,
          changedByName: "Principal",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      directoryPagination: { page: 1, pageSize: 50, total: 20500, totalPages: 410 },
    };

    const analytics = computeStaffAnalytics({
      staff: sampleStaff,
      directoryTotal: 20500,
      maxStaffLimit: 25000,
      leaveRequests: sampleLeaves,
      payrollRuns: samplePayrollRuns,
      openTasksCount: 1,
      trainingRecordsCount: 1,
    });

    render(
      <StaffManagementWorkspace
        initialSnapshot={enterpriseSnapshot}
        initialAnalytics={analytics}
        initialSection="directory"
        permissions={{
          canWrite: true,
          canPortal: true,
          canAttendanceWrite: true,
          canLeaveApprove: true,
          canPayrollRead: true,
          canPayrollWrite: true,
          canPayrollApprove: true,
          canExport: true,
          canTasksWrite: true,
          canReviewsWrite: true,
          canExit: true,
        }}
      />,
    );

    expect(screen.getByText(/Page 1 of 410 \(20500 total staff\)/i)).toBeTruthy();

    const addTeachersBtn = screen.getByRole("link", { name: /Add Teachers/i });
    expect(addTeachersBtn.getAttribute("href")).toContain("/teachers/new");

    fireEvent.click(screen.getByRole("tab", { name: /Departments & Shifts/i }));
    expect(screen.getByText("School Branches & Campuses")).toBeTruthy();
    expect(screen.getByText("Main Academic Campus")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Attendance/i }));
    expect(screen.getByText("Dynamic Rotating QR Attendance Terminal")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Leave Requests/i }));
    expect(screen.getByText("Immutable Leave Balance Ledger")).toBeTruthy();
    expect(screen.getByText("APPROVED_DEBIT")).toBeTruthy();
    expect(screen.getByText("11d")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Tasks, Reviews & FDP/i }));
    expect(screen.getByText("Verify NAAC Staff Accreditation Records")).toBeTruthy();
    expect(screen.getByText("Modern Educational Leadership FDP")).toBeTruthy();
    expect(screen.getByText(/Exceeded operational SLAs/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Staff Directory/i }));
    fireEvent.click(screen.getByRole("button", { name: "Rajesh Synthetic Admin" }));
    expect(screen.getByText("Lifecycle & Exit History")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Process Exit/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Separation & Archival Exit/i)).toBeTruthy();
  });
});
