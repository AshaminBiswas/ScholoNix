"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Code2,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Layers,
  List,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  User,
  UserCheck,
  Users,
  Wand2,
  X,
} from "lucide-react";
import type { AcademicNavSection, AcademicWorkspaceSnapshot } from "@/modules/academics/types";

type WizardStep = 1 | 2 | 3 | 4;
type ClassTypeOption = "Regular" | "Additional" | "Special";

interface SectionDraft {
  id: string;
  name: string;
  code: string;
  codeEdited?: boolean;
  capacity: number;
  roomNumber: string;
  classTeacherName: string;
}

const DEFAULT_ROOMS = [
  "R-101",
  "R-102",
  "R-103",
  "R-104",
  "R-105",
  "R-201",
  "R-202",
  "R-203",
  "Lab 1",
  "Lab 2",
];

function deriveSectionCodePrefix(className: string, classCode: string): string {
  const cleanName = className.trim();
  const classMatch = cleanName.match(/^class\s+([a-z0-9]+)$/i);
  if (classMatch?.[1]) {
    return classMatch[1].toUpperCase();
  }
  if (classCode.trim()) {
    return classCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SEC";
  }
  const letters = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return letters.slice(0, 4) || "SEC";
}

function sectionBadgeTone(idx: number): string {
  const tones = [
    "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
    "bg-[#EFFAFF] text-[#0284C7] dark:bg-[#10263F] dark:text-[#7DD3FC]",
    "bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]",
    "bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]",
  ];
  return tones[idx % tones.length]!;
}

function createDefaultSections(): SectionDraft[] {
  return [
    { id: "sec-1", name: "A", code: "A", capacity: 40, roomNumber: "R-101", classTeacherName: "" },
    { id: "sec-2", name: "B", code: "B", capacity: 40, roomNumber: "R-102", classTeacherName: "" },
    { id: "sec-3", name: "C", code: "C", capacity: 40, roomNumber: "R-103", classTeacherName: "" },
  ];
}

interface CreatedClassSummary {
  className: string;
  sectionsCount: number;
  totalCapacity: number;
  academicYear: string;
  updatedSnapshot: AcademicWorkspaceSnapshot;
}

export interface AddClassWizardProps {
  snapshot: AcademicWorkspaceSnapshot;
  teacherSuggestions?: string[];
  /** When used inside Academics workspace panel, supply onClose & onNavigateSection instead of relying purely on route links */
  embedded?: boolean;
  onCancel?: () => void;
  onNavigateSection?: (sec: AcademicNavSection) => void;
  onMutate?: (
    payload: Record<string, unknown>,
    okMsg: string,
  ) => Promise<AcademicWorkspaceSnapshot | void>;
  onCreated?: (updatedSnapshot: AcademicWorkspaceSnapshot) => void;
}

const STANDARD_CLASS_NAMES = [
  "Nursery",
  "LKG",
  "UKG",
  "Class I",
  "Class II",
  "Class III",
  "Class IV",
  "Class V",
  "Class VI",
  "Class VII",
  "Class VIII",
  "Class IX",
  "Class X",
  "Class XI",
  "Class XII",
];

const MEDIUM_OPTIONS = [
  "English",
  "Hindi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Marathi",
  "Bilingual",
  "Other",
];

const CARD_SURFACE =
  "rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_14px_36px_rgba(2,6,23,0.45)]";

const INPUT_BASE =
  "w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

const WIZARD_STEPS: Array<{ step: WizardStep; title: string; desc: string }> = [
  { step: 1, title: "Class Details", desc: "Basic information of the class" },
  { step: 2, title: "Sections", desc: "Add sections and set capacity" },
  { step: 3, title: "Class Teacher", desc: "Assign class teacher (optional)" },
  { step: 4, title: "Review & Create", desc: "Verify details and create class" },
];

export function AddClassWizard({
  snapshot,
  teacherSuggestions = [],
  embedded = false,
  onCancel,
  onNavigateSection,
  onMutate,
  onCreated,
}: AddClassWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1 — Class Details
  const [academicYear, setAcademicYear] = useState<string>(snapshot.activeAcademicYear);
  const [selectedClassPreset, setSelectedClassPreset] = useState<string>("");
  const [customClassName, setCustomClassName] = useState<string>("");
  const [classCode, setClassCode] = useState<string>("");
  const [medium, setMedium] = useState<string>("");
  const [classType, setClassType] = useState<ClassTypeOption>("Regular");
  const [defaultCapacity, setDefaultCapacity] = useState<number>(40);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [description, setDescription] = useState<string>("");

  // Step 2 & 3 — Sections & Optional Class Teachers
  const [sections, setSections] = useState<SectionDraft[]>(createDefaultSections);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [autoCreateOpen, setAutoCreateOpen] = useState(false);
  const [autoCreateCount, setAutoCreateCount] = useState(3);
  const [customRoomRowIds, setCustomRoomRowIds] = useState<Record<string, boolean>>({});
  const [customTeacherRowIds, setCustomTeacherRowIds] = useState<Record<string, boolean>>({});
  const [mainClassTeacher, setMainClassTeacher] = useState<string>("");
  const [customMainTeacher, setCustomMainTeacher] = useState<boolean>(false);
  const [previewTeacher, setPreviewTeacher] = useState<{
    name: string;
    role: string;
  } | null>(null);
  const [createdSummary, setCreatedSummary] = useState<CreatedClassSummary | null>(null);

  const effectiveClassName =
    selectedClassPreset === "__CUSTOM__" ? customClassName.trim() : selectedClassPreset.trim();

  const codePrefix = useMemo(
    () => deriveSectionCodePrefix(effectiveClassName, classCode),
    [effectiveClassName, classCode],
  );

  const sessionOptions = useMemo(() => {
    const names = new Set(snapshot.sessions.map((s) => s.name));
    if (snapshot.activeAcademicYear) names.add(snapshot.activeAcademicYear);
    return Array.from(names);
  }, [snapshot.sessions, snapshot.activeAcademicYear]);

  const combinedTeachers = useMemo(() => {
    const set = new Set<string>(teacherSuggestions.map((t) => t.trim()).filter(Boolean));
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) set.add(sec.classTeacherName.trim());
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) set.add(sub.teacherName.trim());
      }
    }
    return Array.from(set).sort();
  }, [snapshot.classes, teacherSuggestions]);

  const combinedRooms = useMemo(() => {
    const set = new Set<string>(DEFAULT_ROOMS);
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.roomNumber?.trim()) set.add(sec.roomNumber.trim());
      }
    }
    for (const sec of sections) {
      if (sec.roomNumber.trim()) set.add(sec.roomNumber.trim());
    }
    return Array.from(set);
  }, [snapshot.classes, sections]);

  const totalSectionCapacity = useMemo(
    () => sections.reduce((acc, s) => acc + Math.max(0, Number(s.capacity) || 0), 0),
    [sections],
  );

  const capacityPerSectionLabel = useMemo(() => {
    if (sections.length === 0) return "0";
    const avg = Math.round(totalSectionCapacity / sections.length);
    return String(avg);
  }, [sections.length, totalSectionCapacity]);

  const capacityUtilizationPct = useMemo(() => {
    const plannedTotal = sections.length * Math.max(1, defaultCapacity);
    if (plannedTotal <= 0 || totalSectionCapacity <= 0) return 100;
    return Math.min(100, Math.round((totalSectionCapacity / plannedTotal) * 100));
  }, [sections.length, defaultCapacity, totalSectionCapacity]);

  const applyDefaultCapacityToSections = (nextCap: number) => {
    const clamped = Math.max(1, Math.min(200, nextCap || 40));
    setDefaultCapacity(clamped);
    setSections((prev) =>
      prev.map((sec) =>
        sec.capacity === defaultCapacity ? { ...sec, capacity: clamped } : sec,
      ),
    );
  };

  const handleAddSectionDraft = () => {
    const nextLetterCode = 65 + sections.length;
    const suggestedName =
      nextLetterCode <= 90 ? String.fromCharCode(nextLetterCode) : `S${sections.length + 1}`;
    const existingNames = new Set(sections.map((s) => s.name.toUpperCase()));
    const name = existingNames.has(suggestedName) ? `S${sections.length + 1}` : suggestedName;
    const prefix = deriveSectionCodePrefix(effectiveClassName, classCode);
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now()}-${prev.length}`,
        name,
        code: `${prefix}-${name}`,
        codeEdited: false,
        capacity: defaultCapacity,
        roomNumber: `R-${101 + prev.length}`,
        classTeacherName: "",
      },
    ]);
  };

  const handleAutoCreateSections = (count: number) => {
    const safeCount = Math.max(1, Math.min(12, Math.round(count) || 3));
    const prefix = deriveSectionCodePrefix(effectiveClassName, classCode);
    const generated: SectionDraft[] = Array.from({ length: safeCount }, (_, idx) => {
      const letter = idx < 26 ? String.fromCharCode(65 + idx) : `S${idx + 1}`;
      const existing = sections[idx];
      return {
        id: existing?.id ?? `sec-auto-${Date.now()}-${idx}`,
        name: letter,
        code: `${prefix}-${letter}`,
        codeEdited: false,
        capacity: existing?.capacity ?? defaultCapacity,
        roomNumber: existing?.roomNumber?.trim() || `R-${101 + idx}`,
        classTeacherName: existing?.classTeacherName ?? "",
      };
    });
    setSections(generated);
    setSelectedSectionIds([]);
    setAutoCreateOpen(false);
    setErrorMsg(null);
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/classes`);
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (!effectiveClassName) {
        setErrorMsg("Please select or enter a Class Name.");
        return;
      }
      if (
        snapshot.classes.some(
          (c) =>
            c.academicYear === academicYear &&
            c.name.trim().toLowerCase() === effectiveClassName.toLowerCase(),
        )
      ) {
        setErrorMsg(`"${effectiveClassName}" already exists for academic year ${academicYear}.`);
        return;
      }
      if (!medium) {
        setErrorMsg("Please select a Medium of Instruction.");
        return;
      }
      setSections((prev) =>
        prev.map((sec) =>
          sec.codeEdited
            ? sec
            : { ...sec, code: `${codePrefix}-${sec.name.trim().toUpperCase() || "A"}` },
        ),
      );
      setStep(2);
      return;
    }
    if (step === 2) {
      if (sections.length === 0) {
        setErrorMsg("Add at least one section before continuing.");
        return;
      }
      const normalized = sections.map((s) => s.name.trim().toUpperCase());
      if (normalized.some((n) => !n)) {
        setErrorMsg("Every section must have a valid section name (e.g. A, B).");
        return;
      }
      if (new Set(normalized).size !== normalized.length) {
        setErrorMsg("Section names within a class must be unique.");
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      setStep(4);
    }
  };

  const runApiMutation = async (payload: Record<string, unknown>, okMsg: string) => {
    if (onMutate) {
      return onMutate(payload, okMsg);
    }
    const res = await fetch("/api/school/academics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || "Unable to save class configuration.");
    }
    return json.snapshot as AcademicWorkspaceSnapshot;
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const deptSummary = [medium, classType !== "Regular" ? classType : null]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 60);

      const afterClassSnap = await runApiMutation(
        {
          action: "CREATE_CLASS",
          academicYear,
          name: effectiveClassName,
          code: classCode.trim() || null,
          department: deptSummary || "General",
          displayOrder: snapshot.classes.length + 1,
          status: isActive ? "ACTIVE" : "ARCHIVED",
          defaultSections: [],
        },
        `Class "${effectiveClassName}" created.`,
      );

      if (onMutate && !afterClassSnap) {
        return;
      }

      let latestSnap = afterClassSnap ?? snapshot;
      const createdCls = latestSnap.classes.find(
        (c) =>
          c.academicYear === academicYear &&
          c.name.trim().toLowerCase() === effectiveClassName.toLowerCase(),
      );

      let createdSectionsCount = 0;
      for (const sec of sections) {
        const cleanSecName = sec.name.trim().toUpperCase();
        if (!cleanSecName) continue;
        const secSnap = await runApiMutation(
          {
            action: "CREATE_SECTION",
            classId: createdCls?.id ?? effectiveClassName,
            className: effectiveClassName,
            academicYear,
            name: cleanSecName,
            capacity: Math.max(1, Number(sec.capacity) || defaultCapacity),
            roomNumber: sec.roomNumber.trim() || null,
            classTeacherName: sec.classTeacherName.trim() || null,
          },
          `Added Section ${cleanSecName} to ${effectiveClassName}.`,
        );
        if (secSnap) latestSnap = secSnap;
        createdSectionsCount += 1;
      }

      setCreatedSummary({
        className: effectiveClassName,
        sectionsCount: createdSectionsCount,
        totalCapacity: totalSectionCapacity,
        academicYear,
        updatedSnapshot: latestSnap,
      });

      if (!embedded) {
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create class.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForNewClass = () => {
    setCreatedSummary(null);
    setStep(1);
    setErrorMsg(null);
    setSelectedClassPreset("");
    setCustomClassName("");
    setClassCode("");
    setMedium("");
    setClassType("Regular");
    setDefaultCapacity(40);
    setIsActive(true);
    setDescription("");
    setSections(createDefaultSections());
    setSelectedSectionIds([]);
    setCustomRoomRowIds({});
    setCustomTeacherRowIds({});
    setMainClassTeacher("");
    setCustomMainTeacher(false);
    setPreviewTeacher(null);
  };

  const visitedMaxStep = step;

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb + Page Header (rendered when standalone route OR inside Classes & Sections) */}
      {!embedded && (
        <div className="space-y-2.5">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
          >
            <Link
              href={`/${encodeURIComponent(snapshot.schoolSlug)}`}
              className="inline-flex items-center gap-1 hover:text-[#7A38E5] dark:hover:text-[#29D8F5]"
            >
              <Home className="h-3 w-3" aria-hidden="true" />
              <span>Home</span>
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
            <Link
              href={`/${encodeURIComponent(snapshot.schoolSlug)}/academics`}
              className="hover:text-[#7A38E5] dark:hover:text-[#29D8F5]"
            >
              Academics
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
            <Link
              href={`/${encodeURIComponent(snapshot.schoolSlug)}/academics/classes`}
              className="hover:text-[#7A38E5] dark:hover:text-[#29D8F5]"
            >
              Classes &amp; Sections
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
            <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Add Class</span>
          </nav>

          {!createdSummary && (
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Add Class
                </h1>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Create a new class and configure its academic, capacity and section settings.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {embedded && !createdSummary && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Add Class
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Create a new class and configure its academic, capacity and section settings.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onCancel) onCancel();
              else onNavigateSection?.("classes");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Classes &amp; Sections</span>
          </button>
        </div>
      )}

      {/* Celebratory Confirmation View OR Main 2-Column Split Wizard Card */}
      {createdSummary ? (
        <div
          role="status"
          aria-live="polite"
          className={`${CARD_SURFACE} flex flex-col items-center justify-center px-4 py-4 sm:px-4 sm:py-4 text-center space-y-4`}
        >
          {/* Celebration SVG: Green Check + Graduation Cap + Books + Confetti */}
          <div className="relative flex items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 240 175" className="h-40 w-56 drop-shadow-xs" fill="none">
              <defs>
                <linearGradient id="successGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#16A34A" />
                </linearGradient>
                <linearGradient id="successCap" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#4666E5" />
                </linearGradient>
                <linearGradient id="successBook1" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#E4D8FD" />
                  <stop offset="100%" stopColor="#C4B5FD" />
                </linearGradient>
              </defs>
              {/* Confetti */}
              <path d="M46 54L54 44" stroke="#22C55E" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M188 46L194 56" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M174 34L178 44" stroke="#4666E5" strokeWidth="3" strokeLinecap="round" />
              <circle cx="64" cy="40" r="3" fill="#7A38E5" />
              <circle cx="164" cy="64" r="2.8" fill="#29D8F5" />
              <circle cx="76" cy="70" r="2.5" fill="#F43F5E" />
              {/* Leaves */}
              <path d="M58 152C44 134 42 114 54 98C66 112 72 132 76 152H58Z" fill="#E4D8FD" />
              <path d="M182 152C196 134 198 114 186 98C174 112 168 132 164 152H182Z" fill="#E4D8FD" />
              {/* Books */}
              <ellipse cx="120" cy="158" rx="68" ry="8" fill="#7A38E5" fillOpacity="0.1" />
              <rect x="60" y="132" width="120" height="22" rx="7" fill="url(#successBook1)" />
              <rect x="70" y="109" width="102" height="22" rx="7" fill="#FFFFFF" stroke="#E4D8FD" strokeWidth="2" />
              <path d="M80 120H154" stroke="#7A38E5" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
              {/* Cap */}
              <path d="M68 78L120 56L172 78L120 100L68 78Z" fill="url(#successCap)" />
              <path d="M90 88V103C90 108 103 113 120 113C137 113 150 108 150 103V88L120 100L90 88Z" fill="#334155" />
              <path d="M162 82V104" stroke="#4666E5" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="162" cy="107" r="3.5" fill="#7A38E5" />
              {/* Green Check Circle */}
              <circle cx="120" cy="30" r="24" fill="#DCFCE7" />
              <circle cx="120" cy="30" r="18" fill="url(#successGrad)" />
              <path d="M111 30L117 36L130 24" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <div className="space-y-1.5 max-w-lg">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              Class Created Successfully!
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              <strong className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {createdSummary.className}
              </strong>{" "}
              has been created with {createdSummary.sectionsCount}{" "}
              {createdSummary.sectionsCount === 1 ? "section" : "sections"} and a total capacity of{" "}
              {createdSummary.totalCapacity} students.
            </p>
          </div>

          {/* 4-Metric Confirmation Summary Card */}
          <div className="w-full max-w-2xl grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div className="flex items-center gap-3 p-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Class
                </p>
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {createdSummary.className}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Sections
                </p>
                <p className="text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                  {createdSummary.sectionsCount}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Capacity
                </p>
                <p className="text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                  {createdSummary.totalCapacity}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Calendar className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Academic Year
                </p>
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {createdSummary.academicYear}
                </p>
              </div>
            </div>
          </div>

          {/* 4 Next-Step Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleResetForNewClass}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Another Class</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onCreated) {
                  onCreated(createdSummary.updatedSnapshot);
                } else {
                  router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/classes`);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <List className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>View Classes</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onNavigateSection) {
                  onCancel?.();
                  onNavigateSection("timetable");
                } else {
                  router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/timetable`);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Calendar
                className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                aria-hidden="true"
              />
              <span>Create Timetable</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onNavigateSection) {
                  onCancel?.();
                  onNavigateSection("overview");
                } else {
                  router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics`);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Home className="h-4 w-4 text-[#4666E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <span>Go to Academics</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={`${CARD_SURFACE} overflow-hidden grid grid-cols-1 lg:grid-cols-12`}>
        {/* Left Sidebar: 4-Step Vertical Stepper + Illustration */}
        <aside className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-gradient-to-b from-[#F6F2FF] via-[#F7F9FC] to-[#EFFAFF]/70 p-4 sm:p-4 dark:border-[#1E293B] dark:from-[#161B33] dark:via-[#0F172A] dark:to-[#0A2236]/60">
          <ol aria-label="Add Class progress" className="relative space-y-4">
            {WIZARD_STEPS.map((item, idx) => {
              const isCurrent = step === item.step;
              const isComplete = step > item.step;
              const isClickable = item.step <= visitedMaxStep;
              return (
                <li key={item.step} className="relative">
                  {idx < WIZARD_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[17px] top-9 h-7 w-0.5 ${
                        isComplete
                          ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                          : "bg-[#E2E8F0] dark:bg-[#334155]"
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    disabled={!isClickable}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => {
                      if (isClickable) setStep(item.step);
                    }}
                    className={`flex w-full items-start gap-3 rounded-2xl p-2 text-left transition ${
                      isCurrent
                        ? "bg-white/95 shadow-xs ring-1 ring-[#E4D8FD] dark:bg-[#1D1538]/90 dark:ring-[#4C2C96]"
                        : isClickable
                          ? "hover:bg-white/60 cursor-pointer dark:hover:bg-[#162036]/70"
                          : "opacity-75 cursor-default"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition ${
                        isCurrent
                          ? "bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-xs"
                          : isComplete
                            ? "bg-emerald-500 text-white"
                            : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {isComplete ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : item.step}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-extrabold ${
                          isCurrent
                            ? "text-[#7A38E5] dark:text-[#29D8F5]"
                            : "text-[#0F172A] dark:text-[#F8FAFC]"
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Decorative Academic Books + Cap SVG Illustration */}
          <div className="hidden lg:flex justify-center pt-4" aria-hidden="true">
            <svg viewBox="0 0 180 150" className="h-32 w-40 drop-shadow-sm" fill="none">
              <defs>
                <linearGradient id="addClassGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7A38E5" stopOpacity="0.85" />
                  <stop offset="60%" stopColor="#4666E5" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#29D8F5" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="addClassBook" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#E4D8FD" />
                  <stop offset="100%" stopColor="#CBEBFA" />
                </linearGradient>
              </defs>
              <ellipse cx="90" cy="134" rx="64" ry="9" fill="#7A38E5" fillOpacity="0.1" />
              <rect x="34" y="106" width="112" height="20" rx="6" fill="url(#addClassBook)" />
              <rect x="44" y="84" width="94" height="20" rx="6" fill="#FFFFFF" stroke="#E4D8FD" strokeWidth="2" />
              <path d="M52 94H126" stroke="#7A38E5" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
              <path d="M40 50L90 28L140 50L90 72L40 50Z" fill="url(#addClassGrad)" />
              <path d="M62 60V76C62 81 74 86 90 86C106 86 118 81 118 76V60L90 72L62 60Z" fill="#4666E5" fillOpacity="0.85" />
              <path d="M134 53V76" stroke="#29D8F5" strokeWidth="3" strokeLinecap="round" />
              <circle cx="134" cy="78" r="4" fill="#7A38E5" />
            </svg>
          </div>
        </aside>

        {/* Right Form Canvas */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between p-4 sm:p-4 space-y-4">
          <div className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: CLASS DETAILS */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class Details
                  </h2>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Enter the basic information for the new class.
                  </p>
                </div>

                {/* Row 1: Academic Year + Class Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="wizard-academic-year"
                      className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                    >
                      Academic Year <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                        aria-hidden="true"
                      />
                      <select
                        id="wizard-academic-year"
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        className={`${INPUT_BASE} pl-10`}
                      >
                        {sessionOptions.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="wizard-class-name"
                      className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                    >
                      Class Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Layers
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                        aria-hidden="true"
                      />
                      <select
                        id="wizard-class-name"
                        value={selectedClassPreset}
                        onChange={(e) => {
                          setSelectedClassPreset(e.target.value);
                          setErrorMsg(null);
                        }}
                        className={`${INPUT_BASE} pl-10`}
                      >
                        <option value="">e.g., Class VI</option>
                        {STANDARD_CLASS_NAMES.map((clsName) => (
                          <option key={clsName} value={clsName}>
                            {clsName}
                          </option>
                        ))}
                        <option value="__CUSTOM__">Custom Class Name...</option>
                      </select>
                    </div>
                    {selectedClassPreset === "__CUSTOM__" && (
                      <input
                        type="text"
                        aria-label="Custom class name"
                        placeholder="Enter custom class name (e.g., Grade 10 Honors)"
                        value={customClassName}
                        onChange={(e) => setCustomClassName(e.target.value)}
                        className={`${INPUT_BASE} mt-2`}
                      />
                    )}
                  </div>
                </div>

                {/* Row 2: Class Code + Medium of Instruction */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="wizard-class-code"
                      className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                    >
                      Class Code (Optional)
                    </label>
                    <div className="relative">
                      <Code2
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
                        aria-hidden="true"
                      />
                      <input
                        id="wizard-class-code"
                        type="text"
                        maxLength={30}
                        placeholder="e.g., CL06"
                        value={classCode}
                        onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                        className={`${INPUT_BASE} pl-10`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="wizard-medium"
                      className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                    >
                      Medium of Instruction <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Globe
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]"
                        aria-hidden="true"
                      />
                      <select
                        id="wizard-medium"
                        value={medium}
                        onChange={(e) => {
                          setMedium(e.target.value);
                          setErrorMsg(null);
                        }}
                        className={`${INPUT_BASE} pl-10`}
                      >
                        <option value="">Select Medium</option>
                        {MEDIUM_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Row 3: Class Type Radio Cards */}
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class Type <span className="text-rose-500">*</span>
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(
                      [
                        { value: "Regular", title: "Regular", subtitle: "Standard academic class" },
                        { value: "Additional", title: "Additional", subtitle: "Extra or optional class" },
                        {
                          value: "Special",
                          title: "Special",
                          subtitle: "For special programs (e.g., Remedial, Skill)",
                        },
                      ] as const
                    ).map((opt) => {
                      const active = classType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setClassType(opt.value)}
                          className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition cursor-pointer ${
                            active
                              ? "border-[#7A38E5] bg-[#F6F2FF]/80 shadow-xs dark:border-[#29D8F5] dark:bg-[#1D1538]"
                              : "border-[#E2E8F0] bg-white hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222]"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active
                                ? "border-[#7A38E5] dark:border-[#29D8F5]"
                                : "border-[#CBD5E1] dark:border-[#475569]"
                            }`}
                          >
                            {active && (
                              <span className="h-2 w-2 rounded-full bg-[#7A38E5] dark:bg-[#29D8F5]" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {opt.title}
                            </span>
                            <span className="block text-[10.5px] font-medium text-[#475569] dark:text-[#94A3B8]">
                              {opt.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Row 4: Class Capacity + Status Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="wizard-class-capacity"
                      className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                    >
                      Class Capacity <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Users
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]"
                        aria-hidden="true"
                      />
                      <input
                        id="wizard-class-capacity"
                        type="number"
                        min={1}
                        max={200}
                        value={defaultCapacity}
                        onChange={(e) => applyDefaultCapacityToSections(Number(e.target.value))}
                        className={`${INPUT_BASE} pl-10`}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <span className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]">
                      Status <span className="text-rose-500">*</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      aria-label="Class active status"
                      onClick={() => setIsActive((prev) => !prev)}
                      className={`inline-flex items-center gap-2.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        isActive
                          ? "bg-[#EAFBF0] text-[#15803D] ring-1 ring-[#BBF7D0] dark:bg-[#0F291B] dark:text-[#4ADE80] dark:ring-[#1E603A]"
                          : "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                      }`}
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                          isActive ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                            isActive ? "translate-x-4.5" : "translate-x-0.5"
                          }`}
                        />
                      </span>
                      <span>{isActive ? "Active" : "Inactive"}</span>
                    </button>
                  </div>
                </div>

                {/* Row 5: Description Optional */}
                <div>
                  <label
                    htmlFor="wizard-description"
                    className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                  >
                    Description (Optional)
                  </label>
                  <div className="relative">
                    <FileText
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]"
                      aria-hidden="true"
                    />
                    <textarea
                      id="wizard-description"
                      rows={3}
                      maxLength={250}
                      placeholder="Add any additional details about this class..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className={`${INPUT_BASE} pl-10 pr-4 resize-none`}
                    />
                    <span className="pointer-events-none absolute bottom-2 right-3 text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {description.length} / 250
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: SECTIONS CONFIGURATION */}
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Sections
                  </h2>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Create and manage sections for this class with student capacity.
                  </p>
                </div>

                {/* 4 Top Summary KPI Stat Cards */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Layers className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Class
                      </p>
                      <p className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {effectiveClassName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Total Sections
                      </p>
                      <p className="text-sm sm:text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {sections.length}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Total Capacity
                      </p>
                      <p className="text-sm sm:text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {totalSectionCapacity}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]">
                      <GraduationCap className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Capacity / Section
                      </p>
                      <p className="text-sm sm:text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {capacityPerSectionLabel}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Add Sections Header Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Add Sections
                    </h3>
                    {selectedSectionIds.length > 0 &&
                      selectedSectionIds.length < sections.length && (
                        <button
                          type="button"
                          onClick={() => {
                            setSections((prev) =>
                              prev.filter((item) => !selectedSectionIds.includes(item.id)),
                            );
                            setSelectedSectionIds([]);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove Selected ({selectedSectionIds.length})</span>
                        </button>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={autoCreateOpen}
                      onClick={() => setAutoCreateOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5] dark:hover:border-[#29D8F5] dark:hover:bg-[#162036]"
                    >
                      <Wand2 className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Auto Create (A, B, C...)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddSectionDraft}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105 active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Section</span>
                    </button>
                  </div>
                </div>

                {/* Inline Auto Create Popover Strip */}
                {autoCreateOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/80 px-4 py-3 dark:border-[#4C2C96] dark:bg-[#1D1538]/75">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label
                        htmlFor="auto-create-count"
                        className="font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        Number of sections:
                      </label>
                      <input
                        id="auto-create-count"
                        type="number"
                        min={1}
                        max={12}
                        value={autoCreateCount}
                        onChange={(e) =>
                          setAutoCreateCount(Math.max(1, Math.min(12, Number(e.target.value) || 3)))
                        }
                        className="w-16 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[2, 3, 4, 5].map((presetCount) => (
                          <button
                            key={presetCount}
                            type="button"
                            onClick={() => handleAutoCreateSections(presetCount)}
                            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4666E5] hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                          >
                            {presetCount} (A–{String.fromCharCode(64 + presetCount)})
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAutoCreateOpen(false)}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAutoCreateSections(autoCreateCount)}
                        className="rounded-lg bg-[#7A38E5] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#4666E5] cursor-pointer"
                      >
                        Generate
                      </button>
                    </div>
                  </div>
                )}

                {/* Sections Interactive Table */}
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <table className="min-w-[740px] w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[11px] font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#111A2E] dark:text-[#E2E8F0]">
                        <th className="w-10 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Select all sections"
                            checked={
                              sections.length > 0 && selectedSectionIds.length === sections.length
                            }
                            onChange={(e) =>
                              setSelectedSectionIds(
                                e.target.checked ? sections.map((s) => s.id) : [],
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                          />
                        </th>
                        <th className="px-2.5 py-2.5">
                          Section Name <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">Section Code</th>
                        <th className="px-2.5 py-2.5">
                          Capacity <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">Room (Optional)</th>
                        <th className="px-2.5 py-2.5">Section Teacher (Optional)</th>
                        <th className="px-2.5 py-2.5 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {sections.map((sec, idx) => {
                        const rowChecked = selectedSectionIds.includes(sec.id);
                        const isCustomRoom =
                          Boolean(customRoomRowIds[sec.id]) ||
                          (Boolean(sec.roomNumber.trim()) &&
                            !combinedRooms.includes(sec.roomNumber));
                        const isCustomTeacher =
                          Boolean(customTeacherRowIds[sec.id]) ||
                          (Boolean(sec.classTeacherName.trim()) &&
                            !combinedTeachers.includes(sec.classTeacherName));

                        return (
                          <tr
                            key={sec.id}
                            className={`transition-colors ${
                              rowChecked
                                ? "bg-[#F6F2FF]/70 dark:bg-[#1D1538]/60"
                                : "hover:bg-[#F7F9FC]/70 dark:hover:bg-[#162036]/50"
                            }`}
                          >
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                aria-label={`Select Section ${sec.name || idx + 1}`}
                                checked={rowChecked}
                                onChange={(e) =>
                                  setSelectedSectionIds((prev) =>
                                    e.target.checked
                                      ? [...prev, sec.id]
                                      : prev.filter((id) => id !== sec.id),
                                  )
                                }
                                className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                              />
                            </td>

                            <td className="px-2.5 py-2.5 w-28">
                              <input
                                id={`sec-name-${sec.id}`}
                                aria-label={`Section #${idx + 1} Name *`}
                                type="text"
                                value={sec.name}
                                onChange={(e) => {
                                  const nextName = e.target.value.toUpperCase();
                                  setSections((prev) =>
                                    prev.map((item) =>
                                      item.id === sec.id
                                        ? {
                                            ...item,
                                            name: nextName,
                                            code: item.codeEdited
                                              ? item.code
                                              : `${codePrefix}-${nextName || idx + 1}`,
                                          }
                                        : item,
                                    ),
                                  );
                                }}
                                placeholder="e.g., A"
                                className={`${INPUT_BASE} py-2`}
                              />
                            </td>

                            <td className="px-2.5 py-2.5 w-28">
                              <input
                                aria-label={`Section code for Section ${sec.name || idx + 1}`}
                                type="text"
                                value={sec.code}
                                onChange={(e) =>
                                  setSections((prev) =>
                                    prev.map((item) =>
                                      item.id === sec.id
                                        ? {
                                            ...item,
                                            code: e.target.value.toUpperCase(),
                                            codeEdited: true,
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                placeholder={`${codePrefix}-${sec.name || "A"}`}
                                className={`${INPUT_BASE} py-2`}
                              />
                            </td>

                            <td className="px-2.5 py-2.5 w-24">
                              <input
                                id={`sec-cap-${sec.id}`}
                                aria-label={`Capacity for Section ${sec.name || idx + 1}`}
                                type="number"
                                min={1}
                                max={200}
                                value={sec.capacity}
                                onChange={(e) =>
                                  setSections((prev) =>
                                    prev.map((item) =>
                                      item.id === sec.id
                                        ? {
                                            ...item,
                                            capacity: Math.max(1, Number(e.target.value) || 40),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className={`${INPUT_BASE} py-2 tabular-nums`}
                              />
                            </td>

                            <td className="px-2.5 py-2.5 min-w-[140px]">
                              {isCustomRoom ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    aria-label={`Custom room for Section ${sec.name || idx + 1}`}
                                    placeholder="e.g., R-108"
                                    value={sec.roomNumber}
                                    onChange={(e) =>
                                      setSections((prev) =>
                                        prev.map((item) =>
                                          item.id === sec.id
                                            ? { ...item, roomNumber: e.target.value }
                                            : item,
                                        ),
                                      )
                                    }
                                    className={`${INPUT_BASE} py-2`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomRoomRowIds((prev) => ({ ...prev, [sec.id]: false }))
                                    }
                                    className="rounded-lg border border-[#CBD5E1] px-2 py-2 text-[10px] font-bold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                  >
                                    List
                                  </button>
                                </div>
                              ) : (
                                <div className="relative">
                                  <Building2
                                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]"
                                    aria-hidden="true"
                                  />
                                  <select
                                    id={`sec-room-${sec.id}`}
                                    aria-label={`Room for Section ${sec.name || idx + 1}`}
                                    value={sec.roomNumber}
                                    onChange={(e) => {
                                      if (e.target.value === "__CUSTOM__") {
                                        setCustomRoomRowIds((prev) => ({
                                          ...prev,
                                          [sec.id]: true,
                                        }));
                                        return;
                                      }
                                      setSections((prev) =>
                                        prev.map((item) =>
                                          item.id === sec.id
                                            ? { ...item, roomNumber: e.target.value }
                                            : item,
                                        ),
                                      );
                                    }}
                                    className={`${INPUT_BASE} py-2 pl-4`}
                                  >
                                    <option value="">No Room</option>
                                    {combinedRooms.map((rm) => (
                                      <option key={rm} value={rm}>
                                        {rm}
                                      </option>
                                    ))}
                                    <option value="__CUSTOM__">Custom Room...</option>
                                  </select>
                                </div>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 min-w-[175px]">
                              {isCustomTeacher ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    aria-label={`Custom teacher for Section ${sec.name || idx + 1}`}
                                    placeholder="Teacher name"
                                    value={sec.classTeacherName}
                                    onChange={(e) =>
                                      setSections((prev) =>
                                        prev.map((item) =>
                                          item.id === sec.id
                                            ? { ...item, classTeacherName: e.target.value }
                                            : item,
                                        ),
                                      )
                                    }
                                    className={`${INPUT_BASE} py-2`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomTeacherRowIds((prev) => ({
                                        ...prev,
                                        [sec.id]: false,
                                      }))
                                    }
                                    className="rounded-lg border border-[#CBD5E1] px-2 py-2 text-[10px] font-bold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                  >
                                    List
                                  </button>
                                </div>
                              ) : (
                                <div className="relative">
                                  <User
                                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]"
                                    aria-hidden="true"
                                  />
                                  <select
                                    aria-label={`Teacher for Section ${sec.name || idx + 1}`}
                                    value={sec.classTeacherName}
                                    onChange={(e) => {
                                      if (e.target.value === "__CUSTOM__") {
                                        setCustomTeacherRowIds((prev) => ({
                                          ...prev,
                                          [sec.id]: true,
                                        }));
                                        return;
                                      }
                                      setSections((prev) =>
                                        prev.map((item) =>
                                          item.id === sec.id
                                            ? { ...item, classTeacherName: e.target.value }
                                            : item,
                                        ),
                                      );
                                    }}
                                    className={`${INPUT_BASE} py-2 pl-4`}
                                  >
                                    <option value="">Select Teacher</option>
                                    {combinedTeachers.map((teacher) => (
                                      <option key={teacher} value={teacher}>
                                        {teacher}
                                      </option>
                                    ))}
                                    <option value="__CUSTOM__">Custom Teacher...</option>
                                  </select>
                                </div>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-center">
                              <button
                                type="button"
                                disabled={sections.length <= 1}
                                aria-label={`Remove Section ${sec.name || idx + 1}`}
                                onClick={() => {
                                  setSections((prev) =>
                                    prev.filter((item) => item.id !== sec.id),
                                  );
                                  setSelectedSectionIds((prev) =>
                                    prev.filter((id) => id !== sec.id),
                                  );
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 text-rose-500 transition hover:bg-rose-100 disabled:opacity-40 cursor-pointer dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-400 dark:hover:bg-rose-950"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Live Section Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/80 px-4 py-3 text-xs dark:border-[#4C2C96] dark:bg-[#1D1538]/70">
                  <div className="flex items-center justify-center sm:justify-start gap-2 font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <span>
                      Total Sections:{" "}
                      <strong className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                        {sections.length}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2 font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <Users className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <span>
                      Total Capacity:{" "}
                      <strong className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                        {totalSectionCapacity}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-center sm:justify-end gap-2 font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>
                      Capacity per Section:{" "}
                      <strong className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                        {capacityPerSectionLabel}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: OPTIONAL CLASS TEACHER ASSIGNMENT */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class Teacher
                  </h2>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Assign a class teacher for this class and optionally assign section teachers.
                  </p>
                </div>

                {/* 3 Top Summary KPI Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Layers className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Class
                      </p>
                      <p className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {effectiveClassName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Total Sections
                      </p>
                      <p className="text-sm sm:text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {sections.length}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                        Total Students
                      </p>
                      <p className="text-sm sm:text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {totalSectionCapacity}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Main Class Teacher Lavender Banner Card */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/80 p-4 dark:border-[#4C2C96] dark:bg-[#1D1538]/75">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#7A38E5] shadow-2xs dark:bg-[#0B1222] dark:text-[#C4B5FD]">
                      <UserCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Class Teacher (Main)
                      </p>
                      <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                        The primary teacher responsible for the overall class.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 lg:min-w-[340px]">
                    <div className="flex-1 min-w-[200px]">
                      {customMainTeacher ||
                      (Boolean(mainClassTeacher.trim()) &&
                        !combinedTeachers.includes(mainClassTeacher)) ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            aria-label="Custom main class teacher"
                            placeholder="Enter main teacher name"
                            value={mainClassTeacher}
                            onChange={(e) => setMainClassTeacher(e.target.value)}
                            className={`${INPUT_BASE} py-2`}
                          />
                          <button
                            type="button"
                            onClick={() => setCustomMainTeacher(false)}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-[10px] font-bold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                          >
                            List
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <User
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                            aria-hidden="true"
                          />
                          <select
                            aria-label="Main class teacher"
                            value={mainClassTeacher}
                            onChange={(e) => {
                              if (e.target.value === "__CUSTOM__") {
                                setCustomMainTeacher(true);
                                return;
                              }
                              setMainClassTeacher(e.target.value);
                            }}
                            className={`${INPUT_BASE} py-2 pl-10`}
                          >
                            <option value="">Select Main Teacher (Optional)</option>
                            {combinedTeachers.map((teacher) => (
                              <option key={teacher} value={teacher}>
                                {teacher}
                              </option>
                            ))}
                            <option value="__CUSTOM__">Custom Teacher...</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!mainClassTeacher.trim()}
                      onClick={() =>
                        setPreviewTeacher({
                          name: mainClassTeacher.trim(),
                          role: `${effectiveClassName} · Main Class Teacher`,
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] disabled:opacity-45 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View Profile</span>
                    </button>
                  </div>
                </div>

                {/* Teacher Quick Preview Banner (non-destructive inline card) */}
                {previewTeacher && (
                  <div
                    role="region"
                    aria-label="Teacher profile preview"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBEBFA] bg-[#EFFAFF]/80 px-4 py-3 text-xs dark:border-[#164E63] dark:bg-[#0A2236]/80"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#1FA2FF] text-xs font-extrabold text-white">
                        {previewTeacher.name
                          .split(" ")
                          .map((p) => p[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <div>
                        <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {previewTeacher.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          {previewTeacher.role}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/${encodeURIComponent(snapshot.schoolSlug)}/teachers`}
                        className="rounded-lg border border-[#7A38E5]/40 bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#29D8F5]/40 dark:bg-[#0B1222] dark:text-[#29D8F5]"
                      >
                        Open Teachers Directory
                      </Link>
                      <button
                        type="button"
                        aria-label="Close teacher preview"
                        onClick={() => setPreviewTeacher(null)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569] hover:text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Section Teacher (Optional) Assignment Table */}
                <div className="space-y-2.5 pt-1">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Section Teacher (Optional)
                    </h3>
                    <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      Assign individual teachers to each section (e.g., Section In-charge).
                    </p>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <table className="min-w-[640px] w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[11px] font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#111A2E] dark:text-[#E2E8F0]">
                          <th className="px-4 py-2.5">Section</th>
                          <th className="px-3 py-2.5">Section Code</th>
                          <th className="px-3 py-2.5">Students</th>
                          <th className="px-3 py-2.5">Section Teacher</th>
                          <th className="px-4 py-2.5 text-right">Profile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {sections.map((sec, idx) => {
                          const badgeTone = sectionBadgeTone(idx);
                          const isCustomTeacher =
                            Boolean(customTeacherRowIds[sec.id]) ||
                            (Boolean(sec.classTeacherName.trim()) &&
                              !combinedTeachers.includes(sec.classTeacherName));

                          return (
                            <tr
                              key={sec.id}
                              className="transition-colors hover:bg-[#F7F9FC]/70 dark:hover:bg-[#162036]/50"
                            >
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold ${badgeTone}`}
                                >
                                  {sec.name}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                {sec.code || `${codePrefix}-${sec.name}`}
                              </td>
                              <td className="px-3 py-2.5 font-bold tabular-nums text-[#0F172A] dark:text-[#E2E8F0]">
                                <span className="inline-flex items-center gap-1.5">
                                  <Users
                                    className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                                    aria-hidden="true"
                                  />
                                  <span>{sec.capacity}</span>
                                </span>
                              </td>
                              <td className="px-3 py-2.5 min-w-[210px]">
                                {isCustomTeacher ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      aria-label={`Class teacher for Section ${sec.name}`}
                                      placeholder="Enter teacher name"
                                      value={sec.classTeacherName}
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((item) =>
                                            item.id === sec.id
                                              ? { ...item, classTeacherName: e.target.value }
                                              : item,
                                          ),
                                        )
                                      }
                                      className={`${INPUT_BASE} py-2`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCustomTeacherRowIds((prev) => ({
                                          ...prev,
                                          [sec.id]: false,
                                        }))
                                      }
                                      className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-[10px] font-bold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                    >
                                      List
                                    </button>
                                  </div>
                                ) : (
                                  <div className="relative">
                                    <User
                                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                                      aria-hidden="true"
                                    />
                                    <select
                                      aria-label={`Class teacher for Section ${sec.name}`}
                                      value={sec.classTeacherName}
                                      onChange={(e) => {
                                        if (e.target.value === "__CUSTOM__") {
                                          setCustomTeacherRowIds((prev) => ({
                                            ...prev,
                                            [sec.id]: true,
                                          }));
                                          return;
                                        }
                                        setSections((prev) =>
                                          prev.map((item) =>
                                            item.id === sec.id
                                              ? { ...item, classTeacherName: e.target.value }
                                              : item,
                                          ),
                                        );
                                      }}
                                      className={`${INPUT_BASE} py-2 pl-4`}
                                    >
                                      <option value="">Select Teacher (Optional)</option>
                                      {combinedTeachers.map((teacher) => (
                                        <option key={teacher} value={teacher}>
                                          {teacher}
                                        </option>
                                      ))}
                                      <option value="__CUSTOM__">Custom Teacher...</option>
                                    </select>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={!sec.classTeacherName.trim()}
                                  aria-label={`View profile for Section ${sec.name} teacher`}
                                  onClick={() =>
                                    setPreviewTeacher({
                                      name: sec.classTeacherName.trim(),
                                      role: `${effectiveClassName} · Section ${sec.name} Teacher`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] disabled:opacity-45 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#29D8F5]"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>View Profile</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: REVIEW & CREATE */}
            {step === 4 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Review &amp; Create
                  </h2>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Please review all the details below before creating the class.
                  </p>
                </div>

                {/* Card 1: Class Details */}
                <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F6F2FF]/70 px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#1D1538]/70">
                    <h3 className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      <span>Class Details</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="Edit class details"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4666E5] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3 p-4 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Academic Year
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{academicYear}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Class Name
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Layers
                          className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{effectiveClassName}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Class Code
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Code2
                          className="h-3.5 w-3.5 shrink-0 text-[#4666E5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{classCode || codePrefix}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Medium
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Globe
                          className="h-3.5 w-3.5 shrink-0 text-[#4666E5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{medium}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Class Type
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Layers
                          className="h-3.5 w-3.5 shrink-0 text-[#475569] dark:text-[#94A3B8]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{classType}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Capacity
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        <Users
                          className="h-3.5 w-3.5 shrink-0 text-[#4666E5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <span>{totalSectionCapacity}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Status
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        <span>{isActive ? "Active" : "Inactive"}</span>
                      </span>
                    </div>
                  </div>

                  {description.trim() && (
                    <div className="border-t border-[#E2E8F0] px-4 py-2 text-[11px] font-medium text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      Note: {description.trim()}
                    </div>
                  )}
                </div>

                {/* Card 2: Sections Review Table */}
                <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#EFFAFF]/70 px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#0A2236]/70">
                    <h3 className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <Users className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Sections ({sections.length})</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="Edit sections"
                      onClick={() => setStep(2)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4666E5] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-[600px] w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#111A2E] dark:text-[#94A3B8]">
                          <th className="px-4 py-2">#</th>
                          <th className="px-3 py-2">Section</th>
                          <th className="px-3 py-2">Section Code</th>
                          <th className="px-3 py-2">Capacity</th>
                          <th className="px-3 py-2">Room</th>
                          <th className="px-4 py-2">Section Teacher</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {sections.map((sec, idx) => (
                          <tr
                            key={sec.id}
                            className="transition-colors hover:bg-[#F7F9FC]/70 dark:hover:bg-[#162036]/50"
                          >
                            <td className="px-4 py-2.5 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-extrabold ${sectionBadgeTone(idx)}`}
                              >
                                {sec.name}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {sec.code || `${codePrefix}-${sec.name}`}
                            </td>
                            <td className="px-3 py-2.5 font-bold tabular-nums text-[#0F172A] dark:text-[#E2E8F0]">
                              <span className="inline-flex items-center gap-1.5">
                                <Users
                                  className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                                  aria-hidden="true"
                                />
                                <span>{sec.capacity}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2
                                  className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]"
                                  aria-hidden="true"
                                />
                                <span>{sec.roomNumber.trim() || "TBD"}</span>
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                              <span className="inline-flex items-center gap-1.5">
                                <User
                                  className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]"
                                  aria-hidden="true"
                                />
                                <span>{sec.classTeacherName.trim() || "Unassigned"}</span>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Card 3: Teacher Assignment Summary */}
                <div className="overflow-hidden rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/65 dark:border-[#4C2C96] dark:bg-[#1D1538]/65">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E4D8FD]/80 px-4 py-2.5 dark:border-[#4C2C96]/80">
                    <h3 className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <UserCheck
                        className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]"
                        aria-hidden="true"
                      />
                      <span>Teacher Assignment</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="Edit teacher assignment"
                      onClick={() => setStep(3)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4666E5] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 p-4">
                    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                        <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Class Teacher (Main)
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {mainClassTeacher.trim() || "Unassigned"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                        <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Total Sections
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {sections.length}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]">
                        <Users className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Total Students
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {totalSectionCapacity}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]">
                        <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Capacity Utilization
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {capacityUtilizationPct}%
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep((s) => (s > 1 ? ((s - 1) as WizardStep) : s))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCancel}
                className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                Cancel
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Create Class</span>
                </button>
              )}
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
