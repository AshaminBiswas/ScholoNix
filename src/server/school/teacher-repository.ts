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
  TeacherGuardianLinkRecord,
  TeacherLifecycleStatus,
  TeacherPortalStatus,
  TeacherRecord,
  TeacherStudentLinkRecord,
  TeacherWorkspaceSnapshot,
} from "@/modules/teachers/types";
import type {
  AssignTeacherAllocationsInput,
  CreateTeacherInput,
  TeacherLinkStudentParentInput,
  TeacherPortalActionInput,
  TeacherUnlinkInput,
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
  studentLinks: Record<string, TeacherStudentLinkRecord[]>;
  guardianLinks: Record<string, TeacherGuardianLinkRecord[]>;
}

const globalForTeachers = globalThis as unknown as {
  __scholonixTeacherMemoryStore?: Record<string, MemoryTeacherState>;
  __scholonixTeacherCaps?: { hasTable: boolean; checkedAt: number };
  __scholonixTeacherLinkCaps?: { hasTables: boolean; checkedAt: number };
  __scholonixTeacherStaffCaps?: { hasTable: boolean; checkedAt: number };
  __scholonixTeacherFlights?: Map<string, Promise<TeacherWorkspaceSnapshot>>;
  __scholonixStaffMemoryStore?: Record<
    string,
    {
      staff: Record<string, Record<string, unknown>>;
    }
  >;
};

function getMemoryStore(schoolId: string): MemoryTeacherState {
  if (!globalForTeachers.__scholonixTeacherMemoryStore) {
    globalForTeachers.__scholonixTeacherMemoryStore = {};
  }
  if (!globalForTeachers.__scholonixTeacherMemoryStore[schoolId]) {
    globalForTeachers.__scholonixTeacherMemoryStore[schoolId] = {
      teachers: {},
      studentLinks: {},
      guardianLinks: {},
    };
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

async function hasStaffTableTx(tx: Prisma.TransactionClient): Promise<boolean> {
  if (
    globalForTeachers.__scholonixTeacherStaffCaps &&
    Date.now() - globalForTeachers.__scholonixTeacherStaffCaps.checkedAt < 60_000
  ) {
    return globalForTeachers.__scholonixTeacherStaffCaps.hasTable;
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT to_regclass('public.staff_members') IS NOT NULL AS ready
    `) as Array<{ ready: boolean }>;
    const ready = Boolean(rows[0]?.ready);
    globalForTeachers.__scholonixTeacherStaffCaps = { hasTable: ready, checkedAt: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

function mapTeacherEmploymentType(raw?: string | null): string {
  const norm = (raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (norm === "PART_TIME") return "PART_TIME";
  if (norm === "CONTRACT" || norm === "CONTRACTUAL") return "CONTRACT";
  if (norm === "PROBATION") return "PROBATION";
  if (norm === "VISITING") return "VISITING";
  return "FULL_TIME";
}

async function hasTeacherLinkTables(tx: Prisma.TransactionClient): Promise<boolean> {
  if (
    globalForTeachers.__scholonixTeacherLinkCaps &&
    Date.now() - globalForTeachers.__scholonixTeacherLinkCaps.checkedAt < 60_000
  ) {
    return globalForTeachers.__scholonixTeacherLinkCaps.hasTables;
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT
        (to_regclass('public.teacher_student_links') IS NOT NULL
         AND to_regclass('public.teacher_guardian_links') IS NOT NULL) AS ready
    `) as Array<{ ready: boolean }>;
    const ready = Boolean(rows[0]?.ready);
    globalForTeachers.__scholonixTeacherLinkCaps = { hasTables: ready, checkedAt: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

async function syncClassTeacherAndStudentParentLinksTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  teacherId: string,
  allocations: TeacherClassAllocation[],
): Promise<void> {
  if (!allocations.length || !(await hasTeacherLinkTables(tx))) return;

  for (const alloc of allocations) {
    const students = await tx.student.findMany({
      where: {
        schoolId,
        status: "ACTIVE",
        currentGrade: alloc.className,
        currentSection: alloc.sectionName || "A",
      },
      select: {
        id: true,
        currentAcademicYear: true,
        currentGrade: true,
        currentSection: true,
        guardianLinks: {
          where: { isActive: true },
          select: { guardianId: true, isPrimary: true },
          orderBy: [{ isPrimary: "desc" }, { linkedAt: "asc" }],
        },
      },
    });

    const relationType = alloc.isClassTeacher ? "CLASS_TEACHER" : "SUBJECT_TEACHER";

    for (const s of students) {
      const primaryGuardianId = s.guardianLinks[0]?.guardianId ?? null;

      await tx.teacherStudentLink.upsert({
        where: {
          schoolId_teacherId_studentId_relationType: {
            schoolId,
            teacherId,
            studentId: s.id,
            relationType,
          },
        },
        update: {
          guardianId: primaryGuardianId,
          academicYear: s.currentAcademicYear,
          className: s.currentGrade,
          sectionName: s.currentSection,
          subjectName: alloc.subjectName ?? null,
          isClassTeacher: alloc.isClassTeacher,
          isActive: true,
        },
        create: {
          schoolId,
          teacherId,
          studentId: s.id,
          guardianId: primaryGuardianId,
          academicYear: s.currentAcademicYear,
          className: s.currentGrade,
          sectionName: s.currentSection,
          subjectName: alloc.subjectName ?? null,
          relationType,
          isClassTeacher: alloc.isClassTeacher,
          isActive: true,
        },
      });

      for (const gl of s.guardianLinks) {
        await tx.teacherGuardianLink.upsert({
          where: {
            schoolId_teacherId_guardianId_relationType: {
              schoolId,
              teacherId,
              guardianId: gl.guardianId,
              relationType,
            },
          },
          update: {
            studentId: s.id,
            canCommunicate: true,
            isActive: true,
          },
          create: {
            schoolId,
            teacherId,
            guardianId: gl.guardianId,
            studentId: s.id,
            relationType,
            canCommunicate: true,
            isActive: true,
          },
        });
      }
    }
  }
}

async function fetchTeacherLinksTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  teacherId: string,
): Promise<{
  studentLinks: TeacherStudentLinkRecord[];
  guardianLinks: TeacherGuardianLinkRecord[];
}> {
  if (!(await hasTeacherLinkTables(tx))) {
    return { studentLinks: [], guardianLinks: [] };
  }

  const [sRows, gRows] = await Promise.all([
    tx.teacherStudentLink.findMany({
      where: { schoolId, teacherId, isActive: true },
      include: {
        student: { select: { studentName: true, admissionNumber: true } },
        guardian: { select: { fullName: true } },
      },
      orderBy: [{ isClassTeacher: "desc" }, { linkedAt: "desc" }],
    }),
    tx.teacherGuardianLink.findMany({
      where: { schoolId, teacherId, isActive: true },
      include: {
        guardian: { select: { fullName: true, phone: true, email: true } },
        student: { select: { studentName: true } },
      },
      orderBy: { linkedAt: "desc" },
    }),
  ]);

  return {
    studentLinks: sRows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      teacherId: r.teacherId,
      studentId: r.studentId,
      studentName: r.student.studentName,
      admissionNumber: r.student.admissionNumber,
      guardianId: r.guardianId ?? null,
      guardianName: r.guardian?.fullName ?? null,
      academicYear: r.academicYear ?? null,
      className: r.className ?? null,
      sectionName: r.sectionName ?? null,
      subjectName: r.subjectName ?? null,
      relationType: r.relationType,
      isClassTeacher: r.isClassTeacher,
      isActive: r.isActive,
      linkedAt: r.linkedAt.toISOString(),
    })),
    guardianLinks: gRows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      teacherId: r.teacherId,
      guardianId: r.guardianId,
      guardianName: r.guardian.fullName,
      guardianPhone: r.guardian.phone,
      guardianEmail: r.guardian.email ?? null,
      studentId: r.studentId ?? null,
      studentName: r.student?.studentName ?? null,
      relationType: r.relationType,
      canCommunicate: r.canCommunicate,
      isActive: r.isActive,
      linkedAt: r.linkedAt.toISOString(),
    })),
  };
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

function buildCombinedTeacherNotes(
  notes?: string | null,
  details?: CreateTeacherInput["profileDetails"],
): string | null {
  const parts: string[] = [];
  if (notes && notes.trim()) parts.push(notes.trim());
  if (details) {
    const meta: string[] = [];
    if (details.dateOfBirth) meta.push(`DOB: ${details.dateOfBirth}`);
    if (details.bloodGroup) meta.push(`Blood Group: ${details.bloodGroup}`);
    if (details.maritalStatus) meta.push(`Marital Status: ${details.maritalStatus}`);
    if (details.nationality) meta.push(`Nationality: ${details.nationality}`);
    if (details.alternatePhone) meta.push(`Alt Phone: ${details.alternatePhone}`);
    const addressParts = [
      details.addressLine1,
      details.addressLine2,
      details.city,
      details.state,
      details.pinCode,
      details.country,
    ]
      .map((s) => s?.trim())
      .filter(Boolean);
    if (addressParts.length > 0) meta.push(`Address: ${addressParts.join(", ")}`);
    if (details.employmentType) meta.push(`Type: ${details.employmentType}`);
    if (details.workLocation) meta.push(`Location: ${details.workLocation}`);
    if (details.specialization) meta.push(`Specialization: ${details.specialization}`);
    if (details.institution) {
      const instSuffix = details.yearOfPassing ? ` (${details.yearOfPassing})` : "";
      meta.push(`Institution: ${details.institution}${instSuffix}`);
    }
    if (details.percentageOrCgpa) meta.push(`Score: ${details.percentageOrCgpa}`);
    if (details.previousOrganization) meta.push(`Prev Org: ${details.previousOrganization}`);
    if (details.bankName && details.bankAccountLast4) {
      meta.push(`Bank: ${details.bankName} (****${details.bankAccountLast4})`);
    }
    if (details.documentNames && details.documentNames.length > 0) {
      meta.push(`Docs: ${details.documentNames.join(", ")}`);
    }
    if (details.teacherRole) meta.push(`Role: ${details.teacherRole}`);
    if (details.academicCoordinatorRole) {
      meta.push(`Coordinator: ${details.academicCoordinatorRole}`);
    }
    if (details.hodDepartment) meta.push(`HOD: ${details.hodDepartment}`);
    if (details.timetableGroup) meta.push(`Timetable: ${details.timetableGroup}`);
    if (details.assignmentRemarks) meta.push(`Assignment Note: ${details.assignmentRemarks}`);
    if (details.systemRole) {
      const scopeSuffix = details.accessScope ? ` (${details.accessScope})` : "";
      meta.push(`Access: ${details.systemRole}${scopeSuffix}`);
    }
    if (meta.length > 0) parts.push(meta.join(" | "));
  }
  const combined = parts.join("\n").trim();
  return combined ? combined.slice(0, 1000) : null;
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
      tenantCache.del(schoolId, "staff:snapshot:v2").catch(() => {}),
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
    const [snap, links] = await Promise.all([
      this.getSnapshot(schoolId, options),
      this.getTeacherLinks(schoolId, teacherId, options).catch(() => ({
        studentLinks: [],
        guardianLinks: [],
      })),
    ]);
    const teacher = snap.teachers.find((t) => t.id === teacherId);
    if (!teacher) throw new NotFoundError("Teacher");
    return {
      ...teacher,
      studentLinks: links.studentLinks,
      guardianLinks: links.guardianLinks,
    };
  }

  async createTeacher(
    explicitSchoolId: string,
    input: CreateTeacherInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<TeacherRecord> {
    const schoolId = this.requireSchoolId(explicitSchoolId);
    const empCode = input.employeeCode?.trim().toUpperCase() || generateEmployeeCode();
    const normPhone = input.phone.trim().replace(/[^0-9+]/g, "") || null;
    const combinedNotes = buildCombinedTeacherNotes(input.notes, input.profileDetails);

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
              notes: combinedNotes,
            },
          });

          if ((input.allocations ?? []).length > 0) {
            await syncClassTeacherAndStudentParentLinksTx(
              tx,
              schoolId,
              row.id,
              input.allocations ?? [],
            );
          }

          if (await hasStaffTableTx(tx)) {
            const existingStaff = await (tx as any).staffMember.findFirst({
              where: {
                schoolId,
                OR: [{ teacherProfileId: row.id }, { employeeCode: empCode }],
              },
              select: { id: true },
            });
            if (existingStaff) {
              await (tx as any).staffMember
                .update({
                  where: { id: existingStaff.id },
                  data: {
                    teacherProfileId: row.id,
                    staffCategory: "TEACHING",
                    fullName: input.fullName,
                    phone: input.phone,
                    normalizedPhone: normPhone,
                    email: input.email ? input.email.trim() : null,
                    department: input.department || "General",
                    designation: input.designation || "Teacher",
                  },
                })
                .catch(() => {});
            } else {
              await (tx as any).staffMember
                .create({
                  data: {
                    schoolId,
                    teacherProfileId: row.id,
                    employeeCode: empCode,
                    fullName: input.fullName,
                    phone: input.phone,
                    normalizedPhone: normPhone,
                    email: input.email ? input.email.trim() : null,
                    gender: input.gender ?? null,
                    staffCategory: "TEACHING",
                    department: input.department || "General",
                    designation: input.designation || "Teacher",
                    employmentType: mapTeacherEmploymentType(input.profileDetails?.employmentType),
                    qualification: input.qualification || null,
                    experienceYears: input.experienceYears,
                    joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
                    emergencyContactName: null,
                    emergencyContactPhone: input.profileDetails?.alternatePhone?.trim() || null,
                    bankName: input.profileDetails?.bankName?.trim() || null,
                    bankAccountMasked: input.profileDetails?.bankAccountLast4
                      ? `****${input.profileDetails.bankAccountLast4}`
                      : null,
                    ifscCode: input.profileDetails?.ifscCode?.trim() || null,
                    portalStatus: "NOT_INVITED",
                    status: "ACTIVE",
                    notes: combinedNotes,
                  },
                })
                .catch(() => {});
            }
          }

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
      notes: combinedNotes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mem.teachers[rec.id] = rec;

    const memStaffStore = globalForTeachers.__scholonixStaffMemoryStore?.[schoolId];
    if (memStaffStore) {
      const existingStaffEntry = Object.values(memStaffStore.staff).find(
        (s) => s.teacherProfileId === rec.id || s.employeeCode === rec.employeeCode,
      );
      if (!existingStaffEntry) {
        const staffId = randomUUID();
        memStaffStore.staff[staffId] = {
          id: staffId,
          schoolId,
          userId: null,
          teacherProfileId: rec.id,
          branchId: null,
          branchName: null,
          shiftId: null,
          shiftName: "General Morning Shift",
          reportingManagerId: null,
          employeeCode: rec.employeeCode,
          fullName: rec.fullName,
          phone: rec.phone,
          email: rec.email,
          gender: rec.gender,
          staffCategory: "TEACHING",
          department: rec.department,
          designation: rec.designation,
          employmentType: mapTeacherEmploymentType(input.profileDetails?.employmentType),
          qualification: rec.qualification,
          experienceYears: rec.experienceYears,
          joiningDate: rec.joiningDate,
          emergencyContactName: null,
          emergencyContactPhone: input.profileDetails?.alternatePhone?.trim() || null,
          bankName: input.profileDetails?.bankName?.trim() || null,
          bankAccountMasked: input.profileDetails?.bankAccountLast4
            ? `****${input.profileDetails.bankAccountLast4}`
            : null,
          ifscCode: input.profileDetails?.ifscCode?.trim() || null,
          panMasked: null,
          portalStatus: "NOT_INVITED",
          status: "ACTIVE",
          exitDate: null,
          exitReason: null,
          salaryNetPaise: null,
          notes: rec.notes,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }
    }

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

          if (await hasStaffTableTx(tx)) {
            await (tx as any).staffMember
              .updateMany({
                where: { schoolId, teacherProfileId: teacherId },
                data: {
                  fullName: row.fullName,
                  phone: row.phone,
                  normalizedPhone: row.normalizedPhone,
                  email: row.email,
                  gender: row.gender,
                  department: row.department,
                  designation: row.designation,
                  qualification: row.qualification,
                  experienceYears: row.experienceYears,
                  joiningDate: row.joiningDate,
                  status: row.status,
                  notes: row.notes,
                },
              })
              .catch(() => {});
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

          await syncClassTeacherAndStudentParentLinksTx(
            tx,
            schoolId,
            teacherId,
            input.allocations,
          );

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

          if (userId) {
            await (tx as any).user
              .update({
                where: { id: userId },
                data: {
                  status:
                    action === "ACTIVATE"
                      ? "ACTIVE"
                      : action === "SUSPEND"
                        ? "SUSPENDED"
                        : "PENDING_VERIFICATION",
                },
              })
              .catch(() => {});
            if (action === "SUSPEND") {
              await (tx as any).session
                .deleteMany({ where: { userId } })
                .catch(() => {});
            }
          }

          const row = await (tx as any).teacherProfile.update({
            where: { id: teacherId },
            data: { userId, portalStatus: targetStatus },
          });

          if (await hasStaffTableTx(tx)) {
            await (tx as any).staffMember
              .updateMany({
                where: { schoolId, teacherProfileId: teacherId },
                data: { userId, portalStatus: targetStatus },
              })
              .catch(() => {});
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
      userId: existing.userId ?? (action !== "SUSPEND" ? randomUUID() : null),
      portalStatus: targetStatus,
      updatedAt: new Date().toISOString(),
    };
    mem.teachers[teacherId] = updated;
    await this.invalidateCaches(schoolId);
    return updated;
  }

  async getTeacherLinks(
    explicitSchoolId: string,
    teacherId: string,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (await authRepository.canUsePrismaForPlatform()) {
      const result = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx))) return null;
          const exists = await tx.teacherProfile.findFirst({
            where: { id: teacherId, schoolId },
            select: { id: true },
          });
          if (!exists) throw new NotFoundError("Teacher");
          return fetchTeacherLinksTx(tx, schoolId, teacherId);
        },
        options,
      );
      if (result) return result;
    }

    const mem = getMemoryStore(schoolId);
    if (!mem.teachers[teacherId]) throw new NotFoundError("Teacher");
    return {
      studentLinks: (mem.studentLinks[teacherId] ?? []).filter((l) => l.isActive),
      guardianLinks: (mem.guardianLinks[teacherId] ?? []).filter((l) => l.isActive),
    };
  }

  async linkTeacherToStudentAndParent(
    explicitSchoolId: string,
    teacherId: string,
    input: TeacherLinkStudentParentInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (await authRepository.canUsePrismaForPlatform()) {
      const result = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx)) || !(await hasTeacherLinkTables(tx))) return null;
          const teacher = await tx.teacherProfile.findFirst({
            where: { id: teacherId, schoolId },
            select: { id: true },
          });
          if (!teacher) throw new NotFoundError("Teacher");

          let studentRow: {
            id: string;
            studentName: string;
            currentAcademicYear: string;
            currentGrade: string;
            currentSection: string;
          } | null = null;
          if (input.studentId) {
            studentRow = await tx.student.findFirst({
              where: { id: input.studentId, schoolId },
              select: {
                id: true,
                studentName: true,
                currentAcademicYear: true,
                currentGrade: true,
                currentSection: true,
              },
            });
            if (!studentRow) throw new NotFoundError("Student");
          }

          let guardianRow: { id: string } | null = null;
          if (input.guardianId) {
            guardianRow = await tx.guardian.findFirst({
              where: { id: input.guardianId, schoolId },
              select: { id: true },
            });
            if (!guardianRow) throw new NotFoundError("Parent / Guardian");
          }

          if (studentRow) {
            await tx.teacherStudentLink.upsert({
              where: {
                schoolId_teacherId_studentId_relationType: {
                  schoolId,
                  teacherId,
                  studentId: studentRow.id,
                  relationType: input.relationType,
                },
              },
              update: {
                guardianId: guardianRow?.id ?? null,
                academicYear: studentRow.currentAcademicYear,
                className: input.className || studentRow.currentGrade,
                sectionName: input.sectionName || studentRow.currentSection,
                subjectName: input.subjectName || null,
                isClassTeacher: input.isClassTeacher,
                isActive: true,
              },
              create: {
                schoolId,
                teacherId,
                studentId: studentRow.id,
                guardianId: guardianRow?.id ?? null,
                academicYear: studentRow.currentAcademicYear,
                className: input.className || studentRow.currentGrade,
                sectionName: input.sectionName || studentRow.currentSection,
                subjectName: input.subjectName || null,
                relationType: input.relationType,
                isClassTeacher: input.isClassTeacher,
                isActive: true,
              },
            });

            if (input.linkStudentGuardians !== false) {
              const wardGuardians = await tx.studentGuardianLink.findMany({
                where: { schoolId, studentId: studentRow.id, isActive: true },
                select: { guardianId: true },
              });
              for (const wg of wardGuardians) {
                await tx.teacherGuardianLink.upsert({
                  where: {
                    schoolId_teacherId_guardianId_relationType: {
                      schoolId,
                      teacherId,
                      guardianId: wg.guardianId,
                      relationType: input.relationType,
                    },
                  },
                  update: {
                    studentId: studentRow.id,
                    canCommunicate: input.canCommunicate,
                    isActive: true,
                  },
                  create: {
                    schoolId,
                    teacherId,
                    guardianId: wg.guardianId,
                    studentId: studentRow.id,
                    relationType: input.relationType,
                    canCommunicate: input.canCommunicate,
                    isActive: true,
                  },
                });
              }
            }
          }

          if (guardianRow) {
            await tx.teacherGuardianLink.upsert({
              where: {
                schoolId_teacherId_guardianId_relationType: {
                  schoolId,
                  teacherId,
                  guardianId: guardianRow.id,
                  relationType: input.relationType,
                },
              },
              update: {
                studentId: studentRow?.id ?? null,
                canCommunicate: input.canCommunicate,
                isActive: true,
              },
              create: {
                schoolId,
                teacherId,
                guardianId: guardianRow.id,
                studentId: studentRow?.id ?? null,
                relationType: input.relationType,
                canCommunicate: input.canCommunicate,
                isActive: true,
              },
            });
          }

          return fetchTeacherLinksTx(tx, schoolId, teacherId);
        },
        options,
      );
      if (result) {
        await this.invalidateCaches(schoolId);
        return result;
      }
    }

    const mem = getMemoryStore(schoolId);
    if (!mem.teachers[teacherId]) throw new NotFoundError("Teacher");
    const nowIso = new Date().toISOString();

    if (input.studentId) {
      const list = mem.studentLinks[teacherId] ?? [];
      const idx = list.findIndex(
        (l) => l.studentId === input.studentId && l.relationType === input.relationType,
      );
      const record: TeacherStudentLinkRecord = {
        id: idx >= 0 ? list[idx]!.id : randomUUID(),
        schoolId,
        teacherId,
        studentId: input.studentId,
        studentName: "Linked Student",
        admissionNumber: null,
        guardianId: input.guardianId ?? null,
        guardianName: input.guardianId ? "Linked Parent" : null,
        academicYear: null,
        className: input.className ?? null,
        sectionName: input.sectionName ?? null,
        subjectName: input.subjectName ?? null,
        relationType: input.relationType,
        isClassTeacher: input.isClassTeacher,
        isActive: true,
        linkedAt: nowIso,
      };
      if (idx >= 0) list[idx] = record;
      else list.push(record);
      mem.studentLinks[teacherId] = list;
    }

    if (input.guardianId) {
      const list = mem.guardianLinks[teacherId] ?? [];
      const idx = list.findIndex(
        (l) => l.guardianId === input.guardianId && l.relationType === input.relationType,
      );
      const record: TeacherGuardianLinkRecord = {
        id: idx >= 0 ? list[idx]!.id : randomUUID(),
        schoolId,
        teacherId,
        guardianId: input.guardianId,
        guardianName: "Linked Parent / Guardian",
        guardianPhone: null,
        guardianEmail: null,
        studentId: input.studentId ?? null,
        studentName: input.studentId ? "Linked Student" : null,
        relationType: input.relationType,
        canCommunicate: input.canCommunicate,
        isActive: true,
        linkedAt: nowIso,
      };
      if (idx >= 0) list[idx] = record;
      else list.push(record);
      mem.guardianLinks[teacherId] = list;
    }

    await this.invalidateCaches(schoolId);
    return {
      studentLinks: (mem.studentLinks[teacherId] ?? []).filter((l) => l.isActive),
      guardianLinks: (mem.guardianLinks[teacherId] ?? []).filter((l) => l.isActive),
    };
  }

  async unlinkTeacherLink(
    explicitSchoolId: string,
    teacherId: string,
    input: TeacherUnlinkInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<{
    studentLinks: TeacherStudentLinkRecord[];
    guardianLinks: TeacherGuardianLinkRecord[];
  }> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (await authRepository.canUsePrismaForPlatform()) {
      const result = await runTenantTeacherTx(
        schoolId,
        async (tx) => {
          if (!(await hasTeacherTable(tx)) || !(await hasTeacherLinkTables(tx))) return null;
          if (input.linkType === "student") {
            const res = await tx.teacherStudentLink.updateMany({
              where: { id: input.linkId, schoolId, teacherId, isActive: true },
              data: { isActive: false },
            });
            if (res.count === 0) throw new NotFoundError("Teacher student link");
          } else {
            const res = await tx.teacherGuardianLink.updateMany({
              where: { id: input.linkId, schoolId, teacherId, isActive: true },
              data: { isActive: false },
            });
            if (res.count === 0) throw new NotFoundError("Teacher parent link");
          }
          return fetchTeacherLinksTx(tx, schoolId, teacherId);
        },
        options,
      );
      if (result) {
        await this.invalidateCaches(schoolId);
        return result;
      }
    }

    const mem = getMemoryStore(schoolId);
    if (!mem.teachers[teacherId]) throw new NotFoundError("Teacher");
    if (input.linkType === "student") {
      const found = (mem.studentLinks[teacherId] ?? []).find(
        (l) => l.id === input.linkId && l.isActive,
      );
      if (!found) throw new NotFoundError("Teacher student link");
      found.isActive = false;
    } else {
      const found = (mem.guardianLinks[teacherId] ?? []).find(
        (l) => l.id === input.linkId && l.isActive,
      );
      if (!found) throw new NotFoundError("Teacher parent link");
      found.isActive = false;
    }

    await this.invalidateCaches(schoolId);
    return {
      studentLinks: (mem.studentLinks[teacherId] ?? []).filter((l) => l.isActive),
      guardianLinks: (mem.guardianLinks[teacherId] ?? []).filter((l) => l.isActive),
    };
  }
}

export const teacherRepository = new TeacherRepository();
