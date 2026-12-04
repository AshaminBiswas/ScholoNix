import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { parentRepository } from "@/server/school/parent-repository";
import {
  formatCertificateSequence,
  renderCertificateTemplateBody,
} from "@/modules/documents/certificate-utils";
import type {
  DocumentsWorkspaceSnapshot,
  IssuedCertificateRecord,
  RepositoryDocumentRecord,
} from "@/modules/documents/types";
import type { DocumentsActionInput } from "@/modules/documents/schemas";
import { documentsStore } from "./documents-store";
import { assertTenantScopedResourceKey, resourceStorage } from "./resource-storage";
import { buildCertificatePdfBytes } from "./certificate-pdf-generator";

export interface DocumentsActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isDocumentsLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF"
  );
}

async function resolveOwnIdsForActor(actor: DocumentsActorContext): Promise<{
  studentIds: Set<string>;
  teacherId: string | null;
}> {
  const upper = actor.role.toUpperCase();
  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const ids = new Set(
      (snap?.students ?? [])
        .filter(
          (s) =>
            (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.phone && s.phone.trim() === actorPhone),
        )
        .map((s) => s.id),
    );
    return { studentIds: ids, teacherId: null };
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    const ids = new Set<string>(guardian?.wards.map((w) => w.studentId) ?? []);
    if (ids.size === 0) {
      for (const s of studentSnap?.students ?? []) {
        if (
          (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
          (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
        ) {
          ids.add(s.id);
        }
      }
    }
    return { studentIds: ids, teacherId: null };
  }

  if (upper === "TEACHER") {
    const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
    const t = snap?.teachers.find(
      (item) =>
        item.userId === actor.userId ||
        (actorEmail && item.email && item.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && item.phone && item.phone.trim() === actorPhone),
    );
    return { studentIds: new Set<string>(), teacherId: t?.id ?? null };
  }

  return { studentIds: new Set<string>(), teacherId: null };
}

export const documentsService = {
  async getStudentPortalBundle(params: {
    schoolId: string;
    studentId: string | null;
  }): Promise<{
    issuedCertificates: Array<{
      id: string;
      certificateNumber: string;
      certificateType: string;
      title: string;
      issueDate: string;
      status: string;
      pdfUrl: string;
    }>;
    studentDocuments: Array<{
      id: string;
      documentTitle: string;
      category: string;
      fileName: string | null;
      verificationStatus: string;
      uploadedAt: string;
      downloadUrl: string;
    }>;
  }> {
    if (!params.studentId) {
      return { issuedCertificates: [], studentDocuments: [] };
    }
    const state = await documentsStore.getState(params.schoolId);

    const issuedCertificates = state.certificates
      .filter((c) => c.studentId === params.studentId && c.status === "ISSUED")
      .slice(0, 10)
      .map((c) => ({
        id: c.id,
        certificateNumber: c.certificateNumber,
        certificateType: c.certificateType,
        title: c.title,
        issueDate: c.issueDate,
        status: c.status,
        pdfUrl: `/api/school/documents/certificates/${encodeURIComponent(c.id)}/pdf`,
      }));

    const studentDocuments = state.documents
      .filter((d) => d.ownerType === "STUDENT" && d.ownerId === params.studentId)
      .slice(0, 12)
      .map((d) => ({
        id: d.id,
        documentTitle: d.documentTitle,
        category: d.category,
        fileName: d.fileName,
        verificationStatus: d.verificationStatus,
        uploadedAt: d.uploadedAt,
        downloadUrl: `/api/school/documents/${encodeURIComponent(d.id)}/download`,
      }));

    return { issuedCertificates, studentDocuments };
  },

  async getWorkspace(actor: DocumentsActorContext): Promise<DocumentsWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "documents:read",
    );

    const isLeadership = isDocumentsLeadership(actor.role);
    const canManageDocuments =
      isLeadership &&
      hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "documents:write");
    const canIssueCertificates =
      isLeadership &&
      hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "certificates:write");

    const [state, studentSnap, teacherSnap, ownIds] = await Promise.all([
      documentsStore.getState(actor.schoolId),
      isLeadership ? studentRepository.getSnapshot(actor.schoolId).catch(() => null) : Promise.resolve(null),
      isLeadership ? teacherRepository.getSnapshot(actor.schoolId).catch(() => null) : Promise.resolve(null),
      resolveOwnIdsForActor(actor),
    ]);

    const visibleDocuments = state.documents.filter((doc) => {
      if (isLeadership) return true;
      if (actor.role.toUpperCase() === "TEACHER") {
        return doc.ownerType === "TEACHER" && ownIds.teacherId === doc.ownerId;
      }
      return doc.ownerType === "STUDENT" && ownIds.studentIds.has(doc.ownerId);
    });

    const visibleCertificates = state.certificates.filter((cert) => {
      if (isLeadership) return true;
      if (actor.role.toUpperCase() === "TEACHER") return false;
      return cert.status === "ISSUED" && ownIds.studentIds.has(cert.studentId);
    });

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        documentsCount: visibleDocuments.length,
        certificatesCount: visibleCertificates.length,
      },
      "Documents & Certificates workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canManageDocuments,
      canIssueCertificates,
      viewerRole: actor.role,
      summary: {
        totalDocuments: visibleDocuments.length,
        studentDocumentsCount: visibleDocuments.filter((d) => d.ownerType === "STUDENT").length,
        teacherDocumentsCount: visibleDocuments.filter((d) => d.ownerType === "TEACHER").length,
        verifiedDocumentsCount: visibleDocuments.filter((d) => d.verificationStatus === "VERIFIED")
          .length,
        totalCertificatesIssued: visibleCertificates.filter((c) => c.status === "ISSUED").length,
        bonafideCount: visibleCertificates.filter(
          (c) => c.certificateType === "BONAFIDE" && c.status === "ISSUED",
        ).length,
        characterCount: visibleCertificates.filter(
          (c) => c.certificateType === "CHARACTER" && c.status === "ISSUED",
        ).length,
        transferCount: visibleCertificates.filter(
          (c) => c.certificateType === "TRANSFER" && c.status === "ISSUED",
        ).length,
      },
      documents: visibleDocuments,
      templates: isLeadership ? state.templates : [],
      certificates: visibleCertificates,
      studentOptions: studentSnap
        ? studentSnap.students.map((s) => ({
            id: s.id,
            studentName: s.studentName,
            admissionNumber: s.admissionNumber,
            className: s.currentGrade,
            sectionName: s.currentSection || "A",
          }))
        : undefined,
      teacherOptions: teacherSnap
        ? teacherSnap.teachers.map((t) => ({
            id: t.id,
            fullName: t.fullName,
            employeeCode: t.employeeCode,
            department: t.department,
          }))
        : undefined,
    };
  },

  async applyAction(
    actor: DocumentsActorContext,
    input: DocumentsActionInput,
  ): Promise<{
    document?: RepositoryDocumentRecord;
    certificate?: IssuedCertificateRecord;
    deletedId?: string;
  }> {
    const isCertAction =
      input.action === "UPDATE_TEMPLATE" ||
      input.action === "GENERATE_CERTIFICATE" ||
      input.action === "REVOKE_CERTIFICATE";

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      isCertAction ? "certificates:write" : "documents:write",
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "CREATE_DOCUMENT") {
      if (input.storageKey) {
        assertTenantScopedResourceKey(actor.schoolId, input.storageKey, "documents");
      } else if (!input.externalUrl?.trim()) {
        throw new ValidationError("Upload a document file or provide a valid URL.");
      }

      let ownerName = "";
      let ownerCode = "";
      let ownerSubLabel = "";

      if (input.ownerType === "STUDENT") {
        const snap = await studentRepository.getSnapshot(actor.schoolId);
        const stu = snap.students.find((s) => s.id === input.ownerId);
        if (!stu) throw new NotFoundError("Student not found in this school.");
        ownerName = stu.studentName;
        ownerCode = stu.admissionNumber;
        ownerSubLabel = `${stu.currentGrade} - ${stu.currentSection || "A"}`;
      } else {
        const snap = await teacherRepository.getSnapshot(actor.schoolId, {
          asPlatformAdmin: true,
        });
        const teacher = snap.teachers.find((t) => t.id === input.ownerId);
        if (!teacher) throw new NotFoundError("Teacher not found in this school.");
        ownerName = teacher.fullName;
        ownerCode = teacher.employeeCode;
        ownerSubLabel = teacher.department;
      }

      const doc: RepositoryDocumentRecord = {
        id: randomUUID(),
        schoolId: actor.schoolId,
        ownerType: input.ownerType,
        ownerId: input.ownerId,
        ownerName,
        ownerCode,
        ownerSubLabel,
        documentTitle: input.documentTitle,
        category: input.category,
        storageKey: input.storageKey?.trim() || null,
        fileName: input.fileName?.trim() || null,
        mimeType: input.mimeType?.trim() || null,
        fileSizeBytes: input.fileSizeBytes ?? null,
        externalUrl: input.externalUrl?.trim() || null,
        verificationStatus: "PENDING",
        verifiedByName: null,
        verifiedAt: null,
        remarks: input.remarks?.trim() || null,
        uploadedByUserId: actor.userId,
        uploadedByName: actor.userName,
        uploadedAt: nowIso,
        updatedAt: nowIso,
        downloadCount: 0,
      };

      await documentsStore.saveState(actor.schoolId, (state) => ({
        ...state,
        documents: [doc, ...state.documents],
      }));

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "REPOSITORY_DOCUMENT_ADDED",
        entityType: "school_documents",
        entityId: doc.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { ownerType: doc.ownerType, ownerId: doc.ownerId, category: doc.category },
      });

      return { document: doc };
    }

    if (input.action === "VERIFY_DOCUMENT") {
      let updated!: RepositoryDocumentRecord;
      await documentsStore.saveState(actor.schoolId, (state) => {
        const idx = state.documents.findIndex((d) => d.id === input.documentId);
        if (idx < 0) throw new NotFoundError("Document record not found.");
        const prev = state.documents[idx]!;
        updated = {
          ...prev,
          verificationStatus: input.verificationStatus,
          verifiedByName: actor.userName,
          verifiedAt: nowIso,
          remarks: input.remarks?.trim() || prev.remarks,
          updatedAt: nowIso,
        };
        const nextDocs = [...state.documents];
        nextDocs[idx] = updated;
        return { ...state, documents: nextDocs };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "REPOSITORY_DOCUMENT_VERIFIED",
        entityType: "school_documents",
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { status: updated.verificationStatus },
      });

      return { document: updated };
    }

    if (input.action === "DELETE_DOCUMENT") {
      let storageKeyToDelete: string | null = null;
      await documentsStore.saveState(actor.schoolId, (state) => {
        const idx = state.documents.findIndex((d) => d.id === input.documentId);
        if (idx < 0) throw new NotFoundError("Document record not found.");
        storageKeyToDelete = state.documents[idx]!.storageKey;
        return {
          ...state,
          documents: state.documents.filter((d) => d.id !== input.documentId),
        };
      });

      if (storageKeyToDelete) {
        await resourceStorage.deleteStudyFile({
          schoolId: actor.schoolId,
          storageKey: storageKeyToDelete,
          folder: "documents",
        });
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "REPOSITORY_DOCUMENT_DELETED",
        entityType: "school_documents",
        entityId: input.documentId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { deletedId: input.documentId };
    }

    if (input.action === "UPDATE_TEMPLATE") {
      await documentsStore.saveState(actor.schoolId, (state) => {
        const nextTpl = {
          type: input.type,
          title: input.title,
          headerLine: input.headerLine,
          bodyTemplate: input.bodyTemplate,
          signatoryName: input.signatoryName,
          signatoryTitle: input.signatoryTitle,
          updatedAt: nowIso,
        };
        const exists = state.templates.some((tpl) => tpl.type === input.type);
        return {
          ...state,
          templates: exists
            ? state.templates.map((tpl) => (tpl.type === input.type ? nextTpl : tpl))
            : [...state.templates, nextTpl],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "CERTIFICATE_TEMPLATE_UPDATED",
        entityType: "certificate_templates",
        entityId: input.type,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return {};
    }

    if (input.action === "GENERATE_CERTIFICATE") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId);
      const stu = studentSnap.students.find((s) => s.id === input.studentId);
      if (!stu) throw new NotFoundError("Student not found in your school.");

      const issueDate = input.issueDate || todayIso;
      const leavingDate = input.leavingDate?.trim() || (input.certificateType === "TRANSFER" ? issueDate : null);
      const reason = input.reason?.trim() || (input.certificateType === "TRANSFER" ? "relocation / higher studies" : "official verification purposes");
      const conductNote = input.conductNote?.trim() || "Good and exemplary";

      let cert!: IssuedCertificateRecord;
      await documentsStore.saveState(actor.schoolId, (state) => {
        const tpl = state.templates.find((t) => t.type === input.certificateType);
        if (!tpl) {
          throw new ValidationError(
            `Certificate template for ${input.certificateType} has not been created yet. Save a template in Certificate Templates first.`,
          );
        }
        const seq = state.nextCertificateSequence;
        const certificateNumber = formatCertificateSequence(
          input.certificateType,
          issueDate,
          seq,
        );
        const renderedBody = renderCertificateTemplateBody(tpl.bodyTemplate, {
          studentName: stu.studentName,
          guardianName: stu.guardianName || "Parent / Guardian",
          admissionNumber: stu.admissionNumber,
          schoolName: actor.schoolName,
          className: stu.currentGrade,
          sectionName: stu.currentSection || "A",
          academicYear: stu.currentAcademicYear,
          issueDate,
          leavingDate,
          reason,
          conductNote,
        });

        cert = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          certificateNumber,
          certificateType: input.certificateType,
          title: tpl.title,
          headerLine: tpl.headerLine,
          studentId: stu.id,
          studentName: stu.studentName,
          admissionNumber: stu.admissionNumber,
          className: stu.currentGrade,
          sectionName: stu.currentSection || "A",
          academicYear: stu.currentAcademicYear,
          guardianName: stu.guardianName || "Parent / Guardian",
          issueDate,
          leavingDate,
          reason,
          conductNote,
          renderedBody,
          signatoryName: tpl.signatoryName,
          signatoryTitle: tpl.signatoryTitle,
          status: "ISSUED",
          revokeReason: null,
          issuedByUserId: actor.userId,
          issuedByName: actor.userName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        return {
          ...state,
          nextCertificateSequence: seq + 1,
          certificates: [cert, ...state.certificates],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "CERTIFICATE_ISSUED",
        entityType: "issued_certificates",
        entityId: cert.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          certificateNumber: cert.certificateNumber,
          certificateType: cert.certificateType,
          studentId: cert.studentId,
        },
      });

      return { certificate: cert };
    }

    // REVOKE_CERTIFICATE
    let revoked!: IssuedCertificateRecord;
    await documentsStore.saveState(actor.schoolId, (state) => {
      const idx = state.certificates.findIndex((c) => c.id === input.certificateId);
      if (idx < 0) throw new NotFoundError("Certificate record not found.");
      const prev = state.certificates[idx]!;
      revoked = {
        ...prev,
        status: "REVOKED",
        revokeReason: input.revokeReason.trim(),
        updatedAt: nowIso,
      };
      const nextCerts = [...state.certificates];
      nextCerts[idx] = revoked;
      return { ...state, certificates: nextCerts };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "CERTIFICATE_REVOKED",
      entityType: "issued_certificates",
      entityId: revoked.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { certificateNumber: revoked.certificateNumber },
    });

    return { certificate: revoked };
  },

  async resolveDocumentDownload(
    actor: DocumentsActorContext,
    documentId: string,
  ): Promise<
    | { kind: "buffer"; buffer: Buffer; fileName: string; mimeType: string }
    | { kind: "redirect"; externalUrl: string }
  > {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "documents:read",
    );

    const state = await documentsStore.getState(actor.schoolId);
    const doc = state.documents.find((d) => d.id === documentId);
    if (!doc) throw new NotFoundError("Document not found in this school.");

    if (!isDocumentsLeadership(actor.role)) {
      const ownIds = await resolveOwnIdsForActor(actor);
      if (actor.role.toUpperCase() === "TEACHER") {
        if (doc.ownerType !== "TEACHER" || ownIds.teacherId !== doc.ownerId) {
          throw new AuthorizationError("Forbidden: Teachers may only download their own documents.");
        }
      } else if (doc.ownerType !== "STUDENT" || !ownIds.studentIds.has(doc.ownerId)) {
        throw new AuthorizationError("Forbidden: You may only download your own student documents.");
      }
    }

    await documentsStore.saveState(actor.schoolId, (cur) => ({
      ...cur,
      documents: cur.documents.map((d) =>
        d.id === documentId ? { ...d, downloadCount: d.downloadCount + 1 } : d,
      ),
    }));

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "REPOSITORY_DOCUMENT_DOWNLOADED",
      entityType: "school_documents",
      entityId: doc.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { ownerType: doc.ownerType, ownerId: doc.ownerId },
    });

    if (doc.storageKey) {
      const obj = await resourceStorage.readStudyFile({
        schoolId: actor.schoolId,
        storageKey: doc.storageKey,
        folder: "documents",
      });
      return {
        kind: "buffer",
        buffer: obj.buffer,
        fileName: doc.fileName || obj.fileName,
        mimeType: doc.mimeType || obj.mimeType,
      };
    }

    if (doc.externalUrl) {
      return { kind: "redirect", externalUrl: doc.externalUrl };
    }

    throw new NotFoundError("No binary file attached to this document.");
  },

  async generateCertificatePdf(
    actor: DocumentsActorContext,
    certificateId: string,
  ): Promise<{ pdfBytes: Uint8Array; fileName: string }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "certificates:read",
    );

    const state = await documentsStore.getState(actor.schoolId);
    const cert = state.certificates.find((c) => c.id === certificateId);
    if (!cert) throw new NotFoundError("Certificate record not found in this school.");

    if (!isDocumentsLeadership(actor.role)) {
      if (actor.role.toUpperCase() === "TEACHER") {
        throw new AuthorizationError("Forbidden: Teachers cannot download student certificates directly.");
      }
      const ownIds = await resolveOwnIdsForActor(actor);
      if (!ownIds.studentIds.has(cert.studentId) || cert.status !== "ISSUED") {
        throw new AuthorizationError(
          "Forbidden: You can only download your own active issued certificates.",
        );
      }
    }

    const school = await authRepository.findSchoolById(actor.schoolId).catch(() => null);
    const schoolAddress = school ? [school.city, school.state].filter(Boolean).join(", ") : "";
    const pdfBytes = await buildCertificatePdfBytes({
      schoolName: school?.name ?? actor.schoolName,
      schoolAddress,
      certificate: cert,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "CERTIFICATE_PDF_GENERATED",
      entityType: "issued_certificates",
      entityId: cert.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { certificateNumber: cert.certificateNumber },
    });

    const safeNum = cert.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    return { pdfBytes, fileName: `${safeNum}.pdf` };
  },
};
