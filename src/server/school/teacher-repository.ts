/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomBytes, randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/database/client";
import { BaseTenantRepository } from "@/server/repositories/base-tenant-repository";
import { authRepository } from "@/server/auth/auth-repository";
import { tenantCache } from "@/server/integrations/redis";
import { academicsRepository } from "@/server/school/academics-repository";
import {
  ConflictError,
  NotFoundError,
  TenantNotFoundError,
} from "@/lib/errors";
import { DEFAULT_ADMISSION_GRADES } from "@/modules/school/admissions/types";
import type {
  TeacherClassAllocation,
  TeacherLifecycleStatus,
  TeacherPortalStatus,
  TeacherRecord,
  TeacherWorkspaceSnapshot,
} from "@/modules/teachers/types";
import type {
  AssignTeacherAllocationsInput,
  CreateTeacherInput,
  TeacherPortalActionInput,
  UpdateTeacherInput,
} from "@/modules/teachers/schemas";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEACHERS_CACHE_KEY = "teachers:snapshot:v1";
const TX_OPTIONS = { maxWait: 10_000, timeout: 25_000 };

const DEFAULT_DEPARTMENTS = [
  "Primary",
  "Middle",
  "Secondary",
  "STEM",
  "Languages",
  "Arts & Humanities",
  "Sports & Co-Curricular",
  "General",
];

interface MemoryTeacherState {
  teachers: Record<string, TeacherRecord>;
}

const globalForTeachers = globalThis as unknown as {
  __scholonixTeacherMemoryStore?: Record<string, MemoryTeacherState>;
  __scholonixTeacherCaps?: { hasTable: boolean; checkedAt: number };
  __scholonixTeacherFlights?: Map<string, Promise<TeacherWorkspaceSnapshot>>;
};

function getMemoryStore(schoolId: string): MemoryTeacherState {
  if (!globalForTeachers.__scholonixTeacherMemoryStore) {
    globalForTeachers.__scholonixTeacherMemoryStore = {};
  }
  if (!globalForTeachers.__scholonixTeacherMemoryStore[schoolId]) {
    globalForTeachers.__scholonixTeacherMemoryStore[schoolId] = { teachers: {} };
  }
  return globalForTeachers.__scholonixTeacherMemoryStore[schoolId]!;
}

export function resetInMemoryTeacherStoreForTests(): void {
  globalForTeachers.__scholonixTeacherMemoryStore = {};
}

async function singleFlightTeachers(
  key: string,
  loader: () => Promise<TeacherWorkspaceSnapshot>,
): Promise<TeacherWorkspaceSnapshot> {
  if (!globalForTeachers.__scholonixTeacherFlights) {
    globalForTeachers.__scholonixTeacherFlights = new Map();
  }
  const existing = globalForTeachers.__scholonixTeacherFlights.get(key);
  if (existing) return existing;
  const p = loader().finally(() => {
    globalForTeachers.__scholonixTeacherFlights?.delete(key);
  });
  globalForTeachers.__scholonixTeacherFlights.set(key, p);
  return p;
}

async function hasTeacherTable(tx: Prisma.TransactionClient): Promise<boolean> {
  if (
    globalForTeachers.__scholonixTeacherCaps &&
    Date.now() - globalForTeachers.__scholonixTeacherCaps.checkedAt < 60_000
  ) {
    return globalForTeachers.__scholonixTeacherCaps.hasTable;
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT to_regclass('public.teachers') IS NOT NULL AS ready
    `) as Array<{ ready: boolean }>;
    const ready = Boolean(rows[0]?.ready);
    globalForTeachers.__scholonixTeacherCaps = { hasTable: ready, checkedAt: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

async function runTenantTeacherTx<T>(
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

function generateEmployeeCode(): string {
  return `TCH-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function mapTeacherRow(row: any): TeacherRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    userId: row.userId ?? null,
    employeeCode: row.employeeCode,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email ?? null,
    gender: row.gender ?? null,
    department: row.department || "General",
    designation: row.designation || "Teacher",
    qualification: row.qualification ?? null,
    experienceYears: Number(row.experienceYears ?? 0),
    joiningDate: row.joiningDate ? new Date(row.joiningDate).toISOString().slice(0, 10) : null,
    subjects: Array.isArray(row.subjectsJson) ? (row.subjectsJson as string[]) : [],
    allocations: Array.isArray(row.assignedClassesJson)
      ? (row.assignedClassesJson as TeacherClassAllocation[])
      : [],
    weeklyLoadPeriods: Number(row.weeklyLoadPeriods ?? 24),
    portalStatus: (row.portalStatus as TeacherPortalStatus) || "NOT_INVITED",
    status: (row.status as TeacherLifecycleStatus) || "ACTIVE",
    notes: row.notes ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

class TeacherRepository extends BaseTenantRepository {
  private requireSchoolId(explicitSchoolId?: string): string {
    const sid = this.getSchoolId(explicitSchoolId);
    if (!sid || !sid.trim()) {
      throw new TenantNotFoundError("School tenant identifier is required.");
    }
    return sid.trim();
  }

  async invalidateCaches(schoolId: string): Promise<void> {
    await Promise.all([
      tenantCache.del(schoolId, TEACHERS_CACHE_KEY).catch(() => {}),
      tenantCache.del(schoolId, "academics:snapshot:v1").catch(() => {}),
      tenantCache.del(schoolId, "students:snapshot:v1").catch(() => {}),
      tenantCache.bumpVersion(schoolId, "attendance").catch(() => {}),
    ]);
  }

  async getSnapshot(
    explicitSchoolId: string,
    options?: { asPlatformAdmin?: boolean; bypassCache?: boolean },
  ): Promise<TeacherWorkspaceSnapshot> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (!options?.bypassCache) {
      const cached = await tenantCache.get<TeacherWorkspaceSnapshot>(schoolId, TEACHERS_CACHE_KEY);
      if (cached) return cached;
    }

    return singleFlightTeachers(schoolId, async () => {
      const academicSnap = await academicsRepository
        .getSnapshot(schoolId, options)
        .catch(() => null);

      const availableClasses =
        academicSnap && academicSnap.classes.length > 0
          ? academicSnap.classes.map((c) => c.name)
          : [...DEFAULT_ADMISSION_GRADES];
      const availableSections =
        academicSnap && academicSnap.classes.length > 0
          ? Array.from(new Set(academicSnap.classes.flatMap((c) => c.sections.map((s) => s.name))))
          : ["A", "B", "C"];
      const availableSubjects =
        academicSnap && academicSnap.subjects.length > 0
          ? academicSnap.subjects.map((s) => s.name)
          : ["English", "Mathematics", "Science", "Social Studies", "Computer Science"];

      if (await authRepository.canUsePrismaForPlatform()) {
        const dbData = await runTenantTeacherTx(
          schoolId,
          async (tx) => {
            if (!(await hasTeacherTable(tx))) return null;
            const [schoolRow, rows] = await Promise.all([
              (tx as any).school.findFirst({
                where: { id: schoolId },
                select: { id: true, name: true, slug: true },
              }),
              (tx as any).teacherProfile.findMany({
                where: { schoolId },
                orderBy: { fullName: "asc" },
              }),
            ]);
            if (!schoolRow) throw new TenantNotFoundError("School not found.");
            return {
              schoolName: schoolRow.name as string,
              schoolSlug: schoolRow.slug as string,
              teachers: rows.map(mapTeacherRow),
            };
          },
          options,
        );

        if (dbData) {
          const deptSet = new Set<string>(DEFAULT_DEPARTMENTS);
          for (const t of dbData.teachers) {
            if (t.department) deptSet.add(t.department);
          }
          const snap: TeacherWorkspaceSnapshot = {
            schoolId,
            schoolName: dbData.schoolName,
            schoolSlug: dbData.schoolSlug,
            teachers: dbData.teachers,
            availableClasses,
            availableSections,
            availableSubjects,
            departments: Array.from(deptSet),
          };
          await tenantCache.set(schoolId, TEACHERS_CACHE_KEY, snap, 120);
          return snap;
        }
      }

      const mem = getMemoryStore(schoolId);
      const teachers = Object.values(mem.teachers).sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      );
      const deptSet = new Set<string>(DEFAULT_DEPARTMENTS);
      for (const t of teachers) {
        if (t.department) deptSet.add(t.department);
      }

      const snap: TeacherWorkspaceSnapshot = {
        schoolId,
        schoolName: academicSnap?.schoolName ?? "School Workspace",
        schoolSlug: academicSnap?.schoolSlug ?? schoolId,
        teachers,
        availableClasses,
        availableSections,
        availableSubjects,
        departments: Array.from(deptSet),
      };
      await tenantCache.set(schoolId, TEACHERS_CACHE_KEY, snap, 60);
      return snap;
    });
  }

  async getTeacherById(
    explicitSchoolId: string,
    teacherId: string,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const snap = await this.getSnapshot(schoolId, options);
    const teacher = snap.teachers.find((t) => t.id === teacherId);
    if (!teacher) throw new NotFoundError("Teacher");
    return teacher;
  }

  async createTeacher(
    explicitSchoolId: string,
    input: CreateTeacherInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const empCode = input.employeeCode?.trim().toUpperCase() || generateEmployeeCode();
    const normPhone = input.phone.trim().replace(/[^0-9+]/g, "") || null;

    if (await authRepository.canUsePrismaForPlatform()) {
      const created = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx))) return null;
          const dup = await (tx as any).teacherProfile.findFirst({
            where: { schoolId, employeeCode: empCode },
          });
          if (dup) throw new ConflictError(`Employee code "${empCode}" already exists.`);

          const row = await (tx as any).teacherProfile.create({
            data: {
              schoolId,
              employeeCode: empCode,
              fullName: input.fullName,
              phone: input.phone,
              normalizedPhone: normPhone,
              email: input.email ? input.email.trim() : null,
              gender: input.gender ?? null,
              department: input.department || "General",
              designation: input.designation || "Teacher",
              qualification: input.qualification || null,
              experienceYears: input.experienceYears,
              joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
              subjectsJson: input.subjects ?? [],
              assignedClassesJson: input.allocations ?? [],
              weeklyLoadPeriods: input.weeklyLoadPeriods,
              portalStatus: "NOT_INVITED",
              status: "ACTIVE",
              notes: input.notes || null,
            },
          });
          return mapTeacherRow(row);
        },
        options,
      );

      if (created) {
        await this.invalidateCaches(schoolId);
        return created;
      }
    }

    const mem = getMemoryStore(schoolId);
    if (Object.values(mem.teachers).some((t) => t.employeeCode === empCode)) {
      throw new ConflictError(`Employee code "${empCode}" already exists.`);
    }
    const nowIso = new Date().toISOString();
    const rec: TeacherRecord = {
      id: randomUUID(),
      schoolId,
      userId: null,
      employeeCode: empCode,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email ? input.email.trim() : null,
      gender: input.gender ?? null,
      department: input.department || "General",
      designation: input.designation || "Teacher",
      qualification: input.qualification || null,
      experienceYears: input.experienceYears,
      joiningDate: input.joiningDate || null,
      subjects: input.subjects ?? [],
      allocations: input.allocations ?? [],
      weeklyLoadPeriods: input.weeklyLoadPeriods,
      portalStatus: "NOT_INVITED",
      status: "ACTIVE",
      notes: input.notes || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mem.teachers[rec.id] = rec;
    await this.invalidateCaches(schoolId);
    return rec;
  }

  async updateTeacher(
    explicitSchoolId: string,
    teacherId: string,
    input: UpdateTeacherInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (await authRepository.canUsePrismaForPlatform()) {
      const updated = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx))) return null;
          const existing = await (tx as any).teacherProfile.findFirst({
            where: { id: teacherId, schoolId },
          });
          if (!existing) throw new NotFoundError("Teacher");

          const row = await (tx as any).teacherProfile.update({
            where: { id: teacherId },
            data: {
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.phone !== undefined
                ? {
                    phone: input.phone,
                    normalizedPhone: input.phone.trim().replace(/[^0-9+]/g, "") || null,
                  }
                : {}),
              ...(input.email !== undefined ? { email: input.email ? input.email.trim() : null } : {}),
              ...(input.gender !== undefined ? { gender: input.gender } : {}),
              ...(input.department !== undefined ? { department: input.department } : {}),
              ...(input.designation !== undefined ? { designation: input.designation } : {}),
              ...(input.qualification !== undefined
                ? { qualification: input.qualification || null }
                : {}),
              ...(input.experienceYears !== undefined
                ? { experienceYears: input.experienceYears }
                : {}),
              ...(input.joiningDate !== undefined
                ? { joiningDate: input.joiningDate ? new Date(input.joiningDate) : null }
                : {}),
              ...(input.subjects !== undefined ? { subjectsJson: input.subjects } : {}),
              ...(input.weeklyLoadPeriods !== undefined
                ? { weeklyLoadPeriods: input.weeklyLoadPeriods }
                : {}),
              ...(input.status !== undefined ? { status: input.status } : {}),
              ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
            },
          });
          return mapTeacherRow(row);
        },
        options,
      );

      if (updated) {
        await this.invalidateCaches(schoolId);
        return updated;
      }
    }

    const mem = getMemoryStore(schoolId);
    const existing = mem.teachers[teacherId];
    if (!existing) throw new NotFoundError("Teacher");

    const updated: TeacherRecord = {
      ...existing,
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email ? input.email.trim() : null } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.department !== undefined ? { department: input.department } : {}),
      ...(input.designation !== undefined ? { designation: input.designation } : {}),
      ...(input.qualification !== undefined
        ? { qualification: input.qualification || null }
        : {}),
      ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
      ...(input.joiningDate !== undefined ? { joiningDate: input.joiningDate || null } : {}),
      ...(input.subjects !== undefined ? { subjects: input.subjects } : {}),
      ...(input.weeklyLoadPeriods !== undefined
        ? { weeklyLoadPeriods: input.weeklyLoadPeriods }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      updatedAt: new Date().toISOString(),
    };
    mem.teachers[teacherId] = updated;
    await this.invalidateCaches(schoolId);
    return updated;
  }

  async assignAllocations(
    explicitSchoolId: string,
    teacherId: string,
    input: AssignTeacherAllocationsInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const totalLoad =
      input.allocations.length > 0
        ? input.allocations.reduce((acc, a) => acc + a.weeklyPeriods, 0)
        : undefined;

    if (await authRepository.canUsePrismaForPlatform()) {
      const updated = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx))) return null;
          const existing = await (tx as any).teacherProfile.findFirst({
            where: { id: teacherId, schoolId },
          });
          if (!existing) throw new NotFoundError("Teacher");

          const row = await (tx as any).teacherProfile.update({
            where: { id: teacherId },
            data: {
              assignedClassesJson: input.allocations,
              ...(input.subjects ? { subjectsJson: input.subjects } : {}),
              ...(totalLoad !== undefined ? { weeklyLoadPeriods: totalLoad } : {}),
            },
          });

          // Sync classTeacherName onto academic_sections where isClassTeacher is true
          for (const alloc of input.allocations.filter((a) => a.isClassTeacher)) {
            await (tx as any).academicSection.updateMany({
              where: {
                schoolId,
                name: alloc.sectionName,
                academicClass: { name: alloc.className },
              },
              data: { classTeacherName: existing.fullName },
            });
          }

          return mapTeacherRow(row);
        },
        options,
      );

      if (updated) {
        await this.invalidateCaches(schoolId);
        return updated;
      }
    }

    const mem = getMemoryStore(schoolId);
    const existing = mem.teachers[teacherId];
    if (!existing) throw new NotFoundError("Teacher");
    const updated: TeacherRecord = {
      ...existing,
      allocations: input.allocations,
      ...(input.subjects ? { subjects: input.subjects } : {}),
      ...(totalLoad !== undefined ? { weeklyLoadPeriods: totalLoad } : {}),
      updatedAt: new Date().toISOString(),
    };
    mem.teachers[teacherId] = updated;
    await this.invalidateCaches(schoolId);
    return updated;
  }

  async updatePortalAccess(
    explicitSchoolId: string,
    teacherId: string,
    action: TeacherPortalActionInput["action"],
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const targetStatus: TeacherPortalStatus =
      action === "ACTIVATE" ? "ACTIVE" : action === "SUSPEND" ? "SUSPENDED" : "INVITED";

    if (await authRepository.canUsePrismaForPlatform()) {
      const updated = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx))) return null;
          const t = await (tx as any).teacherProfile.findFirst({
            where: { id: teacherId, schoolId },
          });
          if (!t) throw new NotFoundError("Teacher");

          let userId = t.userId as string | null;
          if (!userId && action !== "SUSPEND") {
            const existingUser = await (tx as any).user.findFirst({
              where: { schoolId, phone: t.phone },
              select: { id: true },
            });
            if (existingUser) {
              userId = existingUser.id;
            } else {
              const createdUser = await (tx as any).user.create({
                data: {
                  schoolId,
                  name: t.fullName,
                  email: t.email || null,
                  phone: t.phone,
                  passwordHash: `OTP_ONLY_${randomBytes(16).toString("hex")}`,
                  role: "TEACHER",
                  status: action === "ACTIVATE" ? "ACTIVE" : "PENDING_VERIFICATION",
                },
              });
              userId = createdUser.id;
            }
          }

          const row = await (tx as any).teacherProfile.update({
            where: { id: teacherId },
            data: { userId, portalStatus: targetStatus },
          });
          return mapTeacherRow(row);
        },
        options,
      );

      if (updated) {
        await this.invalidateCaches(schoolId);
        return updated;
      }
    }

    const mem = getMemoryStore(schoolId);
    const existing = mem.teachers[teacherId];
    if (!existing) throw new NotFoundError("Teacher");
    const updated: TeacherRecord = {
      ...existing,
      userId: existing.userId ?? (action !== "SUSPEND" ? randomUUID() : null),
      portalStatus: targetStatus,
      updatedAt: new Date().toISOString(),
    };
    mem.teachers[teacherId] = updated;
    await this.invalidateCaches(schoolId);
    return updated;
  }
}

export const teacherRepository = new TeacherRepository();
