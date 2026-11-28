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
});
