export type NoticeBoardTabKey = "all" | "important" | "myclass" | "archived";
export type NoticeBoardStatusLabel = "Important" | "Active" | "Expiring Soon" | "Archived";
export type NoticeBoardStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface NoticeBoardAttachmentDTO {
  id: string;
  name: string;
  fileUrl: string | null;
  previewUrl: string | null;
  downloadUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
  extension: string;
}

export interface NoticeBoardItemDTO {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  category: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  statusLabel: NoticeBoardStatusLabel;
  isPinned: boolean;
  isExpiringSoon: boolean;
  isExpired: boolean;
  isReadByMe: boolean;
  isImportantByMe: boolean;
  isArchivedByMe: boolean;
  isAcknowledgedByMe: boolean;
  requiresAcknowledgement: boolean;
  targetScope: "WHOLE_SCHOOL" | "CLASSES";
  targetClasses: string[];
  targetSections: string[];
  targetClassesLabel: string;
  audienceRoles: string[];
  publishedBy: string;
  publishDate: string;
  expiryDate: string | null;
  updatedAt: string;
  attachments: NoticeBoardAttachmentDTO[];
}

export interface NoticeBoardWorkspaceResponse {
  canPublish: boolean;
  storage: {
    activeProvider: NoticeBoardStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    tab: NoticeBoardTabKey;
    academicYear: string;
    className: string;
    sectionName: string;
    category: string;
    status: string;
    priority: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: string[];
    sections: string[];
    categories: string[];
  };
  stats: {
    total: number;
    active: number;
    expiringSoon: number;
    archived: number;
    unreadCount: number;
  };
  notices: NoticeBoardItemDTO[];
}
