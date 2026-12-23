export type DocumentsPortalTab = "all" | "my" | "shared" | "starred" | "recent";
export type DocumentsPortalTypeFilter = "all" | "PDF" | "DOCX" | "XLSX" | "PPTX" | "IMAGE";
export type DocumentsPortalAccessFilter = "all" | "Private" | "Shared";

export interface DocumentsPortalFolderDTO {
  id: string;
  name: string;
  iconKey: "school" | "groups" | "assignment" | "campaign" | "verified_user" | "folder";
  tone: "warning" | "blue" | "lavender" | "success" | "pink";
  itemCount: number;
  createdAt: string;
}

export interface DocumentsPortalFileDTO {
  id: string;
  docCode: string;
  source: "vault" | "repository";
  name: string;
  type: "PDF" | "DOCX" | "XLSX" | "PPTX" | "IMAGE" | "TXT" | "OTHER";
  extLabel: string;
  sizeBytes: number;
  sizeLabel: string;
  uploadedAt: string;
  uploadedAtLabel: string;
  folderId: string;
  folderName: string;
  ownerName: string;
  isMyUpload: boolean;
  shared: boolean;
  permission: "Private" | "View Only" | "Download" | "Edit";
  starred: boolean;
  downloads: number;
  version: string;
  description: string;
  previewUrl: string | null;
  downloadUrl: string | null;
  activity: string[];
}

export interface DocumentsPortalWorkspaceDTO {
  canManageDocuments: boolean; // false for Teacher / Student / Parent (strictly read-only)
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileBytes: number;
  };
  stats: {
    total: number;
    files: number;
    folders: number;
    starred: number;
  };
  folders: DocumentsPortalFolderDTO[];
  documents: DocumentsPortalFileDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
