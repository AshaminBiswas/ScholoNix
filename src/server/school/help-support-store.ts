/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  HelpSupportChatMessageDTO,
  HelpSupportContactDTO,
  HelpSupportFaqDTO,
  HelpSupportGuideDTO,
  HelpSupportTicketDTO,
  HelpSupportVideoDTO,
} from "@/modules/help-support/types";

export interface StoredFaqRecord {
  id: string;
  category: string;
  question: string;
  answer: string;
  helpful: number;
  notHelpful: number;
  votesByUser: Record<string, "up" | "down">;
}

export interface TenantHelpSupportState {
  nextTicketSeq: number;
  contact: HelpSupportContactDTO;
  tickets: HelpSupportTicketDTO[];
  faqs: StoredFaqRecord[];
  guides: Omit<HelpSupportGuideDTO, "bookmarked">[];
  videos: HelpSupportVideoDTO[];
  bookmarksByUser: Record<string, string[]>;
  chatByUser: Record<string, HelpSupportChatMessageDTO[]>;
}

const DEFAULT_CONTACT: HelpSupportContactDTO = {
  phone: "+91 98765 43210",
  email: "support@scholonix.com",
  whatsapp: "+91 98765 43210",
  hoursLabel: "Mon–Sat, 8:00 AM – 6:00 PM IST",
};

const DEFAULT_FAQS: StoredFaqRecord[] = [
  {
    id: "faq-1",
    category: "Lesson Plans",
    question: "How do I create a lesson plan?",
    answer:
      "Open Classes or More → Lesson Plans, tap \"+ New Plan\", select your class and subject, add learning objectives and resources, and save.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
  {
    id: "faq-2",
    category: "Study Materials",
    question: "How can I access or upload study materials?",
    answer:
      "Go to More → Study Materials or Documents to view shared resources. Teachers can upload class materials from Study Materials.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
  {
    id: "faq-3",
    category: "Attendance",
    question: "How do I mark student attendance?",
    answer:
      "Open Home or Classes, select your active period, tap Attendance, toggle Present/Absent/Late for each student, and submit.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
  {
    id: "faq-4",
    category: "Account",
    question: "How do I reset my password?",
    answer:
      "Open Profile & Security → Change Password, verify your current password or registered OTP, and enter a new 8+ character password.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
  {
    id: "faq-5",
    category: "Library",
    question: "How do I view my borrowed library books?",
    answer:
      "Open More → Library → Loans to check active loans, due dates, renewals, fines, and official payment receipts.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
  {
    id: "faq-6",
    category: "Exams",
    question: "Where do I enter mid-term exam marks?",
    answer:
      "Navigate to Exams & Results, select the exam schedule and subject, enter marks for each student, and save or publish.",
    helpful: 0,
    notHelpful: 0,
    votesByUser: {},
  },
];

const DEFAULT_GUIDES: Omit<HelpSupportGuideDTO, "bookmarked">[] = [
  {
    id: "gd-1",
    title: "Getting Started with ScholoNix",
    category: "Basics",
    readTime: "3 min",
    steps: [
      "Sign in with your registered school email or phone number.",
      "Review today's timetable and alerts on the Home dashboard.",
      "Open Profile to configure theme mode, language, and security.",
    ],
  },
  {
    id: "gd-2",
    title: "Dashboard Overview",
    category: "Basics",
    readTime: "2 min",
    steps: [
      "Track today's periods, pending tasks, and unread messages.",
      "Use quick tiles to jump directly to Attendance, Homework, or Exams.",
    ],
  },
  {
    id: "gd-3",
    title: "Attendance Management",
    category: "Classroom",
    readTime: "4 min",
    steps: [
      "Select a class section and date.",
      "Mark Present, Absent, or Late in one tap.",
      "Export attendance reports from the Reports module.",
    ],
  },
  {
    id: "gd-4",
    title: "Lesson Planning",
    category: "Academic",
    readTime: "5 min",
    steps: [
      "Create weekly or unit-based lesson plans.",
      "Attach PDFs, slides, and homework references.",
      "Track completion status against your syllabus.",
    ],
  },
  {
    id: "gd-5",
    title: "Exams & Marks Entry",
    category: "Academic",
    readTime: "4 min",
    steps: [
      "Choose the active exam schedule.",
      "Enter theory and practical marks with auto-grade calculation.",
      "Submit marks for Exam Controller review and publication.",
    ],
  },
  {
    id: "gd-6",
    title: "Student Directory & Reports",
    category: "Classroom",
    readTime: "3 min",
    steps: [
      "Search student profiles, attendance, and performance trends.",
      "Download CSV or PDF summary reports when needed.",
    ],
  },
  {
    id: "gd-7",
    title: "Library Module Guide",
    category: "Library",
    readTime: "4 min",
    steps: [
      "Browse books, check shelf locations, and view availability.",
      "Track active loans, due dates, fines, and receipts.",
      "Inspect the fine policy and circulation desk lookup.",
    ],
  },
  {
    id: "gd-8",
    title: "Parent & Staff Communication",
    category: "Communication",
    readTime: "3 min",
    steps: [
      "Send class updates or direct messages via Communication Hub.",
      "Check official notices and circulars with attachments.",
    ],
  },
  {
    id: "gd-9",
    title: "Leave Requests",
    category: "HR & Admin",
    readTime: "2 min",
    steps: [
      "Apply for casual, medical, or duty leave from My Leave.",
      "Track Principal approval status and leave balances.",
    ],
  },
  {
    id: "gd-10",
    title: "Duty Roster & Staff Directory",
    category: "HR & Admin",
    readTime: "3 min",
    steps: [
      "Check morning, bus, or exam invigilation duties.",
      "Browse school staff contacts in the Staff Directory.",
    ],
  },
];

const DEFAULT_VIDEOS: HelpSupportVideoDTO[] = [
  {
    id: "vid-1",
    title: "Quick Tour of ScholoNix Teacher App",
    category: "Getting Started",
    duration: "03:45",
    viewsLabel: "1.2k",
    summary: "Walkthrough of Home, Schedule, Classes, Messages, and Profile.",
    videoUrl: null,
  },
  {
    id: "vid-2",
    title: "Marking Attendance & Exporting Reports",
    category: "Classroom",
    duration: "02:30",
    viewsLabel: "890",
    summary: "Mark period attendance quickly and export monthly summaries.",
    videoUrl: null,
  },
  {
    id: "vid-3",
    title: "Using Documents & Study Materials",
    category: "Documents",
    duration: "04:10",
    viewsLabel: "740",
    summary: "Browse school folders, preview files, and share class resources.",
    videoUrl: null,
  },
  {
    id: "vid-4",
    title: "Navigating Library Loans & Fine Policy",
    category: "Library",
    duration: "03:20",
    viewsLabel: "510",
    summary: "Search ISBNs, track active/renewed loans, and view fine receipts.",
    videoUrl: null,
  },
];

const globalForHelp = globalThis as unknown as {
  __scholonixHelpSupportStore?: Record<string, TenantHelpSupportState>;
};

function defaultState(): TenantHelpSupportState {
  return {
    nextTicketSeq: 1001,
    contact: { ...DEFAULT_CONTACT },
    tickets: [],
    faqs: DEFAULT_FAQS.map((f) => ({ ...f, votesByUser: {} })),
    guides: DEFAULT_GUIDES.map((g) => ({ ...g, steps: [...g.steps] })),
    videos: DEFAULT_VIDEOS.map((v) => ({ ...v })),
    bookmarksByUser: {},
    chatByUser: {},
  };
}

function normalizeState(
  raw: Partial<TenantHelpSupportState> | null | undefined,
): TenantHelpSupportState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextTicketSeq:
      typeof raw.nextTicketSeq === "number" && raw.nextTicketSeq >= 1
        ? raw.nextTicketSeq
        : base.nextTicketSeq,
    contact: raw.contact && typeof raw.contact === "object" ? { ...DEFAULT_CONTACT, ...raw.contact } : base.contact,
    tickets: Array.isArray(raw.tickets) ? raw.tickets : [],
    faqs: Array.isArray(raw.faqs) && raw.faqs.length > 0 ? raw.faqs : base.faqs,
    guides: Array.isArray(raw.guides) && raw.guides.length > 0 ? raw.guides : base.guides,
    videos: Array.isArray(raw.videos) && raw.videos.length > 0 ? raw.videos : base.videos,
    bookmarksByUser:
      raw.bookmarksByUser && typeof raw.bookmarksByUser === "object" ? raw.bookmarksByUser : {},
    chatByUser: raw.chatByUser && typeof raw.chatByUser === "object" ? raw.chatByUser : {},
  };
}

function getMemoryState(schoolId: string): TenantHelpSupportState {
  if (!globalForHelp.__scholonixHelpSupportStore) {
    globalForHelp.__scholonixHelpSupportStore = {};
  }
  if (!globalForHelp.__scholonixHelpSupportStore[schoolId]) {
    globalForHelp.__scholonixHelpSupportStore[schoolId] = defaultState();
  }
  return globalForHelp.__scholonixHelpSupportStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const helpSupportStore = {
  async getState(schoolId: string): Promise<TenantHelpSupportState> {
    if (await canUseDb()) {
      try {
        const ext = await readTenantExtendedConfig(schoolId);
        const raw = ext?.helpSupportV1 as Partial<TenantHelpSupportState> | undefined;
        return normalizeState(raw);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantHelpSupportState) => TenantHelpSupportState,
  ): Promise<TenantHelpSupportState> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.helpSupportV1 as Partial<TenantHelpSupportState> | undefined,
          );
          const next = updater(current);
          existingExt.helpSupportV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: [],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        }).then(async (saved) => {
          await invalidateTenantExtendedConfig(schoolId);
          return saved;
        });
      } catch {
        // Fallback to memory state cleanly
      }
    }

    const next = updater(getMemoryState(schoolId));
    globalForHelp.__scholonixHelpSupportStore![schoolId] = next;
    return next;
  },
};

export type { HelpSupportFaqDTO };
