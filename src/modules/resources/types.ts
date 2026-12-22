export type StudyResourceType =
  | "PDF"
  | "NOTES"
  | "WORKSHEET"
  | "PRESENTATION"
  | "VIDEO"
  | "ARCHIVE";

export type StudyResourceStatus = "ACTIVE" | "ARCHIVED";

export type StudyResourceVisibility = "PUBLISHED" | "DRAFT" | "SCHEDULED";

export type StudyResourceShareMode =
  | "SPECIFIC_CLASS"
  | "MULTIPLE_CLASSES"
  | "SELECTED_STUDENTS"
  | "SHARED_WITH_ME";

export type StudyResourceStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface StudyResourceAttachment {
  id: string;
  storageKey: string | null;
  storageProvider?: StudyResourceStorageProvider | null;
  fileId?: string | null;
  fileName: string;
  fileExtension: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  externalUrl?: string | null;
}

export interface StudyResourceRecord {
  id: string;
  schoolId: string;
  title: string;
  topic?: string | null;
  description: string | null;
  resourceType: StudyResourceType;
  academicYear?: string | null;
  className: string;
  sectionName: string; // "ALL" or specific section e.g. "A"
  subjectName: string;
  folderName: string;
  storageKey: string | null;
  storageProvider?: StudyResourceStorageProvider | null;
  fileId?: string | null;
  fileName: string | null;
  fileExtension: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  pageCount?: number | null;
  attachments?: StudyResourceAttachment[];
  noteContent: string | null;
  externalUrl: string | null;
  visibility?: StudyResourceVisibility;
  shareMode?: StudyResourceShareMode;
  targetClasses?: Array<{ className: string; sectionName: string }>;
  targetStudentIds?: string[];
  sharedWithTeacherIds?: string[];
  availableFrom?: string | null;
  expiresAt?: string | null;
  allowDownload?: boolean;
  allowView?: boolean;
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedByRole: string;
  status: StudyResourceStatus;
  downloadCount: number;
  uploadedAt: string;
  updatedAt: string;
}

export interface StudyResourceFolderSummary {
  folderKey: string;
  className: string;
  sectionName: string;
  subjectName: string;
  resourceCount: number;
  pdfCount: number;
  notesCount: number;
  worksheetCount: number;
  presentationCount: number;
  videoCount?: number;
  archiveCount?: number;
  latestUploadAt: string;
}

export interface StudyResourceStorageInfo {
  activeProvider: StudyResourceStorageProvider;
  imagekitConfigured: boolean;
  r2Configured: boolean;
  maxFileSizeBytes: number;
}

export interface StudyResourcesWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canUpload: boolean;
  canManageAll: boolean;
  viewerUserId: string;
  availableClasses: Array<{ name: string; sections: string[] }>;
  availableSubjects: string[];
  storageInfo?: StudyResourceStorageInfo;
  summary: {
    totalResources: number;
    pdfCount: number;
    notesCount: number;
    worksheetCount: number;
    presentationCount: number;
    videoCount?: number;
    archiveCount?: number;
    draftCount?: number;
    scheduledCount?: number;
    sharedWithMeCount?: number;
    folderCount: number;
    totalDownloads: number;
  };
  folders: StudyResourceFolderSummary[];
  resources: StudyResourceRecord[];
}
