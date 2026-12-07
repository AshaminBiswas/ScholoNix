/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomBytes, randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/database/client";
import { tenantShardRouter } from "@/server/tenant/shard-router";
import { BaseTenantRepository } from "@/server/repositories/base-tenant-repository";
import { tenantCache } from "@/server/integrations/redis";
import { hashPassword } from "@/server/security/crypto";
import {
  ConflictError,
  NotFoundError,
  TenantNotFoundError,
  ValidationError,
} from "@/lib/errors";
import { filterAndSortStaff } from "@/modules/staff/analytics";
import { signStaffQrPayload, verifyStaffQrPayload } from "@/modules/staff/qr-crypto";
import type {
  PayrollRunRecord,
  PayrollRunStatus,
  SchoolBranchRecord,
  StaffAttendanceEntry,
  StaffAttendanceStatus,
  StaffCategory,
  StaffEmploymentType,
  StaffFilterParams,
  StaffLeaveBalanceRecord,
  StaffLeaveRequestRecord,
  StaffLeaveStatus,
  StaffLeaveTransactionRecord,
  StaffLeaveTypeRecord,
  StaffLifecycleStatus,
  StaffMemberRecord,
  StaffPayslipRecord,
  StaffPerformanceReviewRecord,
  StaffPortalStatus,
  StaffQrScanRecord,
  StaffQrSessionRecord,
  StaffSalaryRecord,
  StaffShiftRecord,
  StaffStatusHistoryRecord,
  StaffTaskPriority,
  StaffTaskRecord,
  StaffTaskStatus,
  StaffTrainingRecordItem,
  StaffWorkspaceSnapshot,
  TrainingRecordType,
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAFF_CACHE_KEY = "staff:snapshot:v2";
const TX_OPTIONS = { maxWait: 10_000, timeout: 25_000 };

const DEFAULT_LEAVE_TYPES = [
  { code: "CL", name: "Casual Leave", annualQuota: 12, isPaid: true, carryForward: false },
  { code: "CCL", name: "Compensatory Casual Leave", annualQuota: 6, isPaid: true, carryForward: false },
  { code: "SL", name: "Sick Leave", annualQuota: 10, isPaid: true, carryForward: false },
  { code: "EL", name: "Earned Leave", annualQuota: 15, isPaid: true, carryForward: true },
  { code: "LWP", name: "Leave Without Pay", annualQuota: 30, isPaid: false, carryForward: false },
];

interface MemoryStaffState {
  maxStaffLimit: number;
  branches: Record<string, SchoolBranchRecord>;
  shifts: Record<string, StaffShiftRecord>;
  staff: Record<string, StaffMemberRecord>;
  attendance: Record<string, StaffAttendanceEntry>;
  qrSessions: Record<string, StaffQrSessionRecord>;
  qrScanEvents: StaffQrScanRecord[];
  qrIdempotency: Set<string>;
  leaveTypes: Record<string, StaffLeaveTypeRecord>;
  leaveBalances: Record<string, StaffLeaveBalanceRecord>;
  leaveTransactions: StaffLeaveTransactionRecord[];
  leaveRequests: Record<string, StaffLeaveRequestRecord>;
  salaries: Record<string, StaffSalaryRecord>;
  payrollRuns: Record<string, PayrollRunRecord>;
  trainingRecords: Record<string, StaffTrainingRecordItem>;
  tasks: Record<string, StaffTaskRecord>;
  performanceReviews: Record<string, StaffPerformanceReviewRecord>;
  statusHistory: StaffStatusHistoryRecord[];
}

const globalForStaff = globalThis as unknown as {
  __scholonixStaffMemoryStore?: Record<string, MemoryStaffState>;
  __scholonixStaffCaps?: { hasTable: boolean; hasEnterprise: boolean; checkedAt: number };
  __scholonixStaffFlights?: Map<string, Promise<StaffWorkspaceSnapshot>>;
};

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMemoryStore(schoolId: string): MemoryStaffState {
  if (!globalForStaff.__scholonixStaffMemoryStore) {
    globalForStaff.__scholonixStaffMemoryStore = {};
  }
  if (!globalForStaff.__scholonixStaffMemoryStore[schoolId]) {
    const defaultShiftId = randomUUID();
    const mainBranchId = randomUUID();
    const leaveTypes: Record<string, StaffLeaveTypeRecord> = {};
    for (const lt of DEFAULT_LEAVE_TYPES) {
      const id = randomUUID();
      leaveTypes[id] = { id, schoolId, ...lt };
    }

    globalForStaff.__scholonixStaffMemoryStore[schoolId] = {
      maxStaffLimit: 25_000,
      branches: {
        [mainBranchId]: {
          id: mainBranchId,
          schoolId,
          name: "Main Campus",
          code: "MAIN",
          city: "Campus HQ",
          isMain: true,
          status: "ACTIVE",
        },
      },
      shifts: {
        [defaultShiftId]: {
          id: defaultShiftId,
          schoolId,
          name: "General Morning Shift",
          startTime: "08:00",
          endTime: "15:30",
          graceMinutes: 15,
          workingDaysMask: "1111110",
          isDefault: true,
        },
      },
      staff: {},
      attendance: {},
      qrSessions: {},
      qrScanEvents: [],
      qrIdempotency: new Set(),
      leaveTypes,
      leaveBalances: {},
      leaveTransactions: [],
      leaveRequests: {},
      salaries: {},
      payrollRuns: {},
      trainingRecords: {},
      tasks: {},
      performanceReviews: {},
      statusHistory: [],
    };
  }
  return globalForStaff.__scholonixStaffMemoryStore[schoolId]!;
}

export function resetInMemoryStaffStoreForTests(): void {
  globalForStaff.__scholonixStaffMemoryStore = {};
}

export function setInMemorySchoolStaffLimitForTests(
  schoolId: string,
  maxStaffLimit: number,
): void {
  getMemoryStore(schoolId).maxStaffLimit = maxStaffLimit;
}

async function singleFlightStaff(
  key: string,
  loader: () => Promise<StaffWorkspaceSnapshot>,
): Promise<StaffWorkspaceSnapshot> {
  if (!globalForStaff.__scholonixStaffFlights) {
    globalForStaff.__scholonixStaffFlights = new Map();
  }
  const existing = globalForStaff.__scholonixStaffFlights.get(key);
  if (existing) return existing;
  const promise = loader().finally(() => {
    globalForStaff.__scholonixStaffFlights?.delete(key);
  });
  globalForStaff.__scholonixStaffFlights.set(key, promise);
  return promise;
}

async function inspectStaffCapabilities(
  tx: Prisma.TransactionClient,
): Promise<{ hasTable: boolean; hasEnterprise: boolean }> {
  if (
    globalForStaff.__scholonixStaffCaps &&
    Date.now() - globalForStaff.__scholonixStaffCaps.checkedAt < 60_000
  ) {
    return {
      hasTable: globalForStaff.__scholonixStaffCaps.hasTable,
      hasEnterprise: globalForStaff.__scholonixStaffCaps.hasEnterprise,
    };
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT
        to_regclass('public.staff_members') IS NOT NULL AS base_ready,
        to_regclass('public.staff_qr_sessions') IS NOT NULL AS ent_ready
    `) as Array<{ base_ready: boolean; ent_ready: boolean }>;
    const hasTable = Boolean(rows[0]?.base_ready);
    const hasEnterprise = Boolean(rows[0]?.ent_ready);
    globalForStaff.__scholonixStaffCaps = {
      hasTable,
      hasEnterprise,
      checkedAt: Date.now(),
    };
    return { hasTable, hasEnterprise };
  } catch {
    return { hasTable: false, hasEnterprise: false };
  }
}

async function runTenantStaffTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { asPlatformAdmin?: boolean },
): Promise<T> {
  if (!UUID_REGEX.test(schoolId)) {
    throw new TenantNotFoundError("Invalid tenant school identifier.");
  }
  return db.$transaction(async (tx) => {
    if (options?.asPlatformAdmin) {
      await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
    }
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  }, TX_OPTIONS);
}

function generateStaffCode(category: StaffCategory): string {
  const prefix = category === "TEACHING" ? "TCH" : "STF";
  return `${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function enumerateDateRange(fromIso: string, toIso: string): string[] {
  const start = new Date(`${fromIso}T00:00:00Z`);
  const end = new Date(`${toIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new ValidationError("Leave toDate must be on or after fromDate.");
  }
  const days: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && days.length < 62) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

function monthBounds(year: number, month: number): { start: string; end: string } {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}` };
}

function mapStaffRow(row: any, salaryMap?: Map<string, number>): StaffMemberRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    userId: row.userId ?? null,
    teacherProfileId: row.teacherProfileId ?? null,
    branchId: row.branchId ?? null,
    branchName: row.branch?.name ?? null,
    shiftId: row.shiftId ?? null,
    shiftName: row.shift?.name ?? null,
    reportingManagerId: row.reportingManagerId ?? null,
    employeeCode: row.employeeCode,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email ?? null,
    gender: row.gender ?? null,
    staffCategory: (row.staffCategory as StaffCategory) || "OPERATIONS",
    department: row.department || "Administration",
    designation: row.designation || "Staff",
    employmentType: (row.employmentType as StaffEmploymentType) || "FULL_TIME",
    qualification: row.qualification ?? null,
    experienceYears: Number(row.experienceYears ?? 0),
    joiningDate: row.joiningDate ? new Date(row.joiningDate).toISOString().slice(0, 10) : null,
    emergencyContactName: row.emergencyContactName ?? null,
    emergencyContactPhone: row.emergencyContactPhone ?? null,
    bankName: row.bankName ?? null,
    bankAccountMasked: row.bankAccountMasked ?? null,
    ifscCode: row.ifscCode ?? null,
    panMasked: row.panMasked ?? null,
    portalStatus: (row.portalStatus as StaffPortalStatus) || "NOT_INVITED",
    status: (row.status as StaffLifecycleStatus) || "ACTIVE",
    exitDate: row.exitDate ? new Date(row.exitDate).toISOString().slice(0, 10) : null,
    exitReason: row.exitReason ?? null,
    notes: row.notes ?? null,
    salaryNetPaise: salaryMap?.get(row.id) ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function ensureMemoryMemberBalances(store: MemoryStaffState, schoolId: string, staffId: string) {
  const year = new Date().getUTCFullYear();
  for (const lt of Object.values(store.leaveTypes)) {
    const key = `${staffId}:${lt.id}:${year}`;
    if (!store.leaveBalances[key]) {
      store.leaveBalances[key] = {
        id: randomUUID(),
        schoolId,
        staffId,
        leaveTypeId: lt.id,
        leaveTypeCode: lt.code,
        leaveTypeName: lt.name,
        year,
        allocatedHalf: lt.annualQuota * 2,
        usedHalf: 0,
      };
    }
  }
}

class StaffRepository extends BaseTenantRepository {
  private requireSchoolId(explicitSchoolId?: string): string {
    const sid = this.getSchoolId(explicitSchoolId);
    if (!sid || !sid.trim()) {
      throw new TenantNotFoundError("School tenant identifier is required.");
    }
    return sid.trim();
  }

  private async invalidateCaches(schoolId: string): Promise<void> {
    await Promise.all([
      tenantCache.del(schoolId, STAFF_CACHE_KEY).catch(() => {}),
      tenantCache.del(schoolId, "teachers:snapshot:v1").catch(() => {}),
    ]);
  }

  /**
   * 20,000+ staff-ready server-side paginated SQL query (uses DB WHERE/SKIP/TAKE + COUNT).
   */
  async queryPaginatedDirectory(
    explicitSchoolId: string,
    filters?: StaffFilterParams,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{
    staff: StaffMemberRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters?.pageSize ?? 25));

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const filtered = filterAndSortStaff(Object.values(mem.staff), filters);
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(page, totalPages);
      const staff = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
      return { staff, total, page: safePage, pageSize, totalPages };
    }

    return tenantShardRouter.runTenantTx(
      schoolId,
      async (tx) => {
        const where: Prisma.StaffMemberWhereInput = { schoolId };
        if (filters?.category && filters.category !== "ALL") {
          where.staffCategory = filters.category;
        }
        if (filters?.branchId && filters.branchId !== "ALL") {
          where.branchId = filters.branchId;
        }
        if (filters?.department && filters.department !== "ALL") {
          where.department = { equals: filters.department, mode: "insensitive" };
        }
        if (filters?.status && filters.status !== "ALL") {
          where.status = filters.status;
        }
        if (filters?.portalStatus && filters.portalStatus !== "ALL") {
          where.portalStatus = filters.portalStatus;
        }
        if (filters?.search?.trim()) {
          const q = filters.search.trim();
          where.OR = [
            { fullName: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { designation: { contains: q, mode: "insensitive" } },
            { department: { contains: q, mode: "insensitive" } },
          ];
        }

        const total = await tx.staffMember.count({ where });
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        const safePage = Math.min(page, totalPages);
        const dir = filters?.sortDir === "desc" ? "desc" : "asc";
        const sortBy = filters?.sortBy ?? "fullName";
        const orderBy: Prisma.StaffMemberOrderByWithRelationInput = { [sortBy]: dir };

        const rows = await tx.staffMember.findMany({
          where,
          include: {
            shift: { select: { name: true } },
            branch: { select: { name: true } },
          },
          orderBy,
          skip: (safePage - 1) * pageSize,
          take: pageSize,
        });

        return {
          staff: rows.map((r) => mapStaffRow(r)),
          total,
          page: safePage,
          pageSize,
          totalPages,
        };
      },
      { access: "read", asPlatformAdmin: options?.asPlatformAdmin },
    );
  }

  async getSnapshot(
    explicitSchoolId?: string,
    options?: { asPlatformAdmin?: boolean; attendanceDate?: string },
  ): Promise<StaffWorkspaceSnapshot> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const attDate = options?.attendanceDate || todayIsoDate();

    if (process.env.NODE_ENV !== "test" && attDate === todayIsoDate()) {
      const cached = await tenantCache.get<StaffWorkspaceSnapshot>(schoolId, STAFF_CACHE_KEY);
      if (cached) return cached;
    }

    const loader = async (): Promise<StaffWorkspaceSnapshot> => {
      if (process.env.NODE_ENV === "test") {
        const mem = getMemoryStore(schoolId);
        const salaryLatestMap = new Map<string, number>();
        for (const sal of Object.values(mem.salaries)) {
          salaryLatestMap.set(sal.staffId, sal.netTemplatePaise);
        }
        const staffList = Object.values(mem.staff)
          .map((s) => ({ ...s, salaryNetPaise: salaryLatestMap.get(s.id) ?? s.salaryNetPaise }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName));
        const todayAttendance = Object.values(mem.attendance).filter(
          (a) => a.attendanceDate === attDate,
        );
        const payrollRuns = Object.values(mem.payrollRuns).sort(
          (a, b) => b.year * 100 + b.month - (a.year * 100 + a.month),
        );
        const now = Date.now();
        const activeQrSession =
          Object.values(mem.qrSessions)
            .filter((q) => !q.revokedAt && new Date(q.expiresAt).getTime() > now)
            .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0] ?? null;

        return {
          schoolId,
          schoolName: "School Workspace",
          schoolSlug: schoolId,
          maxStaffLimit: mem.maxStaffLimit,
          attendanceDate: attDate,
          staff: staffList,
          directoryPagination: {
            total: staffList.length,
            page: 1,
            pageSize: 50,
            totalPages: Math.max(1, Math.ceil(staffList.length / 50)),
          },
          branches: Object.values(mem.branches),
          shifts: Object.values(mem.shifts),
          todayAttendance,
          activeQrSession,
          qrScanEvents: mem.qrScanEvents.slice(0, 40),
          leaveTypes: Object.values(mem.leaveTypes),
          leaveBalances: Object.values(mem.leaveBalances),
          leaveTransactions: mem.leaveTransactions.slice(0, 60),
          leaveRequests: Object.values(mem.leaveRequests).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          ),
          salaryStructures: Object.values(mem.salaries),
          payrollRuns,
          trainingRecords: Object.values(mem.trainingRecords),
          tasks: Object.values(mem.tasks),
          performanceReviews: Object.values(mem.performanceReviews),
          statusHistory: mem.statusHistory,
          departments: Array.from(
            new Set(staffList.map((s) => s.department).filter(Boolean)),
          ).sort(),
        };
      }

      const snap = await runTenantStaffTx(
        schoolId,
        async (tx) => {
          const school = await tx.school.findUnique({
            where: { id: schoolId },
            select: { id: true, name: true, slug: true, maxStaffLimit: true },
          });
          if (!school) throw new TenantNotFoundError("School not found.");

          const caps = await inspectStaffCapabilities(tx);
          if (!caps.hasTable) {
            return {
              schoolId: school.id,
              schoolName: school.name,
              schoolSlug: school.slug,
              maxStaffLimit: Math.max(school.maxStaffLimit, 20_000),
              attendanceDate: attDate,
              staff: [],
              shifts: [],
              todayAttendance: [],
              leaveTypes: [],
              leaveBalances: [],
              leaveRequests: [],
              salaryStructures: [],
              payrollRuns: [],
              departments: [],
            };
          }

          await tx.staffLeaveType.createMany({
            data: DEFAULT_LEAVE_TYPES.map((lt) => ({ schoolId, ...lt })),
            skipDuplicates: true,
          });
          const shiftCount = await tx.staffShift.count({ where: { schoolId } });
          if (shiftCount === 0) {
            await tx.staffShift.create({
              data: {
                schoolId,
                name: "General Morning Shift",
                startTime: "08:00",
                endTime: "15:30",
                graceMinutes: 15,
                workingDaysMask: "1111110",
                isDefault: true,
              },
            });
          }

          const currentYear = new Date().getUTCFullYear();
          const [
            totalStaffCount,
            rawStaff,
            rawShifts,
            rawAtt,
            rawLeaveTypes,
            rawBalances,
            rawRequests,
            rawSalaries,
            rawRuns,
          ] = await Promise.all([
            tx.staffMember.count({ where: { schoolId } }),
            tx.staffMember.findMany({
              where: { schoolId },
              include: {
                shift: { select: { name: true } },
                ...(caps.hasEnterprise ? { branch: { select: { name: true } } } : {}),
              },
              orderBy: { fullName: "asc" },
              take: 50,
            }),
            tx.staffShift.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
            tx.staffAttendanceRecord.findMany({
              where: { schoolId, attendanceDate: new Date(`${attDate}T00:00:00Z`) },
              take: 250,
            }),
            tx.staffLeaveType.findMany({ where: { schoolId }, orderBy: { code: "asc" } }),
            tx.staffLeaveBalance.findMany({
              where: { schoolId, year: currentYear },
              include: { leaveType: { select: { code: true, name: true } } },
              take: 250,
            }),
            tx.staffLeaveRequest.findMany({
              where: { schoolId },
              include: {
                staff: { select: { fullName: true, employeeCode: true, department: true } },
                leaveType: { select: { code: true, name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 60,
            }),
            tx.staffSalaryStructure.findMany({
              where: { schoolId },
              orderBy: { effectiveFrom: "desc" },
              take: 250,
            }),
            tx.payrollRun.findMany({
              where: { schoolId },
              include: {
                payslips: {
                  include: {
                    staff: {
                      select: {
                        fullName: true,
                        employeeCode: true,
                        department: true,
                        designation: true,
                      },
                    },
                  },
                  take: 100,
                },
              },
              orderBy: [{ year: "desc" }, { month: "desc" }],
              take: 12,
            }),
          ]);

          let branches: SchoolBranchRecord[] = [];
          let activeQrSession: StaffQrSessionRecord | null = null;
          let qrScanEvents: StaffQrScanRecord[] = [];
          let leaveTransactions: StaffLeaveTransactionRecord[] = [];
          let trainingRecords: StaffTrainingRecordItem[] = [];
          let tasks: StaffTaskRecord[] = [];
          let performanceReviews: StaffPerformanceReviewRecord[] = [];
          let statusHistory: StaffStatusHistoryRecord[] = [];

          if (caps.hasEnterprise) {
            const [
              branchRows,
              qrRow,
              qrScansRaw,
              ltxRaw,
              trRaw,
              taskRaw,
              perfRaw,
              histRaw,
            ] = await Promise.all([
              tx.schoolBranch.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
              tx.staffQrSession.findFirst({
                where: { schoolId, revokedAt: null, expiresAt: { gt: new Date() } },
                include: { branch: { select: { name: true } } },
                orderBy: { expiresAt: "desc" },
              }),
              tx.staffQrScanEvent.findMany({
                where: { schoolId },
                include: { staff: { select: { fullName: true, employeeCode: true } } },
                orderBy: { occurredAt: "desc" },
                take: 40,
              }),
              tx.staffLeaveTransaction.findMany({
                where: { schoolId },
                include: { staff: { select: { fullName: true } } },
                orderBy: { createdAt: "desc" },
                take: 60,
              }),
              tx.staffTrainingRecord.findMany({
                where: { schoolId },
                include: { staff: { select: { fullName: true } } },
                orderBy: { createdAt: "desc" },
                take: 60,
              }),
              tx.staffTaskAssignment.findMany({
                where: { schoolId },
                include: { staff: { select: { fullName: true } } },
                orderBy: { createdAt: "desc" },
                take: 60,
              }),
              tx.staffPerformanceReview.findMany({
                where: { schoolId },
                include: { staff: { select: { fullName: true } } },
                orderBy: { createdAt: "desc" },
                take: 60,
              }),
              tx.staffStatusHistory.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                take: 50,
              }),
            ]);

            branches = branchRows.map((b) => ({
              id: b.id,
              schoolId: b.schoolId,
              name: b.name,
              code: b.code,
              city: b.city ?? null,
              isMain: b.isMain,
              status: b.status,
            }));

            if (qrRow) {
              activeQrSession = {
                id: qrRow.id,
                schoolId: qrRow.schoolId,
                branchId: qrRow.branchId ?? null,
                branchName: qrRow.branch?.name ?? null,
                nonce: qrRow.nonce,
                qrPayload: signStaffQrPayload({
                  sessionId: qrRow.id,
                  schoolId: qrRow.schoolId,
                  nonce: qrRow.nonce,
                  expiresAtMs: qrRow.expiresAt.getTime(),
                }),
                issuedByName: qrRow.issuedByName,
                expiresAt: qrRow.expiresAt.toISOString(),
                revokedAt: null,
              };
            }

            qrScanEvents = qrScansRaw.map((q) => ({
              id: q.id,
              schoolId: q.schoolId,
              sessionId: q.sessionId,
              staffId: q.staffId,
              staffName: q.staff.fullName,
              employeeCode: q.staff.employeeCode,
              eventType: q.eventType as "CHECK_IN" | "CHECK_OUT",
              occurredAt: q.occurredAt.toISOString(),
            }));

            leaveTransactions = ltxRaw.map((t) => ({
              id: t.id,
              schoolId: t.schoolId,
              staffId: t.staffId,
              staffName: t.staff.fullName,
              leaveTypeCode: t.leaveTypeCode,
              year: t.year,
              transactionType: t.transactionType,
              deltaHalf: t.deltaHalf,
              balanceAfterHalf: t.balanceAfterHalf,
              referenceId: t.referenceId ?? null,
              remarks: t.remarks ?? null,
              createdAt: t.createdAt.toISOString(),
            }));

            trainingRecords = trRaw.map((tr) => ({
              id: tr.id,
              schoolId: tr.schoolId,
              staffId: tr.staffId,
              staffName: tr.staff.fullName,
              recordType: tr.recordType as TrainingRecordType,
              title: tr.title,
              organizer: tr.organizer,
              completedAt: tr.completedAt ? tr.completedAt.toISOString().slice(0, 10) : null,
              hoursOrCount: tr.hoursOrCount,
              referenceUrl: tr.referenceUrl ?? null,
              status: tr.status,
            }));

            tasks = taskRaw.map((tk) => ({
              id: tk.id,
              schoolId: tk.schoolId,
              staffId: tk.staffId,
              staffName: tk.staff.fullName,
              title: tk.title,
              description: tk.description ?? null,
              priority: tk.priority as StaffTaskPriority,
              dueDate: tk.dueDate ? tk.dueDate.toISOString().slice(0, 10) : null,
              status: tk.status as StaffTaskStatus,
              assignedByName: tk.assignedByName,
              completedAt: tk.completedAt ? tk.completedAt.toISOString() : null,
            }));

            performanceReviews = perfRaw.map((pr) => ({
              id: pr.id,
              schoolId: pr.schoolId,
              staffId: pr.staffId,
              staffName: pr.staff.fullName,
              reviewPeriod: pr.reviewPeriod,
              rating: pr.rating,
              reviewerName: pr.reviewerName,
              goals: pr.goals ?? null,
              feedback: pr.feedback ?? null,
              status: pr.status,
              createdAt: pr.createdAt.toISOString(),
            }));

            statusHistory = histRaw.map((h) => ({
              id: h.id,
              schoolId: h.schoolId,
              staffId: h.staffId,
              oldStatus: h.oldStatus,
              newStatus: h.newStatus,
              reason: h.reason,
              clearanceDone: h.clearanceDone,
              changedByName: h.changedByName,
              createdAt: h.createdAt.toISOString(),
            }));
          }

          const salaryLatestMap = new Map<string, number>();
          const seenSalaryStaff = new Set<string>();
          const salaryStructures: StaffSalaryRecord[] = [];
          for (const sal of rawSalaries) {
            if (!seenSalaryStaff.has(sal.staffId)) {
              seenSalaryStaff.add(sal.staffId);
              salaryLatestMap.set(sal.staffId, sal.netTemplatePaise);
              salaryStructures.push({
                id: sal.id,
                schoolId: sal.schoolId,
                staffId: sal.staffId,
                effectiveFrom: new Date(sal.effectiveFrom).toISOString().slice(0, 10),
                basicPaise: sal.basicPaise,
                hraPaise: sal.hraPaise,
                allowancesPaise: sal.allowancesPaise,
                deductionsPaise: sal.deductionsPaise,
                netTemplatePaise: sal.netTemplatePaise,
                notes: sal.notes ?? null,
              });
            }
          }

          const staff = rawStaff.map((r) => mapStaffRow(r, salaryLatestMap));

          return {
            schoolId: school.id,
            schoolName: school.name,
            schoolSlug: school.slug,
            maxStaffLimit: Math.max(school.maxStaffLimit, 20_000),
            attendanceDate: attDate,
            staff,
            directoryPagination: {
              total: totalStaffCount,
              page: 1,
              pageSize: 50,
              totalPages: Math.max(1, Math.ceil(totalStaffCount / 50)),
            },
            branches,
            shifts: rawShifts.map((sh) => ({
              id: sh.id,
              schoolId: sh.schoolId,
              name: sh.name,
              startTime: sh.startTime,
              endTime: sh.endTime,
              graceMinutes: sh.graceMinutes,
              workingDaysMask: sh.workingDaysMask,
              isDefault: sh.isDefault,
            })),
            todayAttendance: rawAtt.map((a) => ({
              id: a.id,
              schoolId: a.schoolId,
              staffId: a.staffId,
              attendanceDate: new Date(a.attendanceDate).toISOString().slice(0, 10),
              status: a.status as StaffAttendanceStatus,
              checkInTime: a.checkInTime ?? null,
              checkOutTime: a.checkOutTime ?? null,
              remarks: a.remarks ?? null,
            })),
            activeQrSession,
            qrScanEvents,
            leaveTypes: rawLeaveTypes.map((lt) => ({
              id: lt.id,
              schoolId: lt.schoolId,
              code: lt.code,
              name: lt.name,
              annualQuota: lt.annualQuota,
              isPaid: lt.isPaid,
              carryForward: lt.carryForward,
            })),
            leaveBalances: rawBalances.map((lb) => ({
              id: lb.id,
              schoolId: lb.schoolId,
              staffId: lb.staffId,
              leaveTypeId: lb.leaveTypeId,
              leaveTypeCode: lb.leaveType.code,
              leaveTypeName: lb.leaveType.name,
              year: lb.year,
              allocatedHalf: lb.allocatedHalf,
              usedHalf: lb.usedHalf,
            })),
            leaveTransactions,
            leaveRequests: rawRequests.map((lr) => ({
              id: lr.id,
              schoolId: lr.schoolId,
              staffId: lr.staffId,
              staffName: lr.staff.fullName,
              employeeCode: lr.staff.employeeCode,
              department: lr.staff.department,
              leaveTypeId: lr.leaveTypeId,
              leaveTypeCode: lr.leaveType.code,
              leaveTypeName: lr.leaveType.name,
              fromDate: new Date(lr.fromDate).toISOString().slice(0, 10),
              toDate: new Date(lr.toDate).toISOString().slice(0, 10),
              halfDaysCount: lr.halfDaysCount,
              reason: lr.reason,
              status: lr.status as StaffLeaveStatus,
              reviewedBy: lr.reviewedBy ?? null,
              reviewRemarks: lr.reviewRemarks ?? null,
              reviewedAt: lr.reviewedAt ? new Date(lr.reviewedAt).toISOString() : null,
              createdAt: new Date(lr.createdAt).toISOString(),
            })),
            salaryStructures,
            payrollRuns: rawRuns.map((pr) => ({
              id: pr.id,
              schoolId: pr.schoolId,
              year: pr.year,
              month: pr.month,
              idempotencyKey: pr.idempotencyKey,
              status: pr.status as PayrollRunStatus,
              workingDays: pr.workingDays,
              totalStaff: pr.totalStaff,
              totalGrossPaise: pr.totalGrossPaise,
              totalDeductionPaise: pr.totalDeductionPaise,
              totalNetPaise: pr.totalNetPaise,
              approvedByName: pr.approvedByName ?? null,
              approvedAt: pr.approvedAt ? new Date(pr.approvedAt).toISOString() : null,
              paidAt: pr.paidAt ? new Date(pr.paidAt).toISOString() : null,
              notes: pr.notes ?? null,
              createdAt: new Date(pr.createdAt).toISOString(),
              payslips: pr.payslips.map((ps) => ({
                id: ps.id,
                schoolId: ps.schoolId,
                payrollRunId: ps.payrollRunId,
                staffId: ps.staffId,
                staffName: ps.staff.fullName,
                employeeCode: ps.staff.employeeCode,
                department: ps.staff.department,
                designation: ps.staff.designation,
                workingDays: ps.workingDays,
                presentHalfDays: ps.presentHalfDays,
                lopHalfDays: ps.lopHalfDays,
                grossPaise: ps.grossPaise,
                deductionPaise: ps.deductionPaise,
                netPaise: ps.netPaise,
                breakdownJson: (ps.breakdownJson as StaffPayslipRecord["breakdownJson"]) ?? null,
                status: ps.status as PayrollRunStatus,
                paymentRef: ps.paymentRef ?? null,
                paidAt: ps.paidAt ? new Date(ps.paidAt).toISOString() : null,
              })),
            })),
            trainingRecords,
            tasks,
            performanceReviews,
            statusHistory,
            departments: Array.from(
              new Set(staff.map((s) => s.department).filter(Boolean)),
            ).sort(),
          };
        },
        options,
      );

      if (attDate === todayIsoDate()) {
        await tenantCache.set(schoolId, STAFF_CACHE_KEY, snap, 120);
      }
      return snap;
    };

    if (attDate === todayIsoDate()) {
      return singleFlightStaff(`${schoolId}:${attDate}`, loader);
    }
    return loader();
  }

  async getStaffById(
    explicitSchoolId: string,
    staffId: string,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffMemberRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const found = mem.staff[staffId];
      if (!found) throw new NotFoundError("Staff member not found.");
      return found;
    }

    return tenantShardRouter.runTenantTx(
      schoolId,
      async (tx) => {
        const row = await tx.staffMember.findFirst({
          where: { id: staffId, schoolId },
          include: { shift: { select: { name: true } }, branch: { select: { name: true } } },
        });
        if (!row) throw new NotFoundError("Staff member not found.");
        const latestSal = await tx.staffSalaryStructure.findFirst({
          where: { schoolId, staffId },
          orderBy: { effectiveFrom: "desc" },
        });
        const map = new Map<string, number>();
        if (latestSal) map.set(row.id, latestSal.netTemplatePaise);
        return mapStaffRow(row, map);
      },
      { access: "read", asPlatformAdmin: options?.asPlatformAdmin },
    );
  }

  async createStaffMember(
    explicitSchoolId: string,
    input: CreateStaffInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffMemberRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const empCode = input.employeeCode?.trim() || generateStaffCode(input.staffCategory);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const activeCount = Object.values(mem.staff).filter(
        (s) => s.status === "ACTIVE" || s.status === "ON_LEAVE" || s.status === "INACTIVE",
      ).length;
      if (activeCount >= mem.maxStaffLimit) {
        throw new ConflictError(`School staff limit (${mem.maxStaffLimit}) reached.`);
      }
      if (
        Object.values(mem.staff).some(
          (s) => s.employeeCode.toLowerCase() === empCode.toLowerCase(),
        )
      ) {
        throw new ConflictError(`Employee code '${empCode}' already exists in this school.`);
      }
      const id = randomUUID();
      const now = new Date().toISOString();
      const shift = input.shiftId ? mem.shifts[input.shiftId] : Object.values(mem.shifts)[0];
      const branch = input.branchId ? mem.branches[input.branchId] : Object.values(mem.branches)[0];
      const created: StaffMemberRecord = {
        id,
        schoolId,
        userId: null,
        teacherProfileId: null,
        branchId: branch?.id ?? null,
        branchName: branch?.name ?? null,
        shiftId: shift?.id ?? null,
        shiftName: shift?.name ?? null,
        reportingManagerId: null,
        employeeCode: empCode,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        gender: input.gender ?? null,
        staffCategory: input.staffCategory,
        department: input.department.trim(),
        designation: input.designation.trim(),
        employmentType: input.employmentType,
        qualification: input.qualification?.trim() || null,
        experienceYears: input.experienceYears,
        joiningDate: input.joiningDate?.trim() || null,
        emergencyContactName: input.emergencyContactName?.trim() || null,
        emergencyContactPhone: input.emergencyContactPhone?.trim() || null,
        bankName: input.bankName?.trim() || null,
        bankAccountMasked: input.bankAccountMasked?.trim() || null,
        ifscCode: input.ifscCode?.trim() || null,
        panMasked: input.panMasked?.trim() || null,
        portalStatus: "NOT_INVITED",
        status: "ACTIVE",
        exitDate: null,
        exitReason: null,
        notes: input.notes?.trim() || null,
        salaryNetPaise: null,
        createdAt: now,
        updatedAt: now,
      };
      mem.staff[id] = created;
      ensureMemoryMemberBalances(mem, schoolId, id);
      return created;
    }

    const created = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const school = await tx.school.findUnique({
          where: { id: schoolId },
          select: { maxStaffLimit: true },
        });
        if (!school) throw new TenantNotFoundError("School not found.");

        const effectiveLimit = Math.max(school.maxStaffLimit, 20_000);
        const currentCount = await tx.staffMember.count({
          where: { schoolId, status: { in: ["ACTIVE", "ON_LEAVE", "INACTIVE"] } },
        });
        if (currentCount >= effectiveLimit) {
          throw new ConflictError(`School staff limit (${effectiveLimit}) reached.`);
        }

        const dup = await tx.staffMember.findFirst({
          where: { schoolId, employeeCode: empCode },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictError(`Employee code '${empCode}' already exists in this school.`);
        }

        const normalizedPhone = input.phone.replace(/[^0-9+]/g, "") || null;
        let teacherProfileId: string | null = null;

        if (input.staffCategory === "TEACHING") {
          const existingTeacher = await tx.teacherProfile.findFirst({
            where: { schoolId, employeeCode: empCode },
            select: { id: true },
          });
          if (existingTeacher) {
            teacherProfileId = existingTeacher.id;
          } else {
            const teacherRow = await tx.teacherProfile.create({
              data: {
                schoolId,
                employeeCode: empCode,
                fullName: input.fullName.trim(),
                phone: input.phone.trim(),
                normalizedPhone,
                email: input.email?.trim() || null,
                gender: input.gender ?? null,
                department: input.department.trim(),
                designation: input.designation.trim(),
                qualification: input.qualification?.trim() || null,
                experienceYears: input.experienceYears,
                joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
                subjectsJson: [],
                assignedClassesJson: [],
                weeklyLoadPeriods: 24,
                portalStatus: "NOT_INVITED",
                status: "ACTIVE",
                notes: input.notes?.trim() || null,
              },
            });
            teacherProfileId = teacherRow.id;
          }
        }

        const row = await tx.staffMember.create({
          data: {
            schoolId,
            teacherProfileId,
            branchId: input.branchId ?? null,
            shiftId: input.shiftId ?? null,
            employeeCode: empCode,
            fullName: input.fullName.trim(),
            phone: input.phone.trim(),
            normalizedPhone,
            email: input.email?.trim() || null,
            gender: input.gender ?? null,
            staffCategory: input.staffCategory,
            department: input.department.trim(),
            designation: input.designation.trim(),
            employmentType: input.employmentType,
            qualification: input.qualification?.trim() || null,
            experienceYears: input.experienceYears,
            joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
            emergencyContactName: input.emergencyContactName?.trim() || null,
            emergencyContactPhone: input.emergencyContactPhone?.trim() || null,
            bankName: input.bankName?.trim() || null,
            bankAccountMasked: input.bankAccountMasked?.trim() || null,
            ifscCode: input.ifscCode?.trim() || null,
            panMasked: input.panMasked?.trim() || null,
            portalStatus: "NOT_INVITED",
            status: "ACTIVE",
            notes: input.notes?.trim() || null,
          },
          include: { shift: { select: { name: true } }, branch: { select: { name: true } } },
        });

        const leaveTypes = await tx.staffLeaveType.findMany({ where: { schoolId } });
        const year = new Date().getUTCFullYear();
        if (leaveTypes.length > 0) {
          await tx.staffLeaveBalance.createMany({
            data: leaveTypes.map((lt) => ({
              schoolId,
              staffId: row.id,
              leaveTypeId: lt.id,
              year,
              allocatedHalf: lt.annualQuota * 2,
              usedHalf: 0,
            })),
            skipDuplicates: true,
          });
        }

        return mapStaffRow(row);
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return created;
  }

  async bulkImportStaff(
    explicitSchoolId: string,
    input: BulkImportStaffInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{ imported: number; skipped: number; staff: StaffMemberRecord[] }> {
    const imported: StaffMemberRecord[] = [];
    let skipped = 0;
    for (const row of input.rows) {
      try {
        const created = await this.createStaffMember(explicitSchoolId, row, options);
        imported.push(created);
      } catch (err) {
        if (err instanceof ConflictError && /limit/i.test(err.message)) {
          throw err;
        }
        skipped += 1;
      }
    }
    return { imported: imported.length, skipped, staff: imported };
  }

  async updateStaffMember(
    explicitSchoolId: string,
    staffId: string,
    input: UpdateStaffInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffMemberRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const existing = mem.staff[staffId];
      if (!existing) throw new NotFoundError("Staff member not found.");
      const shift =
        input.shiftId !== undefined
          ? input.shiftId
            ? mem.shifts[input.shiftId]
            : null
          : undefined;
      const branch =
        input.branchId !== undefined
          ? input.branchId
            ? mem.branches[input.branchId]
            : null
          : undefined;
      const updated: StaffMemberRecord = {
        ...existing,
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
        ...(input.gender !== undefined ? { gender: input.gender ?? null } : {}),
        ...(input.staffCategory !== undefined ? { staffCategory: input.staffCategory } : {}),
        ...(input.department !== undefined ? { department: input.department.trim() } : {}),
        ...(input.designation !== undefined ? { designation: input.designation.trim() } : {}),
        ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
        ...(input.branchId !== undefined
          ? { branchId: input.branchId ?? null, branchName: branch?.name ?? null }
          : {}),
        ...(input.shiftId !== undefined
          ? { shiftId: input.shiftId ?? null, shiftName: shift?.name ?? null }
          : {}),
        ...(input.qualification !== undefined
          ? { qualification: input.qualification?.trim() || null }
          : {}),
        ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
        ...(input.joiningDate !== undefined
          ? { joiningDate: input.joiningDate?.trim() || null }
          : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName?.trim() || null }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone?.trim() || null }
          : {}),
        ...(input.bankName !== undefined ? { bankName: input.bankName?.trim() || null } : {}),
        ...(input.bankAccountMasked !== undefined
          ? { bankAccountMasked: input.bankAccountMasked?.trim() || null }
          : {}),
        ...(input.ifscCode !== undefined ? { ifscCode: input.ifscCode?.trim() || null } : {}),
        ...(input.panMasked !== undefined ? { panMasked: input.panMasked?.trim() || null } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        updatedAt: new Date().toISOString(),
      };
      mem.staff[staffId] = updated;
      return updated;
    }

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const existing = await tx.staffMember.findFirst({ where: { id: staffId, schoolId } });
        if (!existing) throw new NotFoundError("Staff member not found.");

        const row = await tx.staffMember.update({
          where: { id: existing.id },
          data: {
            ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
            ...(input.phone !== undefined
              ? {
                  phone: input.phone.trim(),
                  normalizedPhone: input.phone.replace(/[^0-9+]/g, "") || null,
                }
              : {}),
            ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
            ...(input.gender !== undefined ? { gender: input.gender ?? null } : {}),
            ...(input.staffCategory !== undefined ? { staffCategory: input.staffCategory } : {}),
            ...(input.department !== undefined ? { department: input.department.trim() } : {}),
            ...(input.designation !== undefined ? { designation: input.designation.trim() } : {}),
            ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
            ...(input.branchId !== undefined ? { branchId: input.branchId ?? null } : {}),
            ...(input.shiftId !== undefined ? { shiftId: input.shiftId ?? null } : {}),
            ...(input.qualification !== undefined
              ? { qualification: input.qualification?.trim() || null }
              : {}),
            ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
            ...(input.joiningDate !== undefined
              ? { joiningDate: input.joiningDate ? new Date(input.joiningDate) : null }
              : {}),
            ...(input.emergencyContactName !== undefined
              ? { emergencyContactName: input.emergencyContactName?.trim() || null }
              : {}),
            ...(input.emergencyContactPhone !== undefined
              ? { emergencyContactPhone: input.emergencyContactPhone?.trim() || null }
              : {}),
            ...(input.bankName !== undefined ? { bankName: input.bankName?.trim() || null } : {}),
            ...(input.bankAccountMasked !== undefined
              ? { bankAccountMasked: input.bankAccountMasked?.trim() || null }
              : {}),
            ...(input.ifscCode !== undefined ? { ifscCode: input.ifscCode?.trim() || null } : {}),
            ...(input.panMasked !== undefined ? { panMasked: input.panMasked?.trim() || null } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
          },
          include: { shift: { select: { name: true } }, branch: { select: { name: true } } },
        });

        if (row.teacherProfileId) {
          await tx.teacherProfile
            .update({
              where: { id: row.teacherProfileId },
              data: {
                fullName: row.fullName,
                phone: row.phone,
                email: row.email,
                department: row.department,
                designation: row.designation,
                status: row.status,
              },
            })
            .catch(() => {});
        }

        return mapStaffRow(row);
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async processStaffExit(
    explicitSchoolId: string,
    staffId: string,
    actorName: string,
    input: ProcessStaffExitInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffMemberRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const existing = mem.staff[staffId];
      if (!existing) throw new NotFoundError("Staff member not found.");
      mem.statusHistory.unshift({
        id: randomUUID(),
        schoolId,
        staffId,
        oldStatus: existing.status,
        newStatus: input.newStatus,
        reason: input.reason.trim(),
        clearanceDone: input.clearanceDone,
        changedByName: actorName,
        createdAt: new Date().toISOString(),
      });
      const updated: StaffMemberRecord = {
        ...existing,
        status: input.newStatus,
        exitDate: input.exitDate,
        exitReason: input.reason.trim(),
        portalStatus: "SUSPENDED",
        updatedAt: new Date().toISOString(),
      };
      mem.staff[staffId] = updated;
      return updated;
    }

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const existing = await tx.staffMember.findFirst({ where: { id: staffId, schoolId } });
        if (!existing) throw new NotFoundError("Staff member not found.");

        await tx.staffStatusHistory.create({
          data: {
            schoolId,
            staffId: existing.id,
            oldStatus: existing.status,
            newStatus: input.newStatus,
            reason: input.reason.trim(),
            clearanceDone: input.clearanceDone,
            changedByName: actorName,
          },
        });

        const row = await tx.staffMember.update({
          where: { id: existing.id },
          data: {
            status: input.newStatus,
            exitDate: new Date(`${input.exitDate}T00:00:00Z`),
            exitReason: input.reason.trim(),
            portalStatus: "SUSPENDED",
          },
          include: { shift: { select: { name: true } }, branch: { select: { name: true } } },
        });
        return mapStaffRow(row);
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async updatePortalAccess(
    explicitSchoolId: string,
    staffId: string,
    input: StaffPortalActionInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffMemberRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const nextPortal: StaffPortalStatus =
      input.action === "INVITE"
        ? "INVITED"
        : input.action === "ACTIVATE"
          ? "ACTIVE"
          : "SUSPENDED";

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const existing = mem.staff[staffId];
      if (!existing) throw new NotFoundError("Staff member not found.");
      const updated: StaffMemberRecord = {
        ...existing,
        portalStatus: nextPortal,
        updatedAt: new Date().toISOString(),
      };
      mem.staff[staffId] = updated;
      return updated;
    }

    const preHashedPassword = input.password
      ? await hashPassword(input.password)
      : undefined;

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const existing = await tx.staffMember.findFirst({ where: { id: staffId, schoolId } });
        if (!existing) throw new NotFoundError("Staff member not found.");

        let userId = existing.userId;
        if (!userId && input.action !== "SUSPEND") {
          const defaultRole =
            input.portalRole ??
            (existing.staffCategory === "TEACHING"
              ? "TEACHER"
              : existing.staffCategory === "FINANCE"
                ? "ACCOUNTANT"
                : existing.staffCategory === "ADMIN"
                  ? "SCHOOL_ADMIN"
                  : "STAFF");
          const existingUser = await tx.user.findFirst({
            where: { schoolId, phone: existing.phone },
            select: { id: true },
          });
          if (existingUser) {
            userId = existingUser.id;
          } else {
            const createdUser = await tx.user.create({
              data: {
                schoolId,
                name: existing.fullName,
                phone: existing.phone,
                email: existing.email || null,
                role: defaultRole,
                status: input.action === "ACTIVATE" ? "ACTIVE" : "INVITED",
                passwordHash:
                  preHashedPassword ?? `OTP_ONLY_${randomBytes(16).toString("hex")}`,
              },
            });
            userId = createdUser.id;
          }
        } else if (userId) {
          await tx.user
            .update({
              where: { id: userId },
              data: {
                status:
                  input.action === "SUSPEND"
                    ? "SUSPENDED"
                    : input.action === "ACTIVATE"
                      ? "ACTIVE"
                      : "INVITED",
                ...(input.portalRole ? { role: input.portalRole } : {}),
                ...(preHashedPassword ? { passwordHash: preHashedPassword } : {}),
              },
            })
            .catch(() => {});
        }

        const row = await tx.staffMember.update({
          where: { id: existing.id },
          data: { portalStatus: nextPortal, userId },
          include: { shift: { select: { name: true } }, branch: { select: { name: true } } },
        });
        return mapStaffRow(row);
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async upsertBranch(
    explicitSchoolId: string,
    input: UpsertBranchInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<SchoolBranchRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const id = input.id || randomUUID();
      if (input.isMain) {
        for (const b of Object.values(mem.branches)) b.isMain = false;
      }
      const branch: SchoolBranchRecord = {
        id,
        schoolId,
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        city: input.city?.trim() || null,
        isMain: input.isMain,
        status: "ACTIVE",
      };
      mem.branches[id] = branch;
      return branch;
    }

    const branch = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        if (input.isMain) {
          await tx.schoolBranch.updateMany({ where: { schoolId }, data: { isMain: false } });
        }
        const row = input.id
          ? await tx.schoolBranch.update({
              where: { id: input.id },
              data: {
                name: input.name.trim(),
                code: input.code.trim().toUpperCase(),
                city: input.city?.trim() || null,
                isMain: input.isMain,
              },
            })
          : await tx.schoolBranch.create({
              data: {
                schoolId,
                name: input.name.trim(),
                code: input.code.trim().toUpperCase(),
                city: input.city?.trim() || null,
                isMain: input.isMain,
              },
            });
        return {
          id: row.id,
          schoolId: row.schoolId,
          name: row.name,
          code: row.code,
          city: row.city ?? null,
          isMain: row.isMain,
          status: row.status,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return branch;
  }

  async upsertShift(
    explicitSchoolId: string,
    input: UpsertShiftInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffShiftRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const id = input.id || randomUUID();
      if (input.isDefault) {
        for (const s of Object.values(mem.shifts)) s.isDefault = false;
      }
      const shift: StaffShiftRecord = {
        id,
        schoolId,
        name: input.name.trim(),
        startTime: input.startTime,
        endTime: input.endTime,
        graceMinutes: input.graceMinutes,
        workingDaysMask: input.workingDaysMask,
        isDefault: input.isDefault,
      };
      mem.shifts[id] = shift;
      return shift;
    }

    const shift = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        if (input.isDefault) {
          await tx.staffShift.updateMany({ where: { schoolId }, data: { isDefault: false } });
        }
        const row = input.id
          ? await tx.staffShift.update({
              where: { id: input.id },
              data: {
                name: input.name.trim(),
                startTime: input.startTime,
                endTime: input.endTime,
                graceMinutes: input.graceMinutes,
                workingDaysMask: input.workingDaysMask,
                isDefault: input.isDefault,
              },
            })
          : await tx.staffShift.create({
              data: {
                schoolId,
                name: input.name.trim(),
                startTime: input.startTime,
                endTime: input.endTime,
                graceMinutes: input.graceMinutes,
                workingDaysMask: input.workingDaysMask,
                isDefault: input.isDefault,
              },
            });
        return {
          id: row.id,
          schoolId: row.schoolId,
          name: row.name,
          startTime: row.startTime,
          endTime: row.endTime,
          graceMinutes: row.graceMinutes,
          workingDaysMask: row.workingDaysMask,
          isDefault: row.isDefault,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return shift;
  }

  async issueQrSession(
    explicitSchoolId: string,
    actorId: string,
    actorName: string,
    input: IssueQrSessionInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffQrSessionRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const nonce = randomBytes(12).toString("hex");
    const expiresAtMs = Date.now() + input.ttlSeconds * 1000;

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const sessionId = randomUUID();
      const branch = input.branchId ? mem.branches[input.branchId] : null;
      const rec: StaffQrSessionRecord = {
        id: sessionId,
        schoolId,
        branchId: branch?.id ?? null,
        branchName: branch?.name ?? null,
        nonce,
        qrPayload: signStaffQrPayload({ sessionId, schoolId, nonce, expiresAtMs }),
        issuedByName: actorName,
        expiresAt: new Date(expiresAtMs).toISOString(),
        revokedAt: null,
      };
      mem.qrSessions[sessionId] = rec;
      return rec;
    }

    const session = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const row = await tx.staffQrSession.create({
          data: {
            schoolId,
            branchId: input.branchId ?? null,
            nonce,
            issuedById: actorId,
            issuedByName: actorName,
            expiresAt: new Date(expiresAtMs),
          },
          include: { branch: { select: { name: true } } },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          branchId: row.branchId ?? null,
          branchName: row.branch?.name ?? null,
          nonce: row.nonce,
          qrPayload: signStaffQrPayload({
            sessionId: row.id,
            schoolId: row.schoolId,
            nonce: row.nonce,
            expiresAtMs: row.expiresAt.getTime(),
          }),
          issuedByName: row.issuedByName,
          expiresAt: row.expiresAt.toISOString(),
          revokedAt: null,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return session;
  }

  async scanQrAttendance(
    explicitSchoolId: string,
    actorId: string,
    input: ScanQrAttendanceInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{ scan: StaffQrScanRecord; attendance: StaffAttendanceEntry }> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const verified = verifyStaffQrPayload(input.qrPayload);
    if (!verified.valid || !verified.payload) {
      throw new ValidationError(verified.reason || "Invalid QR payload.");
    }
    if (verified.payload.sch !== schoolId) {
      throw new ValidationError("QR code belongs to another school tenant.");
    }
    const { sid: sessionId, nonce } = verified.payload;
    const idempKey =
      input.idempotencyKey?.trim() ||
      `${sessionId}:${input.staffId}:${input.eventType}:${todayIsoDate()}`;

    const nowDate = new Date();
    const attDate = todayIsoDate();
    const hhmm = nowDate.toISOString().slice(11, 16);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const sess = mem.qrSessions[sessionId];
      if (!sess || sess.nonce !== nonce) throw new NotFoundError("QR session not found.");
      if (sess.revokedAt) throw new ValidationError("QR session has been revoked.");
      if (Date.now() > new Date(sess.expiresAt).getTime()) {
        throw new ValidationError("QR session expired.");
      }
      const staff = mem.staff[input.staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      if (mem.qrIdempotency.has(idempKey)) {
        const existingScan = mem.qrScanEvents.find(
          (e) => e.sessionId === sessionId && e.staffId === input.staffId && e.eventType === input.eventType,
        )!;
        const existingAtt = mem.attendance[`${input.staffId}:${attDate}`]!;
        return { scan: existingScan, attendance: existingAtt };
      }
      mem.qrIdempotency.add(idempKey);

      const scan: StaffQrScanRecord = {
        id: randomUUID(),
        schoolId,
        sessionId,
        staffId: staff.id,
        staffName: staff.fullName,
        employeeCode: staff.employeeCode,
        eventType: input.eventType,
        occurredAt: nowDate.toISOString(),
      };
      mem.qrScanEvents.unshift(scan);

      const key = `${staff.id}:${attDate}`;
      const existingAtt = mem.attendance[key];
      const att: StaffAttendanceEntry = {
        id: existingAtt?.id ?? randomUUID(),
        schoolId,
        staffId: staff.id,
        attendanceDate: attDate,
        status: "PRESENT",
        checkInTime: input.eventType === "CHECK_IN" ? hhmm : existingAtt?.checkInTime ?? hhmm,
        checkOutTime:
          input.eventType === "CHECK_OUT" ? hhmm : existingAtt?.checkOutTime ?? null,
        remarks: `QR ${input.eventType}`,
      };
      mem.attendance[key] = att;
      return { scan, attendance: att };
    }

    const result = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const sess = await tx.staffQrSession.findFirst({ where: { id: sessionId, schoolId } });
        if (!sess || sess.nonce !== nonce) throw new NotFoundError("QR session not found.");
        if (sess.revokedAt) throw new ValidationError("QR session has been revoked.");
        if (new Date() > sess.expiresAt) throw new ValidationError("QR session expired.");

        const staff = await tx.staffMember.findFirst({ where: { id: input.staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");

        const dupScan = await tx.staffQrScanEvent.findUnique({
          where: { schoolId_idempotencyKey: { schoolId, idempotencyKey: idempKey } },
        });

        const scanRow = dupScan
          ? dupScan
          : await tx.staffQrScanEvent.create({
              data: {
                schoolId,
                sessionId: sess.id,
                staffId: staff.id,
                eventType: input.eventType,
                idempotencyKey: idempKey,
                occurredAt: nowDate,
              },
            });

        const dateObj = new Date(`${attDate}T00:00:00Z`);
        const attRow = await tx.staffAttendanceRecord.upsert({
          where: {
            schoolId_staffId_attendanceDate: { schoolId, staffId: staff.id, attendanceDate: dateObj },
          },
          create: {
            schoolId,
            staffId: staff.id,
            attendanceDate: dateObj,
            status: "PRESENT",
            checkInTime: input.eventType === "CHECK_IN" ? hhmm : null,
            checkOutTime: input.eventType === "CHECK_OUT" ? hhmm : null,
            remarks: `QR ${input.eventType}`,
            markedById: actorId,
          },
          update: {
            status: "PRESENT",
            ...(input.eventType === "CHECK_IN" ? { checkInTime: hhmm } : { checkOutTime: hhmm }),
            remarks: `QR ${input.eventType}`,
            markedById: actorId,
          },
        });

        return {
          scan: {
            id: scanRow.id,
            schoolId: scanRow.schoolId,
            sessionId: scanRow.sessionId,
            staffId: staff.id,
            staffName: staff.fullName,
            employeeCode: staff.employeeCode,
            eventType: scanRow.eventType as "CHECK_IN" | "CHECK_OUT",
            occurredAt: scanRow.occurredAt.toISOString(),
          },
          attendance: {
            id: attRow.id,
            schoolId: attRow.schoolId,
            staffId: attRow.staffId,
            attendanceDate: attDate,
            status: attRow.status as StaffAttendanceStatus,
            checkInTime: attRow.checkInTime ?? null,
            checkOutTime: attRow.checkOutTime ?? null,
            remarks: attRow.remarks ?? null,
          },
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return result;
  }

  async saveBulkAttendance(
    explicitSchoolId: string,
    actorId: string,
    input: BulkAttendanceInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffAttendanceEntry[]> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const saved: StaffAttendanceEntry[] = [];
      for (const entry of input.entries) {
        if (!mem.staff[entry.staffId]) {
          throw new NotFoundError(`Staff member ${entry.staffId} not found.`);
        }
        const key = `${entry.staffId}:${input.attendanceDate}`;
        const existing = mem.attendance[key];
        const record: StaffAttendanceEntry = {
          id: existing?.id ?? randomUUID(),
          schoolId,
          staffId: entry.staffId,
          attendanceDate: input.attendanceDate,
          status: entry.status,
          checkInTime: entry.checkInTime ?? null,
          checkOutTime: entry.checkOutTime ?? null,
          remarks: entry.remarks ?? null,
        };
        mem.attendance[key] = record;
        saved.push(record);
      }
      return saved;
    }

    const saved = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staffIds = input.entries.map((e) => e.staffId);
        const validCount = await tx.staffMember.count({
          where: { schoolId, id: { in: staffIds } },
        });
        if (validCount !== new Set(staffIds).size) {
          throw new NotFoundError("One or more staff records do not belong to this school.");
        }

        const dateObj = new Date(`${input.attendanceDate}T00:00:00Z`);
        const out: StaffAttendanceEntry[] = [];
        for (const entry of input.entries) {
          const row = await tx.staffAttendanceRecord.upsert({
            where: {
              schoolId_staffId_attendanceDate: {
                schoolId,
                staffId: entry.staffId,
                attendanceDate: dateObj,
              },
            },
            create: {
              schoolId,
              staffId: entry.staffId,
              attendanceDate: dateObj,
              status: entry.status,
              checkInTime: entry.checkInTime ?? null,
              checkOutTime: entry.checkOutTime ?? null,
              remarks: entry.remarks ?? null,
              markedById: actorId,
            },
            update: {
              status: entry.status,
              checkInTime: entry.checkInTime ?? null,
              checkOutTime: entry.checkOutTime ?? null,
              remarks: entry.remarks ?? null,
              markedById: actorId,
            },
          });
          out.push({
            id: row.id,
            schoolId: row.schoolId,
            staffId: row.staffId,
            attendanceDate: input.attendanceDate,
            status: row.status as StaffAttendanceStatus,
            checkInTime: row.checkInTime ?? null,
            checkOutTime: row.checkOutTime ?? null,
            remarks: row.remarks ?? null,
          });
        }
        return out;
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return saved;
  }

  async createLeaveRequest(
    explicitSchoolId: string,
    input: CreateLeaveRequestInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffLeaveRequestRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    enumerateDateRange(input.fromDate, input.toDate);
    const year = Number(input.fromDate.slice(0, 4));

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const staff = mem.staff[input.staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      ensureMemoryMemberBalances(mem, schoolId, staff.id);
      const lt = Object.values(mem.leaveTypes).find(
        (t) => t.code.toUpperCase() === input.leaveTypeCode.toUpperCase(),
      );
      if (!lt) throw new NotFoundError(`Leave type '${input.leaveTypeCode}' not found.`);

      const bal = mem.leaveBalances[`${staff.id}:${lt.id}:${year}`];
      if (lt.isPaid && bal && bal.allocatedHalf - bal.usedHalf < input.halfDaysCount) {
        throw new ValidationError(
          `Insufficient ${lt.code} balance (${(bal.allocatedHalf - bal.usedHalf) / 2} days remaining).`,
        );
      }

      const id = randomUUID();
      const record: StaffLeaveRequestRecord = {
        id,
        schoolId,
        staffId: staff.id,
        staffName: staff.fullName,
        employeeCode: staff.employeeCode,
        department: staff.department,
        leaveTypeId: lt.id,
        leaveTypeCode: lt.code,
        leaveTypeName: lt.name,
        fromDate: input.fromDate,
        toDate: input.toDate,
        halfDaysCount: input.halfDaysCount,
        reason: input.reason.trim(),
        status: "PENDING",
        reviewedBy: null,
        reviewRemarks: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      mem.leaveRequests[id] = record;
      return record;
    }

    const created = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staff = await tx.staffMember.findFirst({ where: { id: input.staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");

        const lt = await tx.staffLeaveType.findFirst({
          where: { schoolId, code: input.leaveTypeCode.toUpperCase() },
        });
        if (!lt) throw new NotFoundError(`Leave type '${input.leaveTypeCode}' not found.`);

        let bal = await tx.staffLeaveBalance.findUnique({
          where: {
            schoolId_staffId_leaveTypeId_year: {
              schoolId,
              staffId: staff.id,
              leaveTypeId: lt.id,
              year,
            },
          },
        });
        if (!bal) {
          bal = await tx.staffLeaveBalance.create({
            data: {
              schoolId,
              staffId: staff.id,
              leaveTypeId: lt.id,
              year,
              allocatedHalf: lt.annualQuota * 2,
              usedHalf: 0,
            },
          });
        }
        if (lt.isPaid && bal.allocatedHalf - bal.usedHalf < input.halfDaysCount) {
          throw new ValidationError(
            `Insufficient ${lt.code} balance (${(bal.allocatedHalf - bal.usedHalf) / 2} days remaining).`,
          );
        }

        const row = await tx.staffLeaveRequest.create({
          data: {
            schoolId,
            staffId: staff.id,
            leaveTypeId: lt.id,
            fromDate: new Date(`${input.fromDate}T00:00:00Z`),
            toDate: new Date(`${input.toDate}T00:00:00Z`),
            halfDaysCount: input.halfDaysCount,
            reason: input.reason.trim(),
            status: "PENDING",
          },
        });

        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: staff.id,
          staffName: staff.fullName,
          employeeCode: staff.employeeCode,
          department: staff.department,
          leaveTypeId: lt.id,
          leaveTypeCode: lt.code,
          leaveTypeName: lt.name,
          fromDate: input.fromDate,
          toDate: input.toDate,
          halfDaysCount: row.halfDaysCount,
          reason: row.reason,
          status: row.status as StaffLeaveStatus,
          reviewedBy: null,
          reviewRemarks: null,
          reviewedAt: null,
          createdAt: row.createdAt.toISOString(),
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return created;
  }

  async decideLeaveRequest(
    explicitSchoolId: string,
    actorId: string,
    actorName: string,
    leaveId: string,
    input: LeaveDecisionInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffLeaveRequestRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const req = mem.leaveRequests[leaveId];
      if (!req) throw new NotFoundError("Leave request not found.");
      if (req.status !== "PENDING") {
        throw new ConflictError(`Leave request is already ${req.status}.`);
      }

      const now = new Date().toISOString();
      if (input.decision === "APPROVED") {
        const year = Number(req.fromDate.slice(0, 4));
        const bal = mem.leaveBalances[`${req.staffId}:${req.leaveTypeId}:${year}`];
        let balanceAfterHalf = 0;
        if (bal) {
          bal.usedHalf += req.halfDaysCount;
          balanceAfterHalf = bal.allocatedHalf - bal.usedHalf;
        }
        mem.leaveTransactions.unshift({
          id: randomUUID(),
          schoolId,
          staffId: req.staffId,
          staffName: req.staffName,
          leaveTypeCode: req.leaveTypeCode,
          year,
          transactionType: "APPROVED_DEBIT",
          deltaHalf: -req.halfDaysCount,
          balanceAfterHalf,
          referenceId: req.id,
          remarks: req.reason.slice(0, 120),
          createdAt: now,
        });
        const dates = enumerateDateRange(req.fromDate, req.toDate);
        for (const d of dates) {
          mem.attendance[`${req.staffId}:${d}`] = {
            id: randomUUID(),
            schoolId,
            staffId: req.staffId,
            attendanceDate: d,
            status: "ON_LEAVE",
            checkInTime: null,
            checkOutTime: null,
            remarks: `Approved ${req.leaveTypeCode}: ${req.reason.slice(0, 80)}`,
          };
        }
      }

      const updated: StaffLeaveRequestRecord = {
        ...req,
        status: input.decision,
        reviewedBy: actorName,
        reviewRemarks: input.reviewRemarks?.trim() || null,
        reviewedAt: now,
      };
      mem.leaveRequests[leaveId] = updated;
      return updated;
    }

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const req = await tx.staffLeaveRequest.findFirst({
          where: { id: leaveId, schoolId },
          include: {
            staff: { select: { fullName: true, employeeCode: true, department: true } },
            leaveType: true,
          },
        });
        if (!req) throw new NotFoundError("Leave request not found.");
        if (req.status !== "PENDING") {
          throw new ConflictError(`Leave request is already ${req.status}.`);
        }

        const fromIso = new Date(req.fromDate).toISOString().slice(0, 10);
        const toIso = new Date(req.toDate).toISOString().slice(0, 10);
        const year = Number(fromIso.slice(0, 4));

        if (input.decision === "APPROVED") {
          const updatedBal = await tx.staffLeaveBalance.upsert({
            where: {
              schoolId_staffId_leaveTypeId_year: {
                schoolId,
                staffId: req.staffId,
                leaveTypeId: req.leaveTypeId,
                year,
              },
            },
            create: {
              schoolId,
              staffId: req.staffId,
              leaveTypeId: req.leaveTypeId,
              year,
              allocatedHalf: req.leaveType.annualQuota * 2,
              usedHalf: req.halfDaysCount,
            },
            update: { usedHalf: { increment: req.halfDaysCount } },
          });

          const caps = await inspectStaffCapabilities(tx);
          if (caps.hasEnterprise) {
            await tx.staffLeaveTransaction.create({
              data: {
                schoolId,
                staffId: req.staffId,
                leaveTypeCode: req.leaveType.code,
                year,
                transactionType: "APPROVED_DEBIT",
                deltaHalf: -req.halfDaysCount,
                balanceAfterHalf: updatedBal.allocatedHalf - updatedBal.usedHalf,
                referenceId: req.id,
                remarks: req.reason.slice(0, 200),
              },
            });
          }

          const dates = enumerateDateRange(fromIso, toIso);
          for (const d of dates) {
            const dateObj = new Date(`${d}T00:00:00Z`);
            await tx.staffAttendanceRecord.upsert({
              where: {
                schoolId_staffId_attendanceDate: {
                  schoolId,
                  staffId: req.staffId,
                  attendanceDate: dateObj,
                },
              },
              create: {
                schoolId,
                staffId: req.staffId,
                attendanceDate: dateObj,
                status: "ON_LEAVE",
                remarks: `Approved ${req.leaveType.code}`,
                markedById: actorId,
              },
              update: {
                status: "ON_LEAVE",
                remarks: `Approved ${req.leaveType.code}`,
                markedById: actorId,
              },
            });
          }
        }

        const row = await tx.staffLeaveRequest.update({
          where: { id: req.id },
          data: {
            status: input.decision,
            reviewedById: actorId,
            reviewedBy: actorName,
            reviewRemarks: input.reviewRemarks?.trim() || null,
            reviewedAt: new Date(),
          },
        });

        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: req.staffId,
          staffName: req.staff.fullName,
          employeeCode: req.staff.employeeCode,
          department: req.staff.department,
          leaveTypeId: req.leaveTypeId,
          leaveTypeCode: req.leaveType.code,
          leaveTypeName: req.leaveType.name,
          fromDate: fromIso,
          toDate: toIso,
          halfDaysCount: row.halfDaysCount,
          reason: row.reason,
          status: row.status as StaffLeaveStatus,
          reviewedBy: row.reviewedBy ?? null,
          reviewRemarks: row.reviewRemarks ?? null,
          reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async upsertSalaryStructure(
    explicitSchoolId: string,
    staffId: string,
    input: UpsertSalaryInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffSalaryRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const netTemplatePaise =
      input.basicPaise + input.hraPaise + input.allowancesPaise - input.deductionsPaise;
    if (netTemplatePaise < 0) {
      throw new ValidationError("Fixed deductions cannot exceed gross salary.");
    }
    const effectiveFrom = input.effectiveFrom || todayIsoDate();

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const staff = mem.staff[staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      const rec: StaffSalaryRecord = {
        id: randomUUID(),
        schoolId,
        staffId,
        effectiveFrom,
        basicPaise: input.basicPaise,
        hraPaise: input.hraPaise,
        allowancesPaise: input.allowancesPaise,
        deductionsPaise: input.deductionsPaise,
        netTemplatePaise,
        notes: input.notes?.trim() || null,
      };
      mem.salaries[staffId] = rec;
      staff.salaryNetPaise = netTemplatePaise;
      return rec;
    }

    const rec = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staff = await tx.staffMember.findFirst({ where: { id: staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");

        const row = await tx.staffSalaryStructure.create({
          data: {
            schoolId,
            staffId,
            effectiveFrom: new Date(`${effectiveFrom}T00:00:00Z`),
            basicPaise: input.basicPaise,
            hraPaise: input.hraPaise,
            allowancesPaise: input.allowancesPaise,
            deductionsPaise: input.deductionsPaise,
            netTemplatePaise,
            notes: input.notes?.trim() || null,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: row.staffId,
          effectiveFrom,
          basicPaise: row.basicPaise,
          hraPaise: row.hraPaise,
          allowancesPaise: row.allowancesPaise,
          deductionsPaise: row.deductionsPaise,
          netTemplatePaise: row.netTemplatePaise,
          notes: row.notes ?? null,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return rec;
  }

  async createPayrollRun(
    explicitSchoolId: string,
    actorId: string,
    input: CreatePayrollRunInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<PayrollRunRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const { start, end } = monthBounds(input.year, input.month);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const idempExisting = Object.values(mem.payrollRuns).find(
        (r) => r.idempotencyKey === input.idempotencyKey,
      );
      if (idempExisting) return idempExisting;

      if (
        Object.values(mem.payrollRuns).some(
          (r) => r.year === input.year && r.month === input.month,
        )
      ) {
        throw new ConflictError(`Payroll run for ${input.year}-${input.month} already exists.`);
      }

      const activeStaff = Object.values(mem.staff).filter(
        (s) => s.status === "ACTIVE" || s.status === "ON_LEAVE",
      );
      const runId = randomUUID();
      const payslips: StaffPayslipRecord[] = [];
      let totalGrossPaise = 0;
      let totalDeductionPaise = 0;
      let totalNetPaise = 0;

      for (const s of activeStaff) {
        const sal = mem.salaries[s.id];
        if (!sal) continue;

        let lopHalfDays = 0;
        for (const att of Object.values(mem.attendance)) {
          if (att.staffId === s.id && att.attendanceDate >= start && att.attendanceDate <= end) {
            if (att.status === "ABSENT") lopHalfDays += 2;
            else if (att.status === "HALF_DAY") lopHalfDays += 1;
          }
        }
        const totalHalfDays = input.workingDays * 2;
        const clampedLopHalf = Math.min(totalHalfDays, lopHalfDays);
        const presentHalfDays = totalHalfDays - clampedLopHalf;
        const grossPaise = sal.basicPaise + sal.hraPaise + sal.allowancesPaise;
        const lopDeductionPaise = Math.round((grossPaise * clampedLopHalf) / totalHalfDays);
        const deductionPaise = sal.deductionsPaise + lopDeductionPaise;
        const netPaise = Math.max(0, grossPaise - deductionPaise);

        totalGrossPaise += grossPaise;
        totalDeductionPaise += deductionPaise;
        totalNetPaise += netPaise;

        payslips.push({
          id: randomUUID(),
          schoolId,
          payrollRunId: runId,
          staffId: s.id,
          staffName: s.fullName,
          employeeCode: s.employeeCode,
          department: s.department,
          designation: s.designation,
          workingDays: input.workingDays,
          presentHalfDays,
          lopHalfDays: clampedLopHalf,
          grossPaise,
          deductionPaise,
          netPaise,
          breakdownJson: {
            basicPaise: sal.basicPaise,
            hraPaise: sal.hraPaise,
            allowancesPaise: sal.allowancesPaise,
            fixedDeductionsPaise: sal.deductionsPaise,
            lopDeductionPaise,
          },
          status: "DRAFT",
          paymentRef: null,
          paidAt: null,
        });
      }

      const run: PayrollRunRecord = {
        id: runId,
        schoolId,
        year: input.year,
        month: input.month,
        idempotencyKey: input.idempotencyKey,
        status: "DRAFT",
        workingDays: input.workingDays,
        totalStaff: payslips.length,
        totalGrossPaise,
        totalDeductionPaise,
        totalNetPaise,
        approvedByName: null,
        approvedAt: null,
        paidAt: null,
        notes: input.notes?.trim() || null,
        payslips,
        createdAt: new Date().toISOString(),
      };
      mem.payrollRuns[runId] = run;
      return run;
    }

    const created = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const existingIdemp = await tx.payrollRun.findUnique({
          where: { schoolId_idempotencyKey: { schoolId, idempotencyKey: input.idempotencyKey } },
          include: {
            payslips: {
              include: {
                staff: {
                  select: {
                    fullName: true,
                    employeeCode: true,
                    department: true,
                    designation: true,
                  },
                },
              },
            },
          },
        });
        if (existingIdemp) {
          return {
            id: existingIdemp.id,
            schoolId: existingIdemp.schoolId,
            year: existingIdemp.year,
            month: existingIdemp.month,
            idempotencyKey: existingIdemp.idempotencyKey,
            status: existingIdemp.status as PayrollRunStatus,
            workingDays: existingIdemp.workingDays,
            totalStaff: existingIdemp.totalStaff,
            totalGrossPaise: existingIdemp.totalGrossPaise,
            totalDeductionPaise: existingIdemp.totalDeductionPaise,
            totalNetPaise: existingIdemp.totalNetPaise,
            approvedByName: existingIdemp.approvedByName ?? null,
            approvedAt: existingIdemp.approvedAt ? existingIdemp.approvedAt.toISOString() : null,
            paidAt: existingIdemp.paidAt ? existingIdemp.paidAt.toISOString() : null,
            notes: existingIdemp.notes ?? null,
            createdAt: existingIdemp.createdAt.toISOString(),
            payslips: existingIdemp.payslips.map((ps) => ({
              id: ps.id,
              schoolId: ps.schoolId,
              payrollRunId: ps.payrollRunId,
              staffId: ps.staffId,
              staffName: ps.staff.fullName,
              employeeCode: ps.staff.employeeCode,
              department: ps.staff.department,
              designation: ps.staff.designation,
              workingDays: ps.workingDays,
              presentHalfDays: ps.presentHalfDays,
              lopHalfDays: ps.lopHalfDays,
              grossPaise: ps.grossPaise,
              deductionPaise: ps.deductionPaise,
              netPaise: ps.netPaise,
              breakdownJson: (ps.breakdownJson as StaffPayslipRecord["breakdownJson"]) ?? null,
              status: ps.status as PayrollRunStatus,
              paymentRef: ps.paymentRef ?? null,
              paidAt: ps.paidAt ? ps.paidAt.toISOString() : null,
            })),
          };
        }

        const existingPeriod = await tx.payrollRun.findUnique({
          where: { schoolId_year_month: { schoolId, year: input.year, month: input.month } },
          select: { id: true },
        });
        if (existingPeriod) {
          throw new ConflictError(`Payroll run for ${input.year}-${input.month} already exists.`);
        }

        const [activeStaff, allSalaries, attRecords] = await Promise.all([
          tx.staffMember.findMany({
            where: { schoolId, status: { in: ["ACTIVE", "ON_LEAVE"] } },
            orderBy: { fullName: "asc" },
          }),
          tx.staffSalaryStructure.findMany({
            where: { schoolId, effectiveFrom: { lte: new Date(`${end}T00:00:00Z`) } },
            orderBy: { effectiveFrom: "desc" },
          }),
          tx.staffAttendanceRecord.findMany({
            where: {
              schoolId,
              attendanceDate: { gte: new Date(`${start}T00:00:00Z`), lte: new Date(`${end}T00:00:00Z`) },
            },
          }),
        ]);

        const latestSalaryByStaff = new Map<string, (typeof allSalaries)[number]>();
        for (const sal of allSalaries) {
          if (!latestSalaryByStaff.has(sal.staffId)) latestSalaryByStaff.set(sal.staffId, sal);
        }

        const lopByStaff = new Map<string, number>();
        for (const att of attRecords) {
          const cur = lopByStaff.get(att.staffId) ?? 0;
          if (att.status === "ABSENT") lopByStaff.set(att.staffId, cur + 2);
          else if (att.status === "HALF_DAY") lopByStaff.set(att.staffId, cur + 1);
        }

        const slipInputs: Array<{
          schoolId: string;
          staffId: string;
          workingDays: number;
          presentHalfDays: number;
          lopHalfDays: number;
          grossPaise: number;
          deductionPaise: number;
          netPaise: number;
          breakdownJson: Prisma.InputJsonValue;
          status: string;
        }> = [];
        let totalGrossPaise = 0;
        let totalDeductionPaise = 0;
        let totalNetPaise = 0;
        const totalHalfDays = input.workingDays * 2;

        for (const s of activeStaff) {
          const sal = latestSalaryByStaff.get(s.id);
          if (!sal) continue;

          const clampedLopHalf = Math.min(totalHalfDays, lopByStaff.get(s.id) ?? 0);
          const presentHalfDays = totalHalfDays - clampedLopHalf;
          const grossPaise = sal.basicPaise + sal.hraPaise + sal.allowancesPaise;
          const lopDeductionPaise = Math.round((grossPaise * clampedLopHalf) / totalHalfDays);
          const deductionPaise = sal.deductionsPaise + lopDeductionPaise;
          const netPaise = Math.max(0, grossPaise - deductionPaise);

          totalGrossPaise += grossPaise;
          totalDeductionPaise += deductionPaise;
          totalNetPaise += netPaise;

          slipInputs.push({
            schoolId,
            staffId: s.id,
            workingDays: input.workingDays,
            presentHalfDays,
            lopHalfDays: clampedLopHalf,
            grossPaise,
            deductionPaise,
            netPaise,
            breakdownJson: {
              basicPaise: sal.basicPaise,
              hraPaise: sal.hraPaise,
              allowancesPaise: sal.allowancesPaise,
              fixedDeductionsPaise: sal.deductionsPaise,
              lopDeductionPaise,
            },
            status: "DRAFT",
          });
        }

        const createdRun = await tx.payrollRun.create({
          data: {
            schoolId,
            year: input.year,
            month: input.month,
            idempotencyKey: input.idempotencyKey,
            status: "DRAFT",
            workingDays: input.workingDays,
            totalStaff: slipInputs.length,
            totalGrossPaise,
            totalDeductionPaise,
            totalNetPaise,
            createdById: actorId,
            notes: input.notes?.trim() || null,
            payslips: { create: slipInputs },
          },
          include: {
            payslips: {
              include: {
                staff: {
                  select: {
                    fullName: true,
                    employeeCode: true,
                    department: true,
                    designation: true,
                  },
                },
              },
            },
          },
        });

        return {
          id: createdRun.id,
          schoolId: createdRun.schoolId,
          year: createdRun.year,
          month: createdRun.month,
          idempotencyKey: createdRun.idempotencyKey,
          status: createdRun.status as PayrollRunStatus,
          workingDays: createdRun.workingDays,
          totalStaff: createdRun.totalStaff,
          totalGrossPaise: createdRun.totalGrossPaise,
          totalDeductionPaise: createdRun.totalDeductionPaise,
          totalNetPaise: createdRun.totalNetPaise,
          approvedByName: createdRun.approvedByName ?? null,
          approvedAt: createdRun.approvedAt ? createdRun.approvedAt.toISOString() : null,
          paidAt: createdRun.paidAt ? createdRun.paidAt.toISOString() : null,
          notes: createdRun.notes ?? null,
          createdAt: createdRun.createdAt.toISOString(),
          payslips: createdRun.payslips.map((ps) => ({
            id: ps.id,
            schoolId: ps.schoolId,
            payrollRunId: ps.payrollRunId,
            staffId: ps.staffId,
            staffName: ps.staff.fullName,
            employeeCode: ps.staff.employeeCode,
            department: ps.staff.department,
            designation: ps.staff.designation,
            workingDays: ps.workingDays,
            presentHalfDays: ps.presentHalfDays,
            lopHalfDays: ps.lopHalfDays,
            grossPaise: ps.grossPaise,
            deductionPaise: ps.deductionPaise,
            netPaise: ps.netPaise,
            breakdownJson: (ps.breakdownJson as StaffPayslipRecord["breakdownJson"]) ?? null,
            status: ps.status as PayrollRunStatus,
            paymentRef: ps.paymentRef ?? null,
            paidAt: ps.paidAt ? ps.paidAt.toISOString() : null,
          })),
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return created;
  }

  async performPayrollAction(
    explicitSchoolId: string,
    actorId: string,
    actorName: string,
    runId: string,
    input: PayrollActionInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<PayrollRunRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const run = mem.payrollRuns[runId];
      if (!run) throw new NotFoundError("Payroll run not found.");
      const now = new Date().toISOString();

      if (input.action === "APPROVE") {
        if (run.status !== "DRAFT") {
          throw new ConflictError(`Only DRAFT payroll runs can be approved (current: ${run.status}).`);
        }
        run.status = "APPROVED";
        run.approvedByName = actorName;
        run.approvedAt = now;
        run.payslips = run.payslips.map((p) => ({ ...p, status: "APPROVED" }));
      } else {
        if (run.status !== "APPROVED") {
          throw new ConflictError("Payroll run must be APPROVED before marking as PAID.");
        }
        run.status = "PAID";
        run.paidAt = now;
        run.payslips = run.payslips.map((p) => ({
          ...p,
          status: "PAID",
          paymentRef:
            input.paymentRef?.trim() ||
            p.paymentRef ||
            `BATCH-${run.year}${String(run.month).padStart(2, "0")}`,
          paidAt: now,
        }));
      }
      mem.payrollRuns[runId] = run;
      return run;
    }

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const run = await tx.payrollRun.findFirst({ where: { id: runId, schoolId } });
        if (!run) throw new NotFoundError("Payroll run not found.");

        const now = new Date();
        if (input.action === "APPROVE") {
          if (run.status !== "DRAFT") {
            throw new ConflictError(`Only DRAFT payroll runs can be approved (current: ${run.status}).`);
          }
          await tx.staffPayslip.updateMany({
            where: { schoolId, payrollRunId: run.id },
            data: { status: "APPROVED" },
          });
          await tx.payrollRun.update({
            where: { id: run.id },
            data: { status: "APPROVED", approvedById: actorId, approvedByName: actorName, approvedAt: now },
          });
        } else {
          if (run.status !== "APPROVED") {
            throw new ConflictError("Payroll run must be APPROVED before marking as PAID.");
          }
          const ref =
            input.paymentRef?.trim() || `BATCH-${run.year}${String(run.month).padStart(2, "0")}`;
          await tx.staffPayslip.updateMany({
            where: { schoolId, payrollRunId: run.id },
            data: { status: "PAID", paymentRef: ref, paidAt: now },
          });
          await tx.payrollRun.update({
            where: { id: run.id },
            data: { status: "PAID", paidAt: now },
          });
        }

        const refreshed = await tx.payrollRun.findUniqueOrThrow({
          where: { id: run.id },
          include: {
            payslips: {
              include: {
                staff: {
                  select: {
                    fullName: true,
                    employeeCode: true,
                    department: true,
                    designation: true,
                  },
                },
              },
            },
          },
        });

        return {
          id: refreshed.id,
          schoolId: refreshed.schoolId,
          year: refreshed.year,
          month: refreshed.month,
          idempotencyKey: refreshed.idempotencyKey,
          status: refreshed.status as PayrollRunStatus,
          workingDays: refreshed.workingDays,
          totalStaff: refreshed.totalStaff,
          totalGrossPaise: refreshed.totalGrossPaise,
          totalDeductionPaise: refreshed.totalDeductionPaise,
          totalNetPaise: refreshed.totalNetPaise,
          approvedByName: refreshed.approvedByName ?? null,
          approvedAt: refreshed.approvedAt ? refreshed.approvedAt.toISOString() : null,
          paidAt: refreshed.paidAt ? refreshed.paidAt.toISOString() : null,
          notes: refreshed.notes ?? null,
          createdAt: refreshed.createdAt.toISOString(),
          payslips: refreshed.payslips.map((ps) => ({
            id: ps.id,
            schoolId: ps.schoolId,
            payrollRunId: ps.payrollRunId,
            staffId: ps.staffId,
            staffName: ps.staff.fullName,
            employeeCode: ps.staff.employeeCode,
            department: ps.staff.department,
            designation: ps.staff.designation,
            workingDays: ps.workingDays,
            presentHalfDays: ps.presentHalfDays,
            lopHalfDays: ps.lopHalfDays,
            grossPaise: ps.grossPaise,
            deductionPaise: ps.deductionPaise,
            netPaise: ps.netPaise,
            breakdownJson: (ps.breakdownJson as StaffPayslipRecord["breakdownJson"]) ?? null,
            status: ps.status as PayrollRunStatus,
            paymentRef: ps.paymentRef ?? null,
            paidAt: ps.paidAt ? ps.paidAt.toISOString() : null,
          })),
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async createTrainingRecord(
    explicitSchoolId: string,
    input: CreateTrainingRecordInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffTrainingRecordItem> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const staff = mem.staff[input.staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      const id = randomUUID();
      const rec: StaffTrainingRecordItem = {
        id,
        schoolId,
        staffId: staff.id,
        staffName: staff.fullName,
        recordType: input.recordType,
        title: input.title.trim(),
        organizer: input.organizer.trim(),
        completedAt: input.completedAt?.trim() || null,
        hoursOrCount: input.hoursOrCount,
        referenceUrl: input.referenceUrl?.trim() || null,
        status: "COMPLETED",
      };
      mem.trainingRecords[id] = rec;
      return rec;
    }

    const rec = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staff = await tx.staffMember.findFirst({ where: { id: input.staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");
        const row = await tx.staffTrainingRecord.create({
          data: {
            schoolId,
            staffId: staff.id,
            recordType: input.recordType,
            title: input.title.trim(),
            organizer: input.organizer.trim(),
            completedAt: input.completedAt ? new Date(input.completedAt) : null,
            hoursOrCount: input.hoursOrCount,
            referenceUrl: input.referenceUrl?.trim() || null,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: staff.id,
          staffName: staff.fullName,
          recordType: row.recordType as TrainingRecordType,
          title: row.title,
          organizer: row.organizer,
          completedAt: row.completedAt ? row.completedAt.toISOString().slice(0, 10) : null,
          hoursOrCount: row.hoursOrCount,
          referenceUrl: row.referenceUrl ?? null,
          status: row.status,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return rec;
  }

  async createTask(
    explicitSchoolId: string,
    actorName: string,
    input: CreateTaskInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffTaskRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const staff = mem.staff[input.staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      const id = randomUUID();
      const task: StaffTaskRecord = {
        id,
        schoolId,
        staffId: staff.id,
        staffName: staff.fullName,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        priority: input.priority,
        dueDate: input.dueDate?.trim() || null,
        status: "PENDING",
        assignedByName: actorName,
        completedAt: null,
      };
      mem.tasks[id] = task;
      return task;
    }

    const task = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staff = await tx.staffMember.findFirst({ where: { id: input.staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");
        const row = await tx.staffTaskAssignment.create({
          data: {
            schoolId,
            staffId: staff.id,
            title: input.title.trim(),
            description: input.description?.trim() || null,
            priority: input.priority,
            dueDate: input.dueDate ? new Date(input.dueDate) : null,
            assignedByName: actorName,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: staff.id,
          staffName: staff.fullName,
          title: row.title,
          description: row.description ?? null,
          priority: row.priority as StaffTaskPriority,
          dueDate: row.dueDate ? row.dueDate.toISOString().slice(0, 10) : null,
          status: row.status as StaffTaskStatus,
          assignedByName: row.assignedByName,
          completedAt: null,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return task;
  }

  async updateTaskStatus(
    explicitSchoolId: string,
    taskId: string,
    status: StaffTaskStatus,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffTaskRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const task = mem.tasks[taskId];
      if (!task) throw new NotFoundError("Task not found.");
      const updated: StaffTaskRecord = {
        ...task,
        status,
        completedAt: status === "COMPLETED" ? new Date().toISOString() : null,
      };
      mem.tasks[taskId] = updated;
      return updated;
    }

    const updated = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const existing = await tx.staffTaskAssignment.findFirst({ where: { id: taskId, schoolId } });
        if (!existing) throw new NotFoundError("Task not found.");
        const row = await tx.staffTaskAssignment.update({
          where: { id: existing.id },
          data: { status, completedAt: status === "COMPLETED" ? new Date() : null },
          include: { staff: { select: { fullName: true } } },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: row.staffId,
          staffName: row.staff.fullName,
          title: row.title,
          description: row.description ?? null,
          priority: row.priority as StaffTaskPriority,
          dueDate: row.dueDate ? row.dueDate.toISOString().slice(0, 10) : null,
          status: row.status as StaffTaskStatus,
          assignedByName: row.assignedByName,
          completedAt: row.completedAt ? row.completedAt.toISOString() : null,
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async createPerformanceReview(
    explicitSchoolId: string,
    reviewerName: string,
    input: CreatePerformanceReviewInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<StaffPerformanceReviewRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const staff = mem.staff[input.staffId];
      if (!staff) throw new NotFoundError("Staff member not found.");
      const id = randomUUID();
      const review: StaffPerformanceReviewRecord = {
        id,
        schoolId,
        staffId: staff.id,
        staffName: staff.fullName,
        reviewPeriod: input.reviewPeriod.trim(),
        rating: input.rating,
        reviewerName,
        goals: input.goals?.trim() || null,
        feedback: input.feedback?.trim() || null,
        status: "FINALIZED",
        createdAt: new Date().toISOString(),
      };
      mem.performanceReviews[id] = review;
      return review;
    }

    const review = await runTenantStaffTx(
      schoolId,
      async (tx) => {
        const staff = await tx.staffMember.findFirst({ where: { id: input.staffId, schoolId } });
        if (!staff) throw new NotFoundError("Staff member not found.");
        const row = await tx.staffPerformanceReview.create({
          data: {
            schoolId,
            staffId: staff.id,
            reviewPeriod: input.reviewPeriod.trim(),
            rating: input.rating,
            reviewerName,
            goals: input.goals?.trim() || null,
            feedback: input.feedback?.trim() || null,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          staffId: staff.id,
          staffName: staff.fullName,
          reviewPeriod: row.reviewPeriod,
          rating: row.rating,
          reviewerName: row.reviewerName,
          goals: row.goals ?? null,
          feedback: row.feedback ?? null,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        };
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return review;
  }
}

export const staffRepository = new StaffRepository();
