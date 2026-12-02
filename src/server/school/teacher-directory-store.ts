/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";
import {
  MAX_TEACHER_DOCUMENT_BYTES,
  type UploadTeacherDocumentInput,
} from "@/modules/teachers/document-schemas";
import type {
  TeacherDocumentCategory,
  TeacherDocumentSummary,
  TeacherEmploymentDetails,
} from "@/modules/teachers/types";
import type { StaffDepartmentDesignationRecord } from "@/modules/staff/types";
import type { UpsertDepartmentRecordInput } from "@/modules/staff/schemas";

interface StoredTeacherDocument extends TeacherDocumentSummary {
  schoolId: string;
  contentBase64: string;
}

interface TenantDirectoryCoreState {
  teacherDocuments: Record<string, StoredTeacherDocument[]>;
  teacherEmployment: Record<string, TeacherEmploymentDetails>;
  departmentCatalog: StaffDepartmentDesignationRecord[];
}

const DEFAULT_DEPARTMENTS: Array<{
  departmentName: string;
  designations: string[];
  description: string;
}> = [
  {
    departmentName: "Academics & Faculty",
    designations: ["Principal", "Head of Department", "PGT Teacher", "TGT Teacher", "PRT Teacher"],
    description: "Classroom teaching faculty and academic leadership",
  },
  {
    departmentName: "Administration & Front Desk",
    designations: ["Office Administrator", "Admissions Coordinator", "Front Desk Executive"],
    description: "School operations, admissions and reception staff",
  },
  {
    departmentName: "Finance & Accounts",
    designations: ["Senior Accountant", "Fee Cashier", "Accounts Assistant"],
    description: "Fee counter collection, ledger reconciliation and payroll",
  },
  {
    departmentName: "Library, Labs & Support",
    designations: ["Librarian", "Lab Assistant", "IT Support", "Transport Supervisor"],
    description: "Campus facilities, labs and support operations",
  },
];

const globalForDirectoryCore = globalThis as unknown as {
  __scholonixDirectoryCoreStore?: Record<string, TenantDirectoryCoreState>;
};

function defaultState(schoolId: string): TenantDirectoryCoreState {
  const nowIso = new Date(0).toISOString();
  return {
    teacherDocuments: {},
    teacherEmployment: {},
    departmentCatalog: DEFAULT_DEPARTMENTS.map((d, idx) => ({
      id: `dept-default-${idx + 1}`,
      schoolId,
      departmentName: d.departmentName,
      designations: [...d.designations],
      headOfDepartment: null,
      description: d.description,
      updatedAt: nowIso,
    })),
  };
}

function normalizeState(
  schoolId: string,
  raw: Partial<TenantDirectoryCoreState> | null | undefined,
): TenantDirectoryCoreState {
  const base = defaultState(schoolId);
  if (!raw || typeof raw !== "object") return base;
  return {
    teacherDocuments:
      raw.teacherDocuments && typeof raw.teacherDocuments === "object"
        ? raw.teacherDocuments
        : {},
    teacherEmployment:
      raw.teacherEmployment && typeof raw.teacherEmployment === "object"
        ? raw.teacherEmployment
        : {},
    departmentCatalog:
      Array.isArray(raw.departmentCatalog) && raw.departmentCatalog.length > 0
        ? raw.departmentCatalog
        : base.departmentCatalog,
  };
}

function getMemoryState(schoolId: string): TenantDirectoryCoreState {
  if (!globalForDirectoryCore.__scholonixDirectoryCoreStore) {
    globalForDirectoryCore.__scholonixDirectoryCoreStore = {};
  }
  if (!globalForDirectoryCore.__scholonixDirectoryCoreStore[schoolId]) {
    globalForDirectoryCore.__scholonixDirectoryCoreStore[schoolId] = defaultState(schoolId);
  }
  return globalForDirectoryCore.__scholonixDirectoryCoreStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function getState(schoolId: string): Promise<TenantDirectoryCoreState> {
  if (await canUseDb()) {
    try {
      const res = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const setting = await (tx as any).admissionSetting.findUnique({
          where: { schoolId },
          select: { extendedConfig: true },
        });
        const ext =
          setting?.extendedConfig && typeof setting.extendedConfig === "object"
            ? (setting.extendedConfig as Record<string, unknown>)
            : null;
        return ext?.directoryCoreV1 as Partial<TenantDirectoryCoreState> | undefined;
      });
      return normalizeState(schoolId, res);
    } catch {
      return getMemoryState(schoolId);
    }
  }
  return getMemoryState(schoolId);
}

async function saveState(
  schoolId: string,
  updater: (current: TenantDirectoryCoreState) => TenantDirectoryCoreState,
): Promise<TenantDirectoryCoreState> {
  if (await canUseDb()) {
    try {
      return await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const existing = await (tx as any).admissionSetting.findUnique({
          where: { schoolId },
          select: { id: true, extendedConfig: true },
        });
        const existingExt =
          existing?.extendedConfig && typeof existing.extendedConfig === "object"
            ? { ...(existing.extendedConfig as Record<string, unknown>) }
            : {};
        const current = normalizeState(
          schoolId,
          existingExt.directoryCoreV1 as Partial<TenantDirectoryCoreState> | undefined,
        );
        const next = updater(current);
        existingExt.directoryCoreV1 = next;

        if (existing) {
          await (tx as any).admissionSetting.update({
            where: { schoolId },
            data: { extendedConfig: existingExt as any },
          });
        } else {
          await (tx as any).admissionSetting.create({
            data: {
              schoolId,
              currentAcademicYear: "2026 – 2027",
              enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
              extendedConfig: existingExt as any,
            },
          });
        }
        return next;
      });
    } catch {
      // Fallback to ephemeral store when DB table unavailable
    }
  }

  const mem = getMemoryState(schoolId);
  const next = updater(mem);
  globalForDirectoryCore.__scholonixDirectoryCoreStore![schoolId] = next;
  return next;
}

function toSummary(doc: StoredTeacherDocument): TeacherDocumentSummary {
  return {
    id: doc.id,
    teacherId: doc.teacherId,
    title: doc.title,
    category: doc.category as TeacherDocumentCategory,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    uploadedByName: doc.uploadedByName,
    uploadedAt: doc.uploadedAt,
  };
}

export const teacherDirectoryStore = {
  async saveEmploymentDetails(
    schoolId: string,
    teacherId: string,
    details: Partial<TeacherEmploymentDetails>,
  ): Promise<void> {
    await saveState(schoolId, (state) => ({
      ...state,
      teacherEmployment: {
        ...state.teacherEmployment,
        [teacherId]: {
          employmentType: details.employmentType ?? state.teacherEmployment[teacherId]?.employmentType ?? null,
          specialization: details.specialization ?? state.teacherEmployment[teacherId]?.specialization ?? null,
          institution: details.institution ?? state.teacherEmployment[teacherId]?.institution ?? null,
          yearOfPassing: details.yearOfPassing ?? state.teacherEmployment[teacherId]?.yearOfPassing ?? null,
          percentageOrCgpa:
            details.percentageOrCgpa ?? state.teacherEmployment[teacherId]?.percentageOrCgpa ?? null,
          workLocation: details.workLocation ?? state.teacherEmployment[teacherId]?.workLocation ?? null,
          previousOrganization:
            details.previousOrganization ?? state.teacherEmployment[teacherId]?.previousOrganization ?? null,
          teacherRole: details.teacherRole ?? state.teacherEmployment[teacherId]?.teacherRole ?? null,
          hodDepartment: details.hodDepartment ?? state.teacherEmployment[teacherId]?.hodDepartment ?? null,
          timetableGroup: details.timetableGroup ?? state.teacherEmployment[teacherId]?.timetableGroup ?? null,
        },
      },
    }));
  },

  async getTeacherMetadata(
    schoolId: string,
    teacherId: string,
  ): Promise<{
    employmentDetails: TeacherEmploymentDetails | null;
    documents: TeacherDocumentSummary[];
  }> {
    const state = await getState(schoolId);
    const docs = (state.teacherDocuments[teacherId] ?? []).map(toSummary);
    return {
      employmentDetails: state.teacherEmployment[teacherId] ?? null,
      documents: docs,
    };
  },

  async listDocuments(schoolId: string, teacherId: string): Promise<TeacherDocumentSummary[]> {
    const state = await getState(schoolId);
    return (state.teacherDocuments[teacherId] ?? []).map(toSummary);
  },

  async getDocumentBinary(
    schoolId: string,
    teacherId: string,
    documentId: string,
  ): Promise<StoredTeacherDocument> {
    const state = await getState(schoolId);
    const doc = (state.teacherDocuments[teacherId] ?? []).find((d) => d.id === documentId);
    if (!doc) throw new NotFoundError("Teacher document not found.");
    return doc;
  },

  async uploadDocument(params: {
    schoolId: string;
    teacherId: string;
    uploadedByName: string;
    input: UploadTeacherDocumentInput;
  }): Promise<TeacherDocumentSummary> {
    const cleanB64 = params.input.contentBase64.replace(/^data:[^;]+;base64,/, "").trim();
    if (!cleanB64 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanB64)) {
      throw new ValidationError("Uploaded file content contains invalid base64 encoding.");
    }
    const buf = Buffer.from(cleanB64, "base64");
    const validated = validateUploadedFilePayload({
      fileName: params.input.fileName,
      mimeType: params.input.mimeType,
      buffer: buf,
      allowedExtensions: ["pdf", "png", "jpg", "jpeg", "webp", "txt"],
      maxBytes: MAX_TEACHER_DOCUMENT_BYTES,
      fallbackName: "teacher-document",
    });

    const record: StoredTeacherDocument = {
      id: randomUUID(),
      schoolId: params.schoolId,
      teacherId: params.teacherId,
      title: params.input.title,
      category: params.input.category,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      sizeBytes: validated.sizeBytes,
      contentBase64: cleanB64,
      uploadedByName: params.uploadedByName,
      uploadedAt: new Date().toISOString(),
    };

    await saveState(params.schoolId, (state) => {
      const existing = state.teacherDocuments[params.teacherId] ?? [];
      return {
        ...state,
        teacherDocuments: {
          ...state.teacherDocuments,
          [params.teacherId]: [record, ...existing].slice(0, 25),
        },
      };
    });

    return toSummary(record);
  },

  async deleteDocument(
    schoolId: string,
    teacherId: string,
    documentId: string,
  ): Promise<void> {
    await saveState(schoolId, (state) => {
      const existing = state.teacherDocuments[teacherId] ?? [];
      if (!existing.some((d) => d.id === documentId)) {
        throw new NotFoundError("Teacher document not found.");
      }
      return {
        ...state,
        teacherDocuments: {
          ...state.teacherDocuments,
          [teacherId]: existing.filter((d) => d.id !== documentId),
        },
      };
    });
  },

  async getDepartmentCatalog(schoolId: string): Promise<StaffDepartmentDesignationRecord[]> {
    const state = await getState(schoolId);
    return state.departmentCatalog;
  },

  async upsertDepartmentRecord(
    schoolId: string,
    input: UpsertDepartmentRecordInput,
  ): Promise<StaffDepartmentDesignationRecord> {
    const nowIso = new Date().toISOString();
    const id = input.id?.trim() || randomUUID();
    const uniqueDesignations = Array.from(
      new Set(input.designations.map((d) => d.trim()).filter(Boolean)),
    );
    const record: StaffDepartmentDesignationRecord = {
      id,
      schoolId,
      departmentName: input.departmentName.trim(),
      designations: uniqueDesignations,
      headOfDepartment: input.headOfDepartment ?? null,
      description: input.description ?? null,
      updatedAt: nowIso,
    };

    await saveState(schoolId, (state) => {
      const existsIdx = state.departmentCatalog.findIndex(
        (d) =>
          d.id === id ||
          d.departmentName.toLowerCase() === record.departmentName.toLowerCase(),
      );
      const nextList = [...state.departmentCatalog];
      if (existsIdx >= 0) {
        nextList[existsIdx] = { ...record, id: nextList[existsIdx]!.id };
      } else {
        nextList.push(record);
      }
      return { ...state, departmentCatalog: nextList };
    });

    return record;
  },

  async deleteDepartmentRecord(schoolId: string, id: string): Promise<void> {
    await saveState(schoolId, (state) => {
      if (!state.departmentCatalog.some((d) => d.id === id)) {
        throw new NotFoundError("Department record not found.");
      }
      return {
        ...state,
        departmentCatalog: state.departmentCatalog.filter((d) => d.id !== id),
      };
    });
  },
};
