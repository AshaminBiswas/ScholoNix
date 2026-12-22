export type QuestionBankQuestionType =
  | "MCQ"
  | "SHORT"
  | "LONG"
  | "NUMERICAL"
  | "TRUE_FALSE"
  | "FILL_BLANK";

export type QuestionBankDifficulty = "Easy" | "Medium" | "Hard";
export type QuestionBankScope = "mine" | "shared" | "archived";
export type QuestionBankSetSourceScope = "MINE" | "DEPARTMENT" | "SCHOOL_BANK";
export type QuestionBankSetStatus = "DRAFT" | "READY" | "PUBLISHED";
export type QuestionBankSetType = "Practice Set" | "Mock Test" | "Assignment" | "Revision Set";
export type QuestionBankColorTone = "purple" | "blue" | "green" | "amber" | "pink" | "teal";
export type QuestionBankStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface QuestionBankCategoryDTO {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  name: string;
  description: string | null;
  colorTone: QuestionBankColorTone;
  questionCount: number;
  coveragePercent: number;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankItemDTO {
  id: string;
  schoolId: string;
  categoryId: string | null;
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
  answerKey: string | null;
  explanation: string | null;
  tags: string[];
  categoryScope: QuestionBankScope;
  isFavorite: boolean;
  usedInExamsCount: number;
  imageProvider: QuestionBankStorageProvider | null;
  imageStorageKey: string | null;
  imageUrl: string | null;
  imageFileId: string | null;
  explanationImageProvider: QuestionBankStorageProvider | null;
  explanationImageStorageKey: string | null;
  explanationImageUrl: string | null;
  explanationImageFileId: string | null;
  sourceKind?: "bank" | "legacy_bank" | "paper";
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankSetQuestionDTO {
  id: string;
  questionId: string | null;
  sortOrder: number;
  prompt: string;
  questionType: QuestionBankQuestionType;
  difficulty: QuestionBankDifficulty;
  marks: number;
  options: string[];
  answerKey?: string | null;
  explanation?: string | null;
  imageUrl: string | null;
}

export interface QuestionBankSetDTO {
  id: string;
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
  departmentLabel: string | null;
  status: QuestionBankSetStatus;
  durationMinutes: number;
  totalMarks: number;
  questionsCount: number;
  instructions: string | null;
  isPublishedToStudents: boolean;
  clonedFromSetId: string | null;
  isClonedByActor: boolean;
  linkedPaperId: string | null;
  items: QuestionBankSetQuestionDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankStatsDTO {
  totalQuestions: number;
  usedInExams: number;
  questionSets: number;
  categories: number;
}

export interface QuestionBankFilterOptionsDTO {
  academicYears: string[];
  classes: Array<{ className: string; sectionName: string; label: string }>;
  subjects: string[];
}

export interface QuestionBankStorageInfoDTO {
  activeProvider: QuestionBankStorageProvider;
  imagekitConfigured: boolean;
  r2Configured: boolean;
  maxFileSizeBytes: number;
}

export interface QuestionBankWorkspaceResponse {
  view: "overview" | "questions" | "sets" | "shared" | "categories" | "practice";
  stats: QuestionBankStatsDTO;
  filterOptions: QuestionBankFilterOptionsDTO;
  storage: QuestionBankStorageInfoDTO;
  questions: {
    items: QuestionBankItemDTO[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  sets: QuestionBankSetDTO[];
  sharedSets: QuestionBankSetDTO[];
  categories: QuestionBankCategoryDTO[];
  practiceSets: QuestionBankSetDTO[];
}
