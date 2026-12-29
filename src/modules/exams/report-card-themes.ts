export type ReportCardThemeId =
  | "classic-royal"
  | "modern-indigo"
  | "emerald-academic"
  | "crimson-heritage"
  | "minimal-slate"
  | "golden-honors"
  | "teal-horizon"
  | "navy-crest"
  | "plum-editorial"
  | "sunset-merit"
  | "monochrome-print"
  | "certificate-ornate";

export type ReportCardBorderStyle =
  | "double-frame"
  | "ornate"
  | "minimal"
  | "left-stripe"
  | "bold-frame"
  | "corner-accent"
  | "hairline"
  | "none";

export type ReportCardHeaderStyle =
  | "banner"
  | "centered-crest"
  | "split-modern"
  | "editorial"
  | "ribbon"
  | "certificate";

export type ReportCardFontStyle = "sans" | "serif";

export interface ReportCardThemePreset {
  id: ReportCardThemeId;
  name: string;
  tagline: string;
  category: "CLASSIC" | "MODERN" | "PRESTIGE" | "PRINT";
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  borderStyle: ReportCardBorderStyle;
  headerStyle: ReportCardHeaderStyle;
  fontStyle: ReportCardFontStyle;
  defaultMotto: string;
  compactSinglePage: boolean;
}

export interface ReportCardCustomizationConfig {
  presetId?: string;
  presetName?: string;
  themeId: ReportCardThemeId;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  borderStyle: ReportCardBorderStyle;
  headerStyle: ReportCardHeaderStyle;
  fontStyle: ReportCardFontStyle;
  motto: string;
  watermarkText: string;
  footerNote: string;
  signatureLeftLabel: string;
  signatureCenterLabel: string;
  signatureRightLabel: string;
  showSchoolLogo: boolean;
  showSchoolAddress: boolean;
  showSchoolContact: boolean;
  showRank: boolean;
  showAttendance: boolean;
  showGradeScale: boolean;
  showRemarks: boolean;
  showClassAverage: boolean;
  showQrVerification: boolean;
  showSignatures: boolean;
  compactSinglePage: boolean;
  updatedByName?: string;
  updatedAt?: string;
}

export const REPORT_CARD_THEME_PRESETS: readonly ReportCardThemePreset[] = [
  {
    id: "classic-royal",
    name: "Classic Royal",
    tagline: "Timeless double-framed serif layout with royal navy & gold trim.",
    category: "CLASSIC",
    primaryHex: "#1E3A8A",
    secondaryHex: "#D97706",
    accentHex: "#3B82F6",
    borderStyle: "double-frame",
    headerStyle: "centered-crest",
    fontStyle: "serif",
    defaultMotto: "Excellence in Knowledge & Character",
    compactSinglePage: true,
  },
  {
    id: "modern-indigo",
    name: "Modern Indigo",
    tagline: "ScholoNix signature banner with crisp indigo & cyan KPI cards.",
    category: "MODERN",
    primaryHex: "#4F46E5",
    secondaryHex: "#06B6D4",
    accentHex: "#7C3AED",
    borderStyle: "minimal",
    headerStyle: "banner",
    fontStyle: "sans",
    defaultMotto: "Empowering Every Learner for Tomorrow",
    compactSinglePage: true,
  },
  {
    id: "emerald-academic",
    name: "Emerald Academic",
    tagline: "Fresh ribbon header ideal for CBSE, ICSE & holistic assessments.",
    category: "MODERN",
    primaryHex: "#047857",
    secondaryHex: "#10B981",
    accentHex: "#059669",
    borderStyle: "corner-accent",
    headerStyle: "ribbon",
    fontStyle: "sans",
    defaultMotto: "Nurturing Curiosity, Integrity & Growth",
    compactSinglePage: true,
  },
  {
    id: "crimson-heritage",
    name: "Crimson Heritage",
    tagline: "Distinguished burgundy heritage frame crafted for senior schools.",
    category: "PRESTIGE",
    primaryHex: "#881337",
    secondaryHex: "#B45309",
    accentHex: "#BE123C",
    borderStyle: "ornate",
    headerStyle: "centered-crest",
    fontStyle: "serif",
    defaultMotto: "Tradition, Discipline & Scholarly Distinction",
    compactSinglePage: true,
  },
  {
    id: "minimal-slate",
    name: "Minimal Slate",
    tagline: "Clean hairline grid designed for effortless clarity and scanning.",
    category: "PRINT",
    primaryHex: "#0F172A",
    secondaryHex: "#475569",
    accentHex: "#2563EB",
    borderStyle: "hairline",
    headerStyle: "split-modern",
    fontStyle: "sans",
    defaultMotto: "Clarity in Assessment & Progress",
    compactSinglePage: true,
  },
  {
    id: "golden-honors",
    name: "Golden Honors",
    tagline: "Prestigious espresso & antique gold trim for final merit sheets.",
    category: "PRESTIGE",
    primaryHex: "#78350F",
    secondaryHex: "#CA8A04",
    accentHex: "#A16207",
    borderStyle: "double-frame",
    headerStyle: "certificate",
    fontStyle: "serif",
    defaultMotto: "Honoring Dedication & Academic Merit",
    compactSinglePage: true,
  },
  {
    id: "teal-horizon",
    name: "Teal Horizon",
    tagline: "Contemporary split masthead in deep teal & ocean blue accents.",
    category: "MODERN",
    primaryHex: "#0F766E",
    secondaryHex: "#0284C7",
    accentHex: "#0D9488",
    borderStyle: "left-stripe",
    headerStyle: "split-modern",
    fontStyle: "sans",
    defaultMotto: "Inspiring Global Citizens & Thinkers",
    compactSinglePage: true,
  },
  {
    id: "navy-crest",
    name: "Navy Crest",
    tagline: "Institutional crest seal & bold frame for formal school boards.",
    category: "CLASSIC",
    primaryHex: "#0B2347",
    secondaryHex: "#E5A922",
    accentHex: "#1D4ED8",
    borderStyle: "bold-frame",
    headerStyle: "centered-crest",
    fontStyle: "serif",
    defaultMotto: "Knowledge is Strength, Character is Power",
    compactSinglePage: true,
  },
  {
    id: "plum-editorial",
    name: "Plum Editorial",
    tagline: "Magazine-inspired left accent bar with rich plum & magenta tones.",
    category: "MODERN",
    primaryHex: "#581C87",
    secondaryHex: "#DB2777",
    accentHex: "#7E22CE",
    borderStyle: "left-stripe",
    headerStyle: "editorial",
    fontStyle: "sans",
    defaultMotto: "Creative Minds, Confident Futures",
    compactSinglePage: true,
  },
  {
    id: "sunset-merit",
    name: "Sunset Merit",
    tagline: "Warm terracotta & amber academic cards with inviting hierarchy.",
    category: "CLASSIC",
    primaryHex: "#9A3412",
    secondaryHex: "#EA580C",
    accentHex: "#C2410C",
    borderStyle: "corner-accent",
    headerStyle: "ribbon",
    fontStyle: "sans",
    defaultMotto: "Every Effort Lights the Path Forward",
    compactSinglePage: true,
  },
  {
    id: "monochrome-print",
    name: "Monochrome Print",
    tagline: "Zero-ink-waste black & grey layout built for bulk laser printing.",
    category: "PRINT",
    primaryHex: "#111827",
    secondaryHex: "#4B5563",
    accentHex: "#1F2937",
    borderStyle: "hairline",
    headerStyle: "split-modern",
    fontStyle: "sans",
    defaultMotto: "Official Academic Progress Transcript",
    compactSinglePage: true,
  },
  {
    id: "certificate-ornate",
    name: "Certificate Ornate",
    tagline: "Formal award-certificate borders, seal emblem & classic typography.",
    category: "PRESTIGE",
    primaryHex: "#1E293B",
    secondaryHex: "#B45309",
    accentHex: "#0F766E",
    borderStyle: "ornate",
    headerStyle: "certificate",
    fontStyle: "serif",
    defaultMotto: "Awarded for Academic Achievement & Conduct",
    compactSinglePage: true,
  },
];

export const REPORT_CARD_THEME_IDS = REPORT_CARD_THEME_PRESETS.map(
  (t) => t.id,
) as [ReportCardThemeId, ...ReportCardThemeId[]];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function sanitizeHex(hex: string | undefined | null, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function getReportCardThemePreset(
  themeId?: string | null,
): ReportCardThemePreset {
  const match = REPORT_CARD_THEME_PRESETS.find((t) => t.id === themeId);
  return match ?? REPORT_CARD_THEME_PRESETS[1]!; // default: Modern Indigo
}

export function createDefaultReportCardThemeConfig(
  themeId?: ReportCardThemeId | string | null,
): ReportCardCustomizationConfig {
  const preset = getReportCardThemePreset(themeId);
  return {
    themeId: preset.id,
    primaryHex: preset.primaryHex,
    secondaryHex: preset.secondaryHex,
    accentHex: preset.accentHex,
    borderStyle: preset.borderStyle,
    headerStyle: preset.headerStyle,
    fontStyle: preset.fontStyle,
    motto: preset.defaultMotto,
    watermarkText: "",
    footerNote: "This is a computer-generated official academic report card.",
    signatureLeftLabel: "Class Teacher",
    signatureCenterLabel: "Controller of Exams",
    signatureRightLabel: "Principal",
    showSchoolLogo: true,
    showSchoolAddress: true,
    showSchoolContact: true,
    showRank: true,
    showAttendance: true,
    showGradeScale: true,
    showRemarks: true,
    showClassAverage: true,
    showQrVerification: true,
    showSignatures: true,
    compactSinglePage: preset.compactSinglePage,
  };
}

export function resolveEffectiveReportCardTheme(
  saved?: Partial<ReportCardCustomizationConfig> | null,
  overrides?: Partial<ReportCardCustomizationConfig> | null,
): ReportCardCustomizationConfig {
  const themeId = overrides?.themeId ?? saved?.themeId ?? "modern-indigo";
  const base = createDefaultReportCardThemeConfig(themeId);
  const merged = { ...saved, ...overrides };
  const preset = getReportCardThemePreset(themeId);

  return {
    ...base,
    presetId: merged.presetId,
    presetName: merged.presetName,
    themeId: preset.id,
    primaryHex: sanitizeHex(merged.primaryHex, preset.primaryHex),
    secondaryHex: sanitizeHex(merged.secondaryHex, preset.secondaryHex),
    accentHex: sanitizeHex(merged.accentHex, preset.accentHex),
    borderStyle: merged.borderStyle ?? preset.borderStyle,
    headerStyle: merged.headerStyle ?? preset.headerStyle,
    fontStyle: merged.fontStyle ?? preset.fontStyle,
    motto:
      typeof merged.motto === "string"
        ? merged.motto.trim().slice(0, 140)
        : base.motto,
    watermarkText:
      typeof merged.watermarkText === "string"
        ? merged.watermarkText.trim().slice(0, 32)
        : "",
    footerNote:
      typeof merged.footerNote === "string" && merged.footerNote.trim()
        ? merged.footerNote.trim().slice(0, 180)
        : base.footerNote,
    signatureLeftLabel:
      typeof merged.signatureLeftLabel === "string" && merged.signatureLeftLabel.trim()
        ? merged.signatureLeftLabel.trim().slice(0, 40)
        : base.signatureLeftLabel,
    signatureCenterLabel:
      typeof merged.signatureCenterLabel === "string" && merged.signatureCenterLabel.trim()
        ? merged.signatureCenterLabel.trim().slice(0, 40)
        : base.signatureCenterLabel,
    signatureRightLabel:
      typeof merged.signatureRightLabel === "string" && merged.signatureRightLabel.trim()
        ? merged.signatureRightLabel.trim().slice(0, 40)
        : base.signatureRightLabel,
    showSchoolLogo: merged.showSchoolLogo ?? base.showSchoolLogo,
    showSchoolAddress: merged.showSchoolAddress ?? base.showSchoolAddress,
    showSchoolContact: merged.showSchoolContact ?? base.showSchoolContact,
    showRank: merged.showRank ?? base.showRank,
    showAttendance: merged.showAttendance ?? base.showAttendance,
    showGradeScale: merged.showGradeScale ?? base.showGradeScale,
    showRemarks: merged.showRemarks ?? base.showRemarks,
    showClassAverage: merged.showClassAverage ?? base.showClassAverage,
    showQrVerification: merged.showQrVerification ?? base.showQrVerification,
    showSignatures: merged.showSignatures ?? base.showSignatures,
    compactSinglePage: merged.compactSinglePage ?? base.compactSinglePage,
    updatedByName: merged.updatedByName,
    updatedAt: merged.updatedAt,
  };
}

/**
 * Pure-JS deterministic FNV-1a revision hash (client + server safe).
 * Changing marks, grading bands, exam status, or theme config rotates the R2 cache key.
 */
export function computeReportCardRevisionHash(parts: unknown): string {
  const str = JSON.stringify(parts);
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`.slice(0, 12);
}

/**
 * Returns true if a published exam is unlocked for Student/Parent visibility.
 * Supports scheduled publish date (`YYYY-MM-DD` treated as 00:00 IST or full ISO timestamp).
 */
export function isExamPublishedAndLive(
  exam: { status: string; scheduledPublishAt?: string | null },
  nowMs = Date.now(),
): boolean {
  if (exam.status !== "PUBLISHED") return false;
  if (!exam.scheduledPublishAt || !exam.scheduledPublishAt.trim()) return true;
  const raw = exam.scheduledPublishAt.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00+05:30` : raw;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return true;
  return ts <= nowMs;
}

/**
 * Synthetic preview fixture for the Theme Studio & Demo Report Card PDF.
 * Contains zero real student or guardian data.
 */
export const DEMO_REPORT_CARD_SAMPLE = {
  exam: {
    id: "demo-exam",
    schoolId: "demo",
    title: "Annual Term Examination",
    examType: "FINAL_EXAM" as const,
    academicYear: "2026-2027",
    term: "Final Term",
    classScope: "Class VIII",
    startDate: "2026-12-01",
    endDate: "2026-12-12",
    description: "Demo report card preview sample",
    status: "PUBLISHED" as const,
    publishedAt: "2026-12-20T09:00:00.000Z",
    publishedByName: "Controller of Examinations",
    createdByName: "Academic Office",
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-12-20T09:00:00.000Z",
    scheduledPublishAt: null,
  },
  result: {
    examId: "demo-exam",
    studentId: "demo-student",
    studentName: "Aarav Verma (Demo)",
    admissionNumber: "SNX-DEMO-108",
    className: "Class VIII",
    sectionName: "A",
    totalMaxMarks: 500,
    totalObtainedMarks: 446,
    percentage: 89.2,
    grade: "A",
    gradePoint: 9,
    overallStatus: "PASS" as const,
    subjectsCount: 5,
    evaluatedCount: 5,
    passedSubjects: 5,
    failedSubjects: 0,
    absentSubjects: 0,
    classRank: 2,
    subjects: [
      {
        paperId: "demo-p1",
        subjectName: "Mathematics",
        examDate: "2026-12-01",
        maxMarks: 100,
        passingMarks: 33,
        marksObtained: 94,
        isAbsent: false,
        percentage: 94,
        grade: "A+",
        status: "PASS" as const,
        remarks: "Excellent analytical clarity",
      },
      {
        paperId: "demo-p2",
        subjectName: "Science",
        examDate: "2026-12-03",
        maxMarks: 100,
        passingMarks: 33,
        marksObtained: 89,
        isAbsent: false,
        percentage: 89,
        grade: "A",
        status: "PASS" as const,
        remarks: "Strong lab reasoning",
      },
      {
        paperId: "demo-p3",
        subjectName: "English Literature",
        examDate: "2026-12-05",
        maxMarks: 100,
        passingMarks: 33,
        marksObtained: 86,
        isAbsent: false,
        percentage: 86,
        grade: "A",
        status: "PASS" as const,
        remarks: "Expressive writing",
      },
      {
        paperId: "demo-p4",
        subjectName: "Social Studies",
        examDate: "2026-12-08",
        maxMarks: 100,
        passingMarks: 33,
        marksObtained: 85,
        isAbsent: false,
        percentage: 85,
        grade: "A",
        status: "PASS" as const,
        remarks: "Well-structured answers",
      },
      {
        paperId: "demo-p5",
        subjectName: "Computer Science",
        examDate: "2026-12-10",
        maxMarks: 100,
        passingMarks: 33,
        marksObtained: 92,
        isAbsent: false,
        percentage: 92,
        grade: "A+",
        status: "PASS" as const,
        remarks: "Top problem solver",
      },
    ],
  },
  classAveragePct: 76.4,
  attendancePct: 94.5,
};
