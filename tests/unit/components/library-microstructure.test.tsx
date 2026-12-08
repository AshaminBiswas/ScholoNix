// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LibraryWorkspace } from "@/modules/library/components/library-workspace";
import type { LibraryWorkspaceSnapshot } from "@/modules/library/types";

function buildLibraryWorkspace(
  overrides?: Partial<LibraryWorkspaceSnapshot>,
): LibraryWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Nalanda Academy",
    schoolSlug: "nalanda",
    canManageLibrary: true,
    viewerRole: "SCHOOL_ADMIN",
    summary: {
      totalCategories: 2,
      totalTitles: 2,
      totalCopies: 6,
      availableCopies: 5,
      activeMembers: 1,
      activeIssuedCount: 1,
      overdueCount: 1,
      returnedCount: 0,
    },
    categories: [
      {
        id: "cat-science",
        schoolId: "sch-1",
        code: "SCI",
        name: "Science & Technology",
        description: "Physics & Chemistry",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
      {
        id: "cat-fiction",
        schoolId: "sch-1",
        code: "FIC",
        name: "Literature & Fiction",
        description: "Novels",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    books: [
      {
        id: "book-1",
        schoolId: "sch-1",
        accessionCode: "ACC-00001",
        isbn: "978-8177091878",
        title: "Concepts of Physics",
        author: "H. C. Verma",
        publisher: "Bharati Bhawan",
        categoryId: "cat-science",
        categoryName: "Science & Technology",
        shelfLocation: "Rack S-12",
        totalCopies: 4,
        availableCopies: 3,
        issuedCopies: 1,
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
      {
        id: "book-2",
        schoolId: "sch-1",
        accessionCode: "ACC-00002",
        isbn: null,
        title: "Malgudi Days",
        author: "R. K. Narayan",
        publisher: null,
        categoryId: "cat-fiction",
        categoryName: "Literature & Fiction",
        shelfLocation: "Rack F-03",
        totalCopies: 2,
        availableCopies: 2,
        issuedCopies: 0,
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    members: [
      {
        id: "mem-1",
        schoolId: "sch-1",
        cardNumber: "LIB-2026-0001",
        memberType: "STUDENT",
        linkedProfileId: "stu-1",
        memberName: "Aarav Kulkarni",
        memberCode: "ADM-2026-001",
        departmentOrClass: "Class IX - A",
        maxBooksAllowed: 3,
        activeIssuedCount: 1,
        status: "ACTIVE",
        joinedAt: "2026-12-01",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    circulations: [
      {
        id: "circ-1",
        schoolId: "sch-1",
        circulationRef: "CIR-2026-0001",
        bookId: "book-1",
        bookTitle: "Concepts of Physics",
        accessionCode: "ACC-00001",
        categoryName: "Science & Technology",
        memberId: "mem-1",
        memberCardNumber: "LIB-2026-0001",
        memberName: "Aarav Kulkarni",
        memberType: "STUDENT",
        memberSubLabel: "Class IX - A",
        issueDate: "2026-11-10",
        dueDate: "2026-11-24",
        returnDate: null,
        status: "OVERDUE",
        overdueDays: 8,
        returnCondition: null,
        remarks: null,
        issuedByUserId: "adm-1",
        issuedByName: "Librarian",
        returnedByUserId: null,
        returnedByName: null,
        createdAt: "2026-11-10T08:00:00.000Z",
        updatedAt: "2026-11-10T08:00:00.000Z",
      },
    ],
    studentOptions: [
      {
        id: "stu-1",
        studentName: "Aarav Kulkarni",
        admissionNumber: "ADM-2026-001",
        className: "Class IX",
        sectionName: "A",
      },
    ],
    teacherOptions: [
      {
        id: "tch-1",
        fullName: "Mrs. Kavita Joshi",
        employeeCode: "EMP-101",
        department: "Physics",
      },
    ],
    ...overrides,
  };
}

describe("Library Basic Micro-Structure UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders dual light/dark cards, filters catalogue by category/search, and adds a book & category", async () => {
    const initial = buildLibraryWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <LibraryWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />,
    );

    expect(screen.getByText("Library")).toBeTruthy();
    expect(container.querySelector(".dark\\:bg-\\[\\#0F172A\\]\\/95")).toBeTruthy();
    expect(container.querySelector(".dark\\:text-\\[\\#F8FAFC\\]")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Book Catalogue (2)" }));
    expect(screen.getByText("Concepts of Physics")).toBeTruthy();
    expect(screen.getByText("Malgudi Days")).toBeTruthy();

    // Filter catalogue by category
    fireEvent.change(screen.getByLabelText("Filter catalogue by category"), {
      target: { value: "cat-fiction" },
    });
    expect(screen.queryByText("Concepts of Physics")).toBeNull();
    expect(screen.getByText("Malgudi Days")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter catalogue by category"), {
      target: { value: "ALL" },
    });

    const getPostCalls = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/school/library" && init?.method === "POST",
      );

    // Add Category
    fireEvent.click(screen.getByRole("tab", { name: "Categories (2)" }));
    fireEvent.change(screen.getByLabelText("Category Code"), { target: { value: "HIST" } });
    fireEvent.change(screen.getByLabelText("Category Name"), { target: { value: "History" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Category" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(1));
    expect(JSON.parse(String(getPostCalls()[0]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPSERT_CATEGORY",
      code: "HIST",
      name: "History",
    });

    // Add Book
    fireEvent.click(screen.getByRole("tab", { name: "Book Catalogue (2)" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Add New Book" })[0]!);
    fireEvent.change(screen.getByLabelText("Book Title"), { target: { value: "Modern Physics" } });
    fireEvent.change(screen.getByLabelText("Author"), { target: { value: "R. Murugeshan" } });
    fireEvent.change(screen.getByLabelText("Total Copies"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Book" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(2));
    expect(JSON.parse(String(getPostCalls()[1]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPSERT_BOOK",
      title: "Modern Physics",
      author: "R. Murugeshan",
      totalCopies: 6,
    });
  });

  it("switches to Issue & Return, Library Members, and Circulation Register tabs and executes actions", async () => {
    const initial = buildLibraryWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<LibraryWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />);

    const getPostCalls = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/school/library" && init?.method === "POST",
      );

    // 1. Issue & Return Tab
    fireEvent.click(screen.getByRole("tab", { name: "Issue & Return (1)" }));
    fireEvent.change(screen.getByLabelText("Select Book"), { target: { value: "book-2" } });
    fireEvent.change(screen.getByLabelText("Due Date"), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Issue Book" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(1));
    expect(JSON.parse(String(getPostCalls()[0]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "ISSUE_BOOK",
      bookId: "book-2",
      memberId: "mem-1",
      dueDate: "2026-12-20",
    });

    // Return active book
    fireEvent.click(screen.getByRole("button", { name: "Return Book" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(2));
    expect(JSON.parse(String(getPostCalls()[1]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "RETURN_BOOK",
      circulationId: "circ-1",
      condition: "GOOD",
    });

    // 2. Members Tab
    fireEvent.click(screen.getByRole("tab", { name: "Members (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));
    fireEvent.click(screen.getByRole("button", { name: "Register Member" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(3));
    expect(JSON.parse(String(getPostCalls()[2]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "REGISTER_MEMBER",
      memberType: "STUDENT",
      linkedProfileId: "stu-1",
    });

    fireEvent.click(screen.getByRole("button", { name: "Suspend Card" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(4));
    expect(JSON.parse(String(getPostCalls()[3]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "TOGGLE_MEMBER_STATUS",
      memberId: "mem-1",
      status: "SUSPENDED",
    });

    // 3. Circulation Register Tab
    fireEvent.click(screen.getByRole("tab", { name: "Circulation Register (1)" }));
    expect(screen.getByText("CIR-2026-0001")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter circulation register by status"), {
      target: { value: "RETURNED" },
    });
    expect(screen.getByText("No circulation records matching the selected filter.")).toBeTruthy();
  });
});
