export type LibraryMemberType = "STUDENT" | "TEACHER" | "STAFF";

export type LibraryMemberStatus = "ACTIVE" | "SUSPENDED";

export type CirculationStatus = "ISSUED" | "OVERDUE" | "RETURNED";

export type ReturnCondition = "GOOD" | "DAMAGED" | "LOST";

export interface BookCategoryRecord {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryBookRecord {
  id: string;
  schoolId: string;
  accessionCode: string;
  isbn: string | null;
  title: string;
  author: string;
  publisher: string | null;
  categoryId: string;
  categoryName: string;
  shelfLocation: string | null;
  rackLocation?: string | null;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  reservedCopies?: number;
  borrowCount?: number;
  year?: number | null;
  edition?: string | null;
  language?: string | null;
  bookType?: string | null;
  description?: string | null;
  coverUrl?: string | null;
  coverStorageKey?: string | null;
  coverStorageProvider?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentStorageKey?: string | null;
  attachmentStorageProvider?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryMemberRecord {
  id: string;
  schoolId: string;
  cardNumber: string;
  memberType: LibraryMemberType;
  linkedProfileId: string | null;
  memberName: string;
  memberCode: string; // admissionNumber or employeeCode
  departmentOrClass: string;
  maxBooksAllowed: number;
  activeIssuedCount: number;
  status: LibraryMemberStatus;
  joinedAt: string;
  updatedAt: string;
}

export interface CirculationRecord {
  id: string;
  schoolId: string;
  circulationRef: string;
  bookId: string;
  bookTitle: string;
  accessionCode: string;
  categoryName: string;
  memberId: string;
  memberCardNumber: string;
  memberName: string;
  memberType: LibraryMemberType;
  memberSubLabel: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  returnDate: string | null; // YYYY-MM-DD
  status: CirculationStatus;
  overdueDays: number;
  returnCondition: ReturnCondition | null;
  remarks: string | null;
  issuedByUserId: string;
  issuedByName: string;
  returnedByUserId: string | null;
  returnedByName: string | null;
  renewalCount?: number;
  maxRenewals?: number;
  renewalStatus?: string | null;
  fineAmountPaise?: number;
  finePaid?: boolean;
  fineCategory?: "Late Return" | "Damaged Book" | "Lost Book" | null;
  finePaidAmountPaise?: number;
  finePaymentDate?: string | null;
  finePaymentMethod?: string | null;
  finePaymentRef?: string | null;
  fineAssessedDate?: string | null;
  fineRemarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryFinePolicyConfig {
  lateFeePerDayPaise: number;
  gracePeriodDays: number;
  maxLateCapPaise: number;
  paymentDueDays: number;
  disputeWindowDays: number;
  maxActiveLoans: number;
  loanPeriodDays: number;
  maxRenewals: number;
  updatedAt?: string | null;
}

export interface LibraryFineDisputeRecord {
  id: string;
  schoolId: string;
  fineCode: string;
  loanId: string;
  category: string;
  description: string;
  status: "Pending Review" | "Resolved" | "Rejected";
  raisedByUserId: string;
  raisedByName: string;
  resolutionRemarks: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type LibraryBookRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LibraryTimelineEntry {
  step: string;
  date: string;
  done: boolean;
}

export interface LibraryBookRequestRecord {
  id: string;
  schoolId: string;
  requestCode: string;
  bookId: string | null;
  bookTitle: string;
  author: string;
  isbn: string | null;
  category: string;
  reason: string;
  priority: "Normal" | "High" | "Urgent";
  additionalRemarks: string | null;
  status: LibraryBookRequestStatus;
  requestedByUserId: string;
  requestedByName: string;
  requestedByRole: string;
  linkedProfileId: string | null;
  requestedAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  expectedAvailabilityDate: string | null;
  coverUrl: string | null;
  timeline: LibraryTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface LibraryWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageLibrary: boolean;
  viewerRole: string;
  summary: {
    totalCategories: number;
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    activeMembers: number;
    activeIssuedCount: number;
    overdueCount: number;
    returnedCount: number;
  };
  categories: BookCategoryRecord[];
  books: LibraryBookRecord[];
  members: LibraryMemberRecord[];
  circulations: CirculationRecord[];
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
