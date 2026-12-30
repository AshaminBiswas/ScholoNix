/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type { CommHubStorageProvider } from "@/modules/communication-hub/types";

export interface StoredCircular {
  id: string;
  schoolId: string;
  circularNumber: string;
  title: string;
  body: string;
  department: string;
  applicableTo: string;
  publishDate: string;
  validUntil: string | null;
  pageCount: number;
  downloadCount: number;
  storageProvider: CommHubStorageProvider | null;
  storageKey: string | null;
  fileId: string | null;
  fileUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  audienceRoles: string[];
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredEventRsvp {
  id: string;
  schoolId: string;
  eventId: string;
  userId: string;
  userName: string;
  userRole: string;
  createdAt: string;
}

export interface StoredCommAttachment {
  id: string;
  schoolId: string;
  scope: "MESSAGE" | "NOTICE" | "CIRCULAR";
  storageProvider: CommHubStorageProvider;
  storageKey: string;
  fileId: string | null;
  fileUrl: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedByUserId: string;
  createdAt: string;
}

export interface StoredMessageMeta {
  id: string;
  schoolId: string;
  roomId: string;
  messageId: string;
  subject: string | null;
  replyToMessageId: string | null;
  replyToSnippet: string | null;
  attachmentId: string | null;
  createdAt: string;
}

interface CommHubMemState {
  circulars: StoredCircular[];
  rsvps: StoredEventRsvp[];
  attachments: StoredCommAttachment[];
  messageMetas: StoredMessageMeta[];
}

const g = globalThis as unknown as {
  __scholonixCommHubStore?: Record<string, CommHubMemState>;
};

function mem(schoolId: string): CommHubMemState {
  if (!g.__scholonixCommHubStore) g.__scholonixCommHubStore = {};
  if (!g.__scholonixCommHubStore[schoolId]) {
    g.__scholonixCommHubStore[schoolId] = {
      circulars: [],
      rsvps: [],
      attachments: [],
      messageMetas: [],
    };
  }
  return g.__scholonixCommHubStore[schoolId]!;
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
    msg.includes("school_circulars") ||
    msg.includes("school_event_rsvps") ||
    msg.includes("communication_attachments") ||
    msg.includes("communication_message_meta")
  );
}

async function withTenantTx<T>(schoolId: string, fn: (tx: any) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx: any) => {
    await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

const toIso = (v: unknown) =>
  v instanceof Date ? v.toISOString() : typeof v === "string" ? v : new Date().toISOString();

function mapCircular(row: any): StoredCircular {
  return {
    id: row.id,
    schoolId: row.schoolId,
    circularNumber: row.circularNumber,
    title: row.title,
    body: row.body,
    department: row.department,
    applicableTo: row.applicableTo,
    publishDate: row.publishDate,
    validUntil: row.validUntil ?? null,
    pageCount: Number(row.pageCount ?? 1),
    downloadCount: Number(row.downloadCount ?? 0),
    storageProvider: (row.storageProvider ?? null) as CommHubStorageProvider | null,
    storageKey: row.storageKey ?? null,
    fileId: row.fileId ?? null,
    fileUrl: row.fileUrl ?? null,
    fileName: row.fileName ?? null,
    mimeType: row.mimeType ?? null,
    fileSizeBytes: Number(row.fileSizeBytes ?? 0),
    audienceRoles: Array.isArray(row.audienceRoles) ? row.audienceRoles.map(String) : ["ALL"],
    createdByUserId: row.createdByUserId,
    createdByName: row.createdByName,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapAttachment(row: any): StoredCommAttachment {
  return {
    id: row.id,
    schoolId: row.schoolId,
    scope: row.scope,
    storageProvider: row.storageProvider as CommHubStorageProvider,
    storageKey: row.storageKey,
    fileId: row.fileId ?? null,
    fileUrl: row.fileUrl ?? null,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: Number(row.fileSizeBytes ?? 0),
    uploadedByUserId: row.uploadedByUserId,
    createdAt: toIso(row.createdAt),
  };
}

export const communicationHubRepository = {
  async listHubState(schoolId: string): Promise<{
    circulars: StoredCircular[];
    rsvps: StoredEventRsvp[];
  }> {
    if (await canUseDb()) {
      try {
        return await withTenantTx(schoolId, async (tx) => {
          const [circulars, rsvps] = await Promise.all([
            tx.schoolCircular.findMany({
              where: { schoolId },
              orderBy: { createdAt: "desc" },
            }),
            tx.schoolEventRsvp.findMany({ where: { schoolId } }),
          ]);
          return {
            circulars: circulars.map(mapCircular),
            rsvps: rsvps.map((r: any) => ({
              id: r.id,
              schoolId: r.schoolId,
              eventId: r.eventId,
              userId: r.userId,
              userName: r.userName,
              userRole: r.userRole,
              createdAt: toIso(r.createdAt),
            })),
          };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(schoolId);
    return { circulars: [...state.circulars], rsvps: [...state.rsvps] };
  },

  async createAttachment(
    input: Omit<StoredCommAttachment, "id" | "createdAt">,
  ): Promise<StoredCommAttachment> {
    const forceDbForCommsMessage =
      input.scope === "MESSAGE" &&
      process.env.NODE_ENV !== "test" &&
      hasConfiguredDatabaseUrl();
    if (forceDbForCommsMessage || (await canUseDb())) {
      try {
        const created = await withTenantTx(input.schoolId, (tx) =>
          tx.communicationAttachment.create({ data: input }),
        );
        return mapAttachment(created);
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
        console.warn(
          JSON.stringify({
            level: "warn",
            event: "comm_attachment_table_missing_fallback",
            schoolId: input.schoolId,
            scope: input.scope,
          }),
        );
      }
    }
    const row: StoredCommAttachment = {
      ...input,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    mem(input.schoolId).attachments.unshift(row);
    return row;
  },

  async findAttachmentById(
    schoolId: string,
    attachmentId: string,
  ): Promise<StoredCommAttachment | null> {
    const forceDb = process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
    if (forceDb || (await canUseDb())) {
      try {
        const row = await withTenantTx(schoolId, (tx) =>
          tx.communicationAttachment.findFirst({ where: { id: attachmentId, schoolId } }),
        );
        if (row) return mapAttachment(row);
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return mem(schoolId).attachments.find((a) => a.id === attachmentId) ?? null;
  },

  async createCircular(
    input: Omit<StoredCircular, "id" | "downloadCount" | "createdAt" | "updatedAt">,
  ): Promise<StoredCircular> {
    if (await canUseDb()) {
      try {
        const created = await withTenantTx(input.schoolId, (tx) =>
          tx.schoolCircular.create({ data: { ...input, downloadCount: 0 } }),
        );
        return mapCircular(created);
      } catch (err: any) {
        if (err?.code === "P2002") {
          throw new ConflictError(`Circular ${input.circularNumber} already exists.`);
        }
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(input.schoolId);
    if (state.circulars.some((c) => c.circularNumber === input.circularNumber)) {
      throw new ConflictError(`Circular ${input.circularNumber} already exists.`);
    }
    const now = new Date().toISOString();
    const row: StoredCircular = {
      ...input,
      id: randomUUID(),
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    state.circulars.unshift(row);
    return row;
  },

  async deleteCircular(schoolId: string, circularId: string): Promise<StoredCircular> {
    if (await canUseDb()) {
      try {
        return await withTenantTx(schoolId, async (tx) => {
          const existing = await tx.schoolCircular.findFirst({
            where: { id: circularId, schoolId },
          });
          if (!existing) throw new NotFoundError("Circular not found.");
          await tx.schoolCircular.delete({ where: { id: existing.id } });
          return mapCircular(existing);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(schoolId);
    const idx = state.circulars.findIndex((c) => c.id === circularId);
    if (idx === -1) throw new NotFoundError("Circular not found.");
    const [removed] = state.circulars.splice(idx, 1);
    return removed!;
  },

  async incrementCircularDownloadByKey(schoolId: string, storageKey: string): Promise<void> {
    if (await canUseDb()) {
      try {
        await withTenantTx(schoolId, (tx) =>
          tx.schoolCircular.updateMany({
            where: { schoolId, storageKey },
            data: { downloadCount: { increment: 1 } },
          }),
        );
        return;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const found = mem(schoolId).circulars.find((c) => c.storageKey === storageKey);
    if (found) found.downloadCount += 1;
  },

  async toggleEventRsvp(params: {
    schoolId: string;
    eventId: string;
    userId: string;
    userName: string;
    userRole: string;
  }): Promise<{ isRsvpedByMe: boolean; rsvpCount: number }> {
    if (await canUseDb()) {
      try {
        return await withTenantTx(params.schoolId, async (tx) => {
          const existing = await tx.schoolEventRsvp.findFirst({
            where: {
              schoolId: params.schoolId,
              eventId: params.eventId,
              userId: params.userId,
            },
          });
          let isRsvpedByMe = false;
          if (existing) {
            await tx.schoolEventRsvp.delete({ where: { id: existing.id } });
          } else {
            await tx.schoolEventRsvp.create({ data: params });
            isRsvpedByMe = true;
          }
          const rsvpCount = await tx.schoolEventRsvp.count({
            where: { schoolId: params.schoolId, eventId: params.eventId },
          });
          return { isRsvpedByMe, rsvpCount };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(params.schoolId);
    const idx = state.rsvps.findIndex(
      (r) => r.eventId === params.eventId && r.userId === params.userId,
    );
    let isRsvpedByMe = false;
    if (idx !== -1) {
      state.rsvps.splice(idx, 1);
    } else {
      state.rsvps.push({
        id: randomUUID(),
        ...params,
        createdAt: new Date().toISOString(),
      });
      isRsvpedByMe = true;
    }
    const rsvpCount = state.rsvps.filter((r) => r.eventId === params.eventId).length;
    return { isRsvpedByMe, rsvpCount };
  },

  async saveMessageMeta(
    input: Omit<StoredMessageMeta, "id" | "createdAt">,
  ): Promise<StoredMessageMeta> {
    if (await canUseDb()) {
      try {
        const created: any = await withTenantTx(input.schoolId, (tx) =>
          tx.communicationMessageMeta.upsert({
            where: {
              schoolId_messageId: { schoolId: input.schoolId, messageId: input.messageId },
            },
            create: input,
            update: {
              subject: input.subject,
              replyToMessageId: input.replyToMessageId,
              replyToSnippet: input.replyToSnippet,
              attachmentId: input.attachmentId,
            },
          }),
        );
        return {
          ...created,
          createdAt: toIso(created.createdAt),
        };
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(input.schoolId);
    const row: StoredMessageMeta = {
      ...input,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    state.messageMetas.push(row);
    return row;
  },

  async listRoomMeta(
    schoolId: string,
    roomId: string,
  ): Promise<{
    metas: StoredMessageMeta[];
    attachments: Record<string, StoredCommAttachment>;
  }> {
    if (await canUseDb()) {
      try {
        return await withTenantTx(schoolId, async (tx) => {
          const metas = await tx.communicationMessageMeta.findMany({
            where: { schoolId, roomId },
          });
          const attachmentIds = metas
            .map((m: any) => m.attachmentId)
            .filter((v: unknown): v is string => typeof v === "string" && v.length > 0);
          const rows =
            attachmentIds.length > 0
              ? await tx.communicationAttachment.findMany({
                  where: { schoolId, id: { in: attachmentIds } },
                })
              : [];
          const attachments: Record<string, StoredCommAttachment> = {};
          for (const r of rows) attachments[r.id] = mapAttachment(r);
          return {
            metas: metas.map((m: any) => ({ ...m, createdAt: toIso(m.createdAt) })),
            attachments,
          };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const state = mem(schoolId);
    const metas = state.messageMetas.filter((m) => m.roomId === roomId);
    const attachments: Record<string, StoredCommAttachment> = {};
    for (const m of metas) {
      if (m.attachmentId) {
        const a = state.attachments.find((x) => x.id === m.attachmentId);
        if (a) attachments[a.id] = a;
      }
    }
    return { metas, attachments };
  },
};
