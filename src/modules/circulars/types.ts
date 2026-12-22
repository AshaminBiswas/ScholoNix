export type CircularsTabKey = "all" | "active" | "expiring" | "archived";
export type CircularStatusLabel = "Important" | "Active" | "Expiring Soon" | "Archived";
export type CircularsStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface CircularAttachmentDTO {
  id: string;
  name: string;
  fileUrl: string | null;
  previewUrl: string | null;
  downloadUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
  extension: string;
}

export interface CircularItemDTO {
  id: string;
  source: "school_circular" | "notice_circular";
  circularNumber: string;
  title: string;
  body: string;
  department: string;
  applicableTo: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  statusLabel: CircularStatusLabel;
  isExpiringSoon: boolean;
  isArchived: boolean;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  publishDate: string;
  validUntil: string | null;
  pageCount: number;
  downloadCount: number;
  publishedBy: string;
  audienceRoles: string[];
  attachments: CircularAttachmentDTO[];
  createdAt: string;
}

export interface CircularsWorkspaceResponse {
  canPublish: boolean;
  storage: {
    activeProvider: CircularsStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    tab: CircularsTabKey;
    academicYear: string;
    department: string;
    status: string;
    priority: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    departments: string[];
  };
  stats: {
    total: number;
    active: number;
    expiringSoon: number;
    archived: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  circulars: CircularItemDTO[];
}
