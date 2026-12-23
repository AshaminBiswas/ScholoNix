import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import type { StaffDirectoryQueryInput } from "@/modules/staff-directory/schemas";
import type {
  StaffAvailabilityStatus,
  StaffDirectoryCategory,
  StaffDirectoryDocumentDTO,
  StaffDirectoryMemberDTO,
  StaffDirectoryWorkspaceDTO,
} from "@/modules/staff-directory/types";
import { db } from "@/server/database/client";
import { staffRepository } from "@/server/school/staff-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import {
  buildStaffDirectoryAssetUrl,
  staffDirectoryStorage,
} from "@/server/school/staff-directory-storage";
import { logAuditEvent } from "@/server/security/audit-logger";

const READ_ROLES = new Set([
  "TEACHER",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "SCHOOL_OWNER",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const MANAGE_ROLES = new Set([
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

interface StoredAssetMeta {
  id: string;
  staffId: string;
  kind: "avatar" | "doc";
  storageProvider: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

const memoryAssetsBySchool = new Map<string, StoredAssetMeta[]>();

function shouldUseMemoryAssets(): boolean {
  return process.env.NODE_ENV === "test" || !process.env.DATABASE_URL;
}

export function canReadStaffDirectory(role: string): boolean {
  return READ_ROLES.has(role.trim().toUpperCase());
}

export function canManageStaffDirectory(role: string): boolean {
  return MANAGE_ROLES.has(role.trim().toUpperCase());
}

function assertRead(role: string): void {
  if (!canReadStaffDirectory(role)) {
    throw new AuthorizationError(
      "Forbidden: Staff Directory is restricted to teachers and school administrators.",
    );
  }
}

function assertManage(role: string): void {
  if (!canManageStaffDirectory(role)) {
    throw new AuthorizationError(
      "Forbidden: Teachers have read-only access to the Staff Directory. Only School Admin / Principal can upload or modify staff assets.",
    );
  }
}

function getInitials(name: string): string {
  return (
    name
      .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s+/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "ST"
  );
}

function normalizeEmpStatus(raw: string | null | undefined): "Active" | "On Leave" | "Inactive" {
  const upper = (raw || "ACTIVE").trim().toUpperCase();
  if (upper.includes("LEAVE")) return "On Leave";
  if (upper === "INACTIVE" || upper === "EXITED" || upper === "SUSPENDED" || upper === "TERMINATED") {
    return "Inactive";
  }
  return "Active";
}

function normalizeEmpType(
  raw: string | null | undefined,
): "Full Time" | "Part Time" | "Contract" | "Temporary" {
  const upper = (raw || "FULL_TIME").trim().toUpperCase();
  if (upper.includes("PART")) return "Part Time";
  if (upper.includes("CONTRACT")) return "Contract";
  if (upper.includes("TEMP")) return "Temporary";
  return "Full Time";
}

function resolveCategory(
  staffCategoryRaw: string | null | undefined,
  designation: string,
  department: string,
  hasSubjects: boolean,
): StaffDirectoryCategory {
  const cat = (staffCategoryRaw || "").toUpperCase();
  const desig = designation.toLowerCase();
  const dept = department.toLowerCase();

  if (
    cat === "TEACHING" ||
    hasSubjects ||
    /\b(pgt|tgt|prt|teacher|lecturer|educator|faculty)\b/.test(desig)
  ) {
    return "Teachers";
  }
  if (
    cat === "ACADEMIC" ||
    /\b(librarian|coordinator|counsellor|counselor|lab|coach)\b/.test(desig) ||
    dept.includes("library") ||
    dept.includes("examination") ||
    dept.includes("sports") ||
    dept.includes("academic")
  ) {
    return "Academic";
  }
  if (
    cat === "SUPPORT" ||
    cat === "OPERATIONS" ||
    cat === "TRANSPORT" ||
    /\b(driver|helper|guard|peon|attendant|support|maintenance|cleaner|nurse)\b/.test(desig) ||
    dept.includes("transport") ||
    dept.includes("maintenance") ||
    dept.includes("security") ||
    dept.includes("housekeeping")
  ) {
    return "Support Staff";
  }
  return "Administrative";
}

function resolveDesignationKey(designation: string): string {
  const lower = designation.toLowerCase();
  if (lower.includes("vice principal")) return "Vice Principal";
  if (lower.includes("principal")) return "Principal";
  if (lower.includes("pgt")) return "PGT";
  if (lower.includes("tgt")) return "TGT";
  if (lower.includes("prt")) return "PRT";
  if (lower.includes("librarian")) return "Librarian";
  if (lower.includes("accountant") || lower.includes("finance")) return "Accountant";
  if (lower.includes("coordinator")) return "Coordinator";
  if (lower.includes("admin")) return "Administrator";
  if (lower.includes("support") || lower.includes("driver") || lower.includes("guard")) {
    return "Support Staff";
  }
  return designation.trim() || "Staff";
}

function formatJoiningLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const dt = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function availabilityFor(empStatus: "Active" | "On Leave" | "Inactive"): StaffAvailabilityStatus {
  if (empStatus === "On Leave") return "On Leave";
  if (empStatus === "Inactive") return "Offline";
  return "Online";
}

function extractStaffMetaFromFileUrl(fileUrl: string | null | undefined): {
  staffId: string;
  kind: "avatar" | "doc";
} | null {
  if (!fileUrl) return null;
  try {
    const u = new URL(fileUrl, "http://localhost");
    const staffId = u.searchParams.get("staffId")?.trim();
    const kindRaw = u.searchParams.get("kind")?.trim();
    if (!staffId) return null;
    return {
      staffId,
      kind: kindRaw === "avatar" ? "avatar" : "doc",
    };
  } catch {
    return null;
  }
}

function getAttachmentDelegate() {
  return (db as unknown as {
    communicationAttachment: {
      findMany: (args: unknown) => Promise<Array<Record<string, unknown>>>;
      create: (args: unknown) => Promise<Record<string, unknown>>;
    };
  }).communicationAttachment;
}

async function listAssetsBySchool(schoolId: string): Promise<StoredAssetMeta[]> {
  if (shouldUseMemoryAssets()) {
    return [...(memoryAssetsBySchool.get(schoolId) ?? [])];
  }
  try {
    const rows = await getAttachmentDelegate().findMany({
      where: {
        schoolId,
        scope: { in: ["STAFF_AVATAR", "STAFF_DOC"] },
      },
      orderBy: { createdAt: "desc" },
    });
    const out: StoredAssetMeta[] = [];
    for (const r of rows) {
      const meta = extractStaffMetaFromFileUrl(r.fileUrl ? String(r.fileUrl) : null);
      if (!meta) continue;
      out.push({
        id: String(r.id),
        staffId: meta.staffId,
        kind: String(r.scope) === "STAFF_AVATAR" ? "avatar" : meta.kind,
        storageProvider: String(r.storageProvider),
        storageKey: String(r.storageKey),
        fileName: String(r.fileName),
        mimeType: String(r.mimeType),
        fileSizeBytes: Number(r.fileSizeBytes ?? 0),
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt || ""),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export const staffDirectoryService = {
  async getWorkspace(
    actor: { schoolId: string; userId: string; role: string },
    query: StaffDirectoryQueryInput,
  ): Promise<StaffDirectoryWorkspaceDTO> {
    assertRead(actor.role);

    const [staffSnap, teacherSnap, assets] = await Promise.all([
      staffRepository.getSnapshot(actor.schoolId).catch(() => null),
      teacherRepository.getSnapshot(actor.schoolId).catch(() => null),
      listAssetsBySchool(actor.schoolId),
    ]);

    const avatarByStaffId = new Map<string, string>();
    const docsByStaffId = new Map<string, StaffDirectoryDocumentDTO[]>();
    for (const a of assets) {
      if (a.kind === "avatar") {
        if (!avatarByStaffId.has(a.staffId)) {
          avatarByStaffId.set(a.staffId, buildStaffDirectoryAssetUrl(a.storageKey, a.storageProvider, false));
        }
      } else {
        const list = docsByStaffId.get(a.staffId) ?? [];
        list.push({
          id: a.id,
          fileName: a.fileName,
          mimeType: a.mimeType,
          fileSizeBytes: a.fileSizeBytes,
          storageKey: a.storageKey,
          storageProvider: a.storageProvider,
          previewUrl: buildStaffDirectoryAssetUrl(a.storageKey, a.storageProvider, false),
          downloadUrl: buildStaffDirectoryAssetUrl(a.storageKey, a.storageProvider, true),
        });
        docsByStaffId.set(a.staffId, list);
      }
    }

    const teachersById = new Map<string, NonNullable<typeof teacherSnap>["teachers"][number]>();
    const teachersByCode = new Map<string, NonNullable<typeof teacherSnap>["teachers"][number]>();
    const teachersByEmail = new Map<string, NonNullable<typeof teacherSnap>["teachers"][number]>();
    for (const tr of teacherSnap?.teachers ?? []) {
      teachersById.set(tr.id, tr);
      if (tr.employeeCode) teachersByCode.set(tr.employeeCode.toUpperCase(), tr);
      if (tr.email) teachersByEmail.set(tr.email.trim().toLowerCase(), tr);
    }

    const seenTeacherIds = new Set<string>();
    const seenCodes = new Set<string>();
    const merged: StaffDirectoryMemberDTO[] = [];

    for (const s of staffSnap?.staff ?? []) {
      const codeKey = (s.employeeCode || "").toUpperCase();
      if (codeKey) seenCodes.add(codeKey);
      const linkedTeacher =
        (s.teacherProfileId ? teachersById.get(s.teacherProfileId) : undefined) ??
        (codeKey ? teachersByCode.get(codeKey) : undefined) ??
        (s.email ? teachersByEmail.get(s.email.trim().toLowerCase()) : undefined);
      if (linkedTeacher) seenTeacherIds.add(linkedTeacher.id);

      const subjects = linkedTeacher?.subjects ?? [];
      const classes = (linkedTeacher?.allocations ?? []).map(
        (al) => `${al.className}${al.sectionName ? ` ${al.sectionName}` : ""}`,
      );
      const designation = s.designation || linkedTeacher?.designation || "Staff";
      const department = s.department || linkedTeacher?.department || "Administration";
      const empStatus = normalizeEmpStatus(s.status || linkedTeacher?.status);
      const joiningIso = s.joiningDate || linkedTeacher?.joiningDate || null;
      const expYears = Number(s.experienceYears ?? linkedTeacher?.experienceYears ?? 0);
      const docs = docsByStaffId.get(s.id) ?? (linkedTeacher ? docsByStaffId.get(linkedTeacher.id) ?? [] : []);
      const avatarUrl =
        avatarByStaffId.get(s.id) ??
        (linkedTeacher ? avatarByStaffId.get(linkedTeacher.id) ?? null : null);

      merged.push({
        id: s.id,
        employeeCode: s.employeeCode || linkedTeacher?.employeeCode || s.id.slice(0, 8).toUpperCase(),
        userId: s.userId ?? linkedTeacher?.userId ?? null,
        teacherProfileId: linkedTeacher?.id ?? s.teacherProfileId ?? null,
        name: s.fullName || linkedTeacher?.fullName || "Staff Member",
        initials: getInitials(s.fullName || linkedTeacher?.fullName || "SM"),
        avatarUrl,
        designation,
        designationKey: resolveDesignationKey(designation),
        category: resolveCategory(s.staffCategory, designation, department, subjects.length > 0),
        department,
        email: s.email || linkedTeacher?.email || "",
        phone: s.phone || linkedTeacher?.phone || "",
        extension: s.employeeCode?.match(/\d+/)?.[0]?.slice(-3) || "—",
        availability: availabilityFor(empStatus),
        empStatus,
        empType: normalizeEmpType(s.employmentType),
        gender: s.gender || linkedTeacher?.gender || "—",
        joiningDate: joiningIso ? joiningIso.slice(0, 10) : null,
        joiningLabel: formatJoiningLabel(joiningIso),
        qualification: s.qualification || linkedTeacher?.qualification || "—",
        experienceYears: expYears,
        experienceLabel: expYears > 0 ? `${expYears} ${expYears === 1 ? "Year" : "Years"}` : "—",
        subjects,
        classes,
        responsibilities:
          s.notes ||
          linkedTeacher?.notes ||
          (subjects.length > 0
            ? `Teaching ${subjects.join(", ")}.`
            : `${designation} in ${department} department.`),
        workLocation: `${department} Wing`,
        documents: docs,
      });
    }

    // Include TeacherProfile records not yet represented in StaffMember
    for (const tr of teacherSnap?.teachers ?? []) {
      const codeKey = (tr.employeeCode || "").toUpperCase();
      if (seenTeacherIds.has(tr.id) || (codeKey && seenCodes.has(codeKey))) {
        continue;
      }
      const subjects = tr.subjects ?? [];
      const classes = (tr.allocations ?? []).map(
        (al) => `${al.className}${al.sectionName ? ` ${al.sectionName}` : ""}`,
      );
      const designation = tr.designation || "Teacher";
      const department = tr.department || "Academic";
      const empStatus = normalizeEmpStatus(tr.status);
      const expYears = Number(tr.experienceYears ?? 0);

      merged.push({
        id: tr.id,
        employeeCode: tr.employeeCode || tr.id.slice(0, 8).toUpperCase(),
        userId: tr.userId ?? null,
        teacherProfileId: tr.id,
        name: tr.fullName || "Faculty Member",
        initials: getInitials(tr.fullName || "FM"),
        avatarUrl: avatarByStaffId.get(tr.id) ?? null,
        designation,
        designationKey: resolveDesignationKey(designation),
        category: resolveCategory("TEACHING", designation, department, subjects.length > 0),
        department,
        email: tr.email || "",
        phone: tr.phone || "",
        extension: tr.employeeCode?.match(/\d+/)?.[0]?.slice(-3) || "—",
        availability: availabilityFor(empStatus),
        empStatus,
        empType: "Full Time",
        gender: tr.gender || "—",
        joiningDate: tr.joiningDate ? tr.joiningDate.slice(0, 10) : null,
        joiningLabel: formatJoiningLabel(tr.joiningDate),
        qualification: tr.qualification || "—",
        experienceYears: expYears,
        experienceLabel: expYears > 0 ? `${expYears} ${expYears === 1 ? "Year" : "Years"}` : "—",
        subjects,
        classes,
        responsibilities:
          tr.notes ||
          (subjects.length > 0
            ? `Teaching ${subjects.join(", ")}.`
            : `${designation} in ${department} department.`),
        workLocation: `${department} Wing`,
        documents: docsByStaffId.get(tr.id) ?? [],
      });
    }

    const categoryCounts = {
      all: merged.length,
      Teachers: 0,
      Academic: 0,
      Administrative: 0,
      "Support Staff": 0,
    };
    const deptSet = new Set<string>();
    const desigSet = new Set<string>();
    for (const m of merged) {
      categoryCounts[m.category] += 1;
      if (m.department) deptSet.add(m.department);
      if (m.designationKey) desigSet.add(m.designationKey);
    }

    const q = query.search.trim().toLowerCase();
    const filtered = merged.filter((m) => {
      if (query.category !== "all" && m.category !== query.category) return false;
      if (query.department !== "all" && m.department.toLowerCase() !== query.department.toLowerCase()) {
        return false;
      }
      if (
        query.designation !== "all" &&
        m.designationKey.toLowerCase() !== query.designation.toLowerCase() &&
        !m.designation.toLowerCase().includes(query.designation.toLowerCase())
      ) {
        return false;
      }
      if (query.empStatus !== "all" && m.empStatus !== query.empStatus) return false;
      if (query.empType !== "all" && m.empType !== query.empType) return false;
      if (query.gender !== "all" && m.gender.toLowerCase() !== query.gender.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = [
          m.name,
          m.employeeCode,
          m.designation,
          m.department,
          m.email,
          m.phone,
          ...m.subjects,
          ...m.classes,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (query.sort) {
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "joined-desc":
          return (b.joiningDate || "").localeCompare(a.joiningDate || "");
        case "joined-asc":
          return (a.joiningDate || "9999-12-31").localeCompare(b.joiningDate || "9999-12-31");
        case "designation":
          return a.designation.localeCompare(b.designation);
        case "department":
          return a.department.localeCompare(b.department);
        case "name-asc":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const safePage = Math.min(query.page, totalPages);
    const start = (safePage - 1) * query.pageSize;
    const items = filtered.slice(start, start + query.pageSize);

    return {
      canManage: canManageStaffDirectory(actor.role),
      storage: staffDirectoryStorage.getStorageInfo(),
      categoryCounts,
      filterOptions: {
        departments: Array.from(deptSet).sort((a, b) => a.localeCompare(b)),
        designations: Array.from(desigSet).sort((a, b) => a.localeCompare(b)),
      },
      items,
      pagination: {
        page: safePage,
        pageSize: query.pageSize,
        total,
        totalPages,
      },
    };
  },

  async uploadStaffAsset(
    actor: { schoolId: string; userId: string; role: string },
    params: {
      staffId: string;
      kind: "avatar" | "doc";
      fileName: string;
      mimeType: string;
      buffer: Buffer;
    },
  ) {
    assertManage(actor.role);

    // Ensure staff member exists inside caller's school
    const [staffSnap, teacherSnap] = await Promise.all([
      staffRepository.getSnapshot(actor.schoolId).catch(() => null),
      teacherRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const found =
      (staffSnap?.staff ?? []).some((s) => s.id === params.staffId) ||
      (teacherSnap?.teachers ?? []).some((t) => t.id === params.staffId);
    if (!found) {
      throw new NotFoundError("Staff member not found in your school.");
    }

    const uploaded = await staffDirectoryStorage.uploadFile({
      schoolId: actor.schoolId,
      staffId: params.staffId,
      kind: params.kind,
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
    });

    const scope = params.kind === "avatar" ? "STAFF_AVATAR" : "STAFF_DOC";
    const metaFileUrl = `/api/school/staff-directory?staffId=${encodeURIComponent(params.staffId)}&kind=${params.kind}`;
    let assetId: string = randomUUID();

    if (shouldUseMemoryAssets()) {
      const list = memoryAssetsBySchool.get(actor.schoolId) ?? [];
      list.unshift({
        id: assetId,
        staffId: params.staffId,
        kind: params.kind,
        storageProvider: uploaded.storageProvider,
        storageKey: uploaded.storageKey,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.fileSizeBytes,
        createdAt: new Date().toISOString(),
      });
      memoryAssetsBySchool.set(actor.schoolId, list);
    } else {
      const created = await getAttachmentDelegate().create({
        data: {
          schoolId: actor.schoolId,
          scope,
          storageProvider: uploaded.storageProvider,
          storageKey: uploaded.storageKey,
          fileUrl: metaFileUrl,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          uploadedByUserId: actor.userId,
        },
      });
      assetId = String(created.id);
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: params.kind === "avatar" ? "staff_directory.avatar_uploaded" : "staff_directory.document_uploaded",
      entityType: "staff_directory_asset",
      entityId: assetId,
      details: {
        actorRole: actor.role,
        staffId: params.staffId,
        kind: params.kind,
        storageProvider: uploaded.storageProvider,
        fileName: uploaded.fileName,
      },
    }).catch(() => undefined);

    return {
      id: assetId,
      staffId: params.staffId,
      kind: params.kind,
      ...uploaded,
    };
  },

  async readStaffAsset(
    actor: { schoolId: string; role: string },
    params: { key: string; provider?: string | null },
  ) {
    assertRead(actor.role);
    return staffDirectoryStorage.readFile({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
