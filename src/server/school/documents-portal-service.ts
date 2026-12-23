import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import type {
  VaultAudienceRole,
  VaultDocumentRecord,
  VaultDocumentType,
  VaultFolderRecord,
} from "@/modules/documents/types";
import type {
  DocumentsPortalAdminActionInput,
  DocumentsPortalQueryInput,
} from "@/modules/documents-portal/schemas";
import type {
  DocumentsPortalFileDTO,
  DocumentsPortalFolderDTO,
  DocumentsPortalWorkspaceDTO,
} from "@/modules/documents-portal/types";
import { documentsStore } from "@/server/school/documents-store";
import {
  buildDocumentsPortalAssetUrl,
  documentsPortalStorage,
} from "@/server/school/documents-portal-storage";
import { logAuditEvent } from "@/server/security/audit-logger";

const READ_ROLES = new Set([
  "TEACHER",
  "STUDENT",
  "PARENT",
  "GUARDIAN",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "SCHOOL_OWNER",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const MANAGE_ROLES = new Set([
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const DEFAULT_SYSTEM_FOLDERS: Array<{
  id: string;
  name: string;
  iconKey: VaultFolderRecord["iconKey"];
  tone: VaultFolderRecord["tone"];
}> = [
  { id: "fld-academic", name: "Academic", iconKey: "school", tone: "warning" },
  { id: "fld-classroom", name: "Classroom", iconKey: "groups", tone: "blue" },
  { id: "fld-exams", name: "Exams", iconKey: "assignment", tone: "lavender" },
  { id: "fld-circulars", name: "Circulars", iconKey: "campaign", tone: "success" },
  { id: "fld-policies", name: "Policies", iconKey: "verified_user", tone: "pink" },
];

export function canReadDocumentsPortal(role: string): boolean {
  return READ_ROLES.has(role.trim().toUpperCase());
}

export function canManageDocumentsPortal(role: string): boolean {
  return MANAGE_ROLES.has(role.trim().toUpperCase());
}

function assertRead(role: string): void {
  if (!canReadDocumentsPortal(role)) {
    throw new AuthorizationError(
      "Forbidden: Documents access is restricted to teachers, students, parents, and school administrators.",
    );
  }
}

function assertManage(role: string): void {
  if (!canManageDocumentsPortal(role)) {
    throw new AuthorizationError(
      "Forbidden: Teachers, students, and parents have read-only access to documents. Only School Admin / Principal can modify or upload documents.",
    );
  }
}

function formatSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  });
}

function inferDocType(fileName: string): { type: VaultDocumentType; extLabel: string } {
  const ext = (fileName.split(".").pop() || "pdf").trim().toLowerCase();
  if (ext === "pdf") return { type: "PDF", extLabel: "PDF" };
  if (ext === "doc" || ext === "docx") return { type: "DOCX", extLabel: "DOC" };
  if (ext === "xls" || ext === "xlsx") return { type: "XLSX", extLabel: "XLS" };
  if (ext === "ppt" || ext === "pptx") return { type: "PPTX", extLabel: "PPT" };
  if (ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp") {
    return { type: "IMAGE", extLabel: "IMG" };
  }
  if (ext === "txt" || ext === "md") return { type: "TXT", extLabel: "TXT" };
  return { type: "OTHER", extLabel: ext.slice(0, 3).toUpperCase() || "DOC" };
}

function isAudienceVisible(doc: VaultDocumentRecord, role: string, userId: string): boolean {
  if (canManageDocumentsPortal(role)) return true;
  if (doc.ownerUserId === userId) return true;
  if (!doc.shared || doc.permission === "Private") return false;
  const upper = role.trim().toUpperCase();
  const normalizedRole = upper === "GUARDIAN" ? "PARENT" : upper;
  return (
    doc.audienceRoles.includes("ALL") ||
    doc.audienceRoles.includes(normalizedRole as VaultAudienceRole)
  );
}

function buildEffectiveFolders(schoolId: string, stored: VaultFolderRecord[]): VaultFolderRecord[] {
  if (stored.length > 0) return stored;
  const nowIso = new Date().toISOString();
  return DEFAULT_SYSTEM_FOLDERS.map((f) => ({
    id: f.id,
    schoolId,
    name: f.name,
    iconKey: f.iconKey,
    tone: f.tone,
    createdByUserId: "system",
    createdByName: "School Administration",
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export const documentsPortalService = {
  async getWorkspace(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    query: DocumentsPortalQueryInput,
  ): Promise<DocumentsPortalWorkspaceDTO> {
    assertRead(actor.role);
    const canManage = canManageDocumentsPortal(actor.role);
    const state = await documentsStore.getState(actor.schoolId);
    const folders = buildEffectiveFolders(actor.schoolId, state.vaultFolders);
    const folderMap = new Map(folders.map((f) => [f.id, f.name]));

    const visibleVaultDocs: DocumentsPortalFileDTO[] = state.vaultDocs
      .filter((d) => isAudienceVisible(d, actor.role, actor.userId))
      .map((d) => ({
        id: d.id,
        docCode: d.docCode,
        source: "vault" as const,
        name: d.name,
        type: d.type,
        extLabel: d.extLabel,
        sizeBytes: d.fileSizeBytes,
        sizeLabel: formatSizeLabel(d.fileSizeBytes),
        uploadedAt: d.createdAt,
        uploadedAtLabel: formatDateTimeLabel(d.createdAt),
        folderId: d.folderId,
        folderName: folderMap.get(d.folderId) ?? "General",
        ownerName: d.ownerName,
        isMyUpload: d.ownerUserId === actor.userId,
        shared: d.shared,
        permission: d.permission,
        starred: d.starred,
        downloads: d.downloads,
        version: d.version,
        description: d.description || `${d.name} stored in ${folderMap.get(d.folderId) ?? "General"}.`,
        previewUrl:
          d.storageKey && d.storageProvider
            ? buildDocumentsPortalAssetUrl(d.storageKey, d.storageProvider, false)
            : null,
        downloadUrl:
          d.storageKey && d.storageProvider
            ? buildDocumentsPortalAssetUrl(d.storageKey, d.storageProvider, true)
            : null,
        activity: d.activity,
      }));

    // Include verified repository documents belonging to this user or admin view
    const repoDocs: DocumentsPortalFileDTO[] = state.documents
      .filter((rd) => {
        if (canManage) return true;
        return rd.uploadedByUserId === actor.userId;
      })
      .map((rd) => {
        const inferred = inferDocType(rd.fileName || rd.documentTitle);
        return {
          id: `repo-${rd.id}`,
          docCode: rd.id.slice(0, 8).toUpperCase(),
          source: "repository" as const,
          name: rd.fileName || rd.documentTitle,
          type: inferred.type,
          extLabel: inferred.extLabel,
          sizeBytes: rd.fileSizeBytes ?? 0,
          sizeLabel: formatSizeLabel(rd.fileSizeBytes ?? 0),
          uploadedAt: rd.uploadedAt,
          uploadedAtLabel: formatDateTimeLabel(rd.uploadedAt),
          folderId: "fld-academic",
          folderName: folderMap.get("fld-academic") ?? "Academic",
          ownerName: rd.uploadedByName,
          isMyUpload: rd.uploadedByUserId === actor.userId,
          shared: rd.verificationStatus === "VERIFIED",
          permission: "Download",
          starred: false,
          downloads: rd.downloadCount,
          version: "v1.0",
          description: rd.remarks || `${rd.category.replace(/_/g, " ")} for ${rd.ownerName}`,
          previewUrl: rd.storageKey
            ? `/api/school/documents/${encodeURIComponent(rd.id)}/download`
            : rd.externalUrl,
          downloadUrl: rd.storageKey
            ? `/api/school/documents/${encodeURIComponent(rd.id)}/download`
            : rd.externalUrl,
          activity: [`${formatDateTimeLabel(rd.uploadedAt)} · Uploaded by ${rd.uploadedByName}`],
        };
      });

    const allDocs = [...visibleVaultDocs, ...repoDocs].sort((a, b) =>
      b.uploadedAt.localeCompare(a.uploadedAt),
    );

    const countsByFolder = new Map<string, number>();
    for (const d of allDocs) {
      countsByFolder.set(d.folderId, (countsByFolder.get(d.folderId) ?? 0) + 1);
    }

    const folderDTOs: DocumentsPortalFolderDTO[] = folders.map((f) => ({
      id: f.id,
      name: f.name,
      iconKey: f.iconKey,
      tone: f.tone,
      itemCount: countsByFolder.get(f.id) ?? 0,
      createdAt: f.createdAt,
    }));

    const q = query.search.trim().toLowerCase();
    const filtered = allDocs.filter((d) => {
      if (query.tab === "my" && !d.isMyUpload) return false;
      if (query.tab === "shared" && !d.shared) return false;
      if (query.tab === "starred" && !d.starred) return false;
      if (query.folderId && d.folderId !== query.folderId) return false;
      if (query.fileType !== "all" && d.type !== query.fileType) return false;
      if (query.access === "Private" && d.shared) return false;
      if (query.access === "Shared" && !d.shared) return false;
      if (q) {
        const hay = `${d.name} ${d.type} ${d.ownerName} ${d.folderName} ${d.docCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / query.pageSize));
    const page = Math.min(query.page, totalPages);
    const documents = filtered.slice((page - 1) * query.pageSize, page * query.pageSize);

    const starredCount = allDocs.filter((d) => d.starred).length;

    return {
      canManageDocuments: canManage,
      viewerRole: actor.role,
      storage: documentsPortalStorage.getStorageInfo(),
      stats: {
        total: allDocs.length + folderDTOs.length,
        files: allDocs.length,
        folders: folderDTOs.length,
        starred: starredCount,
      },
      folders: folderDTOs,
      documents,
      pagination: {
        page,
        pageSize: query.pageSize,
        total: totalFiltered,
        totalPages,
      },
    };
  },

  async applyAdminAction(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    input: DocumentsPortalAdminActionInput,
  ) {
    assertManage(actor.role);
    const nowIso = new Date().toISOString();

    if (input.action === "CREATE_FOLDER") {
      let created: VaultFolderRecord | null = null;
      await documentsStore.saveState(actor.schoolId, (current) => {
        const baseFolders = buildEffectiveFolders(actor.schoolId, current.vaultFolders);
        const rec: VaultFolderRecord = {
          id: `fld-${randomUUID().slice(0, 8)}`,
          schoolId: actor.schoolId,
          name: input.name,
          iconKey: input.iconKey,
          tone: input.tone,
          createdByUserId: actor.userId,
          createdByName: actor.userName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        created = rec;
        return { ...current, vaultFolders: [...baseFolders, rec] };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "documents_portal.folder_created",
        entityType: "vault_folder",
        entityId: created ? (created as VaultFolderRecord).id : actor.schoolId,
        details: { name: input.name },
      }).catch(() => undefined);
      return { folder: created };
    }

    if (input.action === "CREATE_DOCUMENT") {
      let created: VaultDocumentRecord | null = null;
      await documentsStore.saveState(actor.schoolId, (current) => {
        const seq = current.nextVaultDocSeq || 1;
        const baseFolders = buildEffectiveFolders(actor.schoolId, current.vaultFolders);
        const inferred = inferDocType(input.name);
        const rec: VaultDocumentRecord = {
          id: `DOC-${randomUUID().slice(0, 8)}`,
          schoolId: actor.schoolId,
          docCode: `DOC-${String(100 + seq)}`,
          name: input.name,
          type: input.type || inferred.type,
          extLabel:
            input.type === "DOCX"
              ? "DOC"
              : input.type === "XLSX"
                ? "XLS"
                : input.type === "PPTX"
                  ? "PPT"
                  : input.type === "IMAGE"
                    ? "IMG"
                    : inferred.extLabel,
          folderId: input.folderId,
          ownerUserId: actor.userId,
          ownerName: actor.userName,
          shared: input.shared,
          permission: input.shared ? input.permission : "Private",
          audienceRoles: input.audienceRoles,
          starred: input.starred,
          downloads: 0,
          version: input.version,
          description: input.description,
          fileName: input.name,
          mimeType: null,
          fileSizeBytes: 0,
          storageKey: null,
          storageProvider: null,
          activity: [`${formatDateTimeLabel(nowIso)} · Created by ${actor.userName}`],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        created = rec;
        return {
          ...current,
          nextVaultDocSeq: seq + 1,
          vaultFolders: baseFolders,
          vaultDocs: [rec, ...current.vaultDocs],
        };
      });
      return { document: created };
    }

    if (input.action === "UPDATE_DOCUMENT") {
      let updated: VaultDocumentRecord | null = null;
      await documentsStore.saveState(actor.schoolId, (current) => {
        const idx = current.vaultDocs.findIndex((d) => d.id === input.documentId);
        if (idx < 0) throw new NotFoundError("Document not found.");
        const prev = current.vaultDocs[idx]!;
        const nextShared = input.shared ?? prev.shared;
        const next: VaultDocumentRecord = {
          ...prev,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
          shared: nextShared,
          permission: nextShared ? input.permission ?? prev.permission : "Private",
          ...(input.starred !== undefined ? { starred: input.starred } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.version !== undefined ? { version: input.version } : {}),
          activity: [`${formatDateTimeLabel(nowIso)} · Updated by ${actor.userName}`, ...prev.activity].slice(0, 20),
          updatedAt: nowIso,
        };
        updated = next;
        const vaultDocs = [...current.vaultDocs];
        vaultDocs[idx] = next;
        return { ...current, vaultDocs };
      });
      return { document: updated };
    }

    // DELETE_DOCUMENT
    let removed = false;
    await documentsStore.saveState(actor.schoolId, (current) => {
      const next = current.vaultDocs.filter((d) => d.id !== input.documentId);
      removed = next.length < current.vaultDocs.length;
      if (!removed) throw new NotFoundError("Document not found.");
      return { ...current, vaultDocs: next };
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "documents_portal.document_deleted",
      entityType: "vault_document",
      entityId: input.documentId,
      details: { removed },
    }).catch(() => undefined);
    return { deleted: removed };
  },

  async uploadDocument(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    params: {
      folderId: string;
      name?: string;
      description?: string;
      permission: VaultDocumentRecord["permission"];
      shared: boolean;
      audienceRoles: VaultAudienceRole[];
      fileName: string;
      mimeType: string;
      buffer: Buffer;
    },
  ) {
    assertManage(actor.role);
    const uploaded = await documentsPortalStorage.uploadFile({
      schoolId: actor.schoolId,
      folderId: params.folderId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
    });

    const nowIso = new Date().toISOString();
    const displayName = (params.name || uploaded.fileName).trim();
    const inferred = inferDocType(uploaded.fileName);

    let created: VaultDocumentRecord | null = null;
    await documentsStore.saveState(actor.schoolId, (current) => {
      const seq = current.nextVaultDocSeq || 1;
      const baseFolders = buildEffectiveFolders(actor.schoolId, current.vaultFolders);
      const rec: VaultDocumentRecord = {
        id: `DOC-${randomUUID().slice(0, 8)}`,
        schoolId: actor.schoolId,
        docCode: `DOC-${String(100 + seq)}`,
        name: displayName,
        type: inferred.type,
        extLabel: inferred.extLabel,
        folderId: params.folderId,
        ownerUserId: actor.userId,
        ownerName: actor.userName,
        shared: params.shared,
        permission: params.shared ? params.permission : "Private",
        audienceRoles: params.audienceRoles,
        starred: false,
        downloads: 0,
        version: "v1.0",
        description: params.description?.trim() || `Uploaded by ${actor.userName}.`,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.fileSizeBytes,
        storageKey: uploaded.storageKey,
        storageProvider: uploaded.storageProvider,
        activity: [`${formatDateTimeLabel(nowIso)} · Uploaded by ${actor.userName}`],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      created = rec;
      return {
        ...current,
        nextVaultDocSeq: seq + 1,
        vaultFolders: baseFolders,
        vaultDocs: [rec, ...current.vaultDocs],
      };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "documents_portal.document_uploaded",
      entityType: "vault_document",
      entityId: created ? (created as VaultDocumentRecord).id : actor.schoolId,
      details: {
        storageProvider: uploaded.storageProvider,
        fileName: uploaded.fileName,
        fileSizeBytes: uploaded.fileSizeBytes,
      },
    }).catch(() => undefined);

    return {
      asset: uploaded,
      document: created,
    };
  },

  async readAsset(
    actor: { schoolId: string; role: string },
    params: { key: string; provider?: string | null },
  ) {
    assertRead(actor.role);
    return documentsPortalStorage.readFile({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
