import "server-only";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { computeStaffAnalytics, filterAndSortStaff } from "@/modules/staff/analytics";
import type {
  PayrollRunRecord,
  StaffAttendanceEntry,
  StaffDashboardAnalytics,
  StaffFilterParams,
  StaffLeaveRequestRecord,
  StaffMemberRecord,
  StaffSalaryRecord,
  StaffShiftRecord,
  StaffWorkspaceSnapshot,
} from "@/modules/staff/types";
import type {
  BulkAttendanceInput,
  BulkImportStaffInput,
  CreateLeaveRequestInput,
  CreatePayrollRunInput,
  CreateStaffInput,
  LeaveDecisionInput,
  PayrollActionInput,
  StaffPortalActionInput,
  UpdateStaffInput,
  UpsertSalaryInput,
  UpsertShiftInput,
} from "@/modules/staff/schemas";
import { staffRepository } from "./staff-repository";

export interface StaffActorContext {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isPlatformRole(role: string): boolean {
  return (
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "OPERATIONS" ||
    role === "BILLING_MANAGER" ||
    role === "SUPPORT_AGENT"
  );
}

function redactSensitiveStaffFields(
  actor: StaffActorContext,
  staff: StaffMemberRecord,
  canReadPayroll: boolean,
): StaffMemberRecord {
  if (canReadPayroll || staff.userId === actor.userId) {
    return staff;
  }
  return {
    ...staff,
    bankName: null,
    bankAccountMasked: null,
    ifscCode: null,
    panMasked: null,
    salaryNetPaise: null,
  };
}

export const staffService = {
  async getDashboardData(
    actor: StaffActorContext,
    filters?: StaffFilterParams,
    options?: { attendanceDate?: string },
  ): Promise<{
    snapshot: StaffWorkspaceSnapshot;
    analytics: StaffDashboardAnalytics;
    filteredStaff: StaffMemberRecord[];
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:read",
    );

    const rawSnapshot = await staffRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isPlatformRole(actor.role),
      attendanceDate: options?.attendanceDate,
    });

    const canReadPayroll = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:read",
    );

    const safeStaff = rawSnapshot.staff.map((s) =>
      redactSensitiveStaffFields(actor, s, canReadPayroll),
    );
    const snapshot: StaffWorkspaceSnapshot = {
      ...rawSnapshot,
      staff: safeStaff,
      salaryStructures: canReadPayroll ? rawSnapshot.salaryStructures : [],
      payrollRuns: canReadPayroll ? rawSnapshot.payrollRuns : [],
    };

    const analytics = computeStaffAnalytics({
      staff: snapshot.staff,
      maxStaffLimit: snapshot.maxStaffLimit,
      todayAttendance: snapshot.todayAttendance,
      leaveRequests: snapshot.leaveRequests,
      payrollRuns: snapshot.payrollRuns,
    });
    const filteredStaff = filterAndSortStaff(snapshot.staff, filters);

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        totalStaff: snapshot.staff.length,
        attendanceDate: snapshot.attendanceDate,
      },
      "Staff management workspace loaded",
    );

    return { snapshot, analytics, filteredStaff };
  },

  async getStaffDetail(actor: StaffActorContext, staffId: string): Promise<StaffMemberRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:read",
    );
    const staff = await staffRepository.getStaffById(actor.schoolId, staffId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    const canReadPayroll = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:read",
    );
    return redactSensitiveStaffFields(actor, staff, canReadPayroll);
  },

  async createStaff(
    actor: StaffActorContext,
    input: CreateStaffInput,
  ): Promise<StaffMemberRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:write",
    );
    const created = await staffRepository.createStaffMember(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_CREATED",
      entityType: "staff_members",
      entityId: created.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        employeeCode: created.employeeCode,
        staffCategory: created.staffCategory,
        department: created.department,
      },
    });

    return created;
  },

  async bulkImportStaff(
    actor: StaffActorContext,
    input: BulkImportStaffInput,
  ): Promise<{ imported: number; skipped: number; staff: StaffMemberRecord[] }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:write",
    );
    const res = await staffRepository.bulkImportStaff(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_BULK_IMPORTED",
      entityType: "staff_members",
      entityId: "bulk",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { imported: res.imported, skipped: res.skipped },
    });

    return res;
  },

  async updateStaff(
    actor: StaffActorContext,
    staffId: string,
    input: UpdateStaffInput,
  ): Promise<StaffMemberRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:write",
    );
    const updated = await staffRepository.updateStaffMember(actor.schoolId, staffId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_UPDATED",
      entityType: "staff_members",
      entityId: updated.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        staffCategory: updated.staffCategory,
        status: updated.status,
      },
    });

    return updated;
  },

  async updatePortalAccess(
    actor: StaffActorContext,
    staffId: string,
    input: StaffPortalActionInput,
  ): Promise<StaffMemberRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:portal",
    );
    const updated = await staffRepository.updatePortalAccess(actor.schoolId, staffId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_PORTAL_UPDATED",
      entityType: "staff_members",
      entityId: updated.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        action: input.action,
        portalRole: input.portalRole ?? "AUTO",
        portalStatus: updated.portalStatus,
      },
    });

    return updated;
  },

  async upsertShift(
    actor: StaffActorContext,
    input: UpsertShiftInput,
  ): Promise<StaffShiftRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:write",
    );
    const shift = await staffRepository.upsertShift(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_SHIFT_UPSERTED",
      entityType: "staff_shifts",
      entityId: shift.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { name: shift.name, startTime: shift.startTime, endTime: shift.endTime },
    });

    return shift;
  },

  async saveBulkAttendance(
    actor: StaffActorContext,
    input: BulkAttendanceInput,
  ): Promise<StaffAttendanceEntry[]> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:attendance:write",
    );
    const saved = await staffRepository.saveBulkAttendance(actor.schoolId, actor.userId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_ATTENDANCE_BULK_SAVED",
      entityType: "staff_attendance_records",
      entityId: input.attendanceDate,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { date: input.attendanceDate, count: saved.length },
    });

    return saved;
  },

  async createLeaveRequest(
    actor: StaffActorContext,
    input: CreateLeaveRequestInput,
  ): Promise<StaffLeaveRequestRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:read",
    );
    const created = await staffRepository.createLeaveRequest(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_LEAVE_REQUESTED",
      entityType: "staff_leave_requests",
      entityId: created.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        staffId: created.staffId,
        leaveType: created.leaveTypeCode,
        halfDaysCount: created.halfDaysCount,
      },
    });

    return created;
  },

  async decideLeaveRequest(
    actor: StaffActorContext,
    leaveId: string,
    input: LeaveDecisionInput,
  ): Promise<StaffLeaveRequestRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:leave:approve",
    );
    const updated = await staffRepository.decideLeaveRequest(
      actor.schoolId,
      actor.userId,
      actor.userName,
      leaveId,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_LEAVE_DECIDED",
      entityType: "staff_leave_requests",
      entityId: updated.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { decision: input.decision, staffId: updated.staffId },
    });

    return updated;
  },

  async upsertSalaryStructure(
    actor: StaffActorContext,
    staffId: string,
    input: UpsertSalaryInput,
  ): Promise<StaffSalaryRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:write",
    );
    const rec = await staffRepository.upsertSalaryStructure(actor.schoolId, staffId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_SALARY_UPDATED",
      entityType: "staff_salary_structures",
      entityId: rec.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { staffId, netTemplatePaise: rec.netTemplatePaise },
    });

    return rec;
  },

  async createPayrollRun(
    actor: StaffActorContext,
    input: CreatePayrollRunInput,
  ): Promise<PayrollRunRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:write",
    );
    const run = await staffRepository.createPayrollRun(actor.schoolId, actor.userId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_PAYROLL_GENERATED",
      entityType: "staff_payroll_runs",
      entityId: run.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        year: run.year,
        month: run.month,
        totalStaff: run.totalStaff,
        totalNetPaise: run.totalNetPaise,
      },
    });

    return run;
  },

  async performPayrollAction(
    actor: StaffActorContext,
    runId: string,
    input: PayrollActionInput,
  ): Promise<PayrollRunRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:approve",
    );
    const run = await staffRepository.performPayrollAction(
      actor.schoolId,
      actor.userId,
      actor.userName,
      runId,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.action === "APPROVE" ? "STAFF_PAYROLL_APPROVED" : "STAFF_PAYROLL_PAID",
      entityType: "staff_payroll_runs",
      entityId: run.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { status: run.status, totalNetPaise: run.totalNetPaise },
    });

    return run;
  },
};
