export const STAFF_DIRECTORY_CATEGORIES = [
  "Teachers",
  "Academic",
  "Administrative",
  "Support Staff",
] as const;

export type StaffDirectoryCategory = (typeof STAFF_DIRECTORY_CATEGORIES)[number];
export type StaffDirectoryCategoryFilter = "all" | StaffDirectoryCategory;

export type StaffDirectorySort =
  | "name-asc"
  | "name-desc"
  | "joined-desc"
  | "joined-asc"
  | "designation"
  | "department";

export type StaffAvailabilityStatus =
  | "Online"
  | "Offline"
  | "Busy"
  | "On Leave"
  | "Do Not Disturb";

export interface StaffDirectoryDocumentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  storageProvider: string;
  previewUrl: string;
  downloadUrl: string;
}

export interface StaffDirectoryMemberDTO {
  id: string;
  employeeCode: string;
  userId: string | null;
  teacherProfileId: string | null;
  name: string;
  initials: string;
  avatarUrl: string | null;
  designation: string;
  designationKey: string;
  category: StaffDirectoryCategory;
  department: string;
  email: string;
  phone: string;
  extension: string;
  availability: StaffAvailabilityStatus;
  empStatus: "Active" | "On Leave" | "Inactive";
  empType: "Full Time" | "Part Time" | "Contract" | "Temporary";
  gender: string;
  joiningDate: string | null; // YYYY-MM-DD
  joiningLabel: string;
  qualification: string;
  experienceYears: number;
  experienceLabel: string;
  subjects: string[];
  classes: string[];
  responsibilities: string;
  workLocation: string;
  documents: StaffDirectoryDocumentDTO[];
}

export interface StaffDirectoryWorkspaceDTO {
  canManage: boolean; // false for Teachers (strictly read-only); true for School Admin / Principal
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxAvatarBytes: number;
    maxDocumentBytes: number;
  };
  categoryCounts: {
    all: number;
    Teachers: number;
    Academic: number;
    Administrative: number;
    "Support Staff": number;
  };
  filterOptions: {
    departments: string[];
    designations: string[];
  };
  items: StaffDirectoryMemberDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
