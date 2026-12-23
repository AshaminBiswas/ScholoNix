import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";

export interface DutyAssignmentEntity {
  id: string;
  schoolId: string;
  referenceCode: string;
  title: string;
  category: string;
  teacherUserId: string | null;
  teacherName: string;
  assignedByName: string;
  dutyDate: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  location: string;
  locationDetail: string | null;
  status: string;
  instructions: string | null;
  remarks: string | null;
  storageProvider: string | null;
  storageKey: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

const memoryStore = new Map<string, DutyAssignmentEntity[]>();

function shouldUseMemory(): boolean {
  return process.env.NODE_ENV === "test" || !process.env.DATABASE_URL;
}

function getDelegate() {
  return (db as unknown as {
    teacherDutyAssignment: {
      findMany: (args: unknown) => Promise<Array<Record<string, unknown>>>;
      findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
      create: (args: unknown) => Promise<Record<string, unknown>>;
      update: (args: unknown) => Promise<Record<string, unknown>>;
      deleteMany: (args: unknown) => Promise<{ count: number }>;
    };
  }).teacherDutyAssignment;
}

function mapRow(row: Record<string, unknown>): DutyAssignmentEntity {
  const dutyDateVal = row.dutyDate;
  const dutyDateStr =
    dutyDateVal instanceof Date
      ? dutyDateVal.toISOString().slice(0, 10)
      : String(dutyDateVal || "").slice(0, 10);
  const createdAt =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || "");
  const updatedAt =
    row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt || "");

  return {
    id: String(row.id),
    schoolId: String(row.schoolId),
    referenceCode: String(row.referenceCode),
    title: String(row.title),
    category: String(row.category),
    teacherUserId: row.teacherUserId ? String(row.teacherUserId) : null,
    teacherName: String(row.teacherName),
    assignedByName: String(row.assignedByName),
    dutyDate: dutyDateStr,
    startTime: String(row.startTime),
    endTime: String(row.endTime),
    location: String(row.location),
    locationDetail: row.locationDetail ? String(row.locationDetail) : null,
    status: String(row.status),
    instructions: row.instructions ? String(row.instructions) : null,
    remarks: row.remarks ? String(row.remarks) : null,
    storageProvider: row.storageProvider ? String(row.storageProvider) : null,
    storageKey: row.storageKey ? String(row.storageKey) : null,
    fileName: row.fileName ? String(row.fileName) : null,
    mimeType: row.mimeType ? String(row.mimeType) : null,
    fileSizeBytes: Number(row.fileSizeBytes ?? 0),
    createdByUserId: String(row.createdByUserId),
    createdAt,
    updatedAt,
  };
}

export const dutyRosterRepository = {
  async listBySchool(schoolId: string): Promise<DutyAssignmentEntity[]> {
    if (shouldUseMemory()) {
      return [...(memoryStore.get(schoolId) ?? [])].sort((a, b) =>
        a.dutyDate.localeCompare(b.dutyDate),
      );
    }
    const rows = await getDelegate().findMany({
      where: { schoolId },
      orderBy: [{ dutyDate: "asc" }, { startTime: "asc" }],
    });
    return rows.map(mapRow);
  },

  async create(
    schoolId: string,
    input: Omit<DutyAssignmentEntity, "id" | "schoolId" | "createdAt" | "updatedAt">,
  ): Promise<DutyAssignmentEntity> {
    if (shouldUseMemory()) {
      const now = new Date().toISOString();
      const rec: DutyAssignmentEntity = {
        ...input,
        id: randomUUID(),
        schoolId,
        createdAt: now,
        updatedAt: now,
      };
      const list = memoryStore.get(schoolId) ?? [];
      memoryStore.set(schoolId, [rec, ...list]);
      return rec;
    }
    const created = await getDelegate().create({
      data: {
        schoolId,
        referenceCode: input.referenceCode,
        title: input.title,
        category: input.category,
        teacherUserId: input.teacherUserId,
        teacherName: input.teacherName,
        assignedByName: input.assignedByName,
        dutyDate: new Date(`${input.dutyDate}T00:00:00.000Z`),
        startTime: input.startTime,
        endTime: input.endTime,
        location: input.location,
        locationDetail: input.locationDetail,
        status: input.status,
        instructions: input.instructions,
        remarks: input.remarks,
        storageProvider: input.storageProvider,
        storageKey: input.storageKey,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        createdByUserId: input.createdByUserId,
      },
    });
    return mapRow(created);
  },

  async update(
    schoolId: string,
    id: string,
    patch: Partial<
      Omit<DutyAssignmentEntity, "id" | "schoolId" | "createdByUserId" | "createdAt" | "updatedAt">
    >,
  ): Promise<DutyAssignmentEntity> {
    if (shouldUseMemory()) {
      const list = memoryStore.get(schoolId) ?? [];
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) throw new NotFoundError("Duty assignment not found.");
      const updated: DutyAssignmentEntity = {
        ...list[idx]!,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = [...list];
      next[idx] = updated;
      memoryStore.set(schoolId, next);
      return updated;
    }
    const existing = await getDelegate().findFirst({ where: { schoolId, id } });
    if (!existing) throw new NotFoundError("Duty assignment not found.");
    const data: Record<string, unknown> = { ...patch };
    if (patch.dutyDate) {
      data.dutyDate = new Date(`${patch.dutyDate}T00:00:00.000Z`);
    }
    const updated = await getDelegate().update({ where: { id }, data });
    return mapRow(updated);
  },

  async remove(schoolId: string, id: string): Promise<boolean> {
    if (shouldUseMemory()) {
      const list = memoryStore.get(schoolId) ?? [];
      const next = list.filter((r) => r.id !== id);
      if (next.length === list.length) return false;
      memoryStore.set(schoolId, next);
      return true;
    }
    const res = await getDelegate().deleteMany({ where: { schoolId, id } });
    return res.count > 0;
  },
};
