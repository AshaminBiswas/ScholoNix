"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  Filter,
  FolderPlus,
  GraduationCap,
  Layers,
  LibraryBig,
  Plus,
  RotateCcw,
  Search,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from "lucide-react";
import { LIBRARY_MEMBER_TYPES, RETURN_CONDITIONS } from "@/modules/library/schemas";
import type {
  BookCategoryRecord,
  CirculationRecord,
  CirculationStatus,
  LibraryBookRecord,
  LibraryMemberType,
  LibraryWorkspaceSnapshot,
  ReturnCondition,
} from "@/modules/library/types";

const CARD =
  "rounded-2xl border border-[#E8ECF4] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#EDF1F7] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

export type LibraryTab =
  | "dashboard"
  | "catalogue"
  | "categories"
  | "members"
  | "issue-return"
  | "register";

const VALID_TABS = new Set<LibraryTab>([
  "dashboard",
  "catalogue",
  "categories",
  "members",
  "issue-return",
  "register",
]);

function normalizeTab(tab?: string | null): LibraryTab {
  if (tab && VALID_TABS.has(tab as LibraryTab)) {
    return tab as LibraryTab;
  }
  return "dashboard";
}

const CIRC_BADGE: Record<CirculationStatus, string> = {
  ISSUED: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  OVERDUE: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  RETURNED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
};

const COVER_PALETTES = [
  "from-indigo-600 via-blue-600 to-sky-500",
  "from-emerald-600 via-teal-600 to-cyan-500",
  "from-rose-700 via-red-600 to-amber-500",
  "from-amber-700 via-orange-600 to-yellow-500",
  "from-violet-600 via-purple-600 to-indigo-500",
  "from-cyan-700 via-sky-600 to-blue-500",
];

function defaultDueDateIso(): string {
  const dt = new Date(Date.now() + 14 * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function inferClassLevel(book: LibraryBookRecord): string {
  const haystack = `${book.title} ${book.shelfLocation ?? ""}`;
  const match = haystack.match(/Class\s+(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/i);
  if (match) return `Class ${match[1]!.toUpperCase()}`;
  return "All Classes";
}

export function LibraryWorkspace({
  initialWorkspace,
  planTier,
  initialTab,
}: {
  initialWorkspace: LibraryWorkspaceSnapshot;
  planTier: string;
  initialTab?: string;
}) {
  const [workspace, setWorkspace] = useState<LibraryWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<LibraryTab>(() => normalizeTab(initialTab));
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [classLevelFilter, setClassLevelFilter] = useState("ALL");
  const [availabilityFilter, setAvailabilityFilter] = useState("ALL");
  const [languageFilter, setLanguageFilter] = useState("ALL");
  const [registerFilter, setRegisterFilter] = useState<"ALL" | CirculationStatus>("ALL");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberTypeFilter, setMemberTypeFilter] = useState<"ALL" | LibraryMemberType>("ALL");
  const [memberClassFilter, setMemberClassFilter] = useState("ALL");
  const [memberSectionFilter, setMemberSectionFilter] = useState("ALL");
  const [memberStatusFilter, setMemberStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(
    initialWorkspace.members[0]?.id ?? null,
  );
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberRowsPerPage, setMemberRowsPerPage] = useState(10);
  const [memberPage, setMemberPage] = useState(1);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showImportMembersModal, setShowImportMembersModal] = useState(false);
  const [importMembersCsvText, setImportMembersCsvText] = useState(
    "memberType,memberName,memberCode,departmentOrClass,maxBooksAllowed\n",
  );
  const [returnCirculationId, setReturnCirculationId] = useState(
    initialWorkspace.circulations.find((c) => c.status !== "RETURNED")?.id ?? "",
  );
  const [returnFormCondition, setReturnFormCondition] = useState<ReturnCondition>("GOOD");
  const [txnSearch, setTxnSearch] = useState("");
  const [txnStatusFilter, setTxnStatusFilter] = useState<"ALL" | CirculationStatus>("ALL");
  const [selectedTxnIds, setSelectedTxnIds] = useState<string[]>([]);
  const [txnRowsPerPage, setTxnRowsPerPage] = useState(10);
  const [txnPage, setTxnPage] = useState(1);
  const [lookupMode, setLookupMode] = useState<"MEMBER" | "BOOK">("MEMBER");
  const [lookupQuery, setLookupQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Pagination & selection for Book Catalogue
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [recentCarouselOffset, setRecentCarouselOffset] = useState(0);
  const [inspectedBook, setInspectedBook] = useState<LibraryBookRecord | null>(null);
  const [showBookModal, setShowBookModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importCsvText, setImportCsvText] = useState(
    "title,author,isbn,categoryCode,shelfLocation,totalCopies\n",
  );
  const [showBulkCategoryModal, setShowBulkCategoryModal] = useState(false);
  const [bulkCategoryId, setBulkCategoryId] = useState(initialWorkspace.categories[0]?.id ?? "");

  // Category form
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Book form
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [bookIsbn, setBookIsbn] = useState("");
  const [bookCategoryId, setBookCategoryId] = useState(initialWorkspace.categories[0]?.id ?? "");
  const [bookShelf, setBookShelf] = useState("");
  const [bookCopies, setBookCopies] = useState("5");

  // Register member form
  const [memberType, setMemberType] = useState<LibraryMemberType>("STUDENT");
  const [linkedProfileId, setLinkedProfileId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [manualMemberName, setManualMemberName] = useState("");
  const [manualDepartment, setManualDepartment] = useState("Administration");
  const [maxBooksAllowed, setMaxBooksAllowed] = useState("3");

  // Issue book form
  const [issueBookId, setIssueBookId] = useState(
    initialWorkspace.books.find((b) => b.availableCopies > 0)?.id ??
      initialWorkspace.books[0]?.id ??
      "",
  );
  const [issueMemberId, setIssueMemberId] = useState(
    initialWorkspace.members.find((m) => m.status === "ACTIVE")?.id ??
      initialWorkspace.members[0]?.id ??
      "",
  );
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(defaultDueDateIso);
  const [issueRemarks, setIssueRemarks] = useState("");
  const [returnConditions] = useState<Record<string, ReturnCondition>>({});

  useEffect(() => {
    setActiveTab(normalizeTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ nav?: string; value?: string }>;
      if (custom.detail?.nav === "library") {
        setActiveTab(normalizeTab(custom.detail.value));
      }
    };
    window.addEventListener("scholonix:workspace-tab", handler);
    return () => window.removeEventListener("scholonix:workspace-tab", handler);
  }, []);

  async function refreshWorkspace() {
    const res = await fetch("/api/school/library", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      setWorkspace(json.workspace as LibraryWorkspaceSnapshot);
    }
  }

  async function runAction(payload: Record<string, unknown>, okMessage: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Operation failed." });
        return false;
      }
      await refreshWorkspace();
      setFeedback({ ok: true, text: okMessage });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error communicating with library service." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleTabChange(next: LibraryTab) {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "dashboard") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", next);
      }
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.books.filter((book) => {
      if (categoryFilter !== "ALL" && book.categoryId !== categoryFilter) return false;
      if (classLevelFilter !== "ALL" && inferClassLevel(book) !== classLevelFilter) return false;
      if (availabilityFilter === "AVAILABLE" && book.availableCopies <= 0) return false;
      if (
        availabilityFilter === "LOW_STOCK" &&
        (book.availableCopies <= 0 || book.availableCopies > 3)
      ) {
        return false;
      }
      if (availabilityFilter === "OUT_OF_STOCK" && book.availableCopies > 0) return false;
      if (languageFilter !== "ALL") {
        const isHindi = /hindi|sahitya|vyakaran/i.test(`${book.title} ${book.categoryName}`);
        if (languageFilter === "HINDI" && !isHindi) return false;
        if (languageFilter === "ENGLISH" && isHindi) return false;
      }
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        (book.isbn ?? "").toLowerCase().includes(q) ||
        book.categoryName.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.books,
    searchQuery,
    categoryFilter,
    classLevelFilter,
    availabilityFilter,
    languageFilter,
  ]);

  const totalBookPages = Math.max(1, Math.ceil(filteredBooks.length / rowsPerPage));
  const safePage = Math.min(page, totalBookPages);
  const paginatedBooks = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredBooks.slice(start, start + rowsPerPage);
  }, [filteredBooks, safePage, rowsPerPage]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return workspace.members.filter((m) => {
      if (memberTypeFilter !== "ALL" && m.memberType !== memberTypeFilter) return false;
      if (memberStatusFilter !== "ALL" && m.status !== memberStatusFilter) return false;
      if (
        memberClassFilter !== "ALL" &&
        !m.departmentOrClass.toLowerCase().includes(memberClassFilter.toLowerCase())
      ) {
        return false;
      }
      if (
        memberSectionFilter !== "ALL" &&
        !m.departmentOrClass.toLowerCase().includes(` ${memberSectionFilter.toLowerCase()}`) &&
        !m.departmentOrClass.toLowerCase().includes(`- ${memberSectionFilter.toLowerCase()}`)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.memberName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        m.cardNumber.toLowerCase().includes(q) ||
        m.departmentOrClass.toLowerCase().includes(q) ||
        m.memberType.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.members,
    memberSearch,
    memberTypeFilter,
    memberClassFilter,
    memberSectionFilter,
    memberStatusFilter,
  ]);

  const totalMemberPages = Math.max(1, Math.ceil(filteredMembers.length / memberRowsPerPage));
  const safeMemberPage = Math.min(memberPage, totalMemberPages);
  const paginatedMembers = useMemo(() => {
    const start = (safeMemberPage - 1) * memberRowsPerPage;
    return filteredMembers.slice(start, start + memberRowsPerPage);
  }, [filteredMembers, safeMemberPage, memberRowsPerPage]);

  const inspectedMember = useMemo(
    () =>
      filteredMembers.find((m) => m.id === selectedMemberId) ??
      filteredMembers[0] ??
      workspace.members[0] ??
      null,
    [filteredMembers, selectedMemberId, workspace.members],
  );

  const memberStats = useMemo(() => {
    const total = workspace.members.length;
    const students = workspace.members.filter((m) => m.memberType === "STUDENT").length;
    const staff = workspace.members.filter(
      (m) => m.memberType === "TEACHER" || m.memberType === "STAFF",
    ).length;
    const active = workspace.members.filter((m) => m.status === "ACTIVE").length;
    const inactive = workspace.members.filter((m) => m.status === "SUSPENDED").length;
    return { total, students, staff, active, inactive };
  }, [workspace.members]);

  const inspectedMemberSummary = useMemo(() => {
    if (!inspectedMember) {
      return { issued: 0, dueBooks: 0, returned: 0, overdue: 0 };
    }
    const circs = workspace.circulations.filter((c) => c.memberId === inspectedMember.id);
    const issued = inspectedMember.activeIssuedCount;
    const overdue = circs.filter((c) => c.status === "OVERDUE").length;
    const returned = circs.filter((c) => c.status === "RETURNED").length;
    const dueBooks = circs.filter((c) => c.status !== "RETURNED").length;
    return { issued, dueBooks, returned, overdue };
  }, [inspectedMember, workspace.circulations]);

  const activeCirculations = useMemo(
    () => workspace.circulations.filter((c) => c.status !== "RETURNED"),
    [workspace.circulations],
  );

  const selectedReturnCirculation = useMemo(
    () =>
      activeCirculations.find((c) => c.id === returnCirculationId) ??
      activeCirculations[0] ??
      null,
    [activeCirculations, returnCirculationId],
  );

  const issueReturnStats = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const weekIso = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const dueToday = activeCirculations.filter((c) => c.dueDate === todayIso).length;
    const dueThisWeek = activeCirculations.filter(
      (c) => c.dueDate >= todayIso && c.dueDate <= weekIso,
    ).length;
    return {
      totalTxns: workspace.circulations.length,
      issued: workspace.summary.activeIssuedCount,
      returned: workspace.summary.returnedCount,
      dueToday,
      dueThisWeek,
      overdue: workspace.summary.overdueCount,
    };
  }, [activeCirculations, workspace.circulations.length, workspace.summary]);

  const filteredTransactions = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return workspace.circulations.filter((c) => {
      if (txnStatusFilter !== "ALL" && c.status !== txnStatusFilter) return false;
      if (!q) return true;
      return (
        c.circulationRef.toLowerCase().includes(q) ||
        c.bookTitle.toLowerCase().includes(q) ||
        c.memberName.toLowerCase().includes(q) ||
        c.memberCardNumber.toLowerCase().includes(q)
      );
    });
  }, [workspace.circulations, txnSearch, txnStatusFilter]);

  const totalTxnPages = Math.max(1, Math.ceil(filteredTransactions.length / txnRowsPerPage));
  const safeTxnPage = Math.min(txnPage, totalTxnPages);
  const paginatedTransactions = useMemo(() => {
    const start = (safeTxnPage - 1) * txnRowsPerPage;
    return filteredTransactions.slice(start, start + txnRowsPerPage);
  }, [filteredTransactions, safeTxnPage, txnRowsPerPage]);

  const lookupResults = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (lookupMode === "MEMBER") {
      return workspace.members
        .filter(
          (m) =>
            !q ||
            m.memberName.toLowerCase().includes(q) ||
            m.cardNumber.toLowerCase().includes(q) ||
            m.memberCode.toLowerCase().includes(q),
        )
        .slice(0, 4);
    }
    return workspace.books
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.isbn ?? "").toLowerCase().includes(q),
      )
      .slice(0, 4);
  }, [lookupMode, lookupQuery, workspace.members, workspace.books]);

  const filteredRegister = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.circulations.filter((c) => {
      if (registerFilter !== "ALL" && c.status !== registerFilter) return false;
      if (!q) return true;
      return (
        c.bookTitle.toLowerCase().includes(q) ||
        c.memberName.toLowerCase().includes(q) ||
        c.memberCardNumber.toLowerCase().includes(q) ||
        c.circulationRef.toLowerCase().includes(q)
      );
    });
  }, [workspace.circulations, registerFilter, searchQuery]);

  // Donut chart percentages
  const totalCopiesSafe = Math.max(1, workspace.summary.totalCopies);
  const availableCount = workspace.summary.availableCopies;
  const issuedOnlyCount = Math.max(
    0,
    workspace.summary.activeIssuedCount - workspace.summary.overdueCount,
  );
  const overdueCount = workspace.summary.overdueCount;
  const availablePct = Math.round((availableCount / totalCopiesSafe) * 1000) / 10;
  const issuedPct = Math.round((workspace.summary.activeIssuedCount / totalCopiesSafe) * 1000) / 10;
  const overduePct = Math.round((overdueCount / totalCopiesSafe) * 1000) / 10;

  const recentBooks = useMemo(() => workspace.books.slice(0, 10), [workspace.books]);
  const visibleRecentBooks = useMemo(() => {
    const start = Math.max(0, Math.min(recentCarouselOffset, Math.max(0, recentBooks.length - 5)));
    return recentBooks.slice(start, start + 5);
  }, [recentBooks, recentCarouselOffset]);

  const recentCirculations = useMemo(
    () => workspace.circulations.slice(0, 5),
    [workspace.circulations],
  );

  const categoryStats = useMemo(() => {
    const map = new Map<string, { bookCount: number; totalCopies: number }>();
    for (const b of workspace.books) {
      const curr = map.get(b.categoryId) ?? { bookCount: 0, totalCopies: 0 };
      curr.bookCount += 1;
      curr.totalCopies += b.totalCopies;
      map.set(b.categoryId, curr);
    }
    return map;
  }, [workspace.books]);

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "UPSERT_CATEGORY",
        id: editingCategoryId,
        code: catCode,
        name: catName,
        description: catDesc,
      },
      editingCategoryId ? "Book category updated." : "Book category saved.",
    );
    if (ok) {
      setEditingCategoryId(null);
      setCatCode("");
      setCatName("");
      setCatDesc("");
    }
  }

  async function handleSaveBook(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "UPSERT_BOOK",
        id: editingBookId,
        title: bookTitle,
        author: bookAuthor,
        isbn: bookIsbn || null,
        categoryId: bookCategoryId || workspace.categories[0]?.id,
        shelfLocation: bookShelf || null,
        totalCopies: Number(bookCopies || 1),
      },
      editingBookId ? "Book details updated." : "Book added to catalogue.",
    );
    if (ok) {
      setEditingBookId(null);
      setBookTitle("");
      setBookAuthor("");
      setBookIsbn("");
      setBookShelf("");
      setBookCopies("5");
      setShowBookModal(false);
    }
  }

  function openNewBookModal() {
    setEditingBookId(null);
    setBookTitle("");
    setBookAuthor("");
    setBookIsbn("");
    setBookCategoryId(workspace.categories[0]?.id ?? "");
    setBookShelf("");
    setBookCopies("5");
    setShowBookModal(true);
  }

  function startEditBook(book: LibraryBookRecord) {
    setEditingBookId(book.id);
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookIsbn(book.isbn ?? "");
    setBookCategoryId(book.categoryId);
    setBookShelf(book.shelfLocation ?? "");
    setBookCopies(String(book.totalCopies));
    setShowBookModal(true);
  }

  function handleExportBooksCsv() {
    const header = ["Title", "Author", "ISBN", "Category", "Class Level", "Shelf", "Total", "Available", "Issued"];
    const rows = filteredBooks.map((b) => [
      `"${b.title.replace(/"/g, '""')}"`,
      `"${b.author.replace(/"/g, '""')}"`,
      `"${(b.isbn ?? "").replace(/"/g, '""')}"`,
      `"${b.categoryName.replace(/"/g, '""')}"`,
      `"${inferClassLevel(b)}"`,
      `"${(b.shelfLocation ?? "").replace(/"/g, '""')}"`,
      b.totalCopies,
      b.availableCopies,
      b.issuedCopies,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "library-catalogue.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportBooksCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith("title,") ? lines.slice(1) : lines;
    if (dataLines.length === 0) {
      setFeedback({ ok: false, text: "Paste at least one CSV book row to import." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    let imported = 0;
    try {
      for (const line of dataLines) {
        const [title, author, isbn, categoryCode, shelfLocation, copiesRaw] = line
          .split(",")
          .map((v) => v.trim().replace(/^"|"$/g, ""));
        if (!title || !author) continue;
        const matchedCat =
          workspace.categories.find(
            (c) =>
              c.code.toLowerCase() === (categoryCode ?? "").toLowerCase() ||
              c.name.toLowerCase() === (categoryCode ?? "").toLowerCase(),
          ) ?? workspace.categories[0];
        if (!matchedCat) continue;
        const res = await fetch("/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_BOOK",
            title,
            author,
            isbn: isbn || null,
            categoryId: matchedCat.id,
            shelfLocation: shelfLocation || null,
            totalCopies: Math.max(1, Number(copiesRaw || 1) || 1),
          }),
        });
        if (res.ok) imported += 1;
      }
      await refreshWorkspace();
      setShowImportModal(false);
      setFeedback({ ok: true, text: `Imported ${imported} book(s) into catalogue.` });
    } catch {
      setFeedback({ ok: false, text: "Failed to import books from CSV." });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkChangeCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkCategoryId || selectedBookIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let updated = 0;
    try {
      for (const bookId of selectedBookIds) {
        const book = workspace.books.find((b) => b.id === bookId);
        if (!book) continue;
        const res = await fetch("/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_BOOK",
            id: book.id,
            title: book.title,
            author: book.author,
            isbn: book.isbn,
            categoryId: bulkCategoryId,
            shelfLocation: book.shelfLocation,
            totalCopies: book.totalCopies,
          }),
        });
        if (res.ok) updated += 1;
      }
      await refreshWorkspace();
      setShowBulkCategoryModal(false);
      setSelectedBookIds([]);
      setFeedback({ ok: true, text: `Updated category for ${updated} book(s).` });
    } finally {
      setBusy(false);
    }
  }

  function startEditCategory(cat: BookCategoryRecord) {
    setEditingCategoryId(cat.id);
    setCatCode(cat.code);
    setCatName(cat.name);
    setCatDesc(cat.description);
    handleTabChange("categories");
  }

  async function handleRegisterMember(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "REGISTER_MEMBER",
        memberType,
        linkedProfileId: memberType === "STAFF" ? null : linkedProfileId || null,
        memberName: memberType === "STAFF" ? manualMemberName : undefined,
        departmentOrClass: memberType === "STAFF" ? manualDepartment : undefined,
        maxBooksAllowed: Number(maxBooksAllowed || 3),
      },
      "Library member registered.",
    );
    if (ok) {
      setManualMemberName("");
      setShowAddMemberModal(false);
    }
  }

  function handleExportMembersCsv() {
    const header = ["Member ID", "Name", "Code", "Type", "Class / Dept", "Join Date", "Status", "Active Issued", "Max Allowed"];
    const rows = filteredMembers.map((m) => [
      `"${m.cardNumber}"`,
      `"${m.memberName.replace(/"/g, '""')}"`,
      `"${m.memberCode}"`,
      m.memberType,
      `"${m.departmentOrClass.replace(/"/g, '""')}"`,
      m.joinedAt,
      m.status,
      m.activeIssuedCount,
      m.maxBooksAllowed,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "library-members.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportMembersCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importMembersCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith("membertype,") ? lines.slice(1) : lines;
    if (dataLines.length === 0) {
      setFeedback({ ok: false, text: "Paste at least one CSV member row to import." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    let imported = 0;
    try {
      for (const line of dataLines) {
        const [rawType, memberName, memberCode, departmentOrClass, maxRaw] = line
          .split(",")
          .map((v) => v.trim().replace(/^"|"$/g, ""));
        if (!memberName) continue;
        const mType: LibraryMemberType =
          rawType === "STUDENT" || rawType === "TEACHER" || rawType === "STAFF" ? rawType : "STAFF";
        const res = await fetch("/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "REGISTER_MEMBER",
            memberType: mType,
            memberName,
            memberCode: memberCode || undefined,
            departmentOrClass: departmentOrClass || undefined,
            maxBooksAllowed: Math.max(1, Number(maxRaw || 3) || 3),
          }),
        });
        if (res.ok) imported += 1;
      }
      await refreshWorkspace();
      setShowImportMembersModal(false);
      setFeedback({ ok: true, text: `Imported ${imported} library member(s).` });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkMemberStatus(status: "ACTIVE" | "SUSPENDED") {
    if (selectedMemberIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let updated = 0;
    try {
      for (const memberId of selectedMemberIds) {
        const res = await fetch("/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "TOGGLE_MEMBER_STATUS",
            memberId,
            status,
          }),
        });
        if (res.ok) updated += 1;
      }
      await refreshWorkspace();
      setSelectedMemberIds([]);
      setFeedback({
        ok: true,
        text: `${updated} member(s) marked ${status === "ACTIVE" ? "Active" : "Suspended"}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleIssueBook(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "ISSUE_BOOK",
        bookId: issueBookId,
        memberId: issueMemberId,
        issueDate,
        dueDate,
        remarks: issueRemarks || null,
      },
      "Book issued and due date recorded.",
    );
    if (ok) {
      setIssueRemarks("");
    }
  }

  async function handleReturnBook(circulationId: string, overrideCondition?: ReturnCondition) {
    const condition = overrideCondition ?? returnConditions[circulationId] ?? "GOOD";
    await runAction(
      {
        action: "RETURN_BOOK",
        circulationId,
        condition,
      },
      `Book return recorded (${condition}).`,
    );
  }

  async function handleBulkMarkReturned() {
    const activeIds = selectedTxnIds.filter((id) =>
      activeCirculations.some((c) => c.id === id),
    );
    if (activeIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let returned = 0;
    try {
      for (const circulationId of activeIds) {
        const res = await fetch("/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "RETURN_BOOK",
            circulationId,
            condition: "GOOD",
          }),
        });
        if (res.ok) returned += 1;
      }
      await refreshWorkspace();
      setSelectedTxnIds([]);
      setFeedback({ ok: true, text: `Marked ${returned} book(s) as returned.` });
    } finally {
      setBusy(false);
    }
  }

  function toggleBookSelection(bookId: string) {
    setSelectedBookIds((prev) =>
      prev.includes(bookId) ? prev.filter((id) => id !== bookId) : [...prev, bookId],
    );
  }

  function toggleAllVisibleBooks() {
    const visibleIds = paginatedBooks.map((b) => b.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedBookIds.includes(id));
    if (allSelected) {
      setSelectedBookIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedBookIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function renderBookCatalogueTable(compact: boolean) {
    const displayBooks = paginatedBooks;
    const allVisibleSelected =
      displayBooks.length > 0 && displayBooks.every((b) => selectedBookIds.includes(b.id));

    return (
      <div className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Book Catalogue ({filteredBooks.length})
            </h2>
          </div>

          {compact ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative block min-w-[210px]">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by book title, author, ISBN..."
                  className={`${INPUT} pl-10`}
                />
              </label>
              <div className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className={`${INPUT} w-auto min-w-[140px]`}
                  aria-label="Filter catalogue by category"
                >
                  <option value="ALL">All Categories</option>
                  {workspace.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {workspace.canManageLibrary && (
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import Books
                </button>
              )}
              <button
                type="button"
                onClick={handleExportBooksCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export
              </button>
              {workspace.canManageLibrary && (
                <button
                  type="button"
                  onClick={openNewBookModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add New Book
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="w-8 py-2.5 pr-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisibleBooks}
                    aria-label="Select all visible books"
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5] focus:ring-[#7A38E5]"
                  />
                </th>
                {!compact && <th className="py-2.5 pr-3">Cover</th>}
                <th className="py-2.5 pr-3">Book Title</th>
                <th className="py-2.5 pr-3">Author</th>
                <th className="py-2.5 pr-3">ISBN</th>
                <th className="py-2.5 pr-3">Category</th>
                {!compact && <th className="py-2.5 pr-3">Class Level</th>}
                <th className="py-2.5 pr-3 text-right">Total</th>
                <th className="py-2.5 pr-3 text-right">Available</th>
                <th className="py-2.5 pr-3 text-right">Issued</th>
                {!compact && <th className="py-2.5 pr-3">Status</th>}
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {displayBooks.length === 0 ? (
                <tr>
                  <td
                    colSpan={compact ? 9 : 12}
                    className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No books match the current search or category filter.
                  </td>
                </tr>
              ) : (
                displayBooks.map((book, idx) => {
                  const checked = selectedBookIds.includes(book.id);
                  const coverGrad = COVER_PALETTES[idx % COVER_PALETTES.length]!;
                  const statusLabel =
                    book.availableCopies <= 0
                      ? "Out of Stock"
                      : book.availableCopies <= 3
                        ? "Low Stock"
                        : "Available";
                  const statusCls =
                    book.availableCopies <= 0
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      : book.availableCopies <= 3
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";

                  return (
                    <tr
                      key={book.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition-colors"
                    >
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBookSelection(book.id)}
                          aria-label={`Select ${book.title}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5] focus:ring-[#7A38E5]"
                        />
                      </td>
                      {!compact && (
                        <td className="py-2.5 pr-3">
                          <div
                            className={`flex h-9 w-7 items-center justify-center rounded-md bg-gradient-to-br ${coverGrad} text-[10px] font-extrabold text-white shadow-xs`}
                          >
                            {book.title.slice(0, 2).toUpperCase()}
                          </div>
                        </td>
                      )}
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          {compact && (
                            <BookMarked
                              className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {book.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        {book.author}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {book.isbn ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {book.categoryName}
                        </span>
                      </td>
                      {!compact && (
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                          {inferClassLevel(book)}
                        </td>
                      )}
                      <td className="py-2.5 pr-3 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {book.totalCopies}
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <span className="inline-flex min-w-[28px] justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {book.availableCopies}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <span className="inline-flex min-w-[28px] justify-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          {book.issuedCopies}
                        </span>
                      </td>
                      {!compact && (
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${statusCls}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      )}
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setInspectedBook(book)}
                            title="View book details"
                            aria-label={`View ${book.title}`}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#4666E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {workspace.canManageLibrary && (
                            <button
                              type="button"
                              onClick={() => startEditBook(book)}
                              title="Edit book"
                              aria-label={`Edit ${book.title}`}
                              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {workspace.canManageLibrary && book.availableCopies > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setIssueBookId(book.id);
                                handleTabChange("issue-return");
                              }}
                              title="Issue this book"
                              aria-label={`Issue ${book.title}`}
                              className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-violet-50 dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: Bulk Actions & Pagination */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              {selectedBookIds.length} Selected
            </span>
            {workspace.canManageLibrary && selectedBookIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const first = workspace.books.find((b) => selectedBookIds.includes(b.id));
                    if (first) startEditBook(first);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkCategoryId(workspace.categories[0]?.id ?? "");
                    setShowBulkCategoryModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  Change Category
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const first = workspace.books.find(
                      (b) => selectedBookIds.includes(b.id) && b.availableCopies > 0,
                    );
                    if (first) setIssueBookId(first.id);
                    handleTabChange("issue-return");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                  Issue
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
            </label>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              {filteredBooks.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * rowsPerPage + 1}–${Math.min(
                    safePage * rowsPerPage,
                    filteredBooks.length,
                  )} of ${filteredBooks.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalBookPages}
                onClick={() => setPage((p) => Math.min(totalBookPages, p + 1))}
                aria-label="Next page"
                className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Library
              </h1>
              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]">
                {planTier}
              </span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Manage book catalogue, members, book issue and return with due date and circulation
              register.
            </p>
          </div>
        </div>

        {workspace.canManageLibrary && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleTabChange("issue-return")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              Issue &amp; Return
            </button>
            <button
              type="button"
              onClick={openNewBookModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add New Book
            </button>
          </div>
        )}
      </div>

      {/* Top Navigation Tabs */}
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
        role="tablist"
        aria-label="Library workspace sections"
      >
        {(
          [
            { id: "dashboard", label: "Dashboard", icon: LibraryBig },
            {
              id: "catalogue",
              label: `Book Catalogue (${workspace.summary.totalTitles})`,
              icon: BookOpen,
            },
            {
              id: "categories",
              label: `Categories (${workspace.summary.totalCategories})`,
              icon: Layers,
            },
            {
              id: "members",
              label: `Members (${workspace.summary.activeMembers})`,
              icon: Users,
            },
            {
              id: "issue-return",
              label: `Issue & Return (${workspace.summary.activeIssuedCount})`,
              icon: ArrowLeftRight,
            },
            {
              id: "register",
              label: `Circulation Register (${workspace.circulations.length})`,
              icon: ClipboardList,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                active
                  ? "border-transparent bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                  : "border-[#E2E8F0] bg-white/90 text-[#475569] hover:border-[#7A38E5]/40 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A]/85 dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Summary Cards */}
      {activeTab === "issue-return" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className={`${CARD} p-4`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Transactions
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {issueReturnStats.totalTxns.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-4 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Books Issued
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {issueReturnStats.issued.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-4`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Books Returned
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {issueReturnStats.returned.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-amber-100/90 p-4 dark:border-amber-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Due Today
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {issueReturnStats.dueToday.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-4 dark:border-rose-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Overdue
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {issueReturnStats.overdue.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "members" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className={`${CARD} p-4`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Members
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {memberStats.total.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-4 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Students
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {memberStats.students.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-amber-100/90 p-4 dark:border-amber-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Staff
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {memberStats.staff.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-4`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Active Members
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {memberStats.active.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-4 dark:border-rose-900/40`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <UserX className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Inactive Members
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {memberStats.inactive.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className={`${CARD} p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Books
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalCopies.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-emerald-100/90 p-4 dark:border-emerald-900/40`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Available
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.availableCopies.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-amber-100/90 p-4 dark:border-amber-900/40`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <BookMarked className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Issued
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.activeIssuedCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-rose-100/90 p-4 dark:border-rose-900/40`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Overdue
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.overdueCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Categories
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalCategories.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {activeTab === "catalogue" ? "Unique Titles" : "Library Members"}
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {(activeTab === "catalogue"
                  ? workspace.summary.totalTitles
                  : workspace.summary.activeMembers
                ).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD */}
      {activeTab === "dashboard" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Quick Actions */}
            <div className={`${CARD} lg:col-span-3`}>
              <div className="flex items-center gap-2">
                <BookMarked
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h2>
              </div>
              <div className="mt-3.5 space-y-2">
                <button
                  type="button"
                  onClick={() => handleTabChange("catalogue")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-violet-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]/50"
                >
                  <Plus className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <span>Add New Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("members")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-violet-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]/50"
                >
                  <UserPlus className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>Add Member</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("issue-return")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-violet-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]/50"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Issue Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("issue-return")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-violet-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]/50"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Return Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("register")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-violet-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]/50"
                >
                  <ClipboardList className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <span>View Circulation</span>
                </button>
              </div>
            </div>

            {/* Recently Added Books */}
            <div className={`${CARD} lg:col-span-5`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recently Added Books
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange("catalogue")}
                  className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                >
                  View All
                </button>
              </div>

              {visibleRecentBooks.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                  No books added yet. Use Add New Book to build your catalogue.
                </div>
              ) : (
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={recentCarouselOffset <= 0}
                    onClick={() => setRecentCarouselOffset((o) => Math.max(0, o - 1))}
                    aria-label="Previous recent books"
                    className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] disabled:opacity-30 sm:flex dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {visibleRecentBooks.map((book, idx) => {
                      const grad = COVER_PALETTES[idx % COVER_PALETTES.length]!;
                      return (
                        <button
                          key={book.id}
                          type="button"
                          onClick={() => setInspectedBook(book)}
                          className="group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-xl"
                        >
                          <div
                            className={`flex h-28 flex-col justify-between rounded-xl bg-gradient-to-br ${grad} p-2.5 text-white shadow-xs transition group-hover:-translate-y-0.5`}
                          >
                            <span className="inline-block self-start rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                              {book.categoryName}
                            </span>
                            <div>
                              <p className="line-clamp-2 text-[11px] font-extrabold leading-tight">
                                {book.title}
                              </p>
                              <p className="mt-0.5 truncate text-[9px] text-white/80">
                                {book.author}
                              </p>
                            </div>
                          </div>
                          <p className="mt-1.5 truncate text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {book.title}
                          </p>
                          <p className="truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {book.availableCopies}/{book.totalCopies} avail.
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={recentCarouselOffset >= Math.max(0, recentBooks.length - 5)}
                    onClick={() =>
                      setRecentCarouselOffset((o) =>
                        Math.min(Math.max(0, recentBooks.length - 5), o + 1),
                      )
                    }
                    aria-label="Next recent books"
                    className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] disabled:opacity-30 sm:flex dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Library Overview Donut */}
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center gap-2">
                <LibraryBig
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Library Overview
                </h2>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 36 36" className="h-32 w-32 -rotate-90" aria-hidden="true">
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4.2"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#7A38E5"
                      strokeWidth="4.2"
                      strokeDasharray={`${(availableCount / totalCopiesSafe) * 87.96} 87.96`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="4.2"
                      strokeDasharray={`${(issuedOnlyCount / totalCopiesSafe) * 87.96} 87.96`}
                      strokeDashoffset={`${-((availableCount / totalCopiesSafe) * 87.96)}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="4.2"
                      strokeDasharray={`${(overdueCount / totalCopiesSafe) * 87.96} 87.96`}
                      strokeDashoffset={`${-(((availableCount + issuedOnlyCount) / totalCopiesSafe) * 87.96)}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {workspace.summary.totalCopies.toLocaleString()}
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Total Books
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#7A38E5]" />
                      Available
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {availableCount} ({availablePct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      Issued
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {workspace.summary.activeIssuedCount} ({issuedPct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      Overdue
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {overdueCount} ({overduePct}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Grid: Book Catalogue + Recent Circulation */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">{renderBookCatalogueTable(true)}</div>

            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recent Circulation
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange("register")}
                  className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                >
                  View All
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {recentCirculations.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                    No circulation events recorded yet.
                  </p>
                ) : (
                  recentCirculations.map((item: CirculationRecord) => {
                    const isReturned = item.status === "RETURNED";
                    return (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isReturned
                                ? "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
                                : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
                            }`}
                          >
                            {isReturned ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {isReturned ? "Returned" : item.status === "OVERDUE" ? "Overdue" : "Issued"}{" "}
                              – {item.bookTitle}
                            </p>
                            <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              {isReturned ? "By" : "To"}: {item.memberName} ({item.memberSubLabel})
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {formatShortDate(isReturned ? item.returnDate : item.issueDate)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BOOK CATALOGUE */}
      {activeTab === "catalogue" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className={`${CARD} lg:col-span-3 space-y-3.5`}>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Filter Books
              </h2>
            </div>

            <div>
              <label
                htmlFor="lib-filter-search"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Search
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  id="lib-filter-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by title, author, ISBN..."
                  className={`${INPUT} pl-10`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lib-filter-category"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Category
              </label>
              <select
                id="lib-filter-category"
                aria-label="Filter catalogue by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Categories</option>
                {workspace.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-filter-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Class Level
              </label>
              <select
                id="lib-filter-class"
                value={classLevelFilter}
                onChange={(e) => {
                  setClassLevelFilter(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Class Levels</option>
                {[
                  "Class VI",
                  "Class VII",
                  "Class VIII",
                  "Class IX",
                  "Class X",
                  "Class XI",
                  "Class XII",
                  "All Classes",
                ].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-filter-availability"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Availability
              </label>
              <select
                id="lib-filter-availability"
                value={availabilityFilter}
                onChange={(e) => {
                  setAvailabilityFilter(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Status</option>
                <option value="AVAILABLE">Available</option>
                <option value="LOW_STOCK">Low Stock (≤3)</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-filter-language"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Language
              </label>
              <select
                id="lib-filter-language"
                value={languageFilter}
                onChange={(e) => {
                  setLanguageFilter(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Languages</option>
                <option value="ENGLISH">English</option>
                <option value="HINDI">Hindi</option>
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setPage(1)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm"
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("ALL");
                  setClassLevelFilter("ALL");
                  setAvailabilityFilter("ALL");
                  setLanguageFilter("ALL");
                  setPage(1);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          <div className="lg:col-span-9">{renderBookCatalogueTable(false)}</div>
        </div>
      )}

      {/* TAB 3: CATEGORIES */}
      {activeTab === "categories" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {workspace.canManageLibrary && (
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {editingCategoryId ? "Edit Book Category" : "Create Book Category"}
                </h2>
                {editingCategoryId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategoryId(null);
                      setCatCode("");
                      setCatName("");
                      setCatDesc("");
                    }}
                    className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]"
                  >
                    Cancel
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveCategory} className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="lib-cat-code"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Category Code
                  </label>
                  <input
                    id="lib-cat-code"
                    type="text"
                    required
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    placeholder="e.g., SCI"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lib-cat-name"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Category Name
                  </label>
                  <input
                    id="lib-cat-name"
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g., Science & Reference"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lib-cat-desc"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Description
                  </label>
                  <textarea
                    id="lib-cat-desc"
                    rows={2}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Optional shelf & subject notes..."
                    className={INPUT}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Category
                </button>
              </form>
            </div>
          )}

          <div className={`${CARD} ${workspace.canManageLibrary ? "lg:col-span-8" : "lg:col-span-12"}`}>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Book Categories ({workspace.categories.length})
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {workspace.categories.map((cat) => (
                <div key={cat.id} className={SUBTLE}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex rounded bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]">
                        {cat.code}
                      </span>
                      <h3 className="mt-1.5 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {cat.name}
                      </h3>
                      {cat.description && (
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {cat.description}
                        </p>
                      )}
                    </div>
                    {workspace.canManageLibrary && (
                      <button
                        type="button"
                        onClick={() => startEditCategory(cat)}
                        aria-label={`Edit ${cat.name}`}
                        className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-[11px] font-semibold text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]">
                    <span>{(categoryStats.get(cat.id)?.bookCount ?? 0)} Titles</span>
                    <span>{(categoryStats.get(cat.id)?.totalCopies ?? 0)} Copies</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MEMBERS */}
      {activeTab === "members" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Filter Members */}
          <div className={`${CARD} lg:col-span-3 space-y-3.5`}>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Filter Members
              </h2>
            </div>

            <div>
              <label className="relative block">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setMemberPage(1);
                  }}
                  placeholder="Search by name, member ID..."
                  className={`${INPUT} pl-10`}
                />
              </label>
            </div>

            <div>
              <label
                htmlFor="lib-member-filter-type"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Member Type
              </label>
              <select
                id="lib-member-filter-type"
                value={memberTypeFilter}
                onChange={(e) => {
                  setMemberTypeFilter(e.target.value as "ALL" | LibraryMemberType);
                  setMemberPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Members</option>
                {LIBRARY_MEMBER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-member-filter-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Class
              </label>
              <select
                id="lib-member-filter-class"
                value={memberClassFilter}
                onChange={(e) => {
                  setMemberClassFilter(e.target.value);
                  setMemberPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Classes</option>
                {["Class VI", "Class VII", "Class VIII", "Class IX", "Class X", "Class XI", "Class XII"].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-member-filter-section"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Section
              </label>
              <select
                id="lib-member-filter-section"
                value={memberSectionFilter}
                onChange={(e) => {
                  setMemberSectionFilter(e.target.value);
                  setMemberPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Sections</option>
                {["A", "B", "C", "D"].map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lib-member-filter-status"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
              >
                Status
              </label>
              <select
                id="lib-member-filter-status"
                value={memberStatusFilter}
                onChange={(e) => {
                  setMemberStatusFilter(e.target.value as "ALL" | "ACTIVE" | "SUSPENDED");
                  setMemberPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setMemberPage(1)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm"
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setMemberSearch("");
                  setMemberTypeFilter("ALL");
                  setMemberClassFilter("ALL");
                  setMemberSectionFilter("ALL");
                  setMemberStatusFilter("ALL");
                  setMemberPage(1);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          {/* Center: Library Members Table */}
          <div className={`${CARD} lg:col-span-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Library Members ({filteredMembers.length})
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {workspace.canManageLibrary && (
                  <button
                    type="button"
                    onClick={() => setShowImportMembersModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Import
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportMembersCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </button>
                {workspace.canManageLibrary && (
                  <button
                    type="button"
                    onClick={() => setShowAddMemberModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Member
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="w-8 py-2 pr-2">
                      <input
                        type="checkbox"
                        checked={
                          paginatedMembers.length > 0 &&
                          paginatedMembers.every((m) => selectedMemberIds.includes(m.id))
                        }
                        onChange={() => {
                          const ids = paginatedMembers.map((m) => m.id);
                          const all = ids.every((id) => selectedMemberIds.includes(id));
                          setSelectedMemberIds((prev) =>
                            all
                              ? prev.filter((id) => !ids.includes(id))
                              : Array.from(new Set([...prev, ...ids])),
                          );
                        }}
                        aria-label="Select all visible members"
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                      />
                    </th>
                    <th className="py-2 pr-3">Member ID</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Class / Dept.</th>
                    <th className="py-2 pr-3">Join Date</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {paginatedMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No library members match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedMembers.map((member) => {
                      const isSelectedRow = inspectedMember?.id === member.id;
                      const initials = member.memberName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase() ?? "")
                        .join("");
                      return (
                        <tr
                          key={member.id}
                          onClick={() => setSelectedMemberId(member.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelectedRow
                              ? "bg-violet-50/70 dark:bg-violet-950/30"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                          }`}
                        >
                          <td className="py-2.5 pr-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedMemberIds.includes(member.id)}
                              onChange={() =>
                                setSelectedMemberIds((prev) =>
                                  prev.includes(member.id)
                                    ? prev.filter((id) => id !== member.id)
                                    : [...prev, member.id],
                                )
                              }
                              aria-label={`Select ${member.memberName}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                            {member.cardNumber}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-[10px] font-bold text-white">
                                {initials}
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                {member.memberName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                member.memberType === "STUDENT"
                                  ? "bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              }`}
                            >
                              {member.memberType}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                            {member.departmentOrClass}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {formatShortDate(member.joinedAt)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                member.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              }`}
                            >
                              {member.status === "ACTIVE" ? "Active" : "Suspended"}
                            </span>
                          </td>
                          <td
                            className="py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedMemberId(member.id)}
                                title="View member details"
                                aria-label={`View ${member.memberName}`}
                                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#4666E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {workspace.canManageLibrary && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(
                                      {
                                        action: "TOGGLE_MEMBER_STATUS",
                                        memberId: member.id,
                                        status:
                                          member.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                                      },
                                      member.status === "ACTIVE"
                                        ? "Library card suspended."
                                        : "Library card activated.",
                                    )
                                  }
                                  className="rounded-lg border border-[#E2E8F0] px-2 py-1 text-[10px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                                >
                                  {member.status === "ACTIVE" ? "Suspend Card" : "Activate Card"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer: Bulk Actions & Pagination */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {selectedMemberIds.length} Selected
                </span>
                {workspace.canManageLibrary && selectedMemberIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBulkMemberStatus("ACTIVE")}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Activate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBulkMemberStatus("SUSPENDED")}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Deactivate
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  <span>Rows per page:</span>
                  <select
                    value={memberRowsPerPage}
                    onChange={(e) => {
                      setMemberRowsPerPage(Number(e.target.value));
                      setMemberPage(1);
                    }}
                    aria-label="Member rows per page"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                </label>
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {filteredMembers.length === 0
                    ? "0 of 0"
                    : `${(safeMemberPage - 1) * memberRowsPerPage + 1}–${Math.min(
                        safeMemberPage * memberRowsPerPage,
                        filteredMembers.length,
                      )} of ${filteredMembers.length}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeMemberPage <= 1}
                    onClick={() => setMemberPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous members page"
                    className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                    {safeMemberPage}
                  </span>
                  <button
                    type="button"
                    disabled={safeMemberPage >= totalMemberPages}
                    onClick={() => setMemberPage((p) => Math.min(totalMemberPages, p + 1))}
                    aria-label="Next members page"
                    className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Member Details & Borrowing Summary */}
          <div className="lg:col-span-3 space-y-4">
            <div className={CARD}>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Member Details
                </h2>
              </div>

              {inspectedMember ? (
                <div className="mt-4 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-sm font-extrabold text-white">
                      {inspectedMember.memberName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase() ?? "")
                        .join("")}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {inspectedMember.memberName}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            inspectedMember.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {inspectedMember.status === "ACTIVE" ? "Active" : "Suspended"}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Member ID: {inspectedMember.cardNumber}
                      </p>
                    </div>
                  </div>

                  <div className={`${SUBTLE} space-y-2 text-xs`}>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Member Type</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {inspectedMember.memberType}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Class / Section</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {inspectedMember.departmentOrClass}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Join Date</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatShortDate(inspectedMember.joinedAt)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">School Code</span>
                      <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {inspectedMember.memberCode}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Select a member to view details.
                </p>
              )}
            </div>

            <div className={CARD}>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Borrowing Summary
                </h2>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <div className={SUBTLE}>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Books Issued
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {inspectedMemberSummary.issued}
                  </p>
                </div>
                <div className={SUBTLE}>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Due Books
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {inspectedMemberSummary.dueBooks}
                  </p>
                </div>
                <div className={SUBTLE}>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Returned
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {inspectedMemberSummary.returned}
                  </p>
                </div>
                <div className={SUBTLE}>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Overdue
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    {inspectedMemberSummary.overdue}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ISSUE & RETURN */}
      {activeTab === "issue-return" && (
        <div className="space-y-4">
          {/* Top Row: Quick Actions + Issue Book + Return Book + Due & Overdue Summary */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Quick Actions */}
            <div className={`${CARD} lg:col-span-2 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <ArrowLeftRight
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h2>
              </div>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  aria-label="Quick Action: Issue Book"
                  onClick={() => document.getElementById("lib-issue-book")?.focus()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-2 text-xs font-bold text-white shadow-xs"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Issue Book</span>
                </button>
                <button
                  type="button"
                  aria-label="Quick Action: Return Book"
                  onClick={() => document.getElementById("lib-return-select")?.focus()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <span>Return Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("register")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <ClipboardList className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>Renew Issue</span>
                </button>
              </div>
            </div>

            {/* Issue Book Card */}
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center gap-2">
                <BookOpen
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Issue Book
                </h2>
              </div>
              {workspace.canManageLibrary ? (
                <form onSubmit={handleIssueBook} className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="lib-issue-member"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Member (Student / Staff)
                      </label>
                      <select
                        id="lib-issue-member"
                        value={issueMemberId}
                        onChange={(e) => setIssueMemberId(e.target.value)}
                        className={INPUT}
                      >
                        {workspace.members.map((m) => (
                          <option key={m.id} value={m.id} disabled={m.status !== "ACTIVE"}>
                            {m.memberName} ({m.memberCode}) · {m.activeIssuedCount}/{m.maxBooksAllowed}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="lib-issue-date"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Issue Date
                      </label>
                      <input
                        id="lib-issue-date"
                        type="date"
                        value={issueDate}
                        onChange={(e) => setIssueDate(e.target.value)}
                        className={INPUT}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="lib-issue-book"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Select Book
                      </label>
                      <select
                        id="lib-issue-book"
                        value={issueBookId}
                        onChange={(e) => setIssueBookId(e.target.value)}
                        className={INPUT}
                      >
                        {workspace.books.map((book) => (
                          <option
                            key={book.id}
                            value={book.id}
                            disabled={book.availableCopies <= 0}
                          >
                            {book.title} ({book.availableCopies} available)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="lib-due-date"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Due Date
                      </label>
                      <input
                        id="lib-due-date"
                        type="date"
                        required
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className={INPUT}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Issue Book
                  </button>
                </form>
              ) : (
                <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Only library managers can issue books.
                </p>
              )}
            </div>

            {/* Return Book Card */}
            <div className={`${CARD} lg:col-span-3`}>
              <div className="flex items-center gap-2">
                <RotateCcw
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Return Book
                </h2>
              </div>
              {workspace.canManageLibrary ? (
                activeCirculations.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                    No active issued books waiting for return.
                  </p>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (selectedReturnCirculation) {
                        void handleReturnBook(selectedReturnCirculation.id, returnFormCondition);
                      }
                    }}
                    className="mt-3 space-y-2.5"
                  >
                    <div>
                      <label
                        htmlFor="lib-return-select"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Active Issue (Member / Book)
                      </label>
                      <select
                        id="lib-return-select"
                        value={selectedReturnCirculation?.id ?? ""}
                        onChange={(e) => setReturnCirculationId(e.target.value)}
                        className={INPUT}
                      >
                        {activeCirculations.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.memberName} – {c.bookTitle} ({c.circulationRef})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="lib-return-condition"
                        className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Book Condition
                      </label>
                      <select
                        id="lib-return-condition"
                        value={returnFormCondition}
                        onChange={(e) => setReturnFormCondition(e.target.value as ReturnCondition)}
                        className={INPUT}
                      >
                        {RETURN_CONDITIONS.map((cond) => (
                          <option key={cond} value={cond}>
                            {cond}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={busy || !selectedReturnCirculation}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Return Book
                    </button>
                  </form>
                )
              ) : (
                <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Only library managers can record returns.
                </p>
              )}
            </div>

            {/* Due & Overdue Summary */}
            <div className={`${CARD} lg:col-span-3`}>
              <div className="flex items-center gap-2">
                <Calendar
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Due &amp; Overdue Summary
                </h2>
              </div>
              <div className="mt-3 space-y-2.5 text-xs">
                <div className={`${SUBTLE} flex items-center justify-between py-2.5`}>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">
                    Due Today
                  </span>
                  <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {issueReturnStats.dueToday}
                  </span>
                </div>
                <div className={`${SUBTLE} flex items-center justify-between py-2.5`}>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">
                    Due This Week
                  </span>
                  <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400">
                    {issueReturnStats.dueThisWeek}
                  </span>
                </div>
                <div className={`${SUBTLE} flex items-center justify-between py-2.5`}>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">
                    Overdue Books
                  </span>
                  <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                    {issueReturnStats.overdue}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Recent Transactions + Quick Lookup & Recent Activity */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Recent Transactions Table */}
            <div className={`${CARD} lg:col-span-9`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ClipboardList
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recent Transactions ({filteredTransactions.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative block min-w-[220px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={txnSearch}
                      onChange={(e) => {
                        setTxnSearch(e.target.value);
                        setTxnPage(1);
                      }}
                      placeholder="Search by book title, member name or transaction ID..."
                      className={`${INPUT} pl-10`}
                    />
                  </label>
                  <select
                    value={txnStatusFilter}
                    onChange={(e) => {
                      setTxnStatusFilter(e.target.value as "ALL" | CirculationStatus);
                      setTxnPage(1);
                    }}
                    aria-label="Filter transactions by status"
                    className={`${INPUT} w-auto min-w-[120px]`}
                  >
                    <option value="ALL">All Status</option>
                    <option value="ISSUED">Issued</option>
                    <option value="OVERDUE">Overdue</option>
                    <option value="RETURNED">Returned</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={
                            paginatedTransactions.length > 0 &&
                            paginatedTransactions.every((c) => selectedTxnIds.includes(c.id))
                          }
                          onChange={() => {
                            const ids = paginatedTransactions.map((c) => c.id);
                            const all = ids.every((id) => selectedTxnIds.includes(id));
                            setSelectedTxnIds((prev) =>
                              all
                                ? prev.filter((id) => !ids.includes(id))
                                : Array.from(new Set([...prev, ...ids])),
                            );
                          }}
                          aria-label="Select all visible transactions"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                        />
                      </th>
                      <th className="py-2 pr-3">Txn ID</th>
                      <th className="py-2 pr-3">Member Name</th>
                      <th className="py-2 pr-3">Member Type</th>
                      <th className="py-2 pr-3">Book Title</th>
                      <th className="py-2 pr-3">Issue Date</th>
                      <th className="py-2 pr-3">Due Date</th>
                      <th className="py-2 pr-3">Return Date</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {paginatedTransactions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={10}
                          className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No circulation transactions found.
                        </td>
                      </tr>
                    ) : (
                      paginatedTransactions.map((c) => (
                        <tr
                          key={c.id}
                          className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition-colors"
                        >
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedTxnIds.includes(c.id)}
                              onChange={() =>
                                setSelectedTxnIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id],
                                )
                              }
                              aria-label={`Select ${c.circulationRef}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                            {c.circulationRef}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {c.memberName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                c.memberType === "STUDENT"
                                  ? "bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              }`}
                            >
                              {c.memberType}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            {c.bookTitle}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {formatShortDate(c.issueDate)}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {formatShortDate(c.dueDate)}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {formatShortDate(c.returnDate)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${CIRC_BADGE[c.status]}`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {workspace.canManageLibrary && c.status !== "RETURNED" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleReturnBook(c.id, "GOOD")}
                                  title="Mark returned"
                                  aria-label={`Mark ${c.circulationRef} returned`}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-[#1E293B]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {selectedTxnIds.length} Selected
                  </span>
                  {workspace.canManageLibrary && selectedTxnIds.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBulkMarkReturned}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Mark Returned
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    <span>Rows per page:</span>
                    <select
                      value={txnRowsPerPage}
                      onChange={(e) => {
                        setTxnRowsPerPage(Number(e.target.value));
                        setTxnPage(1);
                      }}
                      aria-label="Transaction rows per page"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                    </select>
                  </label>
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {filteredTransactions.length === 0
                      ? "0 of 0"
                      : `${(safeTxnPage - 1) * txnRowsPerPage + 1}–${Math.min(
                          safeTxnPage * txnRowsPerPage,
                          filteredTransactions.length,
                        )} of ${filteredTransactions.length}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeTxnPage <= 1}
                      onClick={() => setTxnPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous transactions page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                      {safeTxnPage}
                    </span>
                    <button
                      type="button"
                      disabled={safeTxnPage >= totalTxnPages}
                      onClick={() => setTxnPage((p) => Math.min(totalTxnPages, p + 1))}
                      aria-label="Next transactions page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Quick Lookup & Recent Activity */}
            <div className="lg:col-span-3 space-y-4">
              <div className={CARD}>
                <div className="flex items-center gap-2">
                  <Search
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Quick Lookup
                  </h2>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F1F5F9] p-1 dark:bg-[#0B1222]">
                  <button
                    type="button"
                    onClick={() => setLookupMode("MEMBER")}
                    className={`rounded-lg py-1.5 text-xs font-bold transition ${
                      lookupMode === "MEMBER"
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                        : "text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    Member
                  </button>
                  <button
                    type="button"
                    onClick={() => setLookupMode("BOOK")}
                    className={`rounded-lg py-1.5 text-xs font-bold transition ${
                      lookupMode === "BOOK"
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                        : "text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    Book
                  </button>
                </div>
                <input
                  type="search"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder={
                    lookupMode === "MEMBER"
                      ? "Search member by name or ID..."
                      : "Search book by title or ISBN..."
                  }
                  className={`${INPUT} mt-2.5`}
                />
                <div className="mt-2.5 space-y-2">
                  {lookupMode === "MEMBER"
                    ? (lookupResults as typeof workspace.members).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setIssueMemberId(m.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-[11px] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                        >
                          <span className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {m.memberName}
                          </span>
                          <span className="shrink-0 text-[#64748B] dark:text-[#94A3B8]">
                            {m.activeIssuedCount}/{m.maxBooksAllowed}
                          </span>
                        </button>
                      ))
                    : (lookupResults as typeof workspace.books).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setIssueBookId(b.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-[11px] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                        >
                          <span className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {b.title}
                          </span>
                          <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
                            {b.availableCopies} avail
                          </span>
                        </button>
                      ))}
                </div>
              </div>

              <div className={CARD}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recent Activity (Today)
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange("register")}
                    className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                  >
                    View All
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {recentCirculations.slice(0, 3).map((item) => {
                    const isReturned = item.status === "RETURNED";
                    return (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {isReturned ? "Book Returned" : "Book Issued"}
                          </p>
                          <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {item.bookTitle} · {isReturned ? "by" : "to"} {item.memberName}
                          </p>
                        </div>
                        <span className="shrink-0 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {formatShortDate(isReturned ? item.returnDate : item.issueDate)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: CIRCULATION REGISTER */}
      {activeTab === "register" && (
        <div className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Circulation Register ({filteredRegister.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative block min-w-[210px]">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search book or member..."
                  className={`${INPUT} pl-10`}
                />
              </label>
              <select
                value={registerFilter}
                onChange={(e) => setRegisterFilter(e.target.value as "ALL" | CirculationStatus)}
                aria-label="Filter circulation register by status"
                className={`${INPUT} w-auto min-w-[140px]`}
              >
                <option value="ALL">All Statuses</option>
                <option value="ISSUED">ISSUED</option>
                <option value="OVERDUE">OVERDUE</option>
                <option value="RETURNED">RETURNED</option>
              </select>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {filteredRegister.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No circulation records matching the selected filter.
              </p>
            ) : (
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Book</th>
                    <th className="py-2 pr-3">Member</th>
                    <th className="py-2 pr-3">Issue Date</th>
                    <th className="py-2 pr-3">Due Date</th>
                    <th className="py-2 pr-3">Return Date</th>
                    <th className="py-2 pr-3">Condition</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {filteredRegister.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {c.circulationRef}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {c.bookTitle}
                      </td>
                      <td className="py-2.5 pr-3">
                        {c.memberName}{" "}
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          ({c.memberCardNumber})
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">{formatShortDate(c.issueDate)}</td>
                      <td className="py-2.5 pr-3">{formatShortDate(c.dueDate)}</td>
                      <td className="py-2.5 pr-3">{formatShortDate(c.returnDate)}</td>
                      <td className="py-2.5 pr-3">{c.returnCondition ?? "—"}</td>
                      <td className="py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${CIRC_BADGE[c.status]}`}
                        >
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      {showBookModal && workspace.canManageLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingBookId ? "Edit book" : "Add new book"}
        >
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingBookId ? "Edit Book" : "Add Book to Catalogue"}
              </h3>
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                aria-label="Close book modal"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveBook} className="space-y-3">
              <div>
                <label
                  htmlFor="lib-book-title"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Book Title
                </label>
                <input
                  id="lib-book-title"
                  type="text"
                  required
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="e.g., Concept of Physics Vol 1"
                  className={INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="lib-book-author"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Author
                </label>
                <input
                  id="lib-book-author"
                  type="text"
                  required
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  placeholder="e.g., H. C. Verma"
                  className={INPUT}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="lib-book-category"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Category
                  </label>
                  <select
                    id="lib-book-category"
                    value={bookCategoryId}
                    onChange={(e) => setBookCategoryId(e.target.value)}
                    className={INPUT}
                  >
                    {workspace.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="lib-book-copies"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Total Copies
                  </label>
                  <input
                    id="lib-book-copies"
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={bookCopies}
                    onChange={(e) => setBookCopies(e.target.value)}
                    className={INPUT}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="lib-book-isbn"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    ISBN
                  </label>
                  <input
                    id="lib-book-isbn"
                    type="text"
                    value={bookIsbn}
                    onChange={(e) => setBookIsbn(e.target.value)}
                    placeholder="978-93-..."
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lib-book-shelf"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Shelf Location
                  </label>
                  <input
                    id="lib-book-shelf"
                    type="text"
                    value={bookShelf}
                    onChange={(e) => setBookShelf(e.target.value)}
                    placeholder="Rack A-04"
                    className={INPUT}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {editingBookId ? "Update Book" : "Add Book"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import Books CSV Modal */}
      {showImportModal && workspace.canManageLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Import books from CSV"
        >
          <div className={`${CARD} w-full max-w-lg space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Import Books (CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import modal"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleImportBooksCsv} className="space-y-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV rows with columns:{" "}
                <code className="font-mono">title,author,isbn,categoryCode,shelfLocation,totalCopies</code>
              </p>
              <textarea
                rows={6}
                value={importCsvText}
                onChange={(e) => setImportCsvText(e.target.value)}
                aria-label="CSV rows to import"
                className={`${INPUT} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Import Rows
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Change Category Modal */}
      {showBulkCategoryModal && workspace.canManageLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Bulk change book category"
        >
          <div className={`${CARD} w-full max-w-sm space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Change Category ({selectedBookIds.length} Selected)
              </h3>
              <button
                type="button"
                onClick={() => setShowBulkCategoryModal(false)}
                aria-label="Close bulk category modal"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleBulkChangeCategory} className="space-y-3">
              <select
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                aria-label="Target category"
                className={INPUT}
              >
                {workspace.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkCategoryModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Apply Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Library Member Modal */}
      {showAddMemberModal && workspace.canManageLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Register library member"
        >
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Register Library Member
              </h3>
              <button
                type="button"
                onClick={() => setShowAddMemberModal(false)}
                aria-label="Close member modal"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleRegisterMember} className="space-y-3">
              <div>
                <label
                  htmlFor="lib-member-type"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Member Type
                </label>
                <select
                  id="lib-member-type"
                  value={memberType}
                  onChange={(e) => {
                    const nextType = e.target.value as LibraryMemberType;
                    setMemberType(nextType);
                    if (nextType === "STUDENT") {
                      setLinkedProfileId(workspace.studentOptions?.[0]?.id ?? "");
                    } else if (nextType === "TEACHER") {
                      setLinkedProfileId(workspace.teacherOptions?.[0]?.id ?? "");
                    } else {
                      setLinkedProfileId("");
                    }
                  }}
                  className={INPUT}
                >
                  {LIBRARY_MEMBER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {memberType === "STUDENT" && (
                <div>
                  <label
                    htmlFor="lib-student-select"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Select Student
                  </label>
                  <select
                    id="lib-student-select"
                    value={linkedProfileId}
                    onChange={(e) => setLinkedProfileId(e.target.value)}
                    className={INPUT}
                  >
                    {(workspace.studentOptions ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.studentName} ({s.admissionNumber} · {s.className} {s.sectionName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {memberType === "TEACHER" && (
                <div>
                  <label
                    htmlFor="lib-teacher-select"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Select Teacher
                  </label>
                  <select
                    id="lib-teacher-select"
                    value={linkedProfileId}
                    onChange={(e) => setLinkedProfileId(e.target.value)}
                    className={INPUT}
                  >
                    {(workspace.teacherOptions ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.employeeCode} · {t.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {memberType === "STAFF" && (
                <>
                  <div>
                    <label
                      htmlFor="lib-staff-name"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                    >
                      Staff Member Name
                    </label>
                    <input
                      id="lib-staff-name"
                      type="text"
                      required
                      value={manualMemberName}
                      onChange={(e) => setManualMemberName(e.target.value)}
                      placeholder="Full name"
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lib-staff-dept"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                    >
                      Department
                    </label>
                    <input
                      id="lib-staff-dept"
                      type="text"
                      value={manualDepartment}
                      onChange={(e) => setManualDepartment(e.target.value)}
                      className={INPUT}
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="lib-max-books"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Max Books Allowed
                </label>
                <input
                  id="lib-max-books"
                  type="number"
                  min={1}
                  max={20}
                  value={maxBooksAllowed}
                  onChange={(e) => setMaxBooksAllowed(e.target.value)}
                  className={INPUT}
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Register Member
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import Members CSV Modal */}
      {showImportMembersModal && workspace.canManageLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Import members from CSV"
        >
          <div className={`${CARD} w-full max-w-lg space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Import Library Members (CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportMembersModal(false)}
                aria-label="Close import members modal"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleImportMembersCsv} className="space-y-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV rows:{" "}
                <code className="font-mono">memberType,memberName,memberCode,departmentOrClass,maxBooksAllowed</code>
              </p>
              <textarea
                rows={6}
                value={importMembersCsvText}
                onChange={(e) => setImportMembersCsvText(e.target.value)}
                aria-label="Member CSV rows to import"
                className={`${INPUT} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportMembersModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Import Members
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Details Modal */}
      {inspectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Book details"
        >
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {inspectedBook.categoryName}
                </span>
                <h3 className="mt-1.5 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {inspectedBook.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  by {inspectedBook.author}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedBook(null)}
                aria-label="Close book details"
                className="rounded-lg p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className={`${SUBTLE} grid grid-cols-2 gap-3 text-xs`}>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  ISBN
                </p>
                <p className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {inspectedBook.isbn ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Shelf Location
                </p>
                <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {inspectedBook.shelfLocation ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Available / Total
                </p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  {inspectedBook.availableCopies} / {inspectedBook.totalCopies}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Currently Issued
                </p>
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  {inspectedBook.issuedCopies}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {workspace.canManageLibrary && (
                <button
                  type="button"
                  onClick={() => {
                    const b = inspectedBook;
                    setInspectedBook(null);
                    startEditBook(b);
                  }}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  Edit Book
                </button>
              )}
              {workspace.canManageLibrary && inspectedBook.availableCopies > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIssueBookId(inspectedBook.id);
                    setInspectedBook(null);
                    handleTabChange("issue-return");
                  }}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white"
                >
                  Issue Book
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
