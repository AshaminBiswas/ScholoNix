export type StudyResourceType = "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION";

export type StudyResourceStatus = "ACTIVE" | "ARCHIVED";

export interface StudyResourceRecord {
  id: string;
  schoolId: string;
  title: string;
  description: string | null;
  resourceType: StudyResourceType;
  className: string;
  sectionName: string; // "ALL" or specific section e.g. "A"
  subjectName: string;
  folderName: string;
  storageKey: string | null;
  fileName: string | null;
  fileExtension: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  noteContent: string | null;
  externalUrl: string | null;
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
  latestUploadAt: string;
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
  summary: {
    totalResources: number;
    pdfCount: number;
    notesCount: number;
    worksheetCount: number;
    presentationCount: number;
    folderCount: number;
    totalDownloads: number;
  };
  folders: StudyResourceFolderSummary[];
  resources: StudyResourceRecord[];
}
