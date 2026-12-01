import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  CreatePlatformEmployeeInput,
  UpdatePlatformEmployeeInput,
} from "@/modules/platform/schemas";
import type {
  PlatformEmployeeProfileData,
  PlatformEmployeeRecord,
  PlatformEmployeeStatusValue,
} from "@/modules/platform/types";

const EMPLOYEE_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
};

const globalForEmployees = globalThis as unknown as {
  __platformEmployeesMem?: PlatformEmployeeRecord[];
};

function getMemEmployees(): PlatformEmployeeRecord[] {
  if (!globalForEmployees.__platformEmployeesMem) {
    globalForEmployees.__platformEmployeesMem = [];
  }
  return globalForEmployees.__platformEmployeesMem;
}

export function resetPlatformEmployeesMemoryForTests(): void {
  globalForEmployees.__platformEmployeesMem = [];
}

function canUsePrismaForEmployees(): boolean {
  return process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
}

async function runEmployeeTx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
    return fn(tx);
  }, EMPLOYEE_TX_OPTIONS);
}

function isMissingEmployeesTableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("platform_employees") &&
    (msg.includes("does not exist") || msg.includes("P2021") || msg.includes("42P01"))
  );
}

function formatNextEmployeeCode(existingCodes: string[]): string {
  let maxNum = 0;
  for (const code of existingCodes) {
    const m = /^EMP-?(\d+)$/i.exec(code.trim());
    if (m) {
      const n = Number.parseInt(m[1]!, 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `EMP${String(maxNum + 1).padStart(3, "0")}`;
}

function parseOptionalDate(raw?: string | null): Date | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError("Enter a valid joining date.");
  }
  return parsed;
}

function mapEmployeeRow(row: {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  department: string;
  designation: string;
  status: PlatformEmployeeStatusValue;
  workLocation: string | null;
  joinedAt: Date | null;
  reportingToId: string | null;
  linkedAdminId: string | null;
  avatarUrl: string | null;
  profileData: Prisma.JsonValue | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): PlatformEmployeeRecord {
  return {
    id: row.id,
    employeeCode: row.employeeCode,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone ?? null,
    department: row.department,
    designation: row.designation,
    status: row.status,
    workLocation: row.workLocation ?? null,
    joinedAt: row.joinedAt ? row.joinedAt.toISOString().slice(0, 10) : null,
    reportingToId: row.reportingToId ?? null,
    linkedAdminId: row.linkedAdminId ?? null,
    avatarUrl: row.avatarUrl ?? null,
    profileData:
      row.profileData && typeof row.profileData === "object"
        ? (row.profileData as PlatformEmployeeProfileData)
        : null,
    notes: row.notes ?? null,
    source: "employee",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const platformEmployeesService = {
  async listEmployees(): Promise<PlatformEmployeeRecord[]> {
    if (!canUsePrismaForEmployees()) {
      return [...getMemEmployees()].sort((a, b) =>
        a.employeeCode.localeCompare(b.employeeCode, undefined, { numeric: true }),
      );
    }

    try {
      const rows = await runEmployeeTx((tx) =>
        tx.platformEmployee.findMany({
          orderBy: [{ employeeCode: "asc" }, { createdAt: "asc" }],
        }),
      );
      return rows.map((r) => mapEmployeeRow(r));
    } catch (err) {
      if (isMissingEmployeesTableError(err)) {
        return [];
      }
      throw err;
    }
  },

  async createEmployee(
    actorAdminId: string,
    input: CreatePlatformEmployeeInput,
  ): Promise<PlatformEmployeeRecord> {
    const email = input.email.trim().toLowerCase();
    const cleanPhone = input.phone?.trim() || null;
    const cleanLocation = input.workLocation?.trim() || null;
    const cleanNotes = input.notes?.trim() || null;
    const cleanReportingToId = input.reportingToId?.trim() || null;
    const joinedAt = parseOptionalDate(input.joinedAt);

    if (!canUsePrismaForEmployees()) {
      const list = getMemEmployees();
      if (list.some((e) => e.email.toLowerCase() === email)) {
        throw new ValidationError(`An employee with email "${email}" already exists.`);
      }
      const employeeCode =
        input.employeeCode?.trim().toUpperCase() ||
        formatNextEmployeeCode(list.map((e) => e.employeeCode));
      if (list.some((e) => e.employeeCode.toUpperCase() === employeeCode)) {
        throw new ValidationError(`Employee ID "${employeeCode}" already exists.`);
      }
      const nowIso = new Date().toISOString();
      const created: PlatformEmployeeRecord = {
        id: randomUUID(),
        employeeCode,
        fullName: input.fullName.trim(),
        email,
        phone: cleanPhone,
        department: input.department.trim(),
        designation: input.designation.trim(),
        status: input.status ?? "ACTIVE",
        workLocation: cleanLocation,
        joinedAt: joinedAt ? joinedAt.toISOString().slice(0, 10) : null,
        reportingToId: cleanReportingToId,
        linkedAdminId: null,
        avatarUrl: input.avatarUrl?.trim() || null,
        profileData: input.profileData ?? null,
        notes: cleanNotes,
        source: "employee",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      list.push(created);
      return created;
    }

    try {
      const created = await runEmployeeTx(async (tx) => {
        const existingEmail = await tx.platformEmployee.findUnique({ where: { email } });
        if (existingEmail) {
          throw new ValidationError(`An employee with email "${email}" already exists.`);
        }

        let employeeCode = input.employeeCode?.trim().toUpperCase() || "";
        if (!employeeCode) {
          const allCodes = await tx.platformEmployee.findMany({
            select: { employeeCode: true },
          });
          employeeCode = formatNextEmployeeCode(allCodes.map((r) => r.employeeCode));
        } else {
          const existingCode = await tx.platformEmployee.findUnique({
            where: { employeeCode },
          });
          if (existingCode) {
            throw new ValidationError(`Employee ID "${employeeCode}" already exists.`);
          }
        }

        if (cleanReportingToId) {
          const manager = await tx.platformEmployee.findUnique({
            where: { id: cleanReportingToId },
            select: { id: true },
          });
          if (!manager) {
            throw new ValidationError("Selected reporting manager does not exist.");
          }
        }

        return tx.platformEmployee.create({
          data: {
            employeeCode,
            fullName: input.fullName.trim(),
            email,
            phone: cleanPhone,
            department: input.department.trim(),
            designation: input.designation.trim(),
            status: input.status ?? "ACTIVE",
            workLocation: cleanLocation,
            joinedAt,
            reportingToId: cleanReportingToId,
            avatarUrl: input.avatarUrl?.trim() || null,
            profileData: input.profileData
              ? (input.profileData as Prisma.InputJsonValue)
              : Prisma.DbNull,
            notes: cleanNotes,
            createdByAdminId: actorAdminId,
          },
        });
      });

      return mapEmployeeRow(created);
    } catch (err) {
      if (isMissingEmployeesTableError(err)) {
        throw new ValidationError(
          "Company employees table (`platform_employees`) is not provisioned yet. Run `npm run db:bootstrap` or `prisma migrate deploy`.",
        );
      }
      throw err;
    }
  },

  async updateEmployee(input: UpdatePlatformEmployeeInput): Promise<PlatformEmployeeRecord> {
    if (!canUsePrismaForEmployees()) {
      const list = getMemEmployees();
      const idx = list.findIndex((e) => e.id === input.id);
      if (idx === -1) throw new NotFoundError("Company Employee");
      const current = list[idx]!;
      const nextEmail = input.email ? input.email.trim().toLowerCase() : current.email;
      const nextCode = input.employeeCode
        ? input.employeeCode.trim().toUpperCase()
        : current.employeeCode;
      if (list.some((e) => e.id !== input.id && e.email.toLowerCase() === nextEmail)) {
        throw new ValidationError(`Another employee already uses "${nextEmail}".`);
      }
      if (list.some((e) => e.id !== input.id && e.employeeCode.toUpperCase() === nextCode)) {
        throw new ValidationError(`Employee ID "${nextCode}" is already assigned.`);
      }
      const nextJoinedAt =
        input.joinedAt === undefined
          ? current.joinedAt
          : input.joinedAt
            ? parseOptionalDate(input.joinedAt)!.toISOString().slice(0, 10)
            : null;
      const updated: PlatformEmployeeRecord = {
        ...current,
        employeeCode: nextCode,
        fullName: input.fullName ? input.fullName.trim() : current.fullName,
        email: nextEmail,
        phone: input.phone === undefined ? current.phone : input.phone?.trim() || null,
        department: input.department ? input.department.trim() : current.department,
        designation: input.designation ? input.designation.trim() : current.designation,
        status: input.status ?? current.status,
        workLocation:
          input.workLocation === undefined
            ? current.workLocation
            : input.workLocation?.trim() || null,
        joinedAt: nextJoinedAt,
        reportingToId:
          input.reportingToId === undefined
            ? current.reportingToId
            : input.reportingToId?.trim() || null,
        avatarUrl:
          input.avatarUrl === undefined ? current.avatarUrl : input.avatarUrl?.trim() || null,
        profileData:
          input.profileData === undefined ? current.profileData ?? null : input.profileData ?? null,
        notes: input.notes === undefined ? current.notes : input.notes?.trim() || null,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return updated;
    }

    const updated = await runEmployeeTx(async (tx) => {
      const existing = await tx.platformEmployee.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Company Employee");

      if (input.email) {
        const cleanEmail = input.email.trim().toLowerCase();
        if (cleanEmail !== existing.email) {
          const conflict = await tx.platformEmployee.findUnique({ where: { email: cleanEmail } });
          if (conflict) {
            throw new ValidationError(`Another employee already uses "${cleanEmail}".`);
          }
        }
      }

      if (input.employeeCode) {
        const cleanCode = input.employeeCode.trim().toUpperCase();
        if (cleanCode !== existing.employeeCode) {
          const conflict = await tx.platformEmployee.findUnique({
            where: { employeeCode: cleanCode },
          });
          if (conflict) {
            throw new ValidationError(`Employee ID "${cleanCode}" is already assigned.`);
          }
        }
      }

      const nextReportingToId =
        input.reportingToId === undefined
          ? existing.reportingToId
          : input.reportingToId?.trim() || null;
      if (nextReportingToId === input.id) {
        throw new ValidationError("An employee cannot report to themselves.");
      }

      const data: Prisma.PlatformEmployeeUpdateInput = {};
      if (input.employeeCode) data.employeeCode = input.employeeCode.trim().toUpperCase();
      if (input.fullName) data.fullName = input.fullName.trim();
      if (input.email) data.email = input.email.trim().toLowerCase();
      if (input.phone !== undefined) data.phone = input.phone?.trim() || null;
      if (input.department) data.department = input.department.trim();
      if (input.designation) data.designation = input.designation.trim();
      if (input.status) data.status = input.status;
      if (input.workLocation !== undefined) data.workLocation = input.workLocation?.trim() || null;
      if (input.joinedAt !== undefined) data.joinedAt = parseOptionalDate(input.joinedAt);
      if (input.reportingToId !== undefined) data.reportingToId = nextReportingToId;
      if (input.avatarUrl !== undefined) data.avatarUrl = input.avatarUrl?.trim() || null;
      if (input.profileData !== undefined) {
        data.profileData = input.profileData
          ? (input.profileData as Prisma.InputJsonValue)
          : Prisma.DbNull;
      }
      if (input.notes !== undefined) data.notes = input.notes?.trim() || null;

      return tx.platformEmployee.update({
        where: { id: input.id },
        data,
      });
    });

    return mapEmployeeRow(updated);
  },

  async deleteEmployee(id: string): Promise<void> {
    if (!canUsePrismaForEmployees()) {
      const list = getMemEmployees();
      const idx = list.findIndex((e) => e.id === id);
      if (idx === -1) throw new NotFoundError("Company Employee");
      list.splice(idx, 1);
      return;
    }

    await runEmployeeTx(async (tx) => {
      const existing = await tx.platformEmployee.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Company Employee");
      await tx.platformEmployee.updateMany({
        where: { reportingToId: id },
        data: { reportingToId: null },
      });
      await tx.platformEmployee.delete({ where: { id } });
    });
  },
};
