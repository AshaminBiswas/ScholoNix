import "server-only";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { QuestionBankAction, QuestionBankQuery } from "@/modules/question-bank/schemas";
import type {
  QuestionBankCategoryDTO,
  QuestionBankItemDTO,
  QuestionBankSetDTO,
  QuestionBankWorkspaceResponse,
} from "@/modules/question-bank/types";
import { parentRepository } from "@/server/school/parent-repository";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { questionBankRepository } from "@/server/school/question-bank-repository";
import { questionBankStorage } from "@/server/school/question-bank-storage";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface QuestionBankActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

const DEFAULT_ACADEMIC_YEARS = ["2026-2027", "2025-2026"];

function normalizeClassKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^class\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function normalizeYear(value?: string | null): string {
  if (!value) return "";
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim();
}

function formatClassLabel(className: string, sectionName: string): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function isSchoolAdminActor(role: string): boolean {
  return role === "SCHOOL_ADMIN" || role === "PRINCIPAL" || role === "PLATFORM_SUPER_ADMIN";
}

function isStudentOrParentActor(role: string): boolean {
  return role === "STUDENT" || role === "PARENT" || role === "GUARDIAN";
}

interface TeacherScopeInfo {
  teacherId: string;
  teacherName: string;
  classKeys: Set<string>;
  classes: Array<{ className: string; sectionName: string; label: string }>;
  subjects: Set<string>;
}

async function resolveTeacherScope(
  actor: QuestionBankActorContext,
): Promise<TeacherScopeInfo> {
  if (isSchoolAdminActor(actor.role)) {
    return {
      teacherId: actor.userId,
      teacherName: actor.userName || "School Admin",
      classKeys: new Set(),
      classes: [],
      subjects: new Set(),
    };
  }
  const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
  const teachers = snap?.teachers ?? [];
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
  const matched = teachers.find(
    (t) =>
      (t.userId && t.userId === actor.userId) ||
      (emailLower && t.email && t.email.trim().toLowerCase() === emailLower) ||
      (phoneDigits && t.phone && t.phone.replace(/\D/g, "") === phoneDigits),
  );
  if (!matched) {
    return {
      teacherId: actor.userId,
      teacherName: actor.userName || "Teacher",
      classKeys: new Set(),
      classes: [],
      subjects: new Set(),
    };
  }
  const classKeys = new Set<string>();
  const classesMap = new Map<string, { className: string; sectionName: string; label: string }>();
  const subjects = new Set<string>();
  for (const s of matched.subjects ?? []) {
    if (s?.trim()) subjects.add(s.trim());
  }
  for (const alloc of matched.allocations ?? []) {
    const cName = alloc.className?.trim() || "";
    const sec = alloc.sectionName?.trim() || "A";
    if (cName) {
      classKeys.add(`${normalizeClassKey(cName)}::${sec.toLowerCase()}`);
      classKeys.add(normalizeClassKey(cName));
      const key = `${cName}::${sec}`;
      if (!classesMap.has(key)) {
        classesMap.set(key, { className: cName, sectionName: sec, label: formatClassLabel(cName, sec) });
      }
    }
    if (alloc.subjectName?.trim() && alloc.subjectName.toLowerCase() !== "class teacher") {
      subjects.add(alloc.subjectName.trim());
    }
  }
  return {
    teacherId: matched.id,
    teacherName: matched.fullName || actor.userName || "Teacher",
    classKeys,
    classes: Array.from(classesMap.values()),
    subjects,
  };
}

function assertTeacherClassAccess(
  actorRole: string,
  scope: TeacherScopeInfo,
  className: string,
  sectionName: string,
): void {
  if (isSchoolAdminActor(actorRole)) return;
  if (scope.classKeys.size === 0) return; // unallocated teacher record falls back to school-level check
  const exact = `${normalizeClassKey(className)}::${(sectionName || "A").toLowerCase()}`;
  const loose = normalizeClassKey(className);
  if (!scope.classKeys.has(exact) && !scope.classKeys.has(loose)) {
    throw new AuthorizationError(
      `Forbidden: You are not assigned to ${formatClassLabel(className, sectionName)}.`,
    );
  }
}

async function resolveStudentClassFilter(
  actor: QuestionBankActorContext,
  studentId?: string,
): Promise<Array<{ classKey: string; section: string }>> {
  const [studentSnap, parentSnap] = await Promise.all([
    studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    actor.role === "STUDENT"
      ? Promise.resolve(null)
      : parentRepository.getSnapshot(actor.schoolId).catch(() => null),
  ]);
  const allStudents = studentSnap?.students ?? [];
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");

  if (actor.role === "STUDENT") {
    const matched = allStudents.filter(
      (st) =>
        (studentId && st.id === studentId) ||
        (emailLower && st.email?.trim().toLowerCase() === emailLower) ||
        (phoneDigits && st.phone?.replace(/\D/g, "") === phoneDigits) ||
        st.id === actor.userId,
    );
    return matched.map((st) => ({
      classKey: normalizeClassKey(st.currentGrade || ""),
      section: (st.currentSection || "").trim().toLowerCase(),
    }));
  }

  const guardian = (parentSnap?.guardians ?? []).find(
    (g) =>
      g.userId === actor.userId ||
      (emailLower && g.email?.trim().toLowerCase() === emailLower) ||
      (phoneDigits && g.phone?.replace(/\D/g, "") === phoneDigits),
  );
  const wardIds = new Set((guardian?.wards ?? []).map((w) => w.studentId));
  const matched = allStudents.filter((st) => {
    if (studentId && st.id === studentId && (wardIds.size === 0 || wardIds.has(st.id))) {
      return true;
    }
    if (wardIds.has(st.id)) return true;
    return (
      (emailLower && st.guardianEmail?.trim().toLowerCase() === emailLower) ||
      (phoneDigits && st.guardianPhone?.replace(/\D/g, "") === phoneDigits)
    );
  });
  return matched.map((st) => ({
    classKey: normalizeClassKey(st.currentGrade || ""),
    section: (st.currentSection || "").trim().toLowerCase(),
  }));
}

export const questionBankService = {
  async getWorkspace(
    actor: QuestionBankActorContext,
    query: QuestionBankQuery,
  ): Promise<QuestionBankWorkspaceResponse> {
    const isAdmin = isSchoolAdminActor(actor.role);
    const isLearner = isStudentOrParentActor(actor.role);
    const [raw, legacyBank, legacyPapers, teacherScope] = await Promise.all([
      questionBankRepository.listAllRaw(actor.schoolId),
      isLearner
        ? Promise.resolve([])
        : portalCoreStore.listQuestionBankItems({ schoolId: actor.schoolId }),
      isLearner
        ? Promise.resolve([])
        : portalCoreStore.listQuestionPapers({ schoolId: actor.schoolId }),
      isLearner ? Promise.resolve(null) : resolveTeacherScope(actor),
    ]);

    const storage = questionBankStorage.getStorageInfo();

    // If Student or Parent, strictly return ONLY published student-facing practice sets for their enrolled class(es)
    if (isLearner) {
      const enrolledClasses = await resolveStudentClassFilter(actor, query.studentId);
      const practiceSets: QuestionBankSetDTO[] = raw.sets
        .filter((s) => s.isPublishedToStudents && s.status === "PUBLISHED")
        .filter((s) => {
          if (enrolledClasses.length === 0) return false;
          const setClass = normalizeClassKey(s.className);
          const setSec = s.sectionName.trim().toLowerCase();
          return enrolledClasses.some(
            (ec) => ec.classKey === setClass && (!setSec || setSec === "all" || !ec.section || ec.section === setSec),
          );
        })
        .filter((s) => {
          if (query.subjectName && query.subjectName !== "ALL" && s.subjectName.toLowerCase() !== query.subjectName.toLowerCase()) {
            return false;
          }
          if (query.search?.trim()) {
            const needle = query.search.trim().toLowerCase();
            return `${s.title} ${s.subjectName} ${s.setType}`.toLowerCase().includes(needle);
          }
          return true;
        })
        .map((s) => ({
          ...s,
          questionsCount: s.items.length,
          isClonedByActor: false,
          // Never leak answer keys / explanations for Mock Tests to students/parents
          items: s.items.map((it) => ({
            ...it,
            answerKey: s.setType === "Revision Set" ? it.answerKey : undefined,
            explanation: s.setType === "Revision Set" ? it.explanation : undefined,
          })),
        }));

      const subjects = Array.from(new Set(practiceSets.map((s) => s.subjectName))).sort();
      return {
        view: "practice",
        stats: {
          totalQuestions: practiceSets.reduce((sum, s) => sum + s.questionsCount, 0),
          usedInExams: practiceSets.length,
          questionSets: practiceSets.length,
          categories: subjects.length,
        },
        filterOptions: {
          academicYears: Array.from(new Set([...DEFAULT_ACADEMIC_YEARS, ...practiceSets.map((s) => s.academicYear)])),
          classes: [],
          subjects,
        },
        storage,
        questions: { items: [], total: 0, page: 1, pageSize: query.pageSize, totalPages: 1 },
        sets: [],
        sharedSets: [],
        categories: [],
        practiceSets,
      };
    }

    // Merge legacy portalCoreStore items & papers (read-only compatibility — zero lost data)
    const knownIds = new Set(raw.items.map((i) => i.id));
    const mergedItems: QuestionBankItemDTO[] = [...raw.items];
    for (const lb of legacyBank) {
      if (knownIds.has(lb.id)) continue;
      mergedItems.push({
        id: lb.id,
        schoolId: lb.schoolId,
        categoryId: null,
        teacherId: lb.teacherId,
        teacherName: lb.teacherName,
        academicYear: "2026-2027",
        className: lb.className,
        sectionName: lb.sectionName || "A",
        subjectName: lb.subjectName,
        topic: lb.tags?.[0] || "General",
        prompt: lb.prompt,
        questionType: lb.questionType,
        difficulty: lb.difficulty,
        marks: lb.marks,
        options: lb.options ?? [],
        singleCorrect: lb.singleCorrect ?? true,
        correctOptionIndices: lb.correctOptionIndices ?? [],
        answerKey: lb.answerKey ?? null,
        explanation: lb.explanation ?? null,
        tags: lb.tags ?? [],
        categoryScope: lb.category,
        isFavorite: lb.isFavorite,
        usedInExamsCount: 0,
        imageProvider: null,
        imageStorageKey: null,
        imageUrl: lb.imageDataUrl ?? null,
        imageFileId: null,
        explanationImageProvider: null,
        explanationImageStorageKey: null,
        explanationImageUrl: lb.explanationImageDataUrl ?? null,
        explanationImageFileId: null,
        sourceKind: "legacy_bank",
        createdAt: lb.createdAt,
        updatedAt: lb.updatedAt,
      });
    }

    // Scope teacher visibility to own/shared items and assigned classes
    const scope = teacherScope!;
    const actorSetsClonedFrom = new Set(
      raw.sets
        .filter((s) => s.teacherId === scope.teacherId && s.clonedFromSetId)
        .map((s) => s.clonedFromSetId!),
    );

    const visibleItems = mergedItems.filter((it) => {
      if (isAdmin) return true;
      if (it.teacherId === scope.teacherId || it.categoryScope === "shared") return true;
      if (scope.classKeys.size === 0) return true;
      const exact = `${normalizeClassKey(it.className)}::${it.sectionName.toLowerCase()}`;
      return scope.classKeys.has(exact) || scope.classKeys.has(normalizeClassKey(it.className));
    });

    const yearNorm = normalizeYear(query.academicYear);
    const classNorm = query.className && query.className !== "ALL" ? normalizeClassKey(query.className) : "";
    const secNorm = query.sectionName && query.sectionName !== "ALL" ? query.sectionName.trim().toLowerCase() : "";
    const subjNorm = query.subjectName && query.subjectName !== "ALL" ? query.subjectName.trim().toLowerCase() : "";

    const matchesScope = (row: { academicYear: string; className: string; sectionName: string; subjectName: string }) => {
      if (yearNorm && normalizeYear(row.academicYear) !== yearNorm) return false;
      if (classNorm && normalizeClassKey(row.className) !== classNorm) return false;
      if (secNorm && row.sectionName.trim().toLowerCase() !== secNorm) return false;
      if (subjNorm && row.subjectName.trim().toLowerCase() !== subjNorm) return false;
      return true;
    };

    const scopedItems = visibleItems.filter((it) => it.categoryScope !== "archived" && matchesScope(it));

    // Apply search & filter drawer criteria
    const filteredQuestions = scopedItems.filter((it) => {
      if (query.categoryId && it.categoryId !== query.categoryId) return false;
      if (query.topic && it.topic.toLowerCase() !== query.topic.trim().toLowerCase()) return false;
      if (query.questionType && it.questionType !== query.questionType) return false;
      if (query.difficulty && it.difficulty !== query.difficulty) return false;
      if (query.favoritesOnly && !it.isFavorite) return false;
      if (query.search?.trim()) {
        const needle = query.search.trim().toLowerCase();
        const hay = `${it.prompt} ${it.topic} ${it.subjectName} ${it.tags.join(" ")} ${it.questionType}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const total = filteredQuestions.length;
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const safePage = Math.min(query.page, totalPages);
    const start = (safePage - 1) * query.pageSize;
    const pagedQuestions = filteredQuestions.slice(start, start + query.pageSize);

    // Categories with real counts and progress bar %
    const scopedCategories = raw.categories.filter(matchesScope);
    const maxCount = Math.max(
      1,
      ...scopedCategories.map(
        (c) =>
          scopedItems.filter(
            (it) => it.categoryId === c.id || it.topic.toLowerCase() === c.name.toLowerCase(),
          ).length,
      ),
    );
    const categories: QuestionBankCategoryDTO[] = scopedCategories.map((c) => {
      const count = scopedItems.filter(
        (it) => it.categoryId === c.id || it.topic.toLowerCase() === c.name.toLowerCase(),
      ).length;
      return {
        ...c,
        questionCount: count,
        coveragePercent: count > 0 ? Math.min(100, Math.round((count / maxCount) * 100)) : 0,
      };
    });

    // Sets (My Sets + legacy Question Papers merged cleanly)
    const knownPaperIds = new Set(raw.sets.map((s) => s.linkedPaperId).filter(Boolean));
    const mySets: QuestionBankSetDTO[] = raw.sets
      .filter((s) => (isAdmin ? s.sourceScope === "MINE" || s.teacherId === scope.teacherId : s.teacherId === scope.teacherId && s.sourceScope === "MINE"))
      .filter(matchesScope)
      .filter((s) => {
        if (!query.search?.trim()) return true;
        return `${s.title} ${s.subjectName} ${s.setType}`.toLowerCase().includes(query.search.trim().toLowerCase());
      })
      .map((s) => ({
        ...s,
        questionsCount: s.items.length,
        isClonedByActor: false,
      }));

    for (const lp of legacyPapers) {
      if (knownPaperIds.has(lp.id)) continue;
      if (!isAdmin && lp.teacherId !== scope.teacherId) continue;
      const flatItems = lp.sections.flatMap((sec) => sec.questions);
      const pseudo: QuestionBankSetDTO = {
        id: lp.id,
        schoolId: lp.schoolId,
        teacherId: lp.teacherId,
        teacherName: lp.teacherName,
        academicYear: normalizeYear(lp.academicYear) || "2026-2027",
        className: lp.className,
        sectionName: lp.sectionName || "A",
        subjectName: lp.subjectName,
        title: lp.title,
        setType: lp.setType ?? "Practice Set",
        sourceScope: "MINE",
        departmentLabel: null,
        status: lp.status === "FINALIZED" ? "PUBLISHED" : "DRAFT",
        durationMinutes: lp.durationMinutes,
        totalMarks: lp.maxMarks,
        questionsCount: flatItems.length,
        instructions: lp.instructions,
        isPublishedToStudents: false,
        clonedFromSetId: null,
        isClonedByActor: false,
        linkedPaperId: lp.id,
        items: flatItems.map((q, idx) => ({
          id: q.id,
          questionId: q.sourceQuestionBankId ?? null,
          sortOrder: idx,
          prompt: q.prompt,
          questionType: q.questionType,
          difficulty: q.marks >= 8 ? "Hard" : q.marks >= 4 ? "Medium" : "Easy",
          marks: q.marks,
          options: q.options ?? [],
          answerKey: q.answerKey ?? null,
          explanation: null,
          imageUrl: null,
        })),
        createdAt: lp.createdAt,
        updatedAt: lp.updatedAt,
      };
      if (matchesScope(pseudo)) mySets.push(pseudo);
    }

    // Shared sets (Department + School Bank within SAME school tenant)
    const sharedSets: QuestionBankSetDTO[] = raw.sets
      .filter((s) => s.sourceScope === "DEPARTMENT" || s.sourceScope === "SCHOOL_BANK")
      .filter(matchesScope)
      .filter((s) => query.sourceScope === "ALL" || s.sourceScope === query.sourceScope)
      .filter((s) => {
        if (!query.search?.trim()) return true;
        return `${s.title} ${s.subjectName} ${s.departmentLabel ?? ""} ${s.teacherName}`
          .toLowerCase()
          .includes(query.search.trim().toLowerCase());
      })
      .map((s) => ({
        ...s,
        questionsCount: s.items.length,
        isClonedByActor: actorSetsClonedFrom.has(s.id),
      }));

    // Build dynamic filter options from real tenant records & teacher assignments
    const yearsSet = new Set<string>([
      ...DEFAULT_ACADEMIC_YEARS,
      ...raw.items.map((i) => i.academicYear),
      ...raw.sets.map((s) => s.academicYear),
    ]);
    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of scope.classes) classMap.set(`${c.className}::${c.sectionName}`, c);
    for (const i of visibleItems) {
      const k = `${i.className}::${i.sectionName || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: i.className,
          sectionName: i.sectionName || "A",
          label: formatClassLabel(i.className, i.sectionName || "A"),
        });
      }
    }
    const subjectsSet = new Set<string>([
      ...scope.subjects,
      ...visibleItems.map((i) => i.subjectName),
      ...raw.categories.map((c) => c.subjectName),
      ...raw.sets.map((s) => s.subjectName),
    ]);

    return {
      view: query.view,
      stats: {
        totalQuestions: scopedItems.length,
        usedInExams: scopedItems.filter((i) => i.usedInExamsCount > 0).length,
        questionSets: mySets.length,
        categories: categories.length,
      },
      filterOptions: {
        academicYears: Array.from(yearsSet).sort().reverse(),
        classes: Array.from(classMap.values()),
        subjects: Array.from(subjectsSet).filter(Boolean).sort(),
      },
      storage,
      questions: {
        items: pagedQuestions,
        total,
        page: safePage,
        pageSize: query.pageSize,
        totalPages,
      },
      sets: mySets,
      sharedSets,
      categories,
      practiceSets: [],
    };
  },

  async applyAction(
    actor: QuestionBankActorContext,
    input: QuestionBankAction,
  ) {
    if (isStudentOrParentActor(actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot modify the Question Bank.");
    }
    const isAdmin = isSchoolAdminActor(actor.role);
    const scope = await resolveTeacherScope(actor);

    if (input.action === "CREATE_CATEGORY") {
      assertTeacherClassAccess(actor.role, scope, input.className, input.sectionName);
      const created = await questionBankRepository.createCategory({
        schoolId: actor.schoolId,
        academicYear: input.academicYear,
        className: input.className,
        sectionName: input.sectionName,
        subjectName: input.subjectName,
        name: input.name,
        description: input.description,
        colorTone: input.colorTone,
        createdByUserId: actor.userId,
        createdByName: scope.teacherName,
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_CATEGORY_CREATED",
        entityType: "question_bank_categories",
        entityId: created.id,
        details: { name: created.name, subjectName: created.subjectName },
      });
      return { statusCode: 201, category: { ...created, questionCount: 0, coveragePercent: 0 } };
    }

    if (input.action === "UPDATE_CATEGORY") {
      const updated = await questionBankRepository.updateCategory({
        schoolId: actor.schoolId,
        categoryId: input.categoryId,
        name: input.name,
        description: input.description,
        colorTone: input.colorTone,
      });
      return { statusCode: 200, category: updated };
    }

    if (input.action === "DELETE_CATEGORY") {
      await questionBankRepository.deleteCategory(actor.schoolId, input.categoryId);
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_CATEGORY_DELETED",
        entityType: "question_bank_categories",
        entityId: input.categoryId,
      });
      return { statusCode: 200, deleted: true };
    }

    if (input.action === "SAVE_QUESTION") {
      assertTeacherClassAccess(actor.role, scope, input.className, input.sectionName);
      const { item, created } = await questionBankRepository.saveQuestion({
        ...input,
        schoolId: actor.schoolId,
        teacherId: scope.teacherId,
        teacherName: scope.teacherName,
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: created ? "QUESTION_BANK_ITEM_CREATED" : "QUESTION_BANK_ITEM_UPDATED",
        entityType: "question_bank_items",
        entityId: item.id,
        details: {
          className: item.className,
          subjectName: item.subjectName,
          questionType: item.questionType,
          imageProvider: item.imageProvider,
        },
      });
      logger.info({ schoolId: actor.schoolId, questionId: item.id, created }, "Question bank item saved");
      return { statusCode: created ? 201 : 200, question: item };
    }

    if (input.action === "DELETE_QUESTION") {
      const existing = await questionBankRepository.findQuestionById(actor.schoolId, input.questionId);
      if (!existing) throw new NotFoundError("Question not found.");
      if (!isAdmin && existing.teacherId !== scope.teacherId) {
        throw new AuthorizationError("Forbidden: You can only delete questions you created.");
      }
      const removed = await questionBankRepository.deleteQuestion(actor.schoolId, input.questionId);
      if (removed.imageStorageKey) {
        await questionBankStorage
          .deleteAsset({
            schoolId: actor.schoolId,
            storageKey: removed.imageStorageKey,
            provider: removed.imageProvider,
          })
          .catch(() => undefined);
      }
      if (removed.explanationImageStorageKey) {
        await questionBankStorage
          .deleteAsset({
            schoolId: actor.schoolId,
            storageKey: removed.explanationImageStorageKey,
            provider: removed.explanationImageProvider,
          })
          .catch(() => undefined);
      }
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_ITEM_DELETED",
        entityType: "question_bank_items",
        entityId: input.questionId,
      });
      return { statusCode: 200, deleted: true };
    }

    if (input.action === "BULK_QUESTIONS") {
      const result = await questionBankRepository.bulkUpdateQuestions({
        schoolId: actor.schoolId,
        questionIds: input.questionIds,
        operation: input.operation,
      });
      for (const del of result.deletedItems) {
        if (del.imageStorageKey) {
          await questionBankStorage
            .deleteAsset({
              schoolId: actor.schoolId,
              storageKey: del.imageStorageKey,
              provider: del.imageProvider,
            })
            .catch(() => undefined);
        }
      }
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_BULK_ACTION",
        entityType: "question_bank_items",
        entityId: actor.schoolId,
        details: { operation: input.operation, affected: result.affected },
      });
      return { statusCode: 200, affected: result.affected };
    }

    if (input.action === "SAVE_SET") {
      assertTeacherClassAccess(actor.role, scope, input.className, input.sectionName);
      if (input.sourceScope === "SCHOOL_BANK" && !isAdmin) {
        throw new AuthorizationError("Forbidden: Only School Admins or Principals can publish School Bank sets.");
      }

      // Hydrate questionIds from the tenant's bank when caller passes IDs instead of full inline items
      const hydratedItems = [...input.items];
      if (input.questionIds.length > 0 && hydratedItems.length === 0) {
        const raw = await questionBankRepository.listAllRaw(actor.schoolId);
        const byId = new Map(raw.items.map((it) => [it.id, it]));
        for (const qId of input.questionIds) {
          const found = byId.get(qId);
          if (!found) continue;
          hydratedItems.push({
            questionId: found.id,
            prompt: found.prompt,
            questionType: found.questionType,
            difficulty: found.difficulty,
            marks: found.marks,
            options: found.options,
            answerKey: found.answerKey,
            explanation: found.explanation,
            imageUrl: found.imageUrl,
          });
        }
      }
      if (hydratedItems.length === 0) {
        throw new ValidationError("Add at least one question to save a question set.");
      }

      const { set, created } = await questionBankRepository.saveSet({
        id: input.id,
        schoolId: actor.schoolId,
        teacherId: scope.teacherId,
        teacherName: scope.teacherName,
        academicYear: input.academicYear,
        className: input.className,
        sectionName: input.sectionName,
        subjectName: input.subjectName,
        title: input.title,
        setType: input.setType,
        sourceScope: input.sourceScope,
        departmentLabel: input.departmentLabel,
        status: input.status,
        durationMinutes: input.durationMinutes,
        instructions: input.instructions,
        isPublishedToStudents: input.isPublishedToStudents && input.status === "PUBLISHED",
        linkedPaperId: input.linkedPaperId,
        items: hydratedItems,
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: created ? "QUESTION_BANK_SET_CREATED" : "QUESTION_BANK_SET_UPDATED",
        entityType: "question_bank_sets",
        entityId: set.id,
        details: {
          title: set.title,
          status: set.status,
          sourceScope: set.sourceScope,
          isPublishedToStudents: set.isPublishedToStudents,
          questionsCount: set.items.length,
        },
      });
      return {
        statusCode: created ? 201 : 200,
        set: { ...set, questionsCount: set.items.length, isClonedByActor: false },
      };
    }

    if (input.action === "UPDATE_SET_STATUS") {
      const existing = await questionBankRepository.findSetById(actor.schoolId, input.setId);
      if (!existing) throw new NotFoundError("Question set not found.");
      if (!isAdmin && existing.teacherId !== scope.teacherId) {
        throw new AuthorizationError("Forbidden: You can only update your own question sets.");
      }
      const nextStatus = input.status ?? existing.status;
      const updated = await questionBankRepository.updateSetStatus({
        schoolId: actor.schoolId,
        setId: input.setId,
        status: nextStatus,
        isPublishedToStudents:
          input.isPublishedToStudents !== undefined
            ? input.isPublishedToStudents && nextStatus === "PUBLISHED"
            : existing.isPublishedToStudents && nextStatus === "PUBLISHED",
      });
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_SET_STATUS_UPDATED",
        entityType: "question_bank_sets",
        entityId: updated.id,
        details: { status: updated.status, isPublishedToStudents: updated.isPublishedToStudents },
      });
      return {
        statusCode: 200,
        set: { ...updated, questionsCount: updated.items.length, isClonedByActor: false },
      };
    }

    if (input.action === "DELETE_SET") {
      const existing = await questionBankRepository.findSetById(actor.schoolId, input.setId);
      if (!existing) throw new NotFoundError("Question set not found.");
      if (!isAdmin && existing.teacherId !== scope.teacherId) {
        throw new AuthorizationError("Forbidden: You can only delete your own question sets.");
      }
      await questionBankRepository.deleteSet(actor.schoolId, input.setId);
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "QUESTION_BANK_SET_DELETED",
        entityType: "question_bank_sets",
        entityId: input.setId,
      });
      return { statusCode: 200, deleted: true };
    }

    // CLONE_SHARED_SET
    const source = await questionBankRepository.findSetById(actor.schoolId, input.setId);
    if (!source || (source.sourceScope !== "DEPARTMENT" && source.sourceScope !== "SCHOOL_BANK")) {
      throw new NotFoundError("Shared question set not found.");
    }
    const { set: cloned } = await questionBankRepository.saveSet({
      schoolId: actor.schoolId,
      teacherId: scope.teacherId,
      teacherName: scope.teacherName,
      academicYear: source.academicYear,
      className: source.className,
      sectionName: source.sectionName,
      subjectName: source.subjectName,
      title: `${source.title} (Copy)`,
      setType: source.setType,
      sourceScope: "MINE",
      departmentLabel: null,
      status: "DRAFT",
      durationMinutes: source.durationMinutes,
      instructions: source.instructions,
      isPublishedToStudents: false,
      clonedFromSetId: source.id,
      items: source.items.map((it) => ({
        questionId: it.questionId,
        prompt: it.prompt,
        questionType: it.questionType,
        difficulty: it.difficulty,
        marks: it.marks,
        options: it.options,
        answerKey: it.answerKey,
        explanation: it.explanation,
        imageUrl: it.imageUrl,
      })),
    });
    logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "QUESTION_BANK_SET_CLONED",
      entityType: "question_bank_sets",
      entityId: cloned.id,
      details: { clonedFromSetId: source.id },
    });
    return {
      statusCode: 201,
      set: { ...cloned, questionsCount: cloned.items.length, isClonedByActor: false },
    };
  },
};
