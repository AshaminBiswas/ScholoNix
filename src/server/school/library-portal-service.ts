import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import { withLiveCirculationStatus } from "@/modules/library/library-utils";
import type {
  CirculationRecord,
  LibraryBookRecord,
  LibraryBookRequestRecord,
  LibraryFineDisputeRecord,
  LibraryFinePolicyConfig,
} from "@/modules/library/types";
import type {
  LibraryPortalAdminActionInput,
  LibraryPortalQueryInput,
} from "@/modules/library-portal/schemas";
import type {
  LibraryPortalBookDTO,
  LibraryPortalFineDisputeDTO,
  LibraryPortalFineDTO,
  LibraryPortalFinePolicyDTO,
  LibraryPortalLoanDTO,
  LibraryPortalRequestDTO,
  LibraryPortalWorkspaceDTO,
} from "@/modules/library-portal/types";
import { DEFAULT_LIBRARY_FINE_POLICY, libraryStore } from "@/server/school/library-store";
import { buildLibraryAssetUrl, libraryStorage } from "@/server/school/library-storage";
import { parentRepository } from "@/server/school/parent-repository";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { logAuditEvent } from "@/server/security/audit-logger";

export function computeLateFinePaise(
  overdueDays: number,
  policy: LibraryFinePolicyConfig = DEFAULT_LIBRARY_FINE_POLICY,
): { chargeableDays: number; amountPaise: number; capped: boolean } {
  const safeOverdue = Math.max(0, Math.floor(overdueDays));
  const chargeableDays = Math.max(0, safeOverdue - Math.max(0, policy.gracePeriodDays));
  const rawPaise = chargeableDays * Math.max(0, policy.lateFeePerDayPaise);
  const capPaise = Math.max(0, policy.maxLateCapPaise);
  const capped = capPaise > 0 && rawPaise > capPaise;
  const amountPaise = capPaise > 0 ? Math.min(capPaise, rawPaise) : rawPaise;
  return { chargeableDays, amountPaise, capped };
}

const READ_ROLES = new Set([
  "TEACHER",
  "STUDENT",
  "PARENT",
  "GUARDIAN",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "SCHOOL_OWNER",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const MANAGE_ROLES = new Set([
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

export function canReadLibraryPortal(role: string): boolean {
  return READ_ROLES.has(role.trim().toUpperCase());
}

export function canManageLibraryPortal(role: string): boolean {
  return MANAGE_ROLES.has(role.trim().toUpperCase());
}

function assertRead(role: string): void {
  if (!canReadLibraryPortal(role)) {
    throw new AuthorizationError(
      "Forbidden: Library access is restricted to teachers, students, parents, and school administrators.",
    );
  }
}

function assertManage(role: string): void {
  if (!canManageLibraryPortal(role)) {
    throw new AuthorizationError(
      "Forbidden: Teachers, students, and parents have read-only access to the library. Only Librarian / School Admin can modify library records.",
    );
  }
}

function computeDaysUntil(dueDateIso: string, todayIso: string): number {
  const dueMs = Date.parse(`${dueDateIso.slice(0, 10)}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(dueMs) || !Number.isFinite(todayMs)) return 0;
  return Math.round((dueMs - todayMs) / 86_400_000);
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function mapBook(b: LibraryBookRecord): LibraryPortalBookDTO {
  const coverUrl =
    b.coverStorageKey && b.coverStorageProvider
      ? buildLibraryAssetUrl(b.coverStorageKey, b.coverStorageProvider, false)
      : b.coverUrl || null;
  const attachmentUrl =
    b.attachmentStorageKey && b.attachmentStorageProvider
      ? buildLibraryAssetUrl(b.attachmentStorageKey, b.attachmentStorageProvider, true)
      : b.attachmentUrl || null;
  return {
    id: b.id,
    accessionCode: b.accessionCode,
    isbn: b.isbn || "Not Provided",
    title: b.title,
    author: b.author,
    publisher: b.publisher || "—",
    categoryId: b.categoryId,
    category: b.categoryName || "General",
    shelf: b.shelfLocation || "—",
    rack: b.rackLocation || "—",
    year: b.year ?? null,
    edition: b.edition || "Standard Edition",
    language: b.language || "English",
    bookType: b.bookType || "Reference",
    description:
      b.description ||
      `${b.title} by ${b.author}, cataloged under ${b.categoryName || "General"}.`,
    coverUrl,
    attachmentUrl,
    attachmentName: b.attachmentName || null,
    totalCopies: b.totalCopies,
    availableCopies: b.availableCopies,
    issuedCopies: b.issuedCopies,
    reservedCopies: b.reservedCopies ?? 0,
    borrowCount: b.borrowCount ?? b.issuedCopies,
    availability: b.availableCopies > 0 ? "available" : "issued",
    createdAt: b.createdAt,
  };
}

function mapLoan(
  raw: CirculationRecord,
  todayIso: string,
  bookMap: Map<string, LibraryPortalBookDTO>,
  policy: LibraryFinePolicyConfig,
): LibraryPortalLoanDTO {
  const live = withLiveCirculationStatus(raw, todayIso);
  const book = bookMap.get(live.bookId);
  const daysRemaining = live.returnDate ? 0 : Math.max(0, computeDaysUntil(live.dueDate, todayIso));
  const computedFine = computeLateFinePaise(live.overdueDays, policy);
  const fineAmountPaise =
    typeof raw.fineAmountPaise === "number" && raw.fineAmountPaise >= 0
      ? raw.fineAmountPaise
      : computedFine.amountPaise;

  const timeline = [
    { step: "Book Issued", date: formatDateLabel(live.issueDate), done: true },
  ];
  if (raw.renewalStatus && raw.renewalStatus !== "Not Requested") {
    timeline.push({
      step: `Renewal: ${raw.renewalStatus}`,
      date: formatDateLabel(raw.updatedAt),
      done: raw.renewalStatus === "Approved",
    });
  }
  if (live.returnDate) {
    timeline.push({
      step: "Book Returned",
      date: formatDateLabel(live.returnDate),
      done: true,
    });
  } else if (live.overdueDays > 0) {
    timeline.push({
      step: `Overdue (${live.overdueDays} day${live.overdueDays === 1 ? "" : "s"})`,
      date: `Due ${formatDateLabel(live.dueDate)}`,
      done: false,
    });
  }

  return {
    id: live.id,
    loanCode: live.circulationRef,
    bookId: live.bookId,
    title: live.bookTitle,
    author: book?.author || "Library Author",
    category: live.categoryName,
    isbn: book?.isbn || "—",
    coverUrl: book?.coverUrl ?? null,
    memberName: live.memberName,
    issueDate: live.issueDate,
    dueDate: live.dueDate,
    returnDate: live.returnDate,
    status: live.status === "RETURNED" ? "returned" : live.status === "OVERDUE" ? "overdue" : "active",
    daysRemaining,
    overdueDays: live.overdueDays,
    renewalCount: raw.renewalCount ?? 0,
    maxRenewals: raw.maxRenewals ?? policy.maxRenewals,
    renewalStatus: raw.renewalStatus || "Not Requested",
    fineAmountPaise,
    finePaid: Boolean(raw.finePaid),
    timeline,
  };
}

function mapDispute(d: LibraryFineDisputeRecord): LibraryPortalFineDisputeDTO {
  return {
    id: d.id,
    fineCode: d.fineCode,
    loanId: d.loanId,
    category: d.category,
    description: d.description,
    status: d.status,
    raisedByName: d.raisedByName,
    resolutionRemarks: d.resolutionRemarks,
    reviewedByName: d.reviewedByName,
    reviewedAt: d.reviewedAt,
    createdAt: d.createdAt,
  };
}

function addDaysIso(iso: string, days: number): string {
  const ms = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ms)) return iso.slice(0, 10);
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

function formatInrShort(paise: number): string {
  const rupees = paise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

function mapRequest(r: LibraryBookRequestRecord): LibraryPortalRequestDTO {
  return {
    id: r.id,
    requestCode: r.requestCode,
    bookId: r.bookId,
    bookTitle: r.bookTitle,
    author: r.author,
    isbn: r.isbn || "Not Provided",
    category: r.category,
    reason: r.reason,
    priority: r.priority,
    additionalRemarks: r.additionalRemarks || "",
    status: r.status,
    requestedByName: r.requestedByName,
    requestedAt: r.requestedAt,
    reviewedBy: r.reviewedByName,
    reviewedAt: r.reviewedAt,
    reviewRemarks: r.reviewRemarks,
    expectedAvailabilityDate:
      r.expectedAvailabilityDate ||
      (r.status === "approved"
        ? "Available for Collection"
        : r.status === "rejected"
          ? "Not Approved"
          : r.status === "cancelled"
            ? "Cancelled"
            : "Pending Review"),
    coverUrl: r.coverUrl,
    timeline: r.timeline,
  };
}

async function resolveCallerProfileIds(actor: {
  schoolId: string;
  userId: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
}): Promise<{ studentIds: Set<string>; teacherId: string | null }> {
  const upper = actor.role.toUpperCase();
  const email = (actor.userEmail || "").trim().toLowerCase();
  const phone = (actor.userPhone || "").trim();

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const ids = new Set(
      (snap?.students ?? [])
        .filter(
          (s) =>
            (email && s.email && s.email.trim().toLowerCase() === email) ||
            (phone && s.phone && s.phone.trim() === phone),
        )
        .map((s) => s.id),
    );
    return { studentIds: ids, teacherId: null };
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (email && g.email && g.email.trim().toLowerCase() === email) ||
        (phone && g.phone && g.phone.trim() === phone),
    );
    const ids = new Set<string>(guardian?.wards.map((w) => w.studentId) ?? []);
    if (ids.size === 0) {
      for (const s of studentSnap?.students ?? []) {
        if (
          (email && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === email) ||
          (phone && s.guardianPhone && s.guardianPhone.trim() === phone)
        ) {
          ids.add(s.id);
        }
      }
    }
    return { studentIds: ids, teacherId: null };
  }

  if (upper === "TEACHER") {
    const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
    const t = snap?.teachers.find(
      (item) =>
        item.userId === actor.userId ||
        (email && item.email && item.email.trim().toLowerCase() === email) ||
        (phone && item.phone && item.phone.trim() === phone),
    );
    return { studentIds: new Set<string>(), teacherId: t?.id ?? null };
  }

  return { studentIds: new Set<string>(), teacherId: null };
}

export const libraryPortalService = {
  async getWorkspace(
    actor: {
      schoolId: string;
      userId: string;
      userName: string;
      userEmail?: string | null;
      userPhone?: string | null;
      role: string;
    },
    query: LibraryPortalQueryInput,
  ): Promise<LibraryPortalWorkspaceDTO> {
    assertRead(actor.role);
    const canManage = canManageLibraryPortal(actor.role);
    const todayIso = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgoMs = Date.now() - 30 * 86_400_000;

    const state = await libraryStore.getState(actor.schoolId);
    const finePolicy: LibraryPortalFinePolicyDTO = {
      lateFeePerDayPaise: state.finePolicy.lateFeePerDayPaise,
      gracePeriodDays: state.finePolicy.gracePeriodDays,
      maxLateCapPaise: state.finePolicy.maxLateCapPaise,
      paymentDueDays: state.finePolicy.paymentDueDays,
      disputeWindowDays: state.finePolicy.disputeWindowDays,
      maxActiveLoans: state.finePolicy.maxActiveLoans,
      loanPeriodDays: state.finePolicy.loanPeriodDays,
      maxRenewals: state.finePolicy.maxRenewals,
      updatedAt: state.finePolicy.updatedAt ?? null,
    };
    const allBooks = state.books.map(mapBook);
    const bookMap = new Map(allBooks.map((b) => [b.id, b]));

    const overview = {
      totalTitles: allBooks.length,
      totalCopies: allBooks.reduce((s, b) => s + b.totalCopies, 0),
      availableCopies: allBooks.reduce((s, b) => s + b.availableCopies, 0),
      issuedCopies: allBooks.reduce((s, b) => s + b.issuedCopies, 0),
      newArrivals: allBooks.filter((b) => {
        const ts = Date.parse(b.createdAt);
        return Number.isFinite(ts) && ts >= thirtyDaysAgoMs;
      }).length,
    };

    const catCount = new Map<string, number>();
    const langSet = new Set<string>();
    const typeSet = new Set<string>();
    const yearSet = new Set<number>();
    for (const b of allBooks) {
      catCount.set(b.category, (catCount.get(b.category) ?? 0) + 1);
      if (b.language) langSet.add(b.language);
      if (b.bookType) typeSet.add(b.bookType);
      if (b.year) yearSet.add(b.year);
    }

    const categories = state.categories.map((c) => ({
      id: c.id,
      name: c.name,
      count: catCount.get(c.name) ?? 0,
    }));

    const recentBooks = [...allBooks]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4);

    // Filter books
    const q = query.search.trim().toLowerCase();
    const filteredBooks = allBooks.filter((b) => {
      if (query.category !== "All Books" && b.category.toLowerCase() !== query.category.toLowerCase()) {
        return false;
      }
      if (query.availability !== "all" && b.availability !== query.availability) return false;
      if (query.language !== "all" && b.language.toLowerCase() !== query.language.toLowerCase()) {
        return false;
      }
      if (query.bookType !== "all" && b.bookType.toLowerCase() !== query.bookType.toLowerCase()) {
        return false;
      }
      if (query.year !== "all" && String(b.year ?? "") !== query.year) return false;
      if (q) {
        const hay = `${b.title} ${b.author} ${b.isbn} ${b.category} ${b.accessionCode} ${b.publisher}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filteredBooks.sort((a, b) => {
      switch (query.sort) {
        case "title_asc":
          return a.title.localeCompare(b.title);
        case "title_desc":
          return b.title.localeCompare(a.title);
        case "author_asc":
          return a.author.localeCompare(b.author);
        case "year_desc":
          return (b.year ?? 0) - (a.year ?? 0);
        case "year_asc":
          return (a.year ?? 9999) - (b.year ?? 9999);
        case "most_borrowed":
          return b.borrowCount - a.borrowCount;
        case "most_available":
          return b.availableCopies - a.availableCopies;
        case "recent":
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });

    const booksTotal = filteredBooks.length;
    const booksTotalPages = Math.max(1, Math.ceil(booksTotal / query.pageSize));
    const booksPage = Math.min(query.page, booksTotalPages);
    const books = filteredBooks.slice((booksPage - 1) * query.pageSize, booksPage * query.pageSize);

    // Scope loans & requests to caller for non-admin roles
    let visibleCirculations = state.circulations;
    let visibleRequests = state.requests;
    if (!canManage) {
      const own = await resolveCallerProfileIds(actor);
      const allowedStudentIds =
        query.studentId && own.studentIds.has(query.studentId)
          ? new Set([query.studentId])
          : own.studentIds;
      const ownMemberIds = new Set(
        state.members
          .filter((m) => {
            if (actor.role.toUpperCase() === "TEACHER") {
              return (
                (own.teacherId && m.linkedProfileId === own.teacherId) ||
                m.memberName.trim().toLowerCase() === actor.userName.trim().toLowerCase()
              );
            }
            return Boolean(m.linkedProfileId && allowedStudentIds.has(m.linkedProfileId));
          })
          .map((m) => m.id),
      );
      visibleCirculations = state.circulations.filter((c) => ownMemberIds.has(c.memberId));
      visibleRequests = state.requests.filter(
        (r) =>
          r.requestedByUserId === actor.userId ||
          Boolean(r.linkedProfileId && allowedStudentIds.has(r.linkedProfileId)),
      );
    }

    const rawCircById = new Map(visibleCirculations.map((c) => [c.id, c]));
    const mappedLoans = visibleCirculations.map((c) => mapLoan(c, todayIso, bookMap, state.finePolicy));
    const loanCounts = {
      all: mappedLoans.length,
      active: mappedLoans.filter((l) => l.status === "active").length,
      returned: mappedLoans.filter((l) => l.status === "returned").length,
      overdue: mappedLoans.filter((l) => l.status === "overdue").length,
      renewed: mappedLoans.filter((l) => l.renewalCount > 0).length,
    };

    const loanQ = query.loanSearch.trim().toLowerCase();
    const filteredLoans = mappedLoans.filter((l) => {
      if (query.loanTab === "renewed" && l.renewalCount <= 0) return false;
      if (query.loanTab !== "all" && query.loanTab !== "renewed" && l.status !== query.loanTab) {
        return false;
      }
      if (loanQ) {
        const hay = `${l.title} ${l.author} ${l.isbn} ${l.loanCode} ${l.memberName} ${l.category}`.toLowerCase();
        if (!hay.includes(loanQ)) return false;
      }
      return true;
    });
    filteredLoans.sort((a, b) => {
      switch (query.loanSort) {
        case "due_desc":
          return b.dueDate.localeCompare(a.dueDate);
        case "recent":
          return b.issueDate.localeCompare(a.issueDate);
        case "oldest":
          return a.issueDate.localeCompare(b.issueDate);
        case "title_asc":
          return a.title.localeCompare(b.title);
        case "title_desc":
          return b.title.localeCompare(a.title);
        case "returned_recent":
          return (b.returnDate || "").localeCompare(a.returnDate || "");
        case "due_asc":
        default:
          return a.dueDate.localeCompare(b.dueDate);
      }
    });

    const loansTotal = filteredLoans.length;
    const loansTotalPages = Math.max(1, Math.ceil(loansTotal / query.pageSize));
    const loansPage = Math.min(query.page, loansTotalPages);
    const loans = filteredLoans.slice((loansPage - 1) * query.pageSize, loansPage * query.pageSize);

    const mappedRequests = visibleRequests.map(mapRequest);
    const requestCounts = {
      all: mappedRequests.length,
      pending: mappedRequests.filter((r) => r.status === "pending").length,
      approved: mappedRequests.filter((r) => r.status === "approved").length,
      rejected: mappedRequests.filter((r) => r.status === "rejected").length,
      cancelled: mappedRequests.filter((r) => r.status === "cancelled").length,
    };
    const filteredRequests = mappedRequests.filter((r) =>
      query.requestStatus === "all" ? true : r.status === query.requestStatus,
    );
    const requestsTotal = filteredRequests.length;
    const requestsTotalPages = Math.max(1, Math.ceil(requestsTotal / query.pageSize));
    const requestsPage = Math.min(query.page, requestsTotalPages);
    const requests = filteredRequests.slice(
      (requestsPage - 1) * query.pageSize,
      requestsPage * query.pageSize,
    );

    const disputesByLoan = new Map<string, LibraryPortalFineDisputeDTO[]>();
    for (const d of state.fineDisputes) {
      const list = disputesByLoan.get(d.loanId) ?? [];
      list.push(mapDispute(d));
      disputesByLoan.set(d.loanId, list);
    }

    const allFines: LibraryPortalFineDTO[] = mappedLoans
      .filter((l) => l.fineAmountPaise > 0)
      .map((l, idx) => {
        const raw = rawCircById.get(l.id);
        const category = raw?.fineCategory ?? "Late Return";
        const { chargeableDays, capped } = computeLateFinePaise(l.overdueDays, state.finePolicy);
        const paidAmountPaise = l.finePaid
          ? raw?.finePaidAmountPaise ?? l.fineAmountPaise
          : Math.min(l.fineAmountPaise, Math.max(0, raw?.finePaidAmountPaise ?? 0));
        const outstandingAmountPaise = Math.max(0, l.fineAmountPaise - paidAmountPaise);
        const isPaid = outstandingAmountPaise === 0;
        const assessedDate = raw?.fineAssessedDate || l.returnDate || todayIso;
        const paymentDueDate = addDaysIso(assessedDate, state.finePolicy.paymentDueDays);
        const fineCode = `FN-${String(201 + idx).padStart(3, "0")}`;
        const rateLabel = `${formatInrShort(state.finePolicy.lateFeePerDayPaise)}/day`;
        const calculationLabel =
          category === "Late Return"
            ? `${l.overdueDays} day(s) overdue minus ${state.finePolicy.gracePeriodDays}d grace = ${chargeableDays} chargeable day(s) at ${rateLabel}${capped ? ` (capped at ${formatInrShort(state.finePolicy.maxLateCapPaise)})` : ""}`
            : raw?.fineRemarks || `${category} assessed by librarian`;

        const timeline = [
          { step: "Fine Generated", date: formatDateLabel(assessedDate), done: true },
          { step: "Fine Assessed", date: formatDateLabel(assessedDate), done: true },
          {
            step: "Payment Due",
            date: formatDateLabel(paymentDueDate),
            done: isPaid,
          },
          isPaid
            ? {
                step: "Payment Completed",
                date: formatDateLabel(raw?.finePaymentDate || assessedDate),
                done: true,
              }
            : {
                step: "Payment Pending",
                date: `Due by ${formatDateLabel(paymentDueDate)}`,
                done: false,
              },
        ];

        return {
          id: `fine-${l.id}`,
          fineCode,
          loanId: l.id,
          loanCode: l.loanCode,
          bookTitle: l.title,
          author: l.author,
          isbn: l.isbn,
          coverUrl: l.coverUrl,
          category,
          reason:
            category === "Late Return"
              ? `Overdue by ${l.overdueDays} day(s)`
              : raw?.fineRemarks || category,
          calculationLabel,
          overdueDays: l.overdueDays,
          chargeableDays,
          amountPaise: l.fineAmountPaise,
          paidAmountPaise,
          outstandingAmountPaise,
          paid: isPaid,
          issueDate: l.issueDate,
          dueDate: l.dueDate,
          returnDate: l.returnDate,
          assessedDate,
          paymentDate: raw?.finePaymentDate ?? (isPaid ? assessedDate : null),
          paymentMethod: raw?.finePaymentMethod ?? (isPaid ? "Library Counter" : null),
          paymentRef: raw?.finePaymentRef ?? null,
          timeline,
          disputes: disputesByLoan.get(l.id) ?? [],
        };
      });

    const fineCounts = {
      all: allFines.length,
      pending: allFines.filter((f) => !f.paid).length,
      paid: allFines.filter((f) => f.paid).length,
    };

    const fineSummary = {
      totalOutstandingPaise: allFines.reduce((s, f) => s + f.outstandingAmountPaise, 0),
      paidAmountPaise: allFines.reduce((s, f) => s + f.paidAmountPaise, 0),
      pendingAmountPaise: allFines
        .filter((f) => !f.paid)
        .reduce((s, f) => s + f.outstandingAmountPaise, 0),
      overdueBooks: loanCounts.overdue,
    };

    const fineQ = query.fineSearch.trim().toLowerCase();
    const filteredFines = allFines.filter((f) => {
      if (query.fineTab === "pending" && f.paid) return false;
      if (query.fineTab === "paid" && !f.paid) return false;
      if (query.fineCategory !== "all" && f.category !== query.fineCategory) return false;
      if (fineQ) {
        const hay = `${f.bookTitle} ${f.author} ${f.fineCode} ${f.loanCode} ${f.paymentRef || ""} ${f.category}`.toLowerCase();
        if (!hay.includes(fineQ)) return false;
      }
      return true;
    });
    filteredFines.sort((a, b) => {
      switch (query.fineSort) {
        case "oldest":
          return a.assessedDate.localeCompare(b.assessedDate);
        case "highest":
          return b.amountPaise - a.amountPaise;
        case "lowest":
          return a.amountPaise - b.amountPaise;
        case "recent":
        default:
          return b.assessedDate.localeCompare(a.assessedDate);
      }
    });

    const finesTotal = filteredFines.length;
    const finesTotalPages = Math.max(1, Math.ceil(finesTotal / query.pageSize));
    const finesPage = Math.min(query.page, finesTotalPages);
    const fines = filteredFines.slice((finesPage - 1) * query.pageSize, finesPage * query.pageSize);

    const activeLoansList = mappedLoans.filter((l) => l.status === "active" || l.status === "overdue");
    const nextDueInDays =
      activeLoansList.length > 0
        ? Math.min(...activeLoansList.map((l) => l.daysRemaining))
        : null;

    const deskSummary = {
      activeLoans: loanCounts.active + loanCounts.overdue,
      dueToday: mappedLoans.filter((l) => l.status === "active" && l.dueDate.slice(0, 10) === todayIso).length,
      overdueLoans: loanCounts.overdue,
      returnedToday: mappedLoans.filter((l) => l.returnDate && l.returnDate.slice(0, 10) === todayIso).length,
      totalReturned: loanCounts.returned,
      recentReturns: mappedLoans
        .filter((l) => l.status === "returned")
        .sort((a, b) => (b.returnDate || "").localeCompare(a.returnDate || ""))
        .slice(0, 5),
    };

    return {
      canManageLibrary: canManage,
      viewerRole: actor.role,
      storage: libraryStorage.getStorageInfo(),
      overview,
      mySummary: {
        activeLoans: loanCounts.active + loanCounts.overdue,
        nextDueInDays,
        overdueLoans: loanCounts.overdue,
        totalBorrowed: loanCounts.all,
        pendingRequests: requestCounts.pending,
        totalFinesPaise: allFines.reduce((s, f) => s + f.amountPaise, 0),
        unpaidFinesPaise: fineSummary.totalOutstandingPaise,
      },
      categories,
      filterOptions: {
        categories: Array.from(new Set(allBooks.map((b) => b.category))).sort(),
        languages: Array.from(langSet).sort(),
        bookTypes: Array.from(typeSet).sort(),
        years: Array.from(yearSet).sort((a, b) => b - a),
      },
      recentBooks,
      books,
      booksPagination: {
        page: booksPage,
        pageSize: query.pageSize,
        total: booksTotal,
        totalPages: booksTotalPages,
      },
      loans,
      loanCounts,
      loansPagination: {
        page: loansPage,
        pageSize: query.pageSize,
        total: loansTotal,
        totalPages: loansTotalPages,
      },
      requests,
      requestCounts,
      requestsPagination: {
        page: requestsPage,
        pageSize: query.pageSize,
        total: requestsTotal,
        totalPages: requestsTotalPages,
      },
      fines,
      fineCounts,
      fineSummary,
      finesPagination: {
        page: finesPage,
        pageSize: query.pageSize,
        total: finesTotal,
        totalPages: finesTotalPages,
      },
      finePolicy,
      deskSummary,
    };
  },

  async applyAdminAction(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    input: LibraryPortalAdminActionInput,
  ) {
    assertManage(actor.role);
    const nowIso = new Date().toISOString();

    if (input.action === "UPSERT_BOOK_META") {
      let updatedBook: LibraryBookRecord | null = null;
      await libraryStore.saveState(actor.schoolId, (current) => {
        const idx = current.books.findIndex((b) => b.id === input.bookId);
        if (idx < 0) {
          throw new NotFoundError("Book not found in school library.");
        }
        const prev = current.books[idx]!;
        const next: LibraryBookRecord = {
          ...prev,
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.year !== undefined ? { year: input.year } : {}),
          ...(input.edition !== undefined ? { edition: input.edition } : {}),
          ...(input.language !== undefined ? { language: input.language } : {}),
          ...(input.bookType !== undefined ? { bookType: input.bookType } : {}),
          ...(input.rackLocation !== undefined ? { rackLocation: input.rackLocation } : {}),
          ...(input.shelfLocation !== undefined ? { shelfLocation: input.shelfLocation } : {}),
          ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl } : {}),
          updatedAt: nowIso,
        };
        updatedBook = next;
        const books = [...current.books];
        books[idx] = next;
        return { ...current, books };
      });
      return { book: updatedBook ? mapBook(updatedBook) : null };
    }

    if (input.action === "CREATE_REQUEST") {
      let createdReq: LibraryBookRequestRecord | null = null;
      await libraryStore.saveState(actor.schoolId, (current) => {
        const seq = current.nextRequestSeq || 1;
        const linkedBook = input.bookId
          ? current.books.find((b) => b.id === input.bookId) ?? null
          : null;
        const rec: LibraryBookRequestRecord = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          requestCode: `REQ-${String(seq).padStart(3, "0")}`,
          bookId: linkedBook?.id ?? null,
          bookTitle: input.bookTitle,
          author: input.author,
          isbn: input.isbn ?? linkedBook?.isbn ?? null,
          category: input.category,
          reason: input.reason,
          priority: input.priority,
          additionalRemarks: input.additionalRemarks ?? null,
          status: "pending",
          requestedByUserId: input.requestedForUserId || actor.userId,
          requestedByName: input.requestedForName || actor.userName,
          requestedByRole: actor.role,
          linkedProfileId: null,
          requestedAt: nowIso.slice(0, 10),
          reviewedByName: null,
          reviewedAt: null,
          reviewRemarks: null,
          expectedAvailabilityDate: null,
          coverUrl: linkedBook?.coverUrl ?? null,
          timeline: [
            { step: "Request Submitted", date: formatDateLabel(nowIso), done: true },
            { step: "Under Review", date: "Pending librarian review", done: false },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        createdReq = rec;
        return {
          ...current,
          nextRequestSeq: seq + 1,
          requests: [rec, ...current.requests],
        };
      });
      return { request: createdReq ? mapRequest(createdReq) : null };
    }

    if (input.action === "UPDATE_FINE_POLICY") {
      let updatedPolicy: LibraryFinePolicyConfig = { ...DEFAULT_LIBRARY_FINE_POLICY };
      await libraryStore.saveState(actor.schoolId, (current) => {
        updatedPolicy = {
          ...current.finePolicy,
          ...(input.lateFeePerDayPaise !== undefined
            ? { lateFeePerDayPaise: input.lateFeePerDayPaise }
            : {}),
          ...(input.gracePeriodDays !== undefined ? { gracePeriodDays: input.gracePeriodDays } : {}),
          ...(input.maxLateCapPaise !== undefined ? { maxLateCapPaise: input.maxLateCapPaise } : {}),
          ...(input.paymentDueDays !== undefined ? { paymentDueDays: input.paymentDueDays } : {}),
          ...(input.disputeWindowDays !== undefined
            ? { disputeWindowDays: input.disputeWindowDays }
            : {}),
          ...(input.maxActiveLoans !== undefined ? { maxActiveLoans: input.maxActiveLoans } : {}),
          ...(input.loanPeriodDays !== undefined ? { loanPeriodDays: input.loanPeriodDays } : {}),
          ...(input.maxRenewals !== undefined ? { maxRenewals: input.maxRenewals } : {}),
          updatedAt: nowIso,
        };
        return { ...current, finePolicy: updatedPolicy };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "library_portal.fine_policy_updated",
        entityType: "library_fine_policy",
        entityId: actor.schoolId,
        details: { ...updatedPolicy },
      }).catch(() => undefined);
      return { finePolicy: updatedPolicy };
    }

    if (input.action === "RECORD_FINE_PAYMENT") {
      let updatedLoan: CirculationRecord | null = null;
      await libraryStore.saveState(actor.schoolId, (current) => {
        const idx = current.circulations.findIndex((c) => c.id === input.loanId);
        if (idx < 0) {
          throw new NotFoundError("Circulation record not found.");
        }
        const prev = current.circulations[idx]!;
        const live = withLiveCirculationStatus(prev, nowIso.slice(0, 10));
        const assessed =
          typeof prev.fineAmountPaise === "number" && prev.fineAmountPaise >= 0
            ? prev.fineAmountPaise
            : computeLateFinePaise(live.overdueDays, current.finePolicy).amountPaise;
        const nextPaid = Math.min(assessed, (prev.finePaidAmountPaise ?? 0) + input.paidAmountPaise);
        const next: CirculationRecord = {
          ...prev,
          fineAmountPaise: assessed,
          finePaidAmountPaise: nextPaid,
          finePaid: nextPaid >= assessed,
          finePaymentMethod: input.paymentMethod,
          finePaymentRef: input.paymentRef,
          finePaymentDate: input.paymentDate || nowIso.slice(0, 10),
          fineAssessedDate: prev.fineAssessedDate || nowIso.slice(0, 10),
          updatedAt: nowIso,
        };
        updatedLoan = next;
        const circulations = [...current.circulations];
        circulations[idx] = next;
        return { ...current, circulations };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "library_portal.fine_payment_recorded",
        entityType: "library_circulation",
        entityId: input.loanId,
        details: {
          paidAmountPaise: input.paidAmountPaise,
          paymentMethod: input.paymentMethod,
          paymentRef: input.paymentRef,
        },
      }).catch(() => undefined);
      return {
        loanId: input.loanId,
        finePaid: Boolean((updatedLoan as CirculationRecord | null)?.finePaid),
        finePaidAmountPaise: (updatedLoan as CirculationRecord | null)?.finePaidAmountPaise ?? 0,
      };
    }

    if (input.action === "REVIEW_DISPUTE") {
      let updatedDispute: LibraryFineDisputeRecord | null = null;
      await libraryStore.saveState(actor.schoolId, (current) => {
        const idx = current.fineDisputes.findIndex((d) => d.id === input.disputeId);
        if (idx < 0) {
          throw new NotFoundError("Library fine dispute not found.");
        }
        const prev = current.fineDisputes[idx]!;
        const next: LibraryFineDisputeRecord = {
          ...prev,
          status: input.status,
          resolutionRemarks: input.resolutionRemarks ?? prev.resolutionRemarks,
          reviewedByName: actor.userName,
          reviewedAt: nowIso.slice(0, 10),
          updatedAt: nowIso,
        };
        updatedDispute = next;
        const fineDisputes = [...current.fineDisputes];
        fineDisputes[idx] = next;
        return { ...current, fineDisputes };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "library_portal.fine_dispute_reviewed",
        entityType: "library_fine_dispute",
        entityId: input.disputeId,
        details: { status: input.status },
      }).catch(() => undefined);
      return { dispute: updatedDispute ? mapDispute(updatedDispute) : null };
    }

    // REVIEW_REQUEST
    let reviewedReq: LibraryBookRequestRecord | null = null;
    await libraryStore.saveState(actor.schoolId, (current) => {
      const idx = current.requests.findIndex((r) => r.id === input.requestId);
      if (idx < 0) {
        throw new NotFoundError("Library book request not found.");
      }
      const prev = current.requests[idx]!;
      const stepLabel =
        input.decision === "approved"
          ? "Approved"
          : input.decision === "rejected"
            ? "Rejected"
            : "Cancelled";
      const next: LibraryBookRequestRecord = {
        ...prev,
        status: input.decision,
        reviewedByName: actor.userName,
        reviewedAt: nowIso.slice(0, 10),
        reviewRemarks: input.remarks ?? prev.reviewRemarks,
        expectedAvailabilityDate:
          input.expectedAvailabilityDate ??
          (input.decision === "approved" ? "Available for Collection" : prev.expectedAvailabilityDate),
        timeline: [
          ...prev.timeline,
          { step: stepLabel, date: formatDateLabel(nowIso), done: true },
        ],
        updatedAt: nowIso,
      };
      reviewedReq = next;
      const requests = [...current.requests];
      requests[idx] = next;
      return { ...current, requests };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: `library_portal.request_${input.decision}`,
      entityType: "library_book_request",
      entityId: input.requestId,
      details: { decision: input.decision },
    }).catch(() => undefined);

    return { request: reviewedReq ? mapRequest(reviewedReq) : null };
  },

  async uploadBookAsset(
    actor: { schoolId: string; userId: string; role: string },
    params: {
      bookId: string;
      kind: "cover" | "file";
      fileName: string;
      mimeType: string;
      buffer: Buffer;
    },
  ) {
    assertManage(actor.role);
    const state = await libraryStore.getState(actor.schoolId);
    if (!state.books.some((b) => b.id === params.bookId)) {
      throw new NotFoundError("Book not found in your school library.");
    }

    const uploaded = await libraryStorage.uploadFile({
      schoolId: actor.schoolId,
      bookId: params.bookId,
      kind: params.kind,
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
    });

    await libraryStore.saveState(actor.schoolId, (current) => {
      const idx = current.books.findIndex((b) => b.id === params.bookId);
      if (idx < 0) return current;
      const prev = current.books[idx]!;
      const next: LibraryBookRecord =
        params.kind === "cover"
          ? {
              ...prev,
              coverUrl: uploaded.previewUrl,
              coverStorageKey: uploaded.storageKey,
              coverStorageProvider: uploaded.storageProvider,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...prev,
              attachmentUrl: uploaded.downloadUrl,
              attachmentName: uploaded.fileName,
              attachmentStorageKey: uploaded.storageKey,
              attachmentStorageProvider: uploaded.storageProvider,
              updatedAt: new Date().toISOString(),
            };
      const books = [...current.books];
      books[idx] = next;
      return { ...current, books };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action:
        params.kind === "cover"
          ? "library_portal.cover_uploaded"
          : "library_portal.file_uploaded",
      entityType: "library_book",
      entityId: params.bookId,
      details: {
        kind: params.kind,
        storageProvider: uploaded.storageProvider,
        fileName: uploaded.fileName,
      },
    }).catch(() => undefined);

    return uploaded;
  },

  async readBookAsset(
    actor: { schoolId: string; role: string },
    params: { key: string; provider?: string | null },
  ) {
    assertRead(actor.role);
    return libraryStorage.readFile({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
