import "server-only";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { computeStaffAnalytics } from "@/modules/staff/analytics";
import type {
  PayrollRunRecord,
  SchoolBranchRecord,
  StaffAttendanceEntry,
  StaffDashboardAnalytics,
  StaffFilterParams,
  StaffLeaveRequestRecord,
  StaffMemberRecord,
  StaffPerformanceReviewRecord,
  StaffQrScanRecord,
  StaffQrSessionRecord,
  StaffSalaryRecord,
  StaffShiftRecord,
  StaffTaskRecord,
  StaffTaskStatus,
  StaffTrainingRecordItem,
  StaffWorkspaceSnapshot,
} from "@/modules/staff/types";
import type {
  BulkAttendanceInput,
  BulkImportStaffInput,
  CreateLeaveRequestInput,
  CreatePayrollRunInput,
  CreatePerformanceReviewInput,
  CreateStaffInput,
  CreateTaskInput,
  CreateTrainingRecordInput,
  IssueQrSessionInput,
  LeaveDecisionInput,
  PayrollActionInput,
  ProcessStaffExitInput,
  ScanQrAttendanceInput,
  StaffPortalActionInput,
  UpdateStaffInput,
  UpsertBranchInput,
  UpsertSalaryInput,
  UpsertShiftInput,
} from "@/modules/staff/schemas";
import { staffRepository } from "./staff-repository";
import { teacherDirectoryStore } from "./teacher-directory-store";
import type { UpsertDepartmentRecordInput } from "@/modules/staff/schemas";
import type { StaffDepartmentDesignationRecord } from "@/modules/staff/types";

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
    pagination: { total: number; page: number; pageSize: number; totalPages: number };
  }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:read");

    const asPlatformAdmin = isPlatformRole(actor.role);
    const [rawSnapshot, departmentCatalog] = await Promise.all([
      staffRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin,
        attendanceDate: options?.attendanceDate,
      }),
      teacherDirectoryStore.getDepartmentCatalog(actor.schoolId),
    ]);

    const paged = filters
      ? await staffRepository.queryPaginatedDirectory(actor.schoolId, filters, { asPlatformAdmin })
      : {
          staff: rawSnapshot.staff,
          ...(rawSnapshot.directoryPagination ?? {
            total: rawSnapshot.staff.length,
            page: 1,
            pageSize: 50,
            totalPages: 1,
          }),
        };

    const canReadPayroll = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:read",
    );

    const safeStaff = rawSnapshot.staff.map((s) =>
      redactSensitiveStaffFields(actor, s, canReadPayroll),
    );
    const safeFiltered = paged.staff.map((s) =>
      redactSensitiveStaffFields(actor, s, canReadPayroll),
    );

    const snapshot: StaffWorkspaceSnapshot = {
      ...rawSnapshot,
      staff: filters ? safeFiltered : safeStaff,
      directoryPagination: {
        total: paged.total,
        page: paged.page,
        pageSize: paged.pageSize,
        totalPages: paged.totalPages,
      },
      salaryStructures: canReadPayroll ? rawSnapshot.salaryStructures : [],
      payrollRuns: canReadPayroll ? rawSnapshot.payrollRuns : [],
      departmentCatalog,
    };

    const analytics = computeStaffAnalytics({
      staff: snapshot.staff,
      directoryTotal: rawSnapshot.directoryPagination?.total ?? snapshot.staff.length,
      maxStaffLimit: snapshot.maxStaffLimit,
      todayAttendance: snapshot.todayAttendance,
      leaveRequests: snapshot.leaveRequests,
      payrollRuns: snapshot.payrollRuns,
      openTasksCount: (snapshot.tasks ?? []).filter((t) => t.status !== "COMPLETED").length,
      trainingRecordsCount: (snapshot.trainingRecords ?? []).length,
    });

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        totalStaff: analytics.kpis.totalStaff,
        attendanceDate: snapshot.attendanceDate,
      },
      "Enterprise Staff HRMS workspace loaded",
    );

    return {
      snapshot,
      analytics,
      filteredStaff: safeFiltered,
      pagination: {
        total: paged.total,
        page: paged.page,
        pageSize: paged.pageSize,
        totalPages: paged.totalPages,
      },
    };
  },

  async getStaffDetail(actor: StaffActorContext, staffId: string): Promise<StaffMemberRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:read");
    const staff = await staffRepository.getStaffById(actor.schoolId, staffId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    const canReadPayroll = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:payroll:read",
    );
    return redactSensitiveStaffFields(actor, staff, canReadPayroll);
  },

  async createStaff(actor: StaffActorContext, input: CreateStaffInput): Promise<StaffMemberRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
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
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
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
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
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
      details: { staffCategory: updated.staffCategory, status: updated.status },
    });
    return updated;
  },

  async processStaffExit(
    actor: StaffActorContext,
    staffId: string,
    input: ProcessStaffExitInput,
  ): Promise<StaffMemberRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:exit");
    const updated = await staffRepository.processStaffExit(
      actor.schoolId,
      staffId,
      actor.userName,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_EXIT_PROCESSED",
      entityType: "staff_members",
      entityId: updated.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { newStatus: input.newStatus, exitDate: input.exitDate, clearanceDone: input.clearanceDone },
    });
    return updated;
  },

  async updatePortalAccess(
    actor: StaffActorContext,
    staffId: string,
    input: StaffPortalActionInput,
  ): Promise<StaffMemberRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:portal");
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
      details: { action: input.action, portalStatus: updated.portalStatus },
    });
    return updated;
  },

  async upsertBranch(
    actor: StaffActorContext,
    input: UpsertBranchInput,
  ): Promise<SchoolBranchRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
    const branch = await staffRepository.upsertBranch(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "SCHOOL_BRANCH_UPSERTED",
      entityType: "school_branches",
      entityId: branch.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { name: branch.name, code: branch.code },
    });
    return branch;
  },

  async upsertShift(actor: StaffActorContext, input: UpsertShiftInput): Promise<StaffShiftRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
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
      details: { name: shift.name },
    });
    return shift;
  },

  async issueQrSession(
    actor: StaffActorContext,
    input: IssueQrSessionInput,
  ): Promise<StaffQrSessionRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:attendance:write",
    );
    const session = await staffRepository.issueQrSession(
      actor.schoolId,
      actor.userId,
      actor.userName,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_QR_SESSION_ISSUED",
      entityType: "staff_qr_sessions",
      entityId: session.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { expiresAt: session.expiresAt },
    });
    return session;
  },

  async scanQrAttendance(
    actor: StaffActorContext,
    input: ScanQrAttendanceInput,
  ): Promise<{ scan: StaffQrScanRecord; attendance: StaffAttendanceEntry }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:read",
    );
    const res = await staffRepository.scanQrAttendance(actor.schoolId, actor.userId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_QR_SCANNED",
      entityType: "staff_qr_scan_events",
      entityId: res.scan.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { staffId: input.staffId, eventType: input.eventType },
    });
    return res;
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
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:read");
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
      details: { staffId: created.staffId, leaveType: created.leaveTypeCode },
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
      details: { year: run.year, month: run.month, totalNetPaise: run.totalNetPaise },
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

  async createTrainingRecord(
    actor: StaffActorContext,
    input: CreateTrainingRecordInput,
  ): Promise<StaffTrainingRecordItem> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
    const rec = await staffRepository.createTrainingRecord(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_TRAINING_RECORDED",
      entityType: "staff_training_records",
      entityId: rec.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { recordType: rec.recordType, title: rec.title },
    });
    return rec;
  },

  async createTask(actor: StaffActorContext, input: CreateTaskInput): Promise<StaffTaskRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:tasks:write",
    );
    const task = await staffRepository.createTask(actor.schoolId, actor.userName, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_TASK_ASSIGNED",
      entityType: "staff_task_assignments",
      entityId: task.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { staffId: task.staffId, priority: task.priority },
    });
    return task;
  },

  async updateTaskStatus(
    actor: StaffActorContext,
    taskId: string,
    status: StaffTaskStatus,
  ): Promise<StaffTaskRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:read");
    return staffRepository.updateTaskStatus(actor.schoolId, taskId, status, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
  },

  async createPerformanceReview(
    actor: StaffActorContext,
    input: CreatePerformanceReviewInput,
  ): Promise<StaffPerformanceReviewRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "staff:reviews:write",
    );
    const review = await staffRepository.createPerformanceReview(
      actor.schoolId,
      actor.userName,
      input,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_PERFORMANCE_REVIEWED",
      entityType: "staff_performance_reviews",
      entityId: review.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { staffId: review.staffId, rating: review.rating },
    });
    return review;
  },

  async listDepartments(actor: StaffActorContext): Promise<StaffDepartmentDesignationRecord[]> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:read");
    return teacherDirectoryStore.getDepartmentCatalog(actor.schoolId);
  },

  async upsertDepartmentRecord(
    actor: StaffActorContext,
    input: UpsertDepartmentRecordInput,
  ): Promise<StaffDepartmentDesignationRecord> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
    const rec = await teacherDirectoryStore.upsertDepartmentRecord(actor.schoolId, input);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "STAFF_DEPARTMENT_UPDATED",
      entityType: "staff_departments",
      entityId: rec.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { departmentName: rec.departmentName, designationsCount: rec.designations.length },
    });
    return rec;
  },

  async deleteDepartmentRecord(actor: StaffActorContext, id: string): Promise<void> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "staff:write");
    await teacherDirectoryStore.deleteDepartmentRecord(actor.schoolId, id);
  },
};
