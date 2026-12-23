export type DocumentOwnerType = "STUDENT" | "TEACHER";

export type DocumentVerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

export type DocumentCategory =
  | "BIRTH_CERTIFICATE"
  | "IDENTITY_PROOF"
  | "PREVIOUS_TC"
  | "MARKSHEET"
  | "DEGREE_QUALIFICATION"
  | "EXPERIENCE_LETTER"
  | "APPOINTMENT_LETTER"
  | "MEDICAL_RECORD"
  | "PHOTOGRAPH"
  | "OTHER";

export interface RepositoryDocumentRecord {
  id: string;
  schoolId: string;
  ownerType: DocumentOwnerType;
  ownerId: string;
  ownerName: string;
  ownerCode: string; // admissionNumber or employeeCode
  ownerSubLabel: string; // grade-section or department
  documentTitle: string;
  category: DocumentCategory;
  storageKey: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  externalUrl: string | null;
  verificationStatus: DocumentVerificationStatus;
  verifiedByName: string | null;
  verifiedAt: string | null;
  remarks: string | null;
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedAt: string;
  updatedAt: string;
  downloadCount: number;
}

export type VaultDocumentType = "PDF" | "DOCX" | "XLSX" | "PPTX" | "IMAGE" | "TXT" | "OTHER";
export type VaultDocumentPermission = "Private" | "View Only" | "Download" | "Edit";
export type VaultAudienceRole = "TEACHER" | "STUDENT" | "PARENT" | "STAFF" | "ALL";

export interface VaultFolderRecord {
  id: string;
  schoolId: string;
  name: string;
  iconKey: "school" | "groups" | "assignment" | "campaign" | "verified_user" | "folder";
  tone: "warning" | "blue" | "lavender" | "success" | "pink";
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultDocumentRecord {
  id: string;
  schoolId: string;
  docCode: string;
  name: string;
  type: VaultDocumentType;
  extLabel: string;
  folderId: string;
  ownerUserId: string;
  ownerName: string;
  shared: boolean;
  permission: VaultDocumentPermission;
  audienceRoles: VaultAudienceRole[];
  starred: boolean;
  downloads: number;
  version: string;
  description: string;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  storageKey: string | null;
  storageProvider: string | null;
  activity: string[];
  createdAt: string;
  updatedAt: string;
}

export type CertificateType = "BONAFIDE" | "CHARACTER" | "TRANSFER";

export type CertificateStatus = "ISSUED" | "REVOKED";

export interface CertificateTemplateRecord {
  type: CertificateType;
  title: string;
  headerLine: string;
  bodyTemplate: string;
  signatoryName: string;
  signatoryTitle: string;
  updatedAt: string;
}

export interface IssuedCertificateRecord {
  id: string;
  schoolId: string;
  certificateNumber: string;
  certificateType: CertificateType;
  title: string;
  headerLine: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
  guardianName: string;
  issueDate: string; // YYYY-MM-DD
  leavingDate: string | null; // YYYY-MM-DD (primarily for Transfer Certificate)
  reason: string;
  conductNote: string;
  renderedBody: string;
  signatoryName: string;
  signatoryTitle: string;
  status: CertificateStatus;
  revokeReason: string | null;
  issuedByUserId: string;
  issuedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentsWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageDocuments: boolean;
  canIssueCertificates: boolean;
  viewerRole: string;
  summary: {
    totalDocuments: number;
    studentDocumentsCount: number;
    teacherDocumentsCount: number;
    verifiedDocumentsCount: number;
    totalCertificatesIssued: number;
    bonafideCount: number;
    characterCount: number;
    transferCount: number;
  };
  documents: RepositoryDocumentRecord[];
  templates: CertificateTemplateRecord[];
  certificates: IssuedCertificateRecord[];
  studentOptions?: Array<{
    id: string;
    studentName: string;
    admissionNumber: string;
    className: string;
    sectionName: string;
  }>;
  teacherOptions?: Array<{
    id: string;
    fullName: string;
    employeeCode: string;
    department: string;
  }>;
}
