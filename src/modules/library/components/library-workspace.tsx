"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  FolderPlus,
  LibraryBig,
  Plus,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { LIBRARY_MEMBER_TYPES, RETURN_CONDITIONS } from "@/modules/library/schemas";
import type {
  CirculationStatus,
  LibraryMemberType,
  LibraryWorkspaceSnapshot,
  ReturnCondition,
} from "@/modules/library/types";

const CARD =
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";
const SUBTLE =
  "rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] p-3.5 dark:border-[#272B4D] dark:bg-[#10132C]";
const INPUT =
  "w-full rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF] dark:placeholder:text-[#7E87B5]";

type LibraryTab = "catalogue" | "circulation" | "members" | "register";

const CIRC_BADGE: Record<CirculationStatus, string> = {
  ISSUED: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  OVERDUE: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  RETURNED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
};

function defaultDueDateIso(): string {
  const dt = new Date(Date.now() + 14 * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

export function LibraryWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: LibraryWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<LibraryWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<LibraryTab>("catalogue");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [registerFilter, setRegisterFilter] = useState<"ALL" | CirculationStatus>("ALL");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Add category form
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Add book form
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
  const [returnConditions, setReturnConditions] = useState<Record<string, ReturnCondition>>({});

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

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.books.filter((b) => {
      if (categoryFilter !== "ALL" && b.categoryId !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.accessionCode.toLowerCase().includes(q) ||
        (b.isbn ?? "").toLowerCase().includes(q)
      );
    });
  }, [workspace.books, categoryFilter, searchQuery]);

  const activeLoans = useMemo(
    () => workspace.circulations.filter((c) => c.status === "ISSUED" || c.status === "OVERDUE"),
    [workspace.circulations],
  );

  const filteredCirculations = useMemo(() => {
    if (registerFilter === "ALL") return workspace.circulations;
    return workspace.circulations.filter((c) => c.status === registerFilter);
  }, [workspace.circulations, registerFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Library – Basic
            </h1>
            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            Book catalogue &amp; categories, member cards, issue/return desk, and due-date circulation register.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Book Titles &amp; Copies
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {workspace.summary.totalTitles}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.summary.availableCopies} / {workspace.summary.totalCopies} copies available
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Book Categories
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#663CF6] dark:text-[#C4B5FD]">
            {workspace.summary.totalCategories}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Organized shelves &amp; genres
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Active Members
          </span>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.summary.activeMembers}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Students, teachers &amp; staff cards
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Active Loans &amp; Overdue
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#0284C7] dark:text-[#56C2FF]">
            {workspace.summary.activeIssuedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            {workspace.summary.overdueCount} overdue · {workspace.summary.returnedCount} returned
          </p>
        </div>
      </div>

      {/* Micro-Structure Tabs */}
      <nav
        aria-label="Library Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E5E8F5] bg-white/90 p-2 dark:border-[#272B4D] dark:bg-[#141731]/90"
      >
        {[
          {
            id: "catalogue" as const,
            label: `Book Catalogue (${workspace.books.length})`,
            icon: LibraryBig,
            show: true,
          },
          {
            id: "circulation" as const,
            label: `Issue & Return (${activeLoans.length})`,
            icon: ArrowLeftRight,
            show: workspace.canManageLibrary,
          },
          {
            id: "members" as const,
            label: `Library Members (${workspace.members.length})`,
            icon: Users,
            show: true,
          },
          {
            id: "register" as const,
            label: `Circulation Register (${workspace.circulations.length})`,
            icon: ClipboardList,
            show: true,
          },
        ]
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selected
                    ? "bg-[#663CF6] text-white shadow-xs"
                    : "text-[#4D5072] hover:bg-[#F3F5FC] hover:text-[#08093B] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: Book Catalogue & Categories */}
      {activeTab === "catalogue" && (
        <div className="space-y-6">
          {workspace.canManageLibrary && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Add Category */}
              <section className={CARD} aria-label="Add Book Category">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  <FolderPlus className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                  <span>Add Book Category</span>
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await runAction(
                      {
                        action: "UPSERT_CATEGORY",
                        code: catCode,
                        name: catName,
                        description: catDesc,
                      },
                      "Book category saved.",
                    );
                    if (ok) {
                      setCatCode("");
                      setCatName("");
                      setCatDesc("");
                    }
                  }}
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="cat-code"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Category Code
                    </label>
                    <input
                      id="cat-code"
                      className={INPUT}
                      placeholder="e.g. HIST"
                      value={catCode}
                      onChange={(e) => setCatCode(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cat-name"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Category Name
                    </label>
                    <input
                      id="cat-name"
                      className={INPUT}
                      placeholder="e.g. History & Civics"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cat-desc"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Description
                    </label>
                    <input
                      id="cat-desc"
                      className={INPUT}
                      placeholder="Optional shelf summary"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                  >
                    Save Category
                  </button>
                </form>
              </section>

              {/* Add Book to Catalogue */}
              <section className={`${CARD} lg:col-span-2`} aria-label="Add Book to Catalogue">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  <Plus className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                  <span>Add Book to Catalogue</span>
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await runAction(
                      {
                        action: "UPSERT_BOOK",
                        title: bookTitle,
                        author: bookAuthor,
                        isbn: bookIsbn || null,
                        categoryId: bookCategoryId || workspace.categories[0]?.id,
                        shelfLocation: bookShelf || null,
                        totalCopies: Number(bookCopies) || 1,
                      },
                      "Book added to library catalogue.",
                    );
                    if (ok) {
                      setBookTitle("");
                      setBookAuthor("");
                      setBookIsbn("");
                      setBookShelf("");
                      setBookCopies("5");
                    }
                  }}
                  className="mt-4 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="book-title"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Book Title
                      </label>
                      <input
                        id="book-title"
                        className={INPUT}
                        placeholder="e.g. Concepts of Physics"
                        value={bookTitle}
                        onChange={(e) => setBookTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="book-author"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Author
                      </label>
                      <input
                        id="book-author"
                        className={INPUT}
                        placeholder="e.g. H. C. Verma"
                        value={bookAuthor}
                        onChange={(e) => setBookAuthor(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label
                        htmlFor="book-category"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Category
                      </label>
                      <select
                        id="book-category"
                        className={INPUT}
                        value={bookCategoryId}
                        onChange={(e) => setBookCategoryId(e.target.value)}
                      >
                        {workspace.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="book-isbn"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        ISBN
                      </label>
                      <input
                        id="book-isbn"
                        className={INPUT}
                        placeholder="Optional ISBN"
                        value={bookIsbn}
                        onChange={(e) => setBookIsbn(e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="book-shelf"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Shelf / Rack
                      </label>
                      <input
                        id="book-shelf"
                        className={INPUT}
                        placeholder="e.g. Rack B-4"
                        value={bookShelf}
                        onChange={(e) => setBookShelf(e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="book-copies"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Total Copies
                      </label>
                      <input
                        id="book-copies"
                        type="number"
                        min={1}
                        max={500}
                        className={INPUT}
                        value={bookCopies}
                        onChange={(e) => setBookCopies(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                    >
                      Add Book
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          {/* Filter Bar */}
          <div className={`${CARD} grid grid-cols-1 gap-3 sm:grid-cols-2`}>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search library catalogue"
                placeholder="Search title, author, accession code, or ISBN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${INPUT} pl-8`}
              />
            </div>
            <select
              aria-label="Filter catalogue by category"
              className={INPUT}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories ({workspace.categories.length})</option>
              {workspace.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          {/* Book List */}
          <div className="space-y-3">
            {filteredBooks.length === 0 ? (
              <div className={`${CARD} py-10 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
                No books found in catalogue.
              </div>
            ) : (
              filteredBooks.map((book) => (
                <div
                  key={book.id}
                  className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {book.accessionCode}
                      </span>
                      <span className="rounded-full bg-[#E8F4FE] px-2 py-0.5 text-[10px] font-extrabold text-[#0369A1] dark:bg-[#112743] dark:text-[#7DD3FC]">
                        {book.categoryName}
                      </span>
                      {book.shelfLocation && (
                        <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                          Shelf {book.shelfLocation}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {book.title}
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      By {book.author}
                      {book.isbn ? ` · ISBN ${book.isbn}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        book.availableCopies > 0
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {book.availableCopies} / {book.totalCopies} Available
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Issue & Return Desk */}
      {activeTab === "circulation" && workspace.canManageLibrary && (
        <div className="space-y-6">
          <section className={CARD} aria-label="Issue Book">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <BookOpenCheck className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
              <span>Issue Book to Member</span>
            </h2>
            <form
              onSubmit={async (e) => {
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
                  "Book issued cleanly.",
                );
                if (ok) setIssueRemarks("");
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="issue-book-select"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Select Book
                  </label>
                  <select
                    id="issue-book-select"
                    className={INPUT}
                    value={issueBookId}
                    onChange={(e) => setIssueBookId(e.target.value)}
                  >
                    {workspace.books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.accessionCode} · {b.availableCopies} avail)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="issue-member-select"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Select Library Member
                  </label>
                  <select
                    id="issue-member-select"
                    className={INPUT}
                    value={issueMemberId}
                    onChange={(e) => setIssueMemberId(e.target.value)}
                  >
                    {workspace.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.memberName} ({m.cardNumber} · {m.activeIssuedCount}/{m.maxBooksAllowed})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="issue-date"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Issue Date
                  </label>
                  <input
                    id="issue-date"
                    type="date"
                    className={INPUT}
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="due-date"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Due Date
                  </label>
                  <input
                    id="due-date"
                    type="date"
                    className={INPUT}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="issue-remarks"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Remarks
                  </label>
                  <input
                    id="issue-remarks"
                    className={INPUT}
                    placeholder="Optional issue note"
                    value={issueRemarks}
                    onChange={(e) => setIssueRemarks(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !issueBookId || !issueMemberId}
                  className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Issue Book
                </button>
              </div>
            </form>
          </section>

          <section className={CARD} aria-label="Active Loans">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Checked-Out Books Awaiting Return ({activeLoans.length})
            </h2>
            {activeLoans.length === 0 ? (
              <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                No books currently checked out.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {activeLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 text-xs`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                          {loan.circulationRef}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${CIRC_BADGE[loan.status]}`}>
                          {loan.status}
                          {loan.overdueDays > 0 ? ` (${loan.overdueDays}d)` : ""}
                        </span>
                      </div>
                      <p className="mt-1 font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {loan.bookTitle} ({loan.accessionCode})
                      </p>
                      <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                        Issued to {loan.memberName} ({loan.memberCardNumber}) · Due {loan.dueDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Return condition for ${loan.circulationRef}`}
                        className="rounded-lg border border-[#D4DAF0] bg-white px-2 py-1 text-xs font-semibold text-[#08093B] dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF]"
                        value={returnConditions[loan.id] ?? "GOOD"}
                        onChange={(e) =>
                          setReturnConditions((prev) => ({
                            ...prev,
                            [loan.id]: e.target.value as ReturnCondition,
                          }))
                        }
                      >
                        {RETURN_CONDITIONS.map((cond) => (
                          <option key={cond} value={cond}>
                            {cond}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            {
                              action: "RETURN_BOOK",
                              circulationId: loan.id,
                              condition: returnConditions[loan.id] ?? "GOOD",
                            },
                            `Returned ${loan.bookTitle}.`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Return Book
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Library Members */}
      {activeTab === "members" && (
        <div className="space-y-6">
          {workspace.canManageLibrary && (
            <section className={CARD} aria-label="Register Library Member">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                <UserPlus className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                <span>Register Student / Teacher Library Card</span>
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await runAction(
                    {
                      action: "REGISTER_MEMBER",
                      memberType,
                      linkedProfileId: memberType === "STAFF" ? null : linkedProfileId || null,
                      memberName: memberType === "STAFF" ? manualMemberName : undefined,
                      departmentOrClass: memberType === "STAFF" ? manualDepartment : undefined,
                      maxBooksAllowed: Number(maxBooksAllowed) || 3,
                    },
                    "Library member card created.",
                  );
                }}
                className="mt-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="member-type"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Member Type
                    </label>
                    <select
                      id="member-type"
                      className={INPUT}
                      value={memberType}
                      onChange={(e) => {
                        const next = e.target.value as LibraryMemberType;
                        setMemberType(next);
                        setMaxBooksAllowed(next === "STUDENT" ? "3" : "5");
                        setLinkedProfileId(
                          next === "STUDENT"
                            ? (workspace.studentOptions?.[0]?.id ?? "")
                            : next === "TEACHER"
                              ? (workspace.teacherOptions?.[0]?.id ?? "")
                              : "",
                        );
                      }}
                    >
                      {LIBRARY_MEMBER_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {memberType !== "STAFF" ? (
                    <div>
                      <label
                        htmlFor="member-profile"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        {memberType === "STUDENT" ? "Student Profile" : "Teacher Profile"}
                      </label>
                      <select
                        id="member-profile"
                        className={INPUT}
                        value={linkedProfileId}
                        onChange={(e) => setLinkedProfileId(e.target.value)}
                      >
                        {memberType === "STUDENT"
                          ? (workspace.studentOptions ?? []).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.studentName} ({s.admissionNumber})
                              </option>
                            ))
                          : (workspace.teacherOptions ?? []).map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.fullName} ({t.employeeCode})
                              </option>
                            ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="manual-member-name"
                        className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                      >
                        Staff Full Name
                      </label>
                      <input
                        id="manual-member-name"
                        className={INPUT}
                        value={manualMemberName}
                        onChange={(e) => setManualMemberName(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="member-quota"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Borrowing Limit
                    </label>
                    <input
                      id="member-quota"
                      type="number"
                      min={1}
                      max={20}
                      className={INPUT}
                      value={maxBooksAllowed}
                      onChange={(e) => setMaxBooksAllowed(e.target.value)}
                    />
                  </div>
                </div>

                {memberType === "STAFF" && (
                  <input
                    aria-label="Staff Department"
                    className={INPUT}
                    value={manualDepartment}
                    onChange={(e) => setManualDepartment(e.target.value)}
                    placeholder="Department"
                  />
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                  >
                    Register Member
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="space-y-3">
            {workspace.members.length === 0 ? (
              <div className={`${CARD} py-8 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
                No library member records found.
              </div>
            ) : (
              workspace.members.map((m) => (
                <div
                  key={m.id}
                  className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {m.cardNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          m.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {m.status}
                      </span>
                      <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                        {m.memberType}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {m.memberName} ({m.memberCode})
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      {m.departmentOrClass} · Books Issued: {m.activeIssuedCount} / {m.maxBooksAllowed}
                    </p>
                  </div>
                  {workspace.canManageLibrary && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          {
                            action: "TOGGLE_MEMBER_STATUS",
                            memberId: m.id,
                            status: m.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                          },
                          `Member card ${m.status === "ACTIVE" ? "suspended" : "reactivated"}.`,
                        )
                      }
                      className="rounded-xl border border-[#D4DAF0] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#F3F5FF]"
                    >
                      {m.status === "ACTIVE" ? "Suspend Card" : "Activate Card"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Circulation Register */}
      {activeTab === "register" && (
        <section className={CARD} aria-label="Circulation Register">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Due Date &amp; Circulation Register ({filteredCirculations.length})
            </h2>
            <select
              aria-label="Filter circulation register by status"
              className="rounded-xl border border-[#D4DAF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#08093B] dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF]"
              value={registerFilter}
              onChange={(e) => setRegisterFilter(e.target.value as "ALL" | CirculationStatus)}
            >
              <option value="ALL">All Statuses</option>
              <option value="ISSUED">Issued</option>
              <option value="OVERDUE">Overdue</option>
              <option value="RETURNED">Returned</option>
            </select>
          </div>

          {filteredCirculations.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No circulation records matching the selected filter.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {filteredCirculations.map((c) => (
                <div
                  key={c.id}
                  className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 text-xs`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {c.circulationRef}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${CIRC_BADGE[c.status]}`}>
                        {c.status}
                        {c.overdueDays > 0 ? ` · ${c.overdueDays}d overdue` : ""}
                      </span>
                    </div>
                    <p className="mt-1 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {c.bookTitle} ({c.accessionCode})
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      Borrower: {c.memberName} ({c.memberCardNumber}) · Issued {c.issueDate} · Due{" "}
                      {c.dueDate}
                      {c.returnDate ? ` · Returned ${c.returnDate} (${c.returnCondition ?? "GOOD"})` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
