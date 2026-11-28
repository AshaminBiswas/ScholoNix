export type StaffNavSection =
  | "directory"
  | "departments"
  | "attendance"
  | "leaves"
  | "payroll"
  | "profile";

export type StaffCategory =
  | "TEACHING"
  | "ADMIN"
  | "FINANCE"
  | "OPERATIONS"
  | "TRANSPORT"
  | "LIBRARY"
  | "LAB"
  | "MEDICAL"
  | "SUPPORT";

export type StaffEmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT";
export type StaffLifecycleStatus = "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "ARCHIVED";
export type StaffPortalStatus = "NOT_INVITED" | "INVITED" | "ACTIVE" | "SUSPENDED";
export type StaffAttendanceStatus =
  | "PRESENT"
  | "ABSENT"
  | "HALF_DAY"
  | "LATE"
  | "ON_LEAVE"
  | "HOLIDAY";
export type StaffLeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type PayrollRunStatus = "DRAFT" | "APPROVED" | "PAID";

export type StaffSortField =
  | "fullName"
  | "employeeCode"
  | "staffCategory"
  | "department"
  | "status"
  | "createdAt";

export interface StaffShiftRecord {
  id: string;
  schoolId: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  workingDaysMask: string;
  isDefault: boolean;
}

export interface StaffMemberRecord {
  id: string;
  schoolId: string;
  userId: string | null;
  teacherProfileId: string | null;
  shiftId: string | null;
  shiftName: string | null;
  reportingManagerId: string | null;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: string | null;
  staffCategory: StaffCategory;
  department: string;
  designation: string;
  employmentType: StaffEmploymentType;
  qualification: string | null;
  experienceYears: number;
  joiningDate: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  bankName: string | null;
  bankAccountMasked: string | null;
  ifscCode: string | null;
  panMasked: string | null;
  portalStatus: StaffPortalStatus;
  status: StaffLifecycleStatus;
  notes: string | null;
  salaryNetPaise: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAttendanceEntry {
  id: string;
  schoolId: string;
  staffId: string;
  attendanceDate: string;
  status: StaffAttendanceStatus;
  checkInTime: string | null;
  checkOutTime: string | null;
  remarks: string | null;
}

export interface StaffLeaveTypeRecord {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  annualQuota: number;
  isPaid: boolean;
  carryForward: boolean;
}

export interface StaffLeaveBalanceRecord {
  id: string;
  schoolId: string;
  staffId: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  year: number;
  allocatedHalf: number;
  usedHalf: number;
}

export interface StaffLeaveRequestRecord {
  id: string;
  schoolId: string;
  staffId: string;
  staffName: string;
  employeeCode: string;
  department: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  fromDate: string;
  toDate: string;
  halfDaysCount: number;
  reason: string;
  status: StaffLeaveStatus;
  reviewedBy: string | null;
  reviewRemarks: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffSalaryRecord {
  id: string;
  schoolId: string;
  staffId: string;
  effectiveFrom: string;
  basicPaise: number;
  hraPaise: number;
  allowancesPaise: number;
  deductionsPaise: number;
  netTemplatePaise: number;
  notes: string | null;
}

export interface StaffPayslipRecord {
  id: string;
  schoolId: string;
  payrollRunId: string;
  staffId: string;
  staffName: string;
  employeeCode: string;
  department: string;
  designation: string;
  workingDays: number;
  presentHalfDays: number;
  lopHalfDays: number;
  grossPaise: number;
  deductionPaise: number;
  netPaise: number;
  breakdownJson: {
    basicPaise: number;
    hraPaise: number;
    allowancesPaise: number;
    fixedDeductionsPaise: number;
    lopDeductionPaise: number;
  } | null;
  status: PayrollRunStatus;
  paymentRef: string | null;
  paidAt: string | null;
}

export interface PayrollRunRecord {
  id: string;
  schoolId: string;
  year: number;
  month: number;
  idempotencyKey: string;
  status: PayrollRunStatus;
  workingDays: number;
  totalStaff: number;
  totalGrossPaise: number;
  totalDeductionPaise: number;
  totalNetPaise: number;
  approvedByName: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  notes: string | null;
  payslips: StaffPayslipRecord[];
  createdAt: string;
}

export interface StaffFilterParams {
  search?: string;
  category?: "ALL" | StaffCategory;
  department?: string;
  status?: "ALL" | StaffLifecycleStatus;
  portalStatus?: "ALL" | StaffPortalStatus;
  sortBy?: StaffSortField;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface StaffDashboardAnalytics {
  kpis: {
    totalStaff: number;
    activeStaff: number;
    onLeaveCount: number;
    maxStaffLimit: number;
    quotaUsedPct: number;
    portalActivated: number;
    portalActivationPct: number;
    presentTodayCount: number;
    pendingLeavesCount: number;
    latestMonthlyPayrollPaise: number;
  };
  categorySlices: Array<{ label: string; count: number; percentage: number; color: string }>;
  portalSlices: Array<{ label: string; count: number; percentage: number; color: string }>;
  departmentBreakdown: Array<{
    department: string;
    totalStaff: number;
    activeStaff: number;
    categories: string[];
  }>;
}

export interface StaffWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  maxStaffLimit: number;
  attendanceDate: string;
  staff: StaffMemberRecord[];
  shifts: StaffShiftRecord[];
  todayAttendance: StaffAttendanceEntry[];
  leaveTypes: StaffLeaveTypeRecord[];
  leaveBalances: StaffLeaveBalanceRecord[];
  leaveRequests: StaffLeaveRequestRecord[];
  salaryStructures: StaffSalaryRecord[];
  payrollRuns: PayrollRunRecord[];
  departments: string[];
}
