export type StudentNoteFormat = "PDF" | "DOC" | "PPT" | "TXT";
export type StudentNoteStatus = "DRAFT" | "PUBLISHED" | "ASSIGNED" | "ARCHIVED";
export type StudentNoteShareScope = "PRIVATE" | "PUBLIC" | "CLASSES" | "SELECTED";
export type StudentNoteStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface StudentNoteDTO {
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
  sizeLabel: string;
  dueDate: string | null;
  shareScope: StudentNoteShareScope;
  shareLabel: string;
  parentsEnabled: boolean;
  downloadCount: number;
  viewCount: number;
  readCount: number;
  totalStudents: number;
  isReadByMe: boolean;
  storageProvider: StudentNoteStorageProvider | null;
  storageKey: string | null;
  fileId: string | null;
  fileUrl: string | null;
  downloadUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  archivedAt: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentNotesWorkspaceResponse {
  canManage: boolean;
  storage: {
    activeProvider: StudentNoteStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    format: "ALL" | StudentNoteFormat;
    status: "ALL" | Exclude<StudentNoteStatus, "ARCHIVED">;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    totalNotes: number;
    publishedCount: number;
    assignedCount: number;
    totalDownloads: number;
  };
  myNotes: StudentNoteDTO[];
  sharedNotes: StudentNoteDTO[];
  assignedNotes: StudentNoteDTO[];
  archivedNotes: StudentNoteDTO[];
  studentFeed: StudentNoteDTO[];
}
