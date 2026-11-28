/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomBytes, randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/database/client";
import { BaseTenantRepository } from "@/server/repositories/base-tenant-repository";
import { tenantCache } from "@/server/integrations/redis";
import {
  ConflictError,
  NotFoundError,
  TenantNotFoundError,
  ValidationError,
} from "@/lib/errors";
import type {
  PayrollRunRecord,
  PayrollRunStatus,
  StaffAttendanceEntry,
  StaffAttendanceStatus,
  StaffCategory,
  StaffEmploymentType,
  StaffLeaveBalanceRecord,
  StaffLeaveRequestRecord,
  StaffLeaveStatus,
  StaffLeaveTypeRecord,
  StaffLifecycleStatus,
  StaffMemberRecord,
  StaffPayslipRecord,
  StaffPortalStatus,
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAFF_CACHE_KEY = "staff:snapshot:v1";
const TX_OPTIONS = { maxWait: 10_000, timeout: 25_000 };

const DEFAULT_DEPARTMENTS = [
  "Leadership & Admin",
  "Academics",
  "Finance & Accounts",
  "Operations",
  "Transport",
  "Library",
  "Laboratory",
  "Medical & Wellness",
  "Support & Security",
];

const DEFAULT_LEAVE_TYPES: Array<{
  code: string;
  name: string;
  annualQuota: number;
  isPaid: boolean;
  carryForward: boolean;
}> = [
  { code: "CL", name: "Casual Leave", annualQuota: 12, isPaid: true, carryForward: false },
  { code: "SL", name: "Sick Leave", annualQuota: 10, isPaid: true, carryForward: false },
  { code: "EL", name: "Earned Leave", annualQuota: 15, isPaid: true, carryForward: true },
  { code: "LWP", name: "Leave Without Pay", annualQuota: 30, isPaid: false, carryForward: false },
];

interface MemoryStaffState {
  maxStaffLimit: number;
  shifts: Record<string, StaffShiftRecord>;
  staff: Record<string, StaffMemberRecord>;
  attendance: Record<string, StaffAttendanceEntry>;
  leaveTypes: Record<string, StaffLeaveTypeRecord>;
  leaveBalances: Record<string, StaffLeaveBalanceRecord>;
  leaveRequests: Record<string, StaffLeaveRequestRecord>;
  salaries: Record<string, StaffSalaryRecord>;
  payrollRuns: Record<string, PayrollRunRecord>;
}

const globalForStaff = globalThis as unknown as {
  __scholonixStaffMemoryStore?: Record<string, MemoryStaffState>;
  __scholonixStaffCaps?: { hasTable: boolean; checkedAt: number };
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
    const leaveTypes: Record<string, StaffLeaveTypeRecord> = {};
    for (const lt of DEFAULT_LEAVE_TYPES) {
      const id = randomUUID();
      leaveTypes[id] = {
        id,
        schoolId,
        code: lt.code,
        name: lt.name,
        annualQuota: lt.annualQuota,
        isPaid: lt.isPaid,
        carryForward: lt.carryForward,
      };
    }

    globalForStaff.__scholonixStaffMemoryStore[schoolId] = {
      maxStaffLimit: 50,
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
      leaveTypes,
      leaveBalances: {},
      leaveRequests: {},
      salaries: {},
      payrollRuns: {},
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
  const store = getMemoryStore(schoolId);
  store.maxStaffLimit = maxStaffLimit;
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

async function hasStaffTables(tx: Prisma.TransactionClient): Promise<boolean> {
  if (
    globalForStaff.__scholonixStaffCaps &&
    Date.now() - globalForStaff.__scholonixStaffCaps.checkedAt < 60_000
  ) {
    return globalForStaff.__scholonixStaffCaps.hasTable;
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT to_regclass('public.staff_members') IS NOT NULL AS ready
    `) as Array<{ ready: boolean }>;
    const ready = Boolean(rows[0]?.ready);
    globalForStaff.__scholonixStaffCaps = { hasTable: ready, checkedAt: Date.now() };
    return ready;
  } catch {
    return false;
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
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

function mapStaffRow(
  row: any,
  salaryMap?: Map<string, number>,
): StaffMemberRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    userId: row.userId ?? null,
    teacherProfileId: row.teacherProfileId ?? null,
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
    notes: row.notes ?? null,
    salaryNetPaise: salaryMap?.get(row.id) ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function computeSnapshotDepartments(staff: StaffMemberRecord[]): string[] {
  return Array.from(
    new Set([...DEFAULT_DEPARTMENTS, ...staff.map((s) => s.department).filter(Boolean)]),
  ).sort();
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

        return {
          schoolId,
          schoolName: "School Workspace",
          schoolSlug: schoolId,
          maxStaffLimit: mem.maxStaffLimit,
          attendanceDate: attDate,
          staff: staffList,
          shifts: Object.values(mem.shifts),
          todayAttendance,
          leaveTypes: Object.values(mem.leaveTypes),
          leaveBalances: Object.values(mem.leaveBalances),
          leaveRequests: Object.values(mem.leaveRequests).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          ),
          salaryStructures: Object.values(mem.salaries),
          payrollRuns,
          departments: computeSnapshotDepartments(staffList),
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

          const ready = await hasStaffTables(tx);
          if (!ready) {
            return {
              schoolId: school.id,
              schoolName: school.name,
              schoolSlug: school.slug,
              maxStaffLimit: school.maxStaffLimit,
              attendanceDate: attDate,
              staff: [],
              shifts: [],
              todayAttendance: [],
              leaveTypes: [],
              leaveBalances: [],
              leaveRequests: [],
              salaryStructures: [],
              payrollRuns: [],
              departments: [...DEFAULT_DEPARTMENTS].sort(),
            };
          }

          // Ensure default leave types and default shift exist once
          const ltCount = await tx.staffLeaveType.count({ where: { schoolId } });
          if (ltCount === 0) {
            await tx.staffLeaveType.createMany({
              data: DEFAULT_LEAVE_TYPES.map((lt) => ({ schoolId, ...lt })),
              skipDuplicates: true,
            });
          }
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
            rawStaff,
            rawShifts,
            rawAtt,
            rawLeaveTypes,
            rawBalances,
            rawRequests,
            rawSalaries,
            rawRuns,
          ] = await Promise.all([
            tx.staffMember.findMany({
              where: { schoolId },
              include: { shift: { select: { name: true } } },
              orderBy: { fullName: "asc" },
            }),
            tx.staffShift.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
            tx.staffAttendanceRecord.findMany({
              where: { schoolId, attendanceDate: new Date(`${attDate}T00:00:00Z`) },
            }),
            tx.staffLeaveType.findMany({ where: { schoolId }, orderBy: { code: "asc" } }),
            tx.staffLeaveBalance.findMany({
              where: { schoolId, year: currentYear },
              include: { leaveType: { select: { code: true, name: true } } },
            }),
            tx.staffLeaveRequest.findMany({
              where: { schoolId },
              include: {
                staff: { select: { fullName: true, employeeCode: true, department: true } },
                leaveType: { select: { code: true, name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 100,
            }),
            tx.staffSalaryStructure.findMany({
              where: { schoolId },
              orderBy: { effectiveFrom: "desc" },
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
                },
              },
              orderBy: [{ year: "desc" }, { month: "desc" }],
              take: 12,
            }),
          ]);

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
            maxStaffLimit: school.maxStaffLimit,
            attendanceDate: attDate,
            staff,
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
            departments: computeSnapshotDepartments(staff),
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

    return runTenantStaffTx(
      schoolId,
      async (tx) => {
        const row = await tx.staffMember.findFirst({
          where: { id: staffId, schoolId },
          include: { shift: { select: { name: true } } },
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
      options,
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
      const activeCount = Object.values(mem.staff).filter((s) => s.status !== "ARCHIVED").length;
      if (activeCount >= mem.maxStaffLimit) {
        throw new ConflictError(
          `School staff limit (${mem.maxStaffLimit}) reached. Upgrade your plan to add more staff.`,
        );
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
      const created: StaffMemberRecord = {
        id,
        schoolId,
        userId: null,
        teacherProfileId: null,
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

        const currentCount = await tx.staffMember.count({
          where: { schoolId, status: { not: "ARCHIVED" } },
        });
        if (currentCount >= school.maxStaffLimit) {
          throw new ConflictError(
            `School staff limit (${school.maxStaffLimit}) reached. Upgrade your plan to add more staff.`,
          );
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

        // If TEACHING category, keep TeacherProfile synced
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
          include: { shift: { select: { name: true } } },
        });

        // Provision current year's leave balances for the new staff member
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
        ...(input.qualification !== undefined
          ? { qualification: input.qualification?.trim() || null }
          : {}),
        ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
        ...(input.joiningDate !== undefined
          ? { joiningDate: input.joiningDate?.trim() || null }
          : {}),
        ...(input.shiftId !== undefined
          ? { shiftId: input.shiftId ?? null, shiftName: shift?.name ?? null }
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
        const existing = await tx.staffMember.findFirst({
          where: { id: staffId, schoolId },
        });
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
            ...(input.qualification !== undefined
              ? { qualification: input.qualification?.trim() || null }
              : {}),
            ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
            ...(input.joiningDate !== undefined
              ? { joiningDate: input.joiningDate ? new Date(input.joiningDate) : null }
              : {}),
            ...(input.shiftId !== undefined ? { shiftId: input.shiftId ?? null } : {}),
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
          include: { shift: { select: { name: true } } },
        });

        // Sync linked TeacherProfile if present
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
                passwordHash: `OTP_ONLY_${randomBytes(16).toString("hex")}`,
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
              },
            })
            .catch(() => {});
        }

        const row = await tx.staffMember.update({
          where: { id: existing.id },
          data: { portalStatus: nextPortal, userId },
          include: { shift: { select: { name: true } } },
        });
        return mapStaffRow(row);
      },
      options,
    );

    await this.invalidateCaches(schoolId);
    return updated;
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
        const staff = await tx.staffMember.findFirst({
          where: { id: input.staffId, schoolId },
        });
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
        if (bal) {
          bal.usedHalf += req.halfDaysCount;
        }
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
          await tx.staffLeaveBalance.upsert({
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
            update: {
              usedHalf: { increment: req.halfDaysCount },
            },
          });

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
          if (
            att.staffId === s.id &&
            att.attendanceDate >= start &&
            att.attendanceDate <= end
          ) {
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
              attendanceDate: {
                gte: new Date(`${start}T00:00:00Z`),
                lte: new Date(`${end}T00:00:00Z`),
              },
            },
          }),
        ]);

        const latestSalaryByStaff = new Map<string, typeof allSalaries[number]>();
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
            payslips: {
              create: slipInputs,
            },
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
          paymentRef: input.paymentRef?.trim() || p.paymentRef || `BATCH-${run.year}${String(run.month).padStart(2, "0")}`,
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
            data: {
              status: "APPROVED",
              approvedById: actorId,
              approvedByName: actorName,
              approvedAt: now,
            },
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
}

export const staffRepository = new StaffRepository();
