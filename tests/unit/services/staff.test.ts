import { beforeEach, describe, expect, it } from "vitest";
import { staffService } from "@/server/school/staff-service";
import {
  resetInMemoryStaffStoreForTests,
  setInMemorySchoolStaffLimitForTests,
} from "@/server/school/staff-repository";
import { computeStaffAnalytics, sanitizeStaffCsvCell } from "@/modules/staff/analytics";

describe("Unified Staff HR, Attendance, Leaves & Payroll service", () => {
  const schoolA = "11111111-1111-4111-8111-aaaaaaaaaaa1";
  const schoolB = "22222222-2222-4222-8222-bbbbbbbbbbb2";

  const principalA = {
    userId: "user-principal-a",
    userName: "Principal A",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const accountantA = {
    userId: "user-accountant-a",
    userName: "Accountant A",
    role: "ACCOUNTANT",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const teacherActorA = {
    userId: "user-teacher-a",
    userName: "Teacher A",
    role: "TEACHER",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const studentActorA = {
    userId: "user-student-a",
    userName: "Student A",
    role: "STUDENT",
    schoolId: schoolA,
    schoolSlug: "school-a",
    schoolName: "Synthetic School A",
  };

  const principalB = {
    userId: "user-principal-b",
    userName: "Principal B",
    role: "PRINCIPAL",
    schoolId: schoolB,
    schoolSlug: "school-b",
    schoolName: "Synthetic School B",
  };

  beforeEach(() => {
    resetInMemoryStaffStoreForTests();
  });

  it("manages staff lifecycle, quota enforcement, bulk attendance, and leave approval sync", async () => {
    setInMemorySchoolStaffLimitForTests(schoolA, 2);

    const driver = await staffService.createStaff(principalA, {
      employeeCode: "TRN-001",
      fullName: "Synthetic Driver One",
      phone: "9810004001",
      staffCategory: "TRANSPORT",
      department: "Transport",
      designation: "Senior Bus Driver",
      employmentType: "FULL_TIME",
      experienceYears: 6,
    });

    const librarian = await staffService.createStaff(principalA, {
      employeeCode: "LIB-001",
      fullName: "Synthetic Librarian One",
      phone: "9810004002",
      staffCategory: "LIBRARY",
      department: "Library",
      designation: "Head Librarian",
      employmentType: "FULL_TIME",
      experienceYears: 5,
    });

    // 3rd staff must be blocked by maxStaffLimit = 2
    await expect(
      staffService.createStaff(principalA, {
        fullName: "Blocked Staff Three",
        phone: "9810004003",
        staffCategory: "SUPPORT",
        department: "Support & Security",
        designation: "Guard",
        employmentType: "FULL_TIME",
        experienceYears: 1,
      }),
    ).rejects.toThrow(/staff limit/i);

    // Save bulk attendance for 2026-11-10
    const attEntries = await staffService.saveBulkAttendance(principalA, {
      attendanceDate: "2026-11-10",
      entries: [
        { staffId: driver.id, status: "PRESENT", checkInTime: "07:30" },
        { staffId: librarian.id, status: "ABSENT" },
      ],
    });
    expect(attEntries).toHaveLength(2);

    // Apply 2 days CL leave for driver and approve -> decrements balance & sets ON_LEAVE attendance
    const leaveReq = await staffService.createLeaveRequest(principalA, {
      staffId: driver.id,
      leaveTypeCode: "CL",
      fromDate: "2026-11-12",
      toDate: "2026-11-13",
      halfDaysCount: 4,
      reason: "Family travel",
    });
    expect(leaveReq.status).toBe("PENDING");

    const approvedLeave = await staffService.decideLeaveRequest(principalA, leaveReq.id, {
      decision: "APPROVED",
      reviewRemarks: "Approved with backup driver assigned",
    });
    expect(approvedLeave.status).toBe("APPROVED");

    const dash = await staffService.getDashboardData(principalA, undefined, {
      attendanceDate: "2026-11-12",
    });
    const clBal = dash.snapshot.leaveBalances.find(
      (b) => b.staffId === driver.id && b.leaveTypeCode === "CL",
    );
    expect(clBal?.usedHalf).toBe(4);
    expect(
      dash.snapshot.todayAttendance.find((a) => a.staffId === driver.id)?.status,
    ).toBe("ON_LEAVE");
  });

  it("calculates exact paise payroll with LOP, preserves idempotency, and enforces Maker-Checker locking", async () => {
    const member = await staffService.createStaff(principalA, {
      employeeCode: "FIN-001",
      fullName: "Synthetic Accountant",
      phone: "9810004010",
      staffCategory: "FINANCE",
      department: "Finance & Accounts",
      designation: "Accounts Officer",
      employmentType: "FULL_TIME",
      bankName: "SBI",
      bankAccountMasked: "XXXX-9876",
      experienceYears: 4,
    });

    const salary = await staffService.upsertSalaryStructure(principalA, member.id, {
      basicPaise: 3_000_000, // Rs 30,000
      hraPaise: 1_000_000, // Rs 10,000
      allowancesPaise: 500_000, // Rs 5,000 => Gross Rs 45,000
      deductionsPaise: 200_000, // Rs 2,000 => Net template Rs 43,000
    });
    expect(salary.netTemplatePaise).toBe(4_300_000);

    // Mark 1 ABSENT day in 2026-11 (26 working days -> 52 half days, 2 LOP half-days)
    await staffService.saveBulkAttendance(principalA, {
      attendanceDate: "2026-11-05",
      entries: [{ staffId: member.id, status: "ABSENT" }],
    });

    // Accountant can draft payroll
    const draft1 = await staffService.createPayrollRun(accountantA, {
      year: 2026,
      month: 11,
      workingDays: 26,
      idempotencyKey: "PAY-2026-11-KEY1",
    });
    expect(draft1.status).toBe("DRAFT");
    expect(draft1.payslips[0]?.lopHalfDays).toBe(2);
    expect(draft1.totalGrossPaise).toBe(4_500_000);
    expect(draft1.totalNetPaise).toBeLessThan(4_300_000);

    // Idempotent retry returns the exact same run
    const draftRetry = await staffService.createPayrollRun(accountantA, {
      year: 2026,
      month: 11,
      workingDays: 26,
      idempotencyKey: "PAY-2026-11-KEY1",
    });
    expect(draftRetry.id).toBe(draft1.id);

    // Accountant CANNOT approve payroll (Maker-Checker)
    await expect(
      staffService.performPayrollAction(accountantA, draft1.id, { action: "APPROVE" }),
    ).rejects.toThrow();

    // Cannot MARK_PAID before APPROVED
    await expect(
      staffService.performPayrollAction(principalA, draft1.id, { action: "MARK_PAID" }),
    ).rejects.toThrow(/APPROVED/i);

    const approved = await staffService.performPayrollAction(principalA, draft1.id, {
      action: "APPROVE",
    });
    expect(approved.status).toBe("APPROVED");

    const paid = await staffService.performPayrollAction(principalA, draft1.id, {
      action: "MARK_PAID",
      paymentRef: "NEFT-2026-11",
    });
    expect(paid.status).toBe("PAID");
    expect(paid.payslips[0]?.paymentRef).toBe("NEFT-2026-11");
  });

  it("enforces RBAC redaction, cross-tenant isolation, analytics, and safe CSV export", async () => {
    const member = await staffService.createStaff(principalA, {
      employeeCode: "ADM-001",
      fullName: "Synthetic Admin Staff",
      phone: "9810004020",
      staffCategory: "ADMIN",
      department: "Leadership & Admin",
      designation: "Office Manager",
      employmentType: "FULL_TIME",
      bankAccountMasked: "XXXX-4455",
      panMasked: "XXXXX1234Z",
      experienceYears: 7,
    });

    // TEACHER can read directory, but banking/PAN/salary fields must be redacted
    const teacherView = await staffService.getDashboardData(teacherActorA);
    expect(teacherView.snapshot.staff[0]?.bankAccountMasked).toBeNull();
    expect(teacherView.snapshot.staff[0]?.panMasked).toBeNull();
    expect(teacherView.snapshot.payrollRuns).toHaveLength(0);

    // STUDENT cannot access staff directory
    await expect(staffService.getDashboardData(studentActorA)).rejects.toThrow();

    // School B cannot read School A's staff
    const schoolBDash = await staffService.getDashboardData(principalB);
    expect(schoolBDash.snapshot.staff).toHaveLength(0);
    await expect(staffService.getStaffDetail(principalB, member.id)).rejects.toThrow(/not found/i);

    const analytics = computeStaffAnalytics({
      staff: [member],
      maxStaffLimit: 50,
    });
    expect(analytics.kpis.totalStaff).toBe(1);

    expect(sanitizeStaffCsvCell("=1+1")).toBe(`"'=1+1"`);
  });
});
