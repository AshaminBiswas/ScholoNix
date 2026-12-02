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
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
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
