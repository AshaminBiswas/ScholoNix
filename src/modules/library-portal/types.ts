export type LibraryPortalViewMode = "home" | "browse" | "loans" | "requests" | "fines" | "desk";

export type LibraryPortalSort =
  | "recent"
  | "title_asc"
  | "title_desc"
  | "author_asc"
  | "year_desc"
  | "year_asc"
  | "most_borrowed"
  | "most_available";

export type LibraryPortalLoanTab = "all" | "active" | "returned" | "overdue" | "renewed";
export type LibraryPortalLoanSort =
  | "due_asc"
  | "due_desc"
  | "recent"
  | "oldest"
  | "title_asc"
  | "title_desc"
  | "returned_recent";
export type LibraryPortalRequestFilter = "all" | "pending" | "approved" | "rejected" | "cancelled";
export type LibraryPortalFineTab = "all" | "pending" | "paid";
export type LibraryPortalFineCategoryFilter = "all" | "Late Return" | "Damaged Book" | "Lost Book";
export type LibraryPortalFineSort = "recent" | "oldest" | "highest" | "lowest";

export interface LibraryPortalBookDTO {
  id: string;
  accessionCode: string;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  categoryId: string;
  category: string;
  shelf: string;
  rack: string;
  year: number | null;
  edition: string;
  language: string;
  bookType: string;
  description: string;
  coverUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  reservedCopies: number;
  borrowCount: number;
  availability: "available" | "issued";
  createdAt: string;
}

export interface LibraryPortalTimelineDTO {
  step: string;
  date: string;
  done: boolean;
}

export interface LibraryPortalLoanDTO {
  id: string;
  loanCode: string;
  bookId: string;
  title: string;
  author: string;
  category: string;
  isbn: string;
  coverUrl: string | null;
  memberName: string;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  status: "active" | "returned" | "overdue";
  daysRemaining: number;
  overdueDays: number;
  renewalCount: number;
  maxRenewals: number;
  renewalStatus: string;
  fineAmountPaise: number;
  finePaid: boolean;
  timeline: LibraryPortalTimelineDTO[];
}

export interface LibraryPortalRequestDTO {
  id: string;
  requestCode: string;
  bookId: string | null;
  bookTitle: string;
  author: string;
  isbn: string;
  category: string;
  reason: string;
  priority: "Normal" | "High" | "Urgent";
  additionalRemarks: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  requestedByName: string;
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  expectedAvailabilityDate: string;
  coverUrl: string | null;
  timeline: LibraryPortalTimelineDTO[];
}

export interface LibraryPortalFinePolicyDTO {
  lateFeePerDayPaise: number;
  gracePeriodDays: number;
  maxLateCapPaise: number;
  paymentDueDays: number;
  disputeWindowDays: number;
  maxActiveLoans: number;
  loanPeriodDays: number;
  maxRenewals: number;
  updatedAt: string | null;
}

export interface LibraryPortalFineDisputeDTO {
  id: string;
  fineCode: string;
  loanId: string;
  category: string;
  description: string;
  status: "Pending Review" | "Resolved" | "Rejected";
  raisedByName: string;
  resolutionRemarks: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface LibraryPortalFineDTO {
  id: string;
  fineCode: string;
  loanId: string;
  loanCode: string;
  bookTitle: string;
  author: string;
  isbn: string;
  coverUrl: string | null;
  category: "Late Return" | "Damaged Book" | "Lost Book";
  reason: string;
  calculationLabel: string;
  overdueDays: number;
  chargeableDays: number;
  amountPaise: number;
  paidAmountPaise: number;
  outstandingAmountPaise: number;
  paid: boolean;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  assessedDate: string;
  paymentDate: string | null;
  paymentMethod: string | null;
  paymentRef: string | null;
  timeline: LibraryPortalTimelineDTO[];
  disputes: LibraryPortalFineDisputeDTO[];
}

export interface LibraryPortalDeskSummaryDTO {
  activeLoans: number;
  dueToday: number;
  overdueLoans: number;
  returnedToday: number;
  totalReturned: number;
  recentReturns: LibraryPortalLoanDTO[];
}

export interface LibraryPortalWorkspaceDTO {
  canManageLibrary: boolean; // false for Teacher / Student / Parent (strictly read-only)
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxCoverBytes: number;
    maxFileBytes: number;
  };
  overview: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    newArrivals: number;
  };
  mySummary: {
    activeLoans: number;
    nextDueInDays: number | null;
    overdueLoans: number;
    totalBorrowed: number;
    pendingRequests: number;
    totalFinesPaise: number;
    unpaidFinesPaise: number;
  };
  categories: Array<{
    id: string;
    name: string;
    count: number;
  }>;
  filterOptions: {
    categories: string[];
    languages: string[];
    bookTypes: string[];
    years: number[];
  };
  recentBooks: LibraryPortalBookDTO[];
  books: LibraryPortalBookDTO[];
  booksPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  loans: LibraryPortalLoanDTO[];
  loanCounts: {
    all: number;
    active: number;
    returned: number;
    overdue: number;
    renewed: number;
  };
  loansPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  requests: LibraryPortalRequestDTO[];
  requestCounts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
  };
  requestsPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  fines: LibraryPortalFineDTO[];
  fineCounts: {
    all: number;
    pending: number;
    paid: number;
  };
  fineSummary: {
    totalOutstandingPaise: number;
    paidAmountPaise: number;
    pendingAmountPaise: number;
    overdueBooks: number;
  };
  finesPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  finePolicy: LibraryPortalFinePolicyDTO;
  deskSummary: LibraryPortalDeskSummaryDTO;
}
