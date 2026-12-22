/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  QuestionBankCategoryDTO,
  QuestionBankColorTone,
  QuestionBankDifficulty,
  QuestionBankItemDTO,
  QuestionBankQuestionType,
  QuestionBankScope,
  QuestionBankSetDTO,
  QuestionBankSetQuestionDTO,
  QuestionBankSetSourceScope,
  QuestionBankSetStatus,
  QuestionBankSetType,
  QuestionBankStorageProvider,
} from "@/modules/question-bank/types";

type StoredCategory = Omit<QuestionBankCategoryDTO, "questionCount" | "coveragePercent">;

type StoredQuestion = QuestionBankItemDTO;

type StoredSet = Omit<QuestionBankSetDTO, "questionsCount" | "isClonedByActor">;

interface TenantQuestionBankMemState {
  categories: StoredCategory[];
  items: StoredQuestion[];
  sets: StoredSet[];
}

const globalForQb = globalThis as unknown as {
  __scholonixQuestionBankStore?: Record<string, TenantQuestionBankMemState>;
};

function getMemState(schoolId: string): TenantQuestionBankMemState {
  if (!globalForQb.__scholonixQuestionBankStore) {
    globalForQb.__scholonixQuestionBankStore = {};
  }
  if (!globalForQb.__scholonixQuestionBankStore[schoolId]) {
    globalForQb.__scholonixQuestionBankStore[schoolId] = {
      categories: [],
      items: [],
      sets: [],
    };
  }
  return globalForQb.__scholonixQuestionBankStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

function isMissingTableError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    code === "P2021" ||
    code === "P2022" ||
    msg.includes("does not exist") ||
    msg.includes("question_bank_")
  );
}

function normalizeYear(value: string): string {
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim() || "2026-2027";
}

function mapDbCategory(row: any): StoredCategory {
  return {
    id: row.id,
    schoolId: row.schoolId,
    academicYear: row.academicYear,
    className: row.className,
    sectionName: row.sectionName,
    subjectName: row.subjectName,
    name: row.name,
    description: row.description ?? null,
    colorTone: (row.colorTone || "purple") as QuestionBankColorTone,
    createdByUserId: row.createdByUserId,
    createdByName: row.createdByName,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function mapDbItem(row: any): StoredQuestion {
  return {
    id: row.id,
    schoolId: row.schoolId,
    categoryId: row.categoryId ?? null,
    teacherId: row.teacherId,
    teacherName: row.teacherName,
    academicYear: row.academicYear,
    className: row.className,
    sectionName: row.sectionName,
    subjectName: row.subjectName,
    topic: row.topic || "General",
    prompt: row.prompt,
    questionType: (row.questionType || "MCQ") as QuestionBankQuestionType,
    difficulty: (row.difficulty || "Medium") as QuestionBankDifficulty,
    marks: Number(row.marks || 1),
    options: Array.isArray(row.options) ? row.options : [],
    singleCorrect: Boolean(row.singleCorrect ?? true),
    correctOptionIndices: Array.isArray(row.correctOptionIndices) ? row.correctOptionIndices : [],
    answerKey: row.answerKey ?? null,
    explanation: row.explanation ?? null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    categoryScope: (row.categoryScope || "mine") as QuestionBankScope,
    isFavorite: Boolean(row.isFavorite),
    usedInExamsCount: Number(row.usedInExamsCount || 0),
    imageProvider: (row.imageProvider ?? null) as QuestionBankStorageProvider | null,
    imageStorageKey: row.imageStorageKey ?? null,
    imageUrl: row.imageUrl ?? null,
    imageFileId: row.imageFileId ?? null,
    explanationImageProvider: (row.explanationImageProvider ?? null) as QuestionBankStorageProvider | null,
    explanationImageStorageKey: row.explanationImageStorageKey ?? null,
    explanationImageUrl: row.explanationImageUrl ?? null,
    explanationImageFileId: row.explanationImageFileId ?? null,
    sourceKind: "bank",
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function mapDbSet(row: any): StoredSet {
  const rawItems: any[] = Array.isArray(row.items) ? row.items : [];
  const items: QuestionBankSetQuestionDTO[] = rawItems.map((it) => ({
    id: it.id,
    questionId: it.questionId ?? null,
    sortOrder: Number(it.sortOrder ?? 0),
    prompt: it.promptSnapshot,
    questionType: (it.questionType || "MCQ") as QuestionBankQuestionType,
    difficulty: (it.difficulty || "Medium") as QuestionBankDifficulty,
    marks: Number(it.marks || 1),
    options: Array.isArray(it.optionsSnapshot) ? it.optionsSnapshot : [],
    answerKey: it.answerKeySnapshot ?? null,
    explanation: it.explanationSnapshot ?? null,
    imageUrl: it.imageUrlSnapshot ?? null,
  }));
  return {
    id: row.id,
    schoolId: row.schoolId,
    teacherId: row.teacherId,
    teacherName: row.teacherName,
    academicYear: row.academicYear,
    className: row.className,
    sectionName: row.sectionName,
    subjectName: row.subjectName,
    title: row.title,
    setType: (row.setType || "Practice Set") as QuestionBankSetType,
    sourceScope: (row.sourceScope || "MINE") as QuestionBankSetSourceScope,
    departmentLabel: row.departmentLabel ?? null,
    status: (row.status || "DRAFT") as QuestionBankSetStatus,
    durationMinutes: Number(row.durationMinutes || 45),
    totalMarks: Number(row.totalMarks || items.reduce((s, q) => s + q.marks, 0)),
    instructions: row.instructions ?? null,
    isPublishedToStudents: Boolean(row.isPublishedToStudents),
    clonedFromSetId: row.clonedFromSetId ?? null,
    linkedPaperId: row.linkedPaperId ?? null,
    items,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export const questionBankRepository = {
  async listAllRaw(schoolId: string): Promise<{
    categories: StoredCategory[];
    items: StoredQuestion[];
    sets: StoredSet[];
  }> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const [catRows, itemRows, setRows] = await Promise.all([
            (tx as any).questionBankCategory.findMany({
              where: { schoolId },
              orderBy: { name: "asc" },
            }),
            (tx as any).questionBankItem.findMany({
              where: { schoolId },
              orderBy: { createdAt: "desc" },
            }),
            (tx as any).questionBankSet.findMany({
              where: { schoolId },
              include: { items: { orderBy: { sortOrder: "asc" } } },
              orderBy: { updatedAt: "desc" },
            }),
          ]);
          return {
            categories: catRows.map(mapDbCategory),
            items: itemRows.map(mapDbItem),
            sets: setRows.map(mapDbSet),
          };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    return {
      categories: [...mem.categories],
      items: [...mem.items],
      sets: mem.sets.map((s) => ({ ...s, items: [...s.items] })),
    };
  },

  async createCategory(input: {
    schoolId: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    name: string;
    description?: string | null;
    colorTone: QuestionBankColorTone;
    createdByUserId: string;
    createdByName: string;
  }): Promise<StoredCategory> {
    const year = normalizeYear(input.academicYear);
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).questionBankCategory.findFirst({
            where: {
              schoolId: input.schoolId,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              name: { equals: input.name, mode: "insensitive" },
            },
          });
          if (existing) {
            throw new ConflictError(`Category "${input.name}" already exists for this subject.`);
          }
          const created = await (tx as any).questionBankCategory.create({
            data: {
              schoolId: input.schoolId,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              name: input.name,
              description: input.description ?? null,
              colorTone: input.colorTone,
              createdByUserId: input.createdByUserId,
              createdByName: input.createdByName,
            },
          });
          return mapDbCategory(created);
        });
      } catch (err) {
        if (err instanceof ConflictError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const dup = mem.categories.some(
      (c) =>
        normalizeYear(c.academicYear) === year &&
        c.className.toLowerCase() === input.className.toLowerCase() &&
        c.sectionName.toLowerCase() === input.sectionName.toLowerCase() &&
        c.subjectName.toLowerCase() === input.subjectName.toLowerCase() &&
        c.name.toLowerCase() === input.name.toLowerCase(),
    );
    if (dup) {
      throw new ConflictError(`Category "${input.name}" already exists for this subject.`);
    }
    const now = new Date().toISOString();
    const record: StoredCategory = {
      id: randomUUID(),
      schoolId: input.schoolId,
      academicYear: year,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      name: input.name,
      description: input.description ?? null,
      colorTone: input.colorTone,
      createdByUserId: input.createdByUserId,
      createdByName: input.createdByName,
      createdAt: now,
      updatedAt: now,
    };
    mem.categories.push(record);
    return record;
  },

  async updateCategory(input: {
    schoolId: string;
    categoryId: string;
    name: string;
    description?: string | null;
    colorTone?: QuestionBankColorTone;
  }): Promise<StoredCategory> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).questionBankCategory.findFirst({
            where: { id: input.categoryId, schoolId: input.schoolId },
          });
          if (!existing) throw new NotFoundError("Category not found.");
          const updated = await (tx as any).questionBankCategory.update({
            where: { id: input.categoryId },
            data: {
              name: input.name,
              description: input.description ?? existing.description,
              colorTone: input.colorTone ?? existing.colorTone,
            },
          });
          return mapDbCategory(updated);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const idx = mem.categories.findIndex((c) => c.id === input.categoryId);
    if (idx === -1) throw new NotFoundError("Category not found.");
    const prev = mem.categories[idx]!;
    const next: StoredCategory = {
      ...prev,
      name: input.name,
      description: input.description !== undefined ? input.description : prev.description,
      colorTone: input.colorTone ?? prev.colorTone,
      updatedAt: new Date().toISOString(),
    };
    mem.categories[idx] = next;
    return next;
  },

  async deleteCategory(schoolId: string, categoryId: string): Promise<void> {
    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).questionBankCategory.findFirst({
            where: { id: categoryId, schoolId },
          });
          if (!existing) throw new NotFoundError("Category not found.");
          await (tx as any).questionBankCategory.delete({ where: { id: categoryId } });
        });
        return;
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(schoolId);
    const exists = mem.categories.some((c) => c.id === categoryId);
    if (!exists) throw new NotFoundError("Category not found.");
    mem.categories = mem.categories.filter((c) => c.id !== categoryId);
    mem.items = mem.items.map((it) => (it.categoryId === categoryId ? { ...it, categoryId: null } : it));
  },

  async saveQuestion(input: {
    id?: string | null;
    schoolId: string;
    categoryId?: string | null;
    teacherId: string;
    teacherName: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    topic: string;
    prompt: string;
    questionType: QuestionBankQuestionType;
    difficulty: QuestionBankDifficulty;
    marks: number;
    options: string[];
    singleCorrect: boolean;
    correctOptionIndices: number[];
    answerKey?: string | null;
    explanation?: string | null;
    tags: string[];
    categoryScope: QuestionBankScope;
    isFavorite: boolean;
    usedInExamsCount?: number;
    imageProvider?: QuestionBankStorageProvider | null;
    imageStorageKey?: string | null;
    imageUrl?: string | null;
    imageFileId?: string | null;
    explanationImageProvider?: QuestionBankStorageProvider | null;
    explanationImageStorageKey?: string | null;
    explanationImageUrl?: string | null;
    explanationImageFileId?: string | null;
  }): Promise<{ item: StoredQuestion; created: boolean }> {
    const year = normalizeYear(input.academicYear);
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          if (input.id) {
            const existing = await (tx as any).questionBankItem.findFirst({
              where: { id: input.id, schoolId: input.schoolId },
            });
            if (existing) {
              const updated = await (tx as any).questionBankItem.update({
                where: { id: input.id },
                data: {
                  categoryId: input.categoryId ?? existing.categoryId,
                  academicYear: year,
                  className: input.className,
                  sectionName: input.sectionName,
                  subjectName: input.subjectName,
                  topic: input.topic,
                  prompt: input.prompt,
                  questionType: input.questionType,
                  difficulty: input.difficulty,
                  marks: input.marks,
                  options: input.options,
                  singleCorrect: input.singleCorrect,
                  correctOptionIndices: input.correctOptionIndices,
                  answerKey: input.answerKey ?? null,
                  explanation: input.explanation ?? null,
                  tags: input.tags,
                  categoryScope: input.categoryScope,
                  isFavorite: input.isFavorite,
                  usedInExamsCount: input.usedInExamsCount ?? existing.usedInExamsCount,
                  imageProvider: input.imageProvider !== undefined ? input.imageProvider : existing.imageProvider,
                  imageStorageKey: input.imageStorageKey !== undefined ? input.imageStorageKey : existing.imageStorageKey,
                  imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl,
                  imageFileId: input.imageFileId !== undefined ? input.imageFileId : existing.imageFileId,
                  explanationImageProvider:
                    input.explanationImageProvider !== undefined
                      ? input.explanationImageProvider
                      : existing.explanationImageProvider,
                  explanationImageStorageKey:
                    input.explanationImageStorageKey !== undefined
                      ? input.explanationImageStorageKey
                      : existing.explanationImageStorageKey,
                  explanationImageUrl:
                    input.explanationImageUrl !== undefined
                      ? input.explanationImageUrl
                      : existing.explanationImageUrl,
                  explanationImageFileId:
                    input.explanationImageFileId !== undefined
                      ? input.explanationImageFileId
                      : existing.explanationImageFileId,
                },
              });
              return { item: mapDbItem(updated), created: false };
            }
          }
          const created = await (tx as any).questionBankItem.create({
            data: {
              schoolId: input.schoolId,
              categoryId: input.categoryId ?? null,
              teacherId: input.teacherId,
              teacherName: input.teacherName,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              topic: input.topic,
              prompt: input.prompt,
              questionType: input.questionType,
              difficulty: input.difficulty,
              marks: input.marks,
              options: input.options,
              singleCorrect: input.singleCorrect,
              correctOptionIndices: input.correctOptionIndices,
              answerKey: input.answerKey ?? null,
              explanation: input.explanation ?? null,
              tags: input.tags,
              categoryScope: input.categoryScope,
              isFavorite: input.isFavorite,
              usedInExamsCount: input.usedInExamsCount ?? 0,
              imageProvider: input.imageProvider ?? null,
              imageStorageKey: input.imageStorageKey ?? null,
              imageUrl: input.imageUrl ?? null,
              imageFileId: input.imageFileId ?? null,
              explanationImageProvider: input.explanationImageProvider ?? null,
              explanationImageStorageKey: input.explanationImageStorageKey ?? null,
              explanationImageUrl: input.explanationImageUrl ?? null,
              explanationImageFileId: input.explanationImageFileId ?? null,
            },
          });
          return { item: mapDbItem(created), created: true };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const now = new Date().toISOString();
    if (input.id) {
      const idx = mem.items.findIndex((it) => it.id === input.id);
      if (idx !== -1) {
        const prev = mem.items[idx]!;
        const updated: StoredQuestion = {
          ...prev,
          categoryId: input.categoryId !== undefined ? input.categoryId : prev.categoryId,
          academicYear: year,
          className: input.className,
          sectionName: input.sectionName,
          subjectName: input.subjectName,
          topic: input.topic,
          prompt: input.prompt,
          questionType: input.questionType,
          difficulty: input.difficulty,
          marks: input.marks,
          options: [...input.options],
          singleCorrect: input.singleCorrect,
          correctOptionIndices: [...input.correctOptionIndices],
          answerKey: input.answerKey ?? null,
          explanation: input.explanation ?? null,
          tags: [...input.tags],
          categoryScope: input.categoryScope,
          isFavorite: input.isFavorite,
          usedInExamsCount: input.usedInExamsCount ?? prev.usedInExamsCount,
          imageProvider: input.imageProvider !== undefined ? input.imageProvider : prev.imageProvider,
          imageStorageKey: input.imageStorageKey !== undefined ? input.imageStorageKey : prev.imageStorageKey,
          imageUrl: input.imageUrl !== undefined ? input.imageUrl : prev.imageUrl,
          imageFileId: input.imageFileId !== undefined ? input.imageFileId : prev.imageFileId,
          explanationImageProvider:
            input.explanationImageProvider !== undefined
              ? input.explanationImageProvider
              : prev.explanationImageProvider,
          explanationImageStorageKey:
            input.explanationImageStorageKey !== undefined
              ? input.explanationImageStorageKey
              : prev.explanationImageStorageKey,
          explanationImageUrl:
            input.explanationImageUrl !== undefined ? input.explanationImageUrl : prev.explanationImageUrl,
          explanationImageFileId:
            input.explanationImageFileId !== undefined
              ? input.explanationImageFileId
              : prev.explanationImageFileId,
          updatedAt: now,
        };
        mem.items[idx] = updated;
        return { item: updated, created: false };
      }
    }
    const created: StoredQuestion = {
      id: randomUUID(),
      schoolId: input.schoolId,
      categoryId: input.categoryId ?? null,
      teacherId: input.teacherId,
      teacherName: input.teacherName,
      academicYear: year,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      topic: input.topic,
      prompt: input.prompt,
      questionType: input.questionType,
      difficulty: input.difficulty,
      marks: input.marks,
      options: [...input.options],
      singleCorrect: input.singleCorrect,
      correctOptionIndices: [...input.correctOptionIndices],
      answerKey: input.answerKey ?? null,
      explanation: input.explanation ?? null,
      tags: [...input.tags],
      categoryScope: input.categoryScope,
      isFavorite: input.isFavorite,
      usedInExamsCount: input.usedInExamsCount ?? 0,
      imageProvider: input.imageProvider ?? null,
      imageStorageKey: input.imageStorageKey ?? null,
      imageUrl: input.imageUrl ?? null,
      imageFileId: input.imageFileId ?? null,
      explanationImageProvider: input.explanationImageProvider ?? null,
      explanationImageStorageKey: input.explanationImageStorageKey ?? null,
      explanationImageUrl: input.explanationImageUrl ?? null,
      explanationImageFileId: input.explanationImageFileId ?? null,
      sourceKind: "bank",
      createdAt: now,
      updatedAt: now,
    };
    mem.items.unshift(created);
    return { item: created, created: true };
  },

  async findQuestionById(schoolId: string, questionId: string): Promise<StoredQuestion | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).questionBankItem.findFirst({
            where: { id: questionId, schoolId },
          });
          return row ? mapDbItem(row) : null;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemState(schoolId).items.find((it) => it.id === questionId) ?? null;
  },

  async deleteQuestion(schoolId: string, questionId: string): Promise<StoredQuestion> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).questionBankItem.findFirst({
            where: { id: questionId, schoolId },
          });
          if (!existing) throw new NotFoundError("Question not found.");
          await (tx as any).questionBankItem.delete({ where: { id: questionId } });
          return mapDbItem(existing);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(schoolId);
    const existing = mem.items.find((it) => it.id === questionId);
    if (!existing) throw new NotFoundError("Question not found.");
    mem.items = mem.items.filter((it) => it.id !== questionId);
    return existing;
  },

  async bulkUpdateQuestions(input: {
    schoolId: string;
    questionIds: string[];
    operation: "ARCHIVE" | "RESTORE" | "DELETE" | "FAVORITE" | "UNFAVORITE";
  }): Promise<{ affected: number; deletedItems: StoredQuestion[] }> {
    const idSet = new Set(input.questionIds);
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          if (input.operation === "DELETE") {
            const existing = await (tx as any).questionBankItem.findMany({
              where: { schoolId: input.schoolId, id: { in: input.questionIds } },
            });
            const res = await (tx as any).questionBankItem.deleteMany({
              where: { schoolId: input.schoolId, id: { in: input.questionIds } },
            });
            return { affected: res.count, deletedItems: existing.map(mapDbItem) };
          }
          if (input.operation === "FAVORITE" || input.operation === "UNFAVORITE") {
            const res = await (tx as any).questionBankItem.updateMany({
              where: { schoolId: input.schoolId, id: { in: input.questionIds } },
              data: { isFavorite: input.operation === "FAVORITE" },
            });
            return { affected: res.count, deletedItems: [] };
          }
          const res = await (tx as any).questionBankItem.updateMany({
            where: { schoolId: input.schoolId, id: { in: input.questionIds } },
            data: { categoryScope: input.operation === "ARCHIVE" ? "archived" : "mine" },
          });
          return { affected: res.count, deletedItems: [] };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    if (input.operation === "DELETE") {
      const deletedItems = mem.items.filter((it) => idSet.has(it.id));
      mem.items = mem.items.filter((it) => !idSet.has(it.id));
      return { affected: deletedItems.length, deletedItems };
    }
    let affected = 0;
    const now = new Date().toISOString();
    mem.items = mem.items.map((it) => {
      if (!idSet.has(it.id)) return it;
      affected += 1;
      if (input.operation === "FAVORITE" || input.operation === "UNFAVORITE") {
        return { ...it, isFavorite: input.operation === "FAVORITE", updatedAt: now };
      }
      return {
        ...it,
        categoryScope: input.operation === "ARCHIVE" ? "archived" : "mine",
        updatedAt: now,
      };
    });
    return { affected, deletedItems: [] };
  },

  async saveSet(input: {
    id?: string | null;
    schoolId: string;
    teacherId: string;
    teacherName: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    title: string;
    setType: QuestionBankSetType;
    sourceScope: QuestionBankSetSourceScope;
    departmentLabel?: string | null;
    status: QuestionBankSetStatus;
    durationMinutes: number;
    instructions?: string | null;
    isPublishedToStudents: boolean;
    clonedFromSetId?: string | null;
    linkedPaperId?: string | null;
    items: Array<{
      questionId?: string | null;
      prompt: string;
      questionType: QuestionBankQuestionType;
      difficulty: QuestionBankDifficulty;
      marks: number;
      options: string[];
      answerKey?: string | null;
      explanation?: string | null;
      imageUrl?: string | null;
    }>;
  }): Promise<{ set: StoredSet; created: boolean }> {
    const year = normalizeYear(input.academicYear);
    const totalMarks = input.items.reduce((sum, it) => sum + Number(it.marks || 1), 0);

    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          if (input.id) {
            const existing = await (tx as any).questionBankSet.findFirst({
              where: { id: input.id, schoolId: input.schoolId },
            });
            if (existing) {
              await (tx as any).questionBankSetItem.deleteMany({
                where: { schoolId: input.schoolId, setId: input.id },
              });
              const updated = await (tx as any).questionBankSet.update({
                where: { id: input.id },
                data: {
                  academicYear: year,
                  className: input.className,
                  sectionName: input.sectionName,
                  subjectName: input.subjectName,
                  title: input.title,
                  setType: input.setType,
                  sourceScope: input.sourceScope,
                  departmentLabel: input.departmentLabel ?? null,
                  status: input.status,
                  durationMinutes: input.durationMinutes,
                  totalMarks,
                  instructions: input.instructions ?? null,
                  isPublishedToStudents: input.isPublishedToStudents,
                  linkedPaperId: input.linkedPaperId ?? existing.linkedPaperId,
                  items: {
                    create: input.items.map((it, idx) => ({
                      schoolId: input.schoolId,
                      questionId: it.questionId ?? null,
                      sortOrder: idx,
                      promptSnapshot: it.prompt,
                      questionType: it.questionType,
                      difficulty: it.difficulty,
                      marks: it.marks,
                      optionsSnapshot: it.options,
                      answerKeySnapshot: it.answerKey ?? null,
                      explanationSnapshot: it.explanation ?? null,
                      imageUrlSnapshot: it.imageUrl ?? null,
                    })),
                  },
                },
                include: { items: { orderBy: { sortOrder: "asc" } } },
              });
              return { set: mapDbSet(updated), created: false };
            }
          }
          const created = await (tx as any).questionBankSet.create({
            data: {
              schoolId: input.schoolId,
              teacherId: input.teacherId,
              teacherName: input.teacherName,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              title: input.title,
              setType: input.setType,
              sourceScope: input.sourceScope,
              departmentLabel: input.departmentLabel ?? null,
              status: input.status,
              durationMinutes: input.durationMinutes,
              totalMarks,
              instructions: input.instructions ?? null,
              isPublishedToStudents: input.isPublishedToStudents,
              clonedFromSetId: input.clonedFromSetId ?? null,
              linkedPaperId: input.linkedPaperId ?? null,
              items: {
                create: input.items.map((it, idx) => ({
                  schoolId: input.schoolId,
                  questionId: it.questionId ?? null,
                  sortOrder: idx,
                  promptSnapshot: it.prompt,
                  questionType: it.questionType,
                  difficulty: it.difficulty,
                  marks: it.marks,
                  optionsSnapshot: it.options,
                  answerKeySnapshot: it.answerKey ?? null,
                  explanationSnapshot: it.explanation ?? null,
                  imageUrlSnapshot: it.imageUrl ?? null,
                })),
              },
            },
            include: { items: { orderBy: { sortOrder: "asc" } } },
          });
          // Track exam/set usage counts on referenced questions
          const refIds = Array.from(
            new Set(input.items.map((it) => it.questionId).filter((x): x is string => Boolean(x))),
          );
          if (refIds.length > 0 && input.status === "PUBLISHED") {
            await (tx as any).questionBankItem.updateMany({
              where: { schoolId: input.schoolId, id: { in: refIds } },
              data: { usedInExamsCount: { increment: 1 } },
            });
          }
          return { set: mapDbSet(created), created: true };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const now = new Date().toISOString();
    const mappedItems: QuestionBankSetQuestionDTO[] = input.items.map((it, idx) => ({
      id: randomUUID(),
      questionId: it.questionId ?? null,
      sortOrder: idx,
      prompt: it.prompt,
      questionType: it.questionType,
      difficulty: it.difficulty,
      marks: it.marks,
      options: [...it.options],
      answerKey: it.answerKey ?? null,
      explanation: it.explanation ?? null,
      imageUrl: it.imageUrl ?? null,
    }));

    if (input.id) {
      const idx = mem.sets.findIndex((s) => s.id === input.id);
      if (idx !== -1) {
        const prev = mem.sets[idx]!;
        const updated: StoredSet = {
          ...prev,
          academicYear: year,
          className: input.className,
          sectionName: input.sectionName,
          subjectName: input.subjectName,
          title: input.title,
          setType: input.setType,
          sourceScope: input.sourceScope,
          departmentLabel: input.departmentLabel ?? null,
          status: input.status,
          durationMinutes: input.durationMinutes,
          totalMarks,
          instructions: input.instructions ?? null,
          isPublishedToStudents: input.isPublishedToStudents,
          linkedPaperId: input.linkedPaperId ?? prev.linkedPaperId,
          items: mappedItems,
          updatedAt: now,
        };
        mem.sets[idx] = updated;
        return { set: updated, created: false };
      }
    }

    const created: StoredSet = {
      id: randomUUID(),
      schoolId: input.schoolId,
      teacherId: input.teacherId,
      teacherName: input.teacherName,
      academicYear: year,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      title: input.title,
      setType: input.setType,
      sourceScope: input.sourceScope,
      departmentLabel: input.departmentLabel ?? null,
      status: input.status,
      durationMinutes: input.durationMinutes,
      totalMarks,
      instructions: input.instructions ?? null,
      isPublishedToStudents: input.isPublishedToStudents,
      clonedFromSetId: input.clonedFromSetId ?? null,
      linkedPaperId: input.linkedPaperId ?? null,
      items: mappedItems,
      createdAt: now,
      updatedAt: now,
    };
    mem.sets.unshift(created);
    if (input.status === "PUBLISHED") {
      const refIds = new Set(
        input.items.map((it) => it.questionId).filter((x): x is string => Boolean(x)),
      );
      if (refIds.size > 0) {
        mem.items = mem.items.map((q) =>
          refIds.has(q.id) ? { ...q, usedInExamsCount: q.usedInExamsCount + 1 } : q,
        );
      }
    }
    return { set: created, created: true };
  },

  async findSetById(schoolId: string, setId: string): Promise<StoredSet | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).questionBankSet.findFirst({
            where: { id: setId, schoolId },
            include: { items: { orderBy: { sortOrder: "asc" } } },
          });
          return row ? mapDbSet(row) : null;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemState(schoolId).sets.find((s) => s.id === setId) ?? null;
  },

  async updateSetStatus(input: {
    schoolId: string;
    setId: string;
    status?: QuestionBankSetStatus;
    isPublishedToStudents?: boolean;
  }): Promise<StoredSet> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).questionBankSet.findFirst({
            where: { id: input.setId, schoolId: input.schoolId },
            include: { items: { orderBy: { sortOrder: "asc" } } },
          });
          if (!existing) throw new NotFoundError("Question set not found.");
          const nextStatus = input.status ?? existing.status;
          const nextPub =
            input.isPublishedToStudents !== undefined
              ? input.isPublishedToStudents
              : existing.isPublishedToStudents;
          const updated = await (tx as any).questionBankSet.update({
            where: { id: input.setId },
            data: { status: nextStatus, isPublishedToStudents: nextPub },
            include: { items: { orderBy: { sortOrder: "asc" } } },
          });
          return mapDbSet(updated);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const idx = mem.sets.findIndex((s) => s.id === input.setId);
    if (idx === -1) throw new NotFoundError("Question set not found.");
    const prev = mem.sets[idx]!;
    const updated: StoredSet = {
      ...prev,
      status: input.status ?? prev.status,
      isPublishedToStudents:
        input.isPublishedToStudents !== undefined
          ? input.isPublishedToStudents
          : prev.isPublishedToStudents,
      updatedAt: new Date().toISOString(),
    };
    mem.sets[idx] = updated;
    return updated;
  },

  async deleteSet(schoolId: string, setId: string): Promise<void> {
    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).questionBankSet.findFirst({
            where: { id: setId, schoolId },
          });
          if (!existing) throw new NotFoundError("Question set not found.");
          await (tx as any).questionBankSet.delete({ where: { id: setId } });
        });
        return;
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(schoolId);
    const exists = mem.sets.some((s) => s.id === setId);
    if (!exists) throw new NotFoundError("Question set not found.");
    mem.sets = mem.sets.filter((s) => s.id !== setId);
  },
};
