/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  StudentNoteFormat,
  StudentNoteShareScope,
  StudentNoteStatus,
  StudentNoteStorageProvider,
} from "@/modules/student-notes/types";

export interface StoredStudentNote {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  chapter: string;
  format: StudentNoteFormat;
  status: StudentNoteStatus;
  pageCount: number;
  dueDate: string | null;
  shareScope: StudentNoteShareScope;
  shareLabel: string | null;
  parentsEnabled: boolean;
  downloadCount: number;
  viewCount: number;
  storageProvider: StudentNoteStorageProvider | null;
  storageKey: string | null;
  fileId: string | null;
  fileUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  archivedAt: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReadReceipt {
  id: string;
  schoolId: string;
  noteId: string;
  studentId: string;
  readAt: string;
}

interface TenantNotesMemState {
  notes: StoredStudentNote[];
  receipts: StoredReadReceipt[];
}

const globalForNotes = globalThis as unknown as {
  __scholonixStudentNotesStore?: Record<string, TenantNotesMemState>;
};

function getMemState(schoolId: string): TenantNotesMemState {
  if (!globalForNotes.__scholonixStudentNotesStore) {
    globalForNotes.__scholonixStudentNotesStore = {};
  }
  if (!globalForNotes.__scholonixStudentNotesStore[schoolId]) {
    globalForNotes.__scholonixStudentNotesStore[schoolId] = { notes: [], receipts: [] };
  }
  return globalForNotes.__scholonixStudentNotesStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

function isMissingTableError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    code === "P2021" ||
    code === "P2022" ||
    msg.includes("does not exist") ||
    msg.includes("student_notes") ||
    msg.includes("student_note_read_receipts")
  );
}

function normalizeYear(value: string): string {
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim() || "2026-2027";
}

function mapDbNote(row: any): StoredStudentNote {
  return {
    id: String(row.id),
    schoolId: String(row.schoolId),
    academicYear: String(row.academicYear),
    className: String(row.className),
    sectionName: String(row.sectionName),
    subjectName: String(row.subjectName),
    title: String(row.title),
    chapter: String(row.chapter || "General"),
    format: (row.format || "PDF") as StudentNoteFormat,
    status: (row.status || "PUBLISHED") as StudentNoteStatus,
    pageCount: Number(row.pageCount ?? 1),
    dueDate: row.dueDate ?? null,
    shareScope: (row.shareScope || "PUBLIC") as StudentNoteShareScope,
    shareLabel: row.shareLabel ?? null,
    parentsEnabled: Boolean(row.parentsEnabled ?? true),
    downloadCount: Number(row.downloadCount ?? 0),
    viewCount: Number(row.viewCount ?? 0),
    storageProvider: (row.storageProvider ?? null) as StudentNoteStorageProvider | null,
    storageKey: row.storageKey ?? null,
    fileId: row.fileId ?? null,
    fileUrl: row.fileUrl ?? null,
    fileName: row.fileName ?? null,
    mimeType: row.mimeType ?? null,
    fileSizeBytes: Number(row.fileSizeBytes ?? 0),
    archivedAt: row.archivedAt ? new Date(row.archivedAt).toISOString() : null,
    createdByUserId: String(row.createdByUserId),
    createdByName: String(row.createdByName),
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function mapDbReceipt(row: any): StoredReadReceipt {
  return {
    id: String(row.id),
    schoolId: String(row.schoolId),
    noteId: String(row.noteId),
    studentId: String(row.studentId),
    readAt: new Date(row.readAt).toISOString(),
  };
}

export const studentNotesRepository = {
  async listAllRaw(schoolId: string): Promise<{
    notes: StoredStudentNote[];
    receipts: StoredReadReceipt[];
  }> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const [noteRows, receiptRows] = await Promise.all([
            (tx as any).studentNote.findMany({
              where: { schoolId },
              orderBy: { createdAt: "desc" },
            }),
            (tx as any).studentNoteReadReceipt.findMany({
              where: { schoolId },
            }),
          ]);
          return {
            notes: noteRows.map(mapDbNote),
            receipts: receiptRows.map(mapDbReceipt),
          };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    return { notes: [...mem.notes], receipts: [...mem.receipts] };
  },

  async findNoteById(schoolId: string, noteId: string): Promise<StoredStudentNote | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).studentNote.findFirst({
            where: { id: noteId, schoolId },
          });
          return row ? mapDbNote(row) : null;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemState(schoolId).notes.find((n) => n.id === noteId) ?? null;
  },

  async saveNote(input: {
    id?: string | null;
    schoolId: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    title: string;
    chapter: string;
    format: StudentNoteFormat;
    status: StudentNoteStatus;
    pageCount: number;
    dueDate?: string | null;
    shareScope: StudentNoteShareScope;
    shareLabel?: string | null;
    parentsEnabled: boolean;
    storageProvider?: StudentNoteStorageProvider | null;
    storageKey?: string | null;
    fileId?: string | null;
    fileUrl?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    fileSizeBytes?: number;
    createdByUserId: string;
    createdByName: string;
  }): Promise<{ note: StoredStudentNote; created: boolean }> {
    const year = normalizeYear(input.academicYear);
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          if (input.id) {
            const existing = await (tx as any).studentNote.findFirst({
              where: { id: input.id, schoolId: input.schoolId },
            });
            if (existing) {
              const updated = await (tx as any).studentNote.update({
                where: { id: input.id },
                data: {
                  academicYear: year,
                  className: input.className,
                  sectionName: input.sectionName,
                  subjectName: input.subjectName,
                  title: input.title,
                  chapter: input.chapter,
                  format: input.format,
                  status: input.status,
                  pageCount: input.pageCount,
                  dueDate: input.dueDate ?? null,
                  shareScope: input.shareScope,
                  shareLabel: input.shareLabel ?? null,
                  parentsEnabled: input.parentsEnabled,
                  storageProvider:
                    input.storageProvider !== undefined
                      ? input.storageProvider
                      : existing.storageProvider,
                  storageKey:
                    input.storageKey !== undefined ? input.storageKey : existing.storageKey,
                  fileId: input.fileId !== undefined ? input.fileId : existing.fileId,
                  fileUrl: input.fileUrl !== undefined ? input.fileUrl : existing.fileUrl,
                  fileName: input.fileName !== undefined ? input.fileName : existing.fileName,
                  mimeType: input.mimeType !== undefined ? input.mimeType : existing.mimeType,
                  fileSizeBytes:
                    input.fileSizeBytes !== undefined
                      ? input.fileSizeBytes
                      : existing.fileSizeBytes,
                  archivedAt: input.status === "ARCHIVED" ? existing.archivedAt ?? new Date() : null,
                },
              });
              return { note: mapDbNote(updated), created: false };
            }
          }
          const created = await (tx as any).studentNote.create({
            data: {
              schoolId: input.schoolId,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              title: input.title,
              chapter: input.chapter,
              format: input.format,
              status: input.status,
              pageCount: input.pageCount,
              dueDate: input.dueDate ?? null,
              shareScope: input.shareScope,
              shareLabel: input.shareLabel ?? null,
              parentsEnabled: input.parentsEnabled,
              storageProvider: input.storageProvider ?? null,
              storageKey: input.storageKey ?? null,
              fileId: input.fileId ?? null,
              fileUrl: input.fileUrl ?? null,
              fileName: input.fileName ?? null,
              mimeType: input.mimeType ?? null,
              fileSizeBytes: input.fileSizeBytes ?? 0,
              archivedAt: input.status === "ARCHIVED" ? new Date() : null,
              createdByUserId: input.createdByUserId,
              createdByName: input.createdByName,
            },
          });
          return { note: mapDbNote(created), created: true };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const nowIso = new Date().toISOString();
    if (input.id) {
      const idx = mem.notes.findIndex((n) => n.id === input.id);
      if (idx !== -1) {
        const prev = mem.notes[idx]!;
        const updated: StoredStudentNote = {
          ...prev,
          academicYear: year,
          className: input.className,
          sectionName: input.sectionName,
          subjectName: input.subjectName,
          title: input.title,
          chapter: input.chapter,
          format: input.format,
          status: input.status,
          pageCount: input.pageCount,
          dueDate: input.dueDate ?? null,
          shareScope: input.shareScope,
          shareLabel: input.shareLabel ?? null,
          parentsEnabled: input.parentsEnabled,
          storageProvider:
            input.storageProvider !== undefined ? input.storageProvider : prev.storageProvider,
          storageKey: input.storageKey !== undefined ? input.storageKey : prev.storageKey,
          fileId: input.fileId !== undefined ? input.fileId : prev.fileId,
          fileUrl: input.fileUrl !== undefined ? input.fileUrl : prev.fileUrl,
          fileName: input.fileName !== undefined ? input.fileName : prev.fileName,
          mimeType: input.mimeType !== undefined ? input.mimeType : prev.mimeType,
          fileSizeBytes:
            input.fileSizeBytes !== undefined ? input.fileSizeBytes : prev.fileSizeBytes,
          archivedAt: input.status === "ARCHIVED" ? prev.archivedAt ?? nowIso : null,
          updatedAt: nowIso,
        };
        mem.notes[idx] = updated;
        return { note: updated, created: false };
      }
    }

    const created: StoredStudentNote = {
      id: randomUUID(),
      schoolId: input.schoolId,
      academicYear: year,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      title: input.title,
      chapter: input.chapter,
      format: input.format,
      status: input.status,
      pageCount: input.pageCount,
      dueDate: input.dueDate ?? null,
      shareScope: input.shareScope,
      shareLabel: input.shareLabel ?? null,
      parentsEnabled: input.parentsEnabled,
      downloadCount: 0,
      viewCount: 0,
      storageProvider: input.storageProvider ?? null,
      storageKey: input.storageKey ?? null,
      fileId: input.fileId ?? null,
      fileUrl: input.fileUrl ?? null,
      fileName: input.fileName ?? null,
      mimeType: input.mimeType ?? null,
      fileSizeBytes: input.fileSizeBytes ?? 0,
      archivedAt: input.status === "ARCHIVED" ? nowIso : null,
      createdByUserId: input.createdByUserId,
      createdByName: input.createdByName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mem.notes.unshift(created);
    return { note: created, created: true };
  },

  async updateNoteStatus(
    schoolId: string,
    noteId: string,
    status: StudentNoteStatus,
  ): Promise<StoredStudentNote> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).studentNote.findFirst({
            where: { id: noteId, schoolId },
          });
          if (!existing) throw new NotFoundError("Student note not found.");
          const updated = await (tx as any).studentNote.update({
            where: { id: noteId },
            data: {
              status,
              archivedAt: status === "ARCHIVED" ? new Date() : null,
            },
          });
          return mapDbNote(updated);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    const idx = mem.notes.findIndex((n) => n.id === noteId);
    if (idx === -1) throw new NotFoundError("Student note not found.");
    const prev = mem.notes[idx]!;
    const updated: StoredStudentNote = {
      ...prev,
      status,
      archivedAt: status === "ARCHIVED" ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    };
    mem.notes[idx] = updated;
    return updated;
  },

  async updateNoteShare(input: {
    schoolId: string;
    noteId: string;
    shareScope: StudentNoteShareScope;
    shareLabel?: string | null;
    parentsEnabled: boolean;
  }): Promise<StoredStudentNote> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).studentNote.findFirst({
            where: { id: input.noteId, schoolId: input.schoolId },
          });
          if (!existing) throw new NotFoundError("Student note not found.");
          const updated = await (tx as any).studentNote.update({
            where: { id: input.noteId },
            data: {
              shareScope: input.shareScope,
              shareLabel: input.shareLabel ?? null,
              parentsEnabled: input.parentsEnabled,
            },
          });
          return mapDbNote(updated);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(input.schoolId);
    const idx = mem.notes.findIndex((n) => n.id === input.noteId);
    if (idx === -1) throw new NotFoundError("Student note not found.");
    const prev = mem.notes[idx]!;
    const updated: StoredStudentNote = {
      ...prev,
      shareScope: input.shareScope,
      shareLabel: input.shareLabel ?? null,
      parentsEnabled: input.parentsEnabled,
      updatedAt: new Date().toISOString(),
    };
    mem.notes[idx] = updated;
    return updated;
  },

  async incrementCounterByKey(
    schoolId: string,
    storageKey: string,
    field: "downloadCount" | "viewCount",
  ): Promise<void> {
    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          await (tx as any).studentNote.updateMany({
            where: { schoolId, storageKey },
            data: { [field]: { increment: 1 } },
          });
        });
        return;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    const idx = mem.notes.findIndex((n) => n.storageKey === storageKey);
    if (idx !== -1) {
      const prev = mem.notes[idx]!;
      mem.notes[idx] = { ...prev, [field]: prev[field] + 1 };
    }
  },

  async markRead(schoolId: string, noteId: string, studentId: string): Promise<StoredReadReceipt> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).studentNoteReadReceipt.findFirst({
            where: { schoolId, noteId, studentId },
          });
          if (existing) return mapDbReceipt(existing);
          const created = await (tx as any).studentNoteReadReceipt.create({
            data: { schoolId, noteId, studentId },
          });
          return mapDbReceipt(created);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    const existing = mem.receipts.find((r) => r.noteId === noteId && r.studentId === studentId);
    if (existing) return existing;
    const created: StoredReadReceipt = {
      id: randomUUID(),
      schoolId,
      noteId,
      studentId,
      readAt: new Date().toISOString(),
    };
    mem.receipts.push(created);
    return created;
  },

  async deleteNote(schoolId: string, noteId: string): Promise<StoredStudentNote> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).studentNote.findFirst({
            where: { id: noteId, schoolId },
          });
          if (!existing) throw new NotFoundError("Student note not found.");
          await (tx as any).studentNote.delete({ where: { id: noteId } });
          return mapDbNote(existing);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    const existing = mem.notes.find((n) => n.id === noteId);
    if (!existing) throw new NotFoundError("Student note not found.");
    mem.notes = mem.notes.filter((n) => n.id !== noteId);
    mem.receipts = mem.receipts.filter((r) => r.noteId !== noteId);
    return existing;
  },
};
