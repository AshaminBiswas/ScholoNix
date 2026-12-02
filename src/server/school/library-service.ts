import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { parentRepository } from "@/server/school/parent-repository";
import {
  formatAccessionCode,
  formatCirculationRef,
  formatLibraryCardNumber,
  withLiveCirculationStatus,
} from "@/modules/library/library-utils";
import type {
  BookCategoryRecord,
  CirculationRecord,
  LibraryBookRecord,
  LibraryMemberRecord,
  LibraryWorkspaceSnapshot,
} from "@/modules/library/types";
import type { LibraryActionInput } from "@/modules/library/schemas";
import { libraryStore } from "./library-store";

export interface LibraryActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isLibraryLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF"
  );
}

async function resolveOwnProfileIds(actor: LibraryActorContext): Promise<{
  studentIds: Set<string>;
  teacherId: string | null;
}> {
  const upper = actor.role.toUpperCase();
  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const ids = new Set(
      (snap?.students ?? [])
        .filter(
          (s) =>
            (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.phone && s.phone.trim() === actorPhone),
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
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    const ids = new Set<string>(guardian?.wards.map((w) => w.studentId) ?? []);
    if (ids.size === 0) {
      for (const s of studentSnap?.students ?? []) {
        if (
          (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
          (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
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
        (actorEmail && item.email && item.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && item.phone && item.phone.trim() === actorPhone),
    );
    return { studentIds: new Set<string>(), teacherId: t?.id ?? null };
  }

  return { studentIds: new Set<string>(), teacherId: null };
}

function buildLibrarySummary(
  categories: BookCategoryRecord[],
  books: LibraryBookRecord[],
  members: LibraryMemberRecord[],
  circulations: CirculationRecord[],
) {
  return {
    totalCategories: categories.length,
    totalTitles: books.length,
    totalCopies: books.reduce((sum, b) => sum + b.totalCopies, 0),
    availableCopies: books.reduce((sum, b) => sum + b.availableCopies, 0),
    activeMembers: members.filter((m) => m.status === "ACTIVE").length,
    activeIssuedCount: circulations.filter((c) => c.status === "ISSUED" || c.status === "OVERDUE")
      .length,
    overdueCount: circulations.filter((c) => c.status === "OVERDUE").length,
    returnedCount: circulations.filter((c) => c.status === "RETURNED").length,
  };
}

export const libraryService = {
  async getStudentPortalBooks(params: {
    schoolId: string;
    studentId: string | null;
  }): Promise<
    Array<{
      id: string;
      circulationRef: string;
      bookTitle: string;
      accessionCode: string;
      issueDate: string;
      dueDate: string;
      returnDate: string | null;
      status: string;
      overdueDays: number;
    }>
  > {
    if (!params.studentId) return [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const state = await libraryStore.getState(params.schoolId);
    const studentMemberIds = new Set(
      state.members
        .filter((m) => m.memberType === "STUDENT" && m.linkedProfileId === params.studentId)
        .map((m) => m.id),
    );
    if (studentMemberIds.size === 0) return [];

    return state.circulations
      .filter((c) => studentMemberIds.has(c.memberId))
      .slice(0, 10)
      .map((c) => {
        const live = withLiveCirculationStatus(c, todayIso);
        return {
          id: live.id,
          circulationRef: live.circulationRef,
          bookTitle: live.bookTitle,
          accessionCode: live.accessionCode,
          issueDate: live.issueDate,
          dueDate: live.dueDate,
          returnDate: live.returnDate,
          status: live.status,
          overdueDays: live.overdueDays,
        };
      });
  },

  async getWorkspace(actor: LibraryActorContext): Promise<LibraryWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "library:read",
    );

    const isLeadership = isLibraryLeadership(actor.role);
    const canManageLibrary =
      isLeadership &&
      hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "library:write");

    const todayIso = new Date().toISOString().slice(0, 10);

    const [state, studentSnap, teacherSnap, ownIds] = await Promise.all([
      libraryStore.getState(actor.schoolId),
      isLeadership ? studentRepository.getSnapshot(actor.schoolId).catch(() => null) : Promise.resolve(null),
      isLeadership ? teacherRepository.getSnapshot(actor.schoolId).catch(() => null) : Promise.resolve(null),
      isLeadership ? Promise.resolve({ studentIds: new Set<string>(), teacherId: null }) : resolveOwnProfileIds(actor),
    ]);

    const visibleMembers = isLeadership
      ? state.members
      : state.members.filter((m) => {
          if (actor.role.toUpperCase() === "TEACHER") {
            return m.memberType === "TEACHER" && ownIds.teacherId !== null && m.linkedProfileId === ownIds.teacherId;
          }
          return m.memberType === "STUDENT" && m.linkedProfileId !== null && ownIds.studentIds.has(m.linkedProfileId);
        });

    const visibleMemberIds = new Set(visibleMembers.map((m) => m.id));
    const liveCirculations = state.circulations
      .filter((c) => isLeadership || visibleMemberIds.has(c.memberId))
      .map((c) => withLiveCirculationStatus(c, todayIso));

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        booksCount: state.books.length,
        circulationsCount: liveCirculations.length,
      },
      "Library workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canManageLibrary,
      viewerRole: actor.role,
      summary: buildLibrarySummary(state.categories, state.books, visibleMembers, liveCirculations),
      categories: state.categories,
      books: state.books,
      members: visibleMembers,
      circulations: liveCirculations,
      studentOptions: studentSnap
        ? studentSnap.students.map((s) => ({
            id: s.id,
            studentName: s.studentName,
            admissionNumber: s.admissionNumber,
            className: s.currentGrade,
            sectionName: s.currentSection || "A",
          }))
        : undefined,
      teacherOptions: teacherSnap
        ? teacherSnap.teachers.map((t) => ({
            id: t.id,
            fullName: t.fullName,
            employeeCode: t.employeeCode,
            department: t.department,
          }))
        : undefined,
    };
  },

  async applyAction(
    actor: LibraryActorContext,
    input: LibraryActionInput,
  ): Promise<{
    isCreated: boolean;
    category?: BookCategoryRecord;
    book?: LibraryBookRecord;
    member?: LibraryMemberRecord;
    circulation?: CirculationRecord;
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "library:write",
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "UPSERT_CATEGORY") {
      if (!input.code) {
        throw new ValidationError("Category code must contain alphanumeric characters.");
      }

      let saved!: BookCategoryRecord;
      let isCreated = true;

      await libraryStore.saveState(actor.schoolId, (state) => {
        const dup = state.categories.find(
          (c) => c.code === input.code && c.id !== (input.id ?? ""),
        );
        if (dup) {
          throw new ConflictError(`Book category code '${input.code}' already exists.`);
        }

        const existingIdx = input.id ? state.categories.findIndex((c) => c.id === input.id) : -1;
        if (existingIdx >= 0) {
          isCreated = false;
          const prev = state.categories[existingIdx]!;
          saved = {
            ...prev,
            code: input.code,
            name: input.name,
            description: input.description ?? "",
            updatedAt: nowIso,
          };
          const nextCategories = [...state.categories];
          nextCategories[existingIdx] = saved;
          const nextBooks = state.books.map((b) =>
            b.categoryId === saved.id ? { ...b, categoryName: saved.name, updatedAt: nowIso } : b,
          );
          return { ...state, categories: nextCategories, books: nextBooks };
        }

        saved = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          code: input.code,
          name: input.name,
          description: input.description ?? "",
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...state, categories: [...state.categories, saved] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LIBRARY_CATEGORY_SAVED",
        entityType: "library_categories",
        entityId: saved.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { code: saved.code, name: saved.name, isCreated },
      });

      return { isCreated, category: saved };
    }

    if (input.action === "UPSERT_BOOK") {
      let saved!: LibraryBookRecord;
      let isCreated = true;

      await libraryStore.saveState(actor.schoolId, (state) => {
        const category = state.categories.find((c) => c.id === input.categoryId);
        if (!category) {
          throw new NotFoundError("Book category");
        }

        const existingIdx = input.id ? state.books.findIndex((b) => b.id === input.id) : -1;
        let nextSeq = state.nextAccessionSeq;
        let accessionCode = input.accessionCode?.trim().toUpperCase() || "";

        if (existingIdx >= 0) {
          isCreated = false;
          const prev = state.books[existingIdx]!;
          accessionCode = accessionCode || prev.accessionCode;
          const dup = state.books.find(
            (b) => b.accessionCode === accessionCode && b.id !== prev.id,
          );
          if (dup) {
            throw new ConflictError(`Accession code '${accessionCode}' already exists in catalogue.`);
          }
          if (input.totalCopies < prev.issuedCopies) {
            throw new ValidationError(
              `Total copies (${input.totalCopies}) cannot be less than currently issued copies (${prev.issuedCopies}).`,
            );
          }

          saved = {
            ...prev,
            accessionCode,
            isbn: input.isbn?.trim() || null,
            title: input.title,
            author: input.author,
            publisher: input.publisher?.trim() || null,
            categoryId: category.id,
            categoryName: category.name,
            shelfLocation: input.shelfLocation?.trim() || null,
            totalCopies: input.totalCopies,
            availableCopies: input.totalCopies - prev.issuedCopies,
            updatedAt: nowIso,
          };
          const nextBooks = [...state.books];
          nextBooks[existingIdx] = saved;
          return { ...state, books: nextBooks };
        }

        if (!accessionCode) {
          accessionCode = formatAccessionCode(nextSeq);
          nextSeq += 1;
        } else if (state.books.some((b) => b.accessionCode === accessionCode)) {
          throw new ConflictError(`Accession code '${accessionCode}' already exists in catalogue.`);
        }

        saved = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          accessionCode,
          isbn: input.isbn?.trim() || null,
          title: input.title,
          author: input.author,
          publisher: input.publisher?.trim() || null,
          categoryId: category.id,
          categoryName: category.name,
          shelfLocation: input.shelfLocation?.trim() || null,
          totalCopies: input.totalCopies,
          availableCopies: input.totalCopies,
          issuedCopies: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...state, nextAccessionSeq: nextSeq, books: [saved, ...state.books] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LIBRARY_BOOK_SAVED",
        entityType: "library_books",
        entityId: saved.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          accessionCode: saved.accessionCode,
          categoryName: saved.categoryName,
          totalCopies: saved.totalCopies,
          isCreated,
        },
      });

      return { isCreated, book: saved };
    }

    if (input.action === "REGISTER_MEMBER") {
      let memberName = input.memberName?.trim() || "";
      let memberCode = input.memberCode?.trim() || "";
      let departmentOrClass = input.departmentOrClass?.trim() || "";
      const linkedProfileId = input.linkedProfileId?.trim() || null;

      if (input.memberType === "STUDENT" && linkedProfileId) {
        const snap = await studentRepository.getSnapshot(actor.schoolId);
        const stu = snap.students.find((s) => s.id === linkedProfileId);
        if (!stu) throw new NotFoundError("Student");
        memberName = stu.studentName;
        memberCode = stu.admissionNumber;
        departmentOrClass = `${stu.currentGrade} - ${stu.currentSection || "A"}`;
      } else if (input.memberType === "TEACHER" && linkedProfileId) {
        const snap = await teacherRepository.getSnapshot(actor.schoolId, {
          asPlatformAdmin: true,
        });
        const teacher = snap.teachers.find((t) => t.id === linkedProfileId);
        if (!teacher) throw new NotFoundError("Teacher");
        memberName = teacher.fullName;
        memberCode = teacher.employeeCode;
        departmentOrClass = teacher.department;
      }

      if (!memberName) {
        throw new ValidationError("Select a student/teacher record or enter a member name.");
      }

      const defaultQuota = input.memberType === "STUDENT" ? 3 : 5;
      const maxBooksAllowed = input.maxBooksAllowed ?? defaultQuota;

      let member!: LibraryMemberRecord;
      await libraryStore.saveState(actor.schoolId, (state) => {
        if (
          linkedProfileId &&
          state.members.some(
            (m) => m.memberType === input.memberType && m.linkedProfileId === linkedProfileId,
          )
        ) {
          throw new ConflictError("This student/teacher already has an active library card.");
        }

        const seq = state.nextMemberSeq;
        member = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          cardNumber: formatLibraryCardNumber(todayIso, seq),
          memberType: input.memberType,
          linkedProfileId,
          memberName,
          memberCode: memberCode || `MEM-${String(seq).padStart(4, "0")}`,
          departmentOrClass: departmentOrClass || input.memberType,
          maxBooksAllowed,
          activeIssuedCount: 0,
          status: "ACTIVE",
          joinedAt: todayIso,
          updatedAt: nowIso,
        };

        return {
          ...state,
          nextMemberSeq: seq + 1,
          members: [member, ...state.members],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LIBRARY_MEMBER_REGISTERED",
        entityType: "library_members",
        entityId: member.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          cardNumber: member.cardNumber,
          memberType: member.memberType,
          maxBooksAllowed: member.maxBooksAllowed,
        },
      });

      return { isCreated: true, member };
    }

    if (input.action === "TOGGLE_MEMBER_STATUS") {
      let updated!: LibraryMemberRecord;
      await libraryStore.saveState(actor.schoolId, (state) => {
        const idx = state.members.findIndex((m) => m.id === input.memberId);
        if (idx < 0) throw new NotFoundError("Library member");
        const prev = state.members[idx]!;
        updated = { ...prev, status: input.status, updatedAt: nowIso };
        const nextMembers = [...state.members];
        nextMembers[idx] = updated;
        return { ...state, members: nextMembers };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LIBRARY_MEMBER_STATUS_UPDATED",
        entityType: "library_members",
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { cardNumber: updated.cardNumber, status: updated.status },
      });

      return { isCreated: false, member: updated };
    }

    if (input.action === "ISSUE_BOOK") {
      const issueDate = input.issueDate || todayIso;
      if (input.dueDate < issueDate) {
        throw new ValidationError("Due date must be on or after the issue date.");
      }

      let circulation!: CirculationRecord;
      await libraryStore.saveState(actor.schoolId, (state) => {
        const bookIdx = state.books.findIndex((b) => b.id === input.bookId);
        if (bookIdx < 0) throw new NotFoundError("Catalog book");
        const book = state.books[bookIdx]!;

        const memberIdx = state.members.findIndex((m) => m.id === input.memberId);
        if (memberIdx < 0) throw new NotFoundError("Library member");
        const member = state.members[memberIdx]!;

        if (member.status !== "ACTIVE") {
          throw new ValidationError(
            `Library card ${member.cardNumber} is SUSPENDED and cannot borrow books.`,
          );
        }
        if (member.activeIssuedCount >= member.maxBooksAllowed) {
          throw new ValidationError(
            `${member.memberName} has reached the borrowing limit (${member.activeIssuedCount}/${member.maxBooksAllowed}).`,
          );
        }
        if (book.availableCopies <= 0) {
          throw new ConflictError(`No copies of '${book.title}' are currently available.`);
        }
        if (
          state.circulations.some(
            (c) => !c.returnDate && c.bookId === book.id && c.memberId === member.id,
          )
        ) {
          throw new ConflictError(
            `${member.memberName} already has an active loan for '${book.title}'.`,
          );
        }

        const seq = state.nextCirculationSeq;
        circulation = withLiveCirculationStatus(
          {
            id: randomUUID(),
            schoolId: actor.schoolId,
            circulationRef: formatCirculationRef(issueDate, seq),
            bookId: book.id,
            bookTitle: book.title,
            accessionCode: book.accessionCode,
            categoryName: book.categoryName,
            memberId: member.id,
            memberCardNumber: member.cardNumber,
            memberName: member.memberName,
            memberType: member.memberType,
            memberSubLabel: member.departmentOrClass,
            issueDate,
            dueDate: input.dueDate,
            returnDate: null,
            status: "ISSUED",
            overdueDays: 0,
            returnCondition: null,
            remarks: input.remarks?.trim() || null,
            issuedByUserId: actor.userId,
            issuedByName: actor.userName,
            returnedByUserId: null,
            returnedByName: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          todayIso,
        );

        const nextBooks = [...state.books];
        nextBooks[bookIdx] = {
          ...book,
          availableCopies: book.availableCopies - 1,
          issuedCopies: book.issuedCopies + 1,
          updatedAt: nowIso,
        };

        const nextMembers = [...state.members];
        nextMembers[memberIdx] = {
          ...member,
          activeIssuedCount: member.activeIssuedCount + 1,
          updatedAt: nowIso,
        };

        return {
          ...state,
          nextCirculationSeq: seq + 1,
          books: nextBooks,
          members: nextMembers,
          circulations: [circulation, ...state.circulations],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LIBRARY_BOOK_ISSUED",
        entityType: "library_circulation",
        entityId: circulation.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          circulationRef: circulation.circulationRef,
          bookId: circulation.bookId,
          memberId: circulation.memberId,
          dueDate: circulation.dueDate,
        },
      });

      return { isCreated: true, circulation };
    }

    // RETURN_BOOK
    const returnDate = input.returnDate || todayIso;
    let returned!: CirculationRecord;

    await libraryStore.saveState(actor.schoolId, (state) => {
      const circIdx = state.circulations.findIndex((c) => c.id === input.circulationId);
      if (circIdx < 0) throw new NotFoundError("Circulation record");
      const prev = state.circulations[circIdx]!;

      if (prev.returnDate) {
        throw new ConflictError(`Book loan ${prev.circulationRef} has already been returned.`);
      }
      if (returnDate < prev.issueDate) {
        throw new ValidationError("Return date cannot be earlier than the issue date.");
      }

      returned = withLiveCirculationStatus(
        {
          ...prev,
          returnDate,
          returnCondition: input.condition,
          remarks: input.remarks?.trim() || prev.remarks,
          returnedByUserId: actor.userId,
          returnedByName: actor.userName,
          updatedAt: nowIso,
        },
        todayIso,
      );

      const nextCirculations = [...state.circulations];
      nextCirculations[circIdx] = returned;

      const nextBooks = state.books.map((b) => {
        if (b.id !== prev.bookId) return b;
        const nextIssued = Math.max(0, b.issuedCopies - 1);
        const restoredAvailable = input.condition === "LOST" ? b.availableCopies : b.availableCopies + 1;
        return {
          ...b,
          issuedCopies: nextIssued,
          availableCopies: Math.min(b.totalCopies, restoredAvailable),
          updatedAt: nowIso,
        };
      });

      const nextMembers = state.members.map((m) =>
        m.id === prev.memberId
          ? {
              ...m,
              activeIssuedCount: Math.max(0, m.activeIssuedCount - 1),
              updatedAt: nowIso,
            }
          : m,
      );

      return {
        ...state,
        books: nextBooks,
        members: nextMembers,
        circulations: nextCirculations,
      };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "LIBRARY_BOOK_RETURNED",
      entityType: "library_circulation",
      entityId: returned.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        circulationRef: returned.circulationRef,
        returnCondition: returned.returnCondition,
        overdueDays: returned.overdueDays,
      },
    });

    return { isCreated: false, circulation: returned };
  },
};
