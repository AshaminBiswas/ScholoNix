import { z } from "zod";

export const questionTypeSchema = z.enum([
  "MCQ",
  "SHORT",
  "LONG",
  "NUMERICAL",
  "TRUE_FALSE",
  "FILL_BLANK",
]);

export const questionDifficultySchema = z.enum(["Easy", "Medium", "Hard"]);
export const questionScopeSchema = z.enum(["mine", "shared", "archived"]);
export const questionSetSourceScopeSchema = z.enum(["MINE", "DEPARTMENT", "SCHOOL_BANK"]);
export const questionSetStatusSchema = z.enum(["DRAFT", "READY", "PUBLISHED"]);
export const questionSetTypeSchema = z.enum([
  "Practice Set",
  "Mock Test",
  "Assignment",
  "Revision Set",
]);
export const questionColorToneSchema = z.enum([
  "purple",
  "blue",
  "green",
  "amber",
  "pink",
  "teal",
]);
export const storageProviderSchema = z.enum(["imagekit", "r2", "local", "memory"]);

export const questionBankQuerySchema = z.object({
  view: z
    .enum(["overview", "questions", "sets", "shared", "categories", "practice"])
    .default("overview"),
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  subjectName: z.string().trim().max(100).optional(),
  topic: z.string().trim().max(140).optional(),
  categoryId: z.string().trim().max(80).optional(),
  questionType: questionTypeSchema.optional(),
  difficulty: questionDifficultySchema.optional(),
  sourceScope: z.enum(["ALL", "DEPARTMENT", "SCHOOL_BANK"]).default("ALL"),
  favoritesOnly: z
    .string()
    .optional()
    .transform((v) => v === "true" || v === "1"),
  search: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(4),
  studentId: z.string().trim().max(80).optional(),
});

const setItemInputSchema = z.object({
  questionId: z.string().trim().max(120).optional().nullable(),
  prompt: z.string().trim().min(2).max(1000),
  questionType: questionTypeSchema.default("MCQ"),
  difficulty: questionDifficultySchema.default("Medium"),
  marks: z.number().int().min(1).max(200).default(1),
  options: z.array(z.string().trim().max(300)).max(6).default([]),
  answerKey: z.string().trim().max(1000).optional().nullable(),
  explanation: z.string().trim().max(1500).optional().nullable(),
  imageUrl: z.string().trim().max(1200).optional().nullable(),
});

export const questionBankActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_CATEGORY"),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(400).optional().nullable(),
    colorTone: questionColorToneSchema.default("purple"),
  }),
  z.object({
    action: z.literal("UPDATE_CATEGORY"),
    categoryId: z.string().trim().min(1).max(120),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(400).optional().nullable(),
    colorTone: questionColorToneSchema.optional(),
  }),
  z.object({
    action: z.literal("DELETE_CATEGORY"),
    categoryId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("SAVE_QUESTION"),
    id: z.string().trim().max(120).optional().nullable(),
    categoryId: z.string().trim().max(120).optional().nullable(),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    topic: z.string().trim().min(1).max(140).default("General"),
    prompt: z.string().trim().min(2).max(1500),
    questionType: questionTypeSchema.default("MCQ"),
    difficulty: questionDifficultySchema.default("Medium"),
    marks: z.number().int().min(1).max(200).default(1),
    options: z.array(z.string().trim().max(300)).max(6).default([]),
    singleCorrect: z.boolean().default(true),
    correctOptionIndices: z.array(z.number().int().min(0).max(5)).max(6).default([]),
    answerKey: z.string().trim().max(1000).optional().nullable(),
    explanation: z.string().trim().max(1500).optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    categoryScope: questionScopeSchema.default("mine"),
    isFavorite: z.boolean().default(false),
    usedInExamsCount: z.number().int().min(0).max(9999).optional(),
    imageProvider: storageProviderSchema.optional().nullable(),
    imageStorageKey: z.string().trim().max(400).optional().nullable(),
    imageUrl: z.string().trim().max(1500).optional().nullable(),
    imageFileId: z.string().trim().max(160).optional().nullable(),
    explanationImageProvider: storageProviderSchema.optional().nullable(),
    explanationImageStorageKey: z.string().trim().max(400).optional().nullable(),
    explanationImageUrl: z.string().trim().max(1500).optional().nullable(),
    explanationImageFileId: z.string().trim().max(160).optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_QUESTION"),
    questionId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("BULK_QUESTIONS"),
    questionIds: z.array(z.string().trim().min(1).max(120)).min(1).max(100),
    operation: z.enum(["ARCHIVE", "RESTORE", "DELETE", "FAVORITE", "UNFAVORITE"]),
  }),
  z.object({
    action: z.literal("SAVE_SET"),
    id: z.string().trim().max(120).optional().nullable(),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    title: z.string().trim().min(2).max(180),
    setType: questionSetTypeSchema.default("Practice Set"),
    sourceScope: questionSetSourceScopeSchema.default("MINE"),
    departmentLabel: z.string().trim().max(100).optional().nullable(),
    status: questionSetStatusSchema.default("DRAFT"),
    durationMinutes: z.number().int().min(5).max(360).default(45),
    instructions: z.string().trim().max(1500).optional().nullable(),
    isPublishedToStudents: z.boolean().default(false),
    linkedPaperId: z.string().trim().max(120).optional().nullable(),
    questionIds: z.array(z.string().trim().min(1).max(120)).max(150).default([]),
    items: z.array(setItemInputSchema).max(150).default([]),
  }),
  z.object({
    action: z.literal("UPDATE_SET_STATUS"),
    setId: z.string().trim().min(1).max(120),
    status: questionSetStatusSchema.optional(),
    isPublishedToStudents: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("DELETE_SET"),
    setId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("CLONE_SHARED_SET"),
    setId: z.string().trim().min(1).max(120),
  }),
]);

export type QuestionBankQuery = z.infer<typeof questionBankQuerySchema>;
export type QuestionBankAction = z.infer<typeof questionBankActionSchema>;
