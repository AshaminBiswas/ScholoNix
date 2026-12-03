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
  ChevronRight,
  Code2,
  FileText,
  Globe,
  Home,
  Layers,
  Loader2,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import type { AcademicNavSection, AcademicWorkspaceSnapshot } from "@/modules/academics/types";

type WizardStep = 1 | 2 | 3 | 4;
type ClassTypeOption = "Regular" | "Additional" | "Special";

interface SectionDraft {
  id: string;
  name: string;
  capacity: number;
  roomNumber: string;
  classTeacherName: string;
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
  const [sections, setSections] = useState<SectionDraft[]>([
    { id: "sec-1", name: "A", capacity: 40, roomNumber: "R-101", classTeacherName: "" },
    { id: "sec-2", name: "B", capacity: 40, roomNumber: "R-102", classTeacherName: "" },
  ]);

  const effectiveClassName =
    selectedClassPreset === "__CUSTOM__" ? customClassName.trim() : selectedClassPreset.trim();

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
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now()}-${prev.length}`,
        name,
        capacity: defaultCapacity,
        roomNumber: `R-${101 + prev.length}`,
        classTeacherName: "",
      },
    ]);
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

      let latestSnap = afterClassSnap ?? snapshot;
      const createdCls = latestSnap.classes.find(
        (c) =>
          c.academicYear === academicYear &&
          c.name.trim().toLowerCase() === effectiveClassName.toLowerCase(),
      );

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
      }

      if (onCreated) {
        onCreated(latestSnap);
      } else {
        router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/classes`);
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create class.");
    } finally {
      setSubmitting(false);
    }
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
        </div>
      )}

      {embedded && (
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

      {/* Main 2-Column Split Wizard Card */}
      <div className={`${CARD_SURFACE} overflow-hidden grid grid-cols-1 lg:grid-cols-12`}>
        {/* Left Sidebar: 4-Step Vertical Stepper + Illustration */}
        <aside className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-gradient-to-b from-[#F6F2FF] via-[#F7F9FC] to-[#EFFAFF]/70 p-5 sm:p-6 dark:border-[#1E293B] dark:from-[#161B33] dark:via-[#0F172A] dark:to-[#0A2236]/60">
          <ol aria-label="Add Class progress" className="relative space-y-5">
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
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between p-5 sm:p-7 space-y-6">
          <div className="space-y-5">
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
                        className={`${INPUT_BASE} pl-9`}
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
                        className={`${INPUT_BASE} pl-9`}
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
                        className={`${INPUT_BASE} pl-9`}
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
                        className={`${INPUT_BASE} pl-9`}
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
                        className={`${INPUT_BASE} pl-9`}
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
                      className={`${INPUT_BASE} pl-9 pr-14 resize-none`}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Sections
                    </h2>
                    <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      Configure sections, individual capacities, and room numbers for{" "}
                      <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                        {effectiveClassName}
                      </strong>
                      .
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddSectionDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Section</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`sec-name-${sec.id}`}
                          className="block text-[11px] font-bold text-[#475569] mb-1 dark:text-[#94A3B8]"
                        >
                          Section #{idx + 1} Name *
                        </label>
                        <input
                          id={`sec-name-${sec.id}`}
                          type="text"
                          value={sec.name}
                          onChange={(e) =>
                            setSections((prev) =>
                              prev.map((item) =>
                                item.id === sec.id
                                  ? { ...item, name: e.target.value.toUpperCase() }
                                  : item,
                              ),
                            )
                          }
                          placeholder="e.g., A"
                          className={INPUT_BASE}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`sec-cap-${sec.id}`}
                          className="block text-[11px] font-bold text-[#475569] mb-1 dark:text-[#94A3B8]"
                        >
                          Student Capacity *
                        </label>
                        <input
                          id={`sec-cap-${sec.id}`}
                          type="number"
                          min={1}
                          max={200}
                          value={sec.capacity}
                          onChange={(e) =>
                            setSections((prev) =>
                              prev.map((item) =>
                                item.id === sec.id
                                  ? { ...item, capacity: Math.max(1, Number(e.target.value) || 40) }
                                  : item,
                              ),
                            )
                          }
                          className={INPUT_BASE}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`sec-room-${sec.id}`}
                          className="block text-[11px] font-bold text-[#475569] mb-1 dark:text-[#94A3B8]"
                        >
                          Room Number
                        </label>
                        <div className="relative">
                          <Building2
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                            aria-hidden="true"
                          />
                          <input
                            id={`sec-room-${sec.id}`}
                            type="text"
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
                            placeholder="R-101"
                            className={`${INPUT_BASE} pl-8`}
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={sections.length <= 1}
                          aria-label={`Remove Section ${sec.name || idx + 1}`}
                          onClick={() =>
                            setSections((prev) => prev.filter((item) => item.id !== sec.id))
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-rose-500 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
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
                    Optionally assign a primary class teacher to each section (you can change or skip anytime).
                  </p>
                </div>

                {combinedTeachers.length > 0 && (
                  <datalist id="add-class-teacher-suggestions">
                    {combinedTeachers.map((teacher) => (
                      <option key={teacher} value={teacher} />
                    ))}
                  </datalist>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sections.map((sec) => (
                    <div
                      key={sec.id}
                      className="rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 space-y-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                            {sec.name}
                          </span>
                          <span>Section {sec.name}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Cap. {sec.capacity} {sec.roomNumber ? `· ${sec.roomNumber}` : ""}
                        </span>
                      </div>

                      <div className="relative">
                        <UserCheck
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          list={
                            combinedTeachers.length > 0
                              ? "add-class-teacher-suggestions"
                              : undefined
                          }
                          aria-label={`Class teacher for Section ${sec.name}`}
                          placeholder="Enter or select teacher name (optional)"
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
                          className={`${INPUT_BASE} pl-8`}
                        />
                      </div>
                    </div>
                  ))}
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
                    Verify all class, section, and teacher assignments before saving.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/60 p-4 space-y-3 dark:border-[#4C2C96] dark:bg-[#1D1538]/60">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4666E5] dark:text-[#29D8F5]">
                      Class Details
                    </h3>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-[11px] font-bold text-[#7A38E5] underline cursor-pointer dark:text-[#C4B5FD]"
                    >
                      Edit Details
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Academic Year
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {academicYear}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Class Name
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {effectiveClassName}
                        {classCode ? ` (${classCode})` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Medium &amp; Type
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {medium} &middot; {classType}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Status
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {isActive ? "Active" : "Inactive"}
                      </p>
                    </div>
                  </div>
                  {description.trim() && (
                    <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      Note: {description.trim()}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-[#CBEBFA] bg-[#EFFAFF]/60 p-4 space-y-3 dark:border-[#164E63] dark:bg-[#0A2236]/60">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1] dark:text-[#29D8F5]">
                      Sections &amp; Class Teachers ({sections.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-[11px] font-bold text-[#4666E5] underline cursor-pointer dark:text-[#29D8F5]"
                    >
                      Edit Sections
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sections.map((sec) => (
                      <div
                        key={sec.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                      >
                        <div>
                          <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            Section {sec.name}
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {sec.classTeacherName.trim() || "Class Teacher Unassigned"}
                          </p>
                        </div>
                        <div className="text-right text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                          <span>Cap. {sec.capacity}</span>
                          {sec.roomNumber.trim() && (
                            <p className="text-[10px] font-medium text-[#64748B]">
                              {sec.roomNumber.trim()}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Navigation Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCancel}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              Cancel
            </button>

            {step > 1 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as WizardStep) : s))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Create Class</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
