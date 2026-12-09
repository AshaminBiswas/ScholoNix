import "server-only";
import { PDFDocument } from "pdf-lib";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import { authRepository } from "@/server/auth/auth-repository";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { hasPermission } from "@/server/authorization/permissions";
import { rolePermissionsStore } from "@/server/authorization/role-permissions-store";
import type { FeatureModuleKey } from "@/modules/platform/feature-engine";
import { resolvePrimaryPortalForRole, type SchoolPortalId } from "@/modules/school/portals";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { ReportDomain } from "@/modules/reports/types";
import { academicsRepository } from "@/server/school/academics-repository";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import { admissionsService } from "@/server/school/admissions-service";
import { documentsService } from "@/server/school/documents-service";
import { examsService } from "@/server/school/exams-service";
import { feesService } from "@/server/school/fees-service";
import { parentRepository } from "@/server/school/parent-repository";
import { reportsService } from "@/server/school/reports-service";
import { staffRepository } from "@/server/school/staff-repository";
import { studentDossierService } from "@/server/school/student-dossier-service";
import { studentRepository } from "@/server/school/student-repository";
import { studentService } from "@/server/school/student-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import { resolveSchoolBrand } from "./core";
import {
  PDF_DOCUMENT_CATALOG_META,
  type PdfDocumentMeta,
  type PdfDocumentType,
  type PdfGenerationResult,
} from "./types";
import {
  buildAcademicCalendarPdf,
  buildClassTimetablePdf,
  buildMasterTimetablePdf,
  buildRoomTimetablePdf,
  buildTeacherTimetablePdf,
} from "./builders/academics-pdf";
import { buildFeeReceiptPdf, buildFeeStatementPdf } from "./builders/finance-pdf";
import { buildStaffPayslipPdf } from "./builders/staff-pdf";
import {
  buildReportCardPdf,
  buildStudentDossierPdf,
  buildStudentIdCardsPdf,
} from "./builders/student-pdf";

export interface PdfActorContext {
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

interface PdfPolicyRule {
  requiredModule: FeatureModuleKey;
  allowedPortals: readonly SchoolPortalId[];
  canGenerate: (actor: PdfActorContext) => boolean;
}

const VALID_REPORT_DOMAINS = new Set<string>([
  "STUDENTS",
  "ATTENDANCE",
  "EXAMINATIONS",
  "FEES",
  "STAFF",
]);

function isLeadershipRole(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL"
  );
}

function isPlatformRole(role: string): boolean {
  const upper = role.toUpperCase();
  return upper === "PLATFORM_SUPER_ADMIN" || upper === "SUPER_ADMIN";
}

function hasPerm(actor: PdfActorContext, perm: Parameters<typeof hasPermission>[1]): boolean {
  return hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, perm);
}

const PDF_POLICY_MATRIX: Record<PdfDocumentType, PdfPolicyRule> = {
  CLASS_TIMETABLE: {
    requiredModule: "academics",
    allowedPortals: ["admin", "teacher", "student", "parent"],
    canGenerate: (a) => {
      const upper = a.role.toUpperCase();
      return (
        hasPerm(a, "academics:read") ||
        upper === "STUDENT" ||
        upper === "PARENT" ||
        upper === "GUARDIAN"
      );
    },
  },
  TEACHER_TIMETABLE: {
    requiredModule: "academics",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "academics:read") || a.role.toUpperCase() === "TEACHER",
  },
  ROOM_TIMETABLE: {
    requiredModule: "academics",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "academics:read"),
  },
  MASTER_TIMETABLE: {
    requiredModule: "academics",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "academics:read"),
  },
  ACADEMIC_CALENDAR: {
    requiredModule: "academics",
    allowedPortals: ["admin", "teacher", "student", "parent"],
    canGenerate: (a) => {
      const upper = a.role.toUpperCase();
      return (
        hasPerm(a, "academics:read") ||
        upper === "STUDENT" ||
        upper === "PARENT" ||
        upper === "GUARDIAN"
      );
    },
  },
  ADMISSION_APPLICATION: {
    requiredModule: "admissions",
    allowedPortals: ["admin"],
    canGenerate: (a) => hasPerm(a, "admissions:read"),
  },
  FEE_RECEIPT: {
    requiredModule: "feeLedgers",
    allowedPortals: ["admin", "student", "parent"],
    canGenerate: (a) => hasPerm(a, "fees:read"),
  },
  FEE_STATEMENT: {
    requiredModule: "feeLedgers",
    allowedPortals: ["admin", "student", "parent"],
    canGenerate: (a) => hasPerm(a, "fees:read"),
  },
  REPORT_CARD: {
    requiredModule: "examsResults",
    allowedPortals: ["admin", "teacher", "student", "parent"],
    canGenerate: (a) => hasPerm(a, "exams:read"),
  },
  STUDENT_ID_CARD: {
    requiredModule: "students",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "students:read"),
  },
  STUDENT_DOSSIER: {
    requiredModule: "students",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "students:read"),
  },
  CERTIFICATE: {
    requiredModule: "students",
    allowedPortals: ["admin", "student", "parent"],
    canGenerate: (a) => hasPerm(a, "certificates:read"),
  },
  STAFF_PAYSLIP: {
    requiredModule: "staff",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => {
      const upper = a.role.toUpperCase();
      return (
        hasPerm(a, "staff:payroll:read") ||
        upper === "STAFF" ||
        upper === "TEACHER"
      );
    },
  },
  ANALYTICS_REPORT: {
    requiredModule: "reportsExport",
    allowedPortals: ["admin", "teacher"],
    canGenerate: (a) => hasPerm(a, "reports:view"),
  },
};

function readStr(params: Record<string, unknown>, key: string): string | undefined {
  const val = params[key];
  if (typeof val === "string") {
    const t = val.trim();
    return t || undefined;
  }
  return undefined;
}

function readStrArray(params: Record<string, unknown>, key: string): string[] {
  const raw = params[key];
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x ?? "").trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

async function resolveActorContact(actor: PdfActorContext): Promise<{ email: string; phone: string }> {
  let email = (actor.userEmail ?? "").trim().toLowerCase();
  let phone = (actor.userPhone ?? "").trim();
  if (!email && !phone) {
    const u = await authRepository.findUserById(actor.userId).catch(() => null);
    if (u?.email) email = u.email.trim().toLowerCase();
    if (u?.phone) phone = u.phone.trim();
  }
  return { email, phone };
}

async function resolveOwnStudentSections(actor: PdfActorContext): Promise<
  Array<{ id: string; className: string; sectionName: string }>
> {
  const upper = actor.role.toUpperCase();
  const { email, phone } = await resolveActorContact(actor);
  const studentSnap = await studentRepository.getSnapshot(actor.schoolId);

  if (upper === "STUDENT") {
    return studentSnap.students
      .filter(
        (s) =>
          (email && s.email && s.email.trim().toLowerCase() === email) ||
          (phone && s.phone && s.phone.trim() === phone),
      )
      .map((s) => ({
        id: s.id,
        className: s.currentGrade,
        sectionName: s.currentSection,
      }));
  }

  const parentSnap = await parentRepository.getSnapshot(actor.schoolId);
  const matchedIds = new Set<string>();
  for (const g of parentSnap.guardians) {
    if (
      g.userId === actor.userId ||
      (email && g.email && g.email.trim().toLowerCase() === email) ||
      (phone && g.phone && g.phone.trim() === phone)
    ) {
      for (const w of g.wards) matchedIds.add(w.studentId);
    }
  }
  return studentSnap.students
    .filter(
      (s) =>
        matchedIds.has(s.id) ||
        (email && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === email) ||
        (phone && s.guardianPhone && s.guardianPhone.trim() === phone),
    )
    .map((s) => ({
      id: s.id,
      className: s.currentGrade,
      sectionName: s.currentSection,
    }));
}

async function loadAcademicWorkspaceSafe(
  actor: PdfActorContext,
  academicYear?: string,
): Promise<AcademicWorkspaceSnapshot> {
  const [snap, structure] = await Promise.all([
    academicsRepository.getSnapshot(actor.schoolId, {
      academicYear,
      asPlatformAdmin: isPlatformRole(actor.role),
    }),
    academicStructureStore.getState(actor.schoolId),
  ]);
  return {
    ...snap,
    terms: structure.terms,
    subjectGroups: structure.subjectGroups,
    rooms: structure.rooms,
    workingDaysConfig: structure.workingDaysConfig,
    timetable: structure.timetable,
  };
}

async function assertPdfAccess(actor: PdfActorContext, type: PdfDocumentType): Promise<void> {
  const policy = PDF_POLICY_MATRIX[type];
  await rolePermissionsStore.ensureLoaded(actor.schoolId);

  if (!isLeadershipRole(actor.role)) {
    const portal = resolvePrimaryPortalForRole(actor.role);
    if (!policy.allowedPortals.includes(portal)) {
      throw new AuthorizationError(
        `Your role (${actor.role}) is not permitted to generate ${PDF_DOCUMENT_CATALOG_META[type].label} PDFs.`,
      );
    }
  }

  if (!policy.canGenerate(actor)) {
    throw new AuthorizationError(
      `Forbidden: Missing permission to generate ${PDF_DOCUMENT_CATALOG_META[type].label} PDF.`,
    );
  }

  if (!isPlatformRole(actor.role)) {
    const school = await authRepository.findSchoolById(actor.schoolId);
    if (school) {
      await entitlementService.assertModuleEntitled(school, policy.requiredModule, {
        userId: actor.userId,
        role: actor.role,
      });
    }
  }
}

export const centralPdfService = {
  async listAuthorizedCatalog(actor: PdfActorContext): Promise<PdfDocumentMeta[]> {
    await rolePermissionsStore.ensureLoaded(actor.schoolId);
    const school = isPlatformRole(actor.role)
      ? null
      : await authRepository.findSchoolById(actor.schoolId).catch(() => null);
    const entitlements = school
      ? await entitlementService.getEffectiveEntitlementsForSchool(school).catch(() => null)
      : null;

    const portal = resolvePrimaryPortalForRole(actor.role);
    const leadership = isLeadershipRole(actor.role);

    return (Object.keys(PDF_DOCUMENT_CATALOG_META) as PdfDocumentType[])
      .filter((type) => {
        const rule = PDF_POLICY_MATRIX[type];
        if (!leadership && !rule.allowedPortals.includes(portal)) return false;
        if (!rule.canGenerate(actor)) return false;
        if (entitlements && entitlements.modules[rule.requiredModule] === false) return false;
        return true;
      })
      .map((type) => PDF_DOCUMENT_CATALOG_META[type]);
  },

  async generate(
    actor: PdfActorContext,
    documentType: PdfDocumentType,
    rawParams: Record<string, unknown> = {},
  ): Promise<PdfGenerationResult> {
    const startedAt = Date.now();
    await assertPdfAccess(actor, documentType);

    const schoolBrand = await resolveSchoolBrand({
      schoolId: actor.schoolId,
      fallbackName: actor.schoolName,
      fallbackSlug: actor.schoolSlug,
    });

    let result: PdfGenerationResult;

    switch (documentType) {
      case "CLASS_TIMETABLE": {
        const academicYear = readStr(rawParams, "academicYear");
        let className = readStr(rawParams, "className");
        let sectionName = readStr(rawParams, "sectionName");

        const upper = actor.role.toUpperCase();
        if (upper === "STUDENT" || upper === "PARENT" || upper === "GUARDIAN") {
          const ownSections = await resolveOwnStudentSections(actor);
          if (ownSections.length === 0) {
            throw new AuthorizationError("No linked student enrollment found for class routine.");
          }
          if (className) {
            const matched = ownSections.find(
              (o) =>
                o.className.toLowerCase() === className!.toLowerCase() &&
                (!sectionName || o.sectionName.toLowerCase() === sectionName.toLowerCase()),
            );
            if (!matched) {
              throw new AuthorizationError(
                "Forbidden: You can only download the class routine for your own enrolled class.",
              );
            }
            className = matched.className;
            sectionName = sectionName || matched.sectionName;
          } else {
            className = ownSections[0]!.className;
            sectionName = ownSections[0]!.sectionName;
          }
        }

        const snapshot = await loadAcademicWorkspaceSafe(actor, academicYear);
        result = await buildClassTimetablePdf({
          snapshot,
          schoolBrand,
          className,
          sectionName,
        });
        break;
      }

      case "TEACHER_TIMETABLE": {
        const academicYear = readStr(rawParams, "academicYear");
        let teacherName = readStr(rawParams, "teacherName");
        if (!teacherName && actor.role.toUpperCase() === "TEACHER") {
          const { email, phone } = await resolveActorContact(actor);
          const tSnap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
          const ownTeacher = tSnap?.teachers.find(
            (t) =>
              t.userId === actor.userId ||
              (email && t.email && t.email.trim().toLowerCase() === email) ||
              (phone && t.phone && t.phone.trim() === phone),
          );
          teacherName = ownTeacher?.fullName ?? actor.userName;
        }
        const snapshot = await loadAcademicWorkspaceSafe(actor, academicYear);
        result = await buildTeacherTimetablePdf({
          snapshot,
          schoolBrand,
          teacherName,
        });
        break;
      }

      case "ROOM_TIMETABLE": {
        const academicYear = readStr(rawParams, "academicYear");
        const roomNumber = readStr(rawParams, "roomNumber");
        const snapshot = await loadAcademicWorkspaceSafe(actor, academicYear);
        result = await buildRoomTimetablePdf({
          snapshot,
          schoolBrand,
          roomNumber,
        });
        break;
      }

      case "MASTER_TIMETABLE": {
        const academicYear = readStr(rawParams, "academicYear");
        const snapshot = await loadAcademicWorkspaceSafe(actor, academicYear);
        result = await buildMasterTimetablePdf({
          snapshot,
          schoolBrand,
        });
        break;
      }

      case "ACADEMIC_CALENDAR": {
        const academicYear = readStr(rawParams, "academicYear");
        const snapshot = await loadAcademicWorkspaceSafe(actor, academicYear);
        result = await buildAcademicCalendarPdf({
          snapshot,
          schoolBrand,
        });
        break;
      }

      case "ADMISSION_APPLICATION": {
        const applicationId = readStr(rawParams, "applicationId");
        if (!applicationId) {
          throw new ValidationError("applicationId is required to generate Admission Form PDF.");
        }
        const out = await admissionsService.getApplicationPdf(actor, applicationId);
        result = {
          buffer: out.buffer,
          filename: out.filename,
          pageCount: out.pageCount,
          documentType: "ADMISSION_APPLICATION",
          auditEntityType: "AdmissionApplication",
          auditEntityId: applicationId,
        };
        break;
      }

      case "FEE_RECEIPT": {
        const receiptNumber = readStr(rawParams, "receiptNumber") ?? null;
        const paymentId = readStr(rawParams, "paymentId") ?? null;
        if (!receiptNumber && !paymentId) {
          throw new ValidationError("receiptNumber or paymentId is required for Fee Receipt PDF.");
        }
        const data = await feesService.getReceiptForPdf({
          actor,
          receiptNumber,
          paymentId,
        });
        result = await buildFeeReceiptPdf({
          schoolId: actor.schoolId,
          schoolName: data.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          payment: data.payment,
          ledger: data.ledger,
        });
        break;
      }

      case "FEE_STATEMENT": {
        const studentId = readStr(rawParams, "studentId");
        const academicYear = readStr(rawParams, "academicYear") ?? null;
        if (!studentId) {
          throw new ValidationError("studentId is required for Fee Statement PDF.");
        }
        const data = await feesService.getStudentStatementForPdf({
          actor,
          studentId,
          academicYear,
        });
        result = await buildFeeStatementPdf({
          schoolId: actor.schoolId,
          schoolName: data.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          ledger: data.ledger,
          assignments: data.assignments,
          concessions: data.concessions,
          payments: data.payments,
        });
        break;
      }

      case "REPORT_CARD": {
        const studentId = readStr(rawParams, "studentId");
        if (!studentId) {
          throw new ValidationError("studentId is required for Report Card PDF.");
        }
        const examId = readStr(rawParams, "examId") ?? null;
        const term = readStr(rawParams, "term") ?? null;
        const allowDraftPreview = rawParams.preview === "draft" || rawParams.preview === true;

        const data = await examsService.getReportCardData({
          actor,
          studentId,
          examId,
          term,
          allowDraftPreview,
        });
        result = await buildReportCardPdf({
          schoolId: actor.schoolId,
          schoolName: data.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          exam: data.exam,
          result: data.result,
          gradingScale: data.gradingScale,
        });
        break;
      }

      case "STUDENT_ID_CARD": {
        const single = readStr(rawParams, "studentId");
        const batch = readStrArray(rawParams, "studentIds");
        const templateId = readStr(rawParams, "templateId") || undefined;
        const primaryColor = readStr(rawParams, "primaryColor") || undefined;
        const secondaryColor = readStr(rawParams, "secondaryColor") || undefined;
        const accentColor = readStr(rawParams, "accentColor") || undefined;
        const fontId = readStr(rawParams, "fontId") || undefined;
        const layoutMode = readStr(rawParams, "layoutMode") === "a4" ? "a4" : "cr80";
        const showLanyardSlot = rawParams.showLanyardSlot !== false;
        const includeBleedMarks = rawParams.includeBleedMarks === true;
        const requestedIds = single ? [single, ...batch] : batch;

        const data = await studentService.getDashboardData(actor);
        const selected =
          requestedIds.length > 0
            ? data.snapshot.students.filter(
                (s) =>
                  requestedIds.includes(s.id) || requestedIds.includes(s.admissionNumber),
              )
            : data.snapshot.students.slice(0, 30);

        if (requestedIds.length > 0 && selected.length === 0) {
          throw new NotFoundError("Student");
        }
        if (selected.length === 0) {
          throw new ValidationError("No students available to generate ID cards.");
        }

        result = await buildStudentIdCardsPdf({
          schoolName: schoolBrand.name,
          schoolLogoUrl: schoolBrand.logoUrl,
          students: selected.slice(0, 60),
          settings: data.snapshot.settings,
          templateId,
          primaryColor,
          secondaryColor,
          accentColor,
          fontId,
          layoutMode,
          showLanyardSlot,
          includeBleedMarks,
        });
        break;
      }

      case "STUDENT_DOSSIER": {
        const studentId = readStr(rawParams, "studentId");
        if (!studentId) {
          throw new ValidationError("studentId is required for Student Dossier PDF.");
        }
        const dossier = await studentDossierService.getDossier(actor, studentId);
        result = await buildStudentDossierPdf({
          schoolId: actor.schoolId,
          schoolName: schoolBrand.name,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          dossier,
        });
        break;
      }

      case "CERTIFICATE": {
        const certificateId = readStr(rawParams, "certificateId");
        if (!certificateId) {
          throw new ValidationError("certificateId is required for Certificate PDF.");
        }
        const contact = await resolveActorContact(actor);
        const { pdfBytes, fileName } = await documentsService.generateCertificatePdf(
          {
            ...actor,
            userEmail: contact.email || null,
            userPhone: contact.phone || null,
          },
          certificateId,
        );
        const buf = Buffer.from(pdfBytes);
        const parsed = await PDFDocument.load(buf).catch(() => null);
        result = {
          buffer: buf,
          filename: fileName,
          pageCount: parsed ? parsed.getPageCount() : 1,
          documentType: "CERTIFICATE",
          auditEntityType: "IssuedCertificate",
          auditEntityId: certificateId,
        };
        break;
      }

      case "STAFF_PAYSLIP": {
        const payslipId = readStr(rawParams, "payslipId");
        if (!payslipId) {
          throw new ValidationError("payslipId is required to generate Salary Payslip PDF.");
        }
        const snapshot = await staffRepository.getSnapshot(actor.schoolId, {
          asPlatformAdmin: isPlatformRole(actor.role),
        });
        let foundRun = null;
        let foundPayslip = null;
        for (const run of snapshot.payrollRuns) {
          const match = run.payslips.find((p) => p.id === payslipId);
          if (match) {
            foundRun = run;
            foundPayslip = match;
            break;
          }
        }
        if (!foundRun || !foundPayslip) {
          throw new NotFoundError("Payslip record not found in school tenant.");
        }

        const staffMember = snapshot.staff.find((s) => s.id === foundPayslip.staffId) ?? null;
        const canReadAllPayroll = hasPerm(actor, "staff:payroll:read");
        if (!canReadAllPayroll && staffMember?.userId !== actor.userId) {
          throw new AuthorizationError(
            "Forbidden: You can only download your own salary payslip.",
          );
        }

        result = await buildStaffPayslipPdf({
          schoolId: actor.schoolId,
          schoolName: schoolBrand.name,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          payrollRun: foundRun,
          payslip: foundPayslip,
          staffMember,
        });
        break;
      }

      case "ANALYTICS_REPORT": {
        const domainRaw = (readStr(rawParams, "domain") ?? "STUDENTS").toUpperCase();
        if (!VALID_REPORT_DOMAINS.has(domainRaw)) {
          throw new ValidationError("Unsupported report domain.");
        }
        const month = readStr(rawParams, "month");
        const exported = await reportsService.exportReport(actor, {
          domain: domainRaw as ReportDomain,
          format: "pdf",
          month,
        });
        const buf = Buffer.from(
          exported.body instanceof Uint8Array
            ? exported.body
            : Buffer.from(exported.body, "utf8"),
        );
        const parsed = await PDFDocument.load(buf).catch(() => null);
        result = {
          buffer: buf,
          filename: exported.fileName,
          pageCount: parsed ? parsed.getPageCount() : 1,
          documentType: "ANALYTICS_REPORT",
          auditEntityType: "AnalyticsReport",
          auditEntityId: domainRaw,
        };
        break;
      }
    }

    const durationMs = Date.now() - startedAt;
    logger.info(
      {
        event: "CENTRAL_PDF_GENERATED",
        schoolId: actor.schoolId,
        actorId: actor.userId,
        documentType,
        filename: result.filename,
        pageCount: result.pageCount,
        sizeBytes: result.buffer.length,
        durationMs,
      },
      "[CentralPdfService] Generated tenant-scoped PDF",
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PDF_DOCUMENT_GENERATED",
      entityType: result.auditEntityType,
      entityId: result.auditEntityId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        documentType,
        filename: result.filename,
        pageCount: result.pageCount,
        durationMs,
        ...(result.auditDetails ?? {}),
      },
    }).catch(() => undefined);

    return result;
  },
};
