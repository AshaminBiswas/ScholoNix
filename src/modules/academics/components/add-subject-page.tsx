"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Dumbbell,
  FileText,
  FlaskConical,
  Globe,
  Home,
  Info,
  Layers,
  Loader2,
  Monitor,
  Music,
  Palette,
  Pencil,
  Percent,
  Plus,
  Settings,
  Sparkles,
  User,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AcademicNavSection, AcademicWorkspaceSnapshot } from "@/modules/academics/types";

type SubjectTypeOption = "Core" | "Elective" | "Optional";
type TeacherAssignTiming = "NOW" | "LATER";
type TeacherScopeMode = "SAME" | "DIFFERENT";

export interface AddSubjectPageProps {
  snapshot: AcademicWorkspaceSnapshot;
  teacherSuggestions?: string[];
  embedded?: boolean;
  onCancel?: () => void;
  onNavigateSection?: (sec: AcademicNavSection) => void;
  onMutate?: (
    payload: Record<string, unknown>,
    okMsg: string,
  ) => Promise<AcademicWorkspaceSnapshot | void>;
  onCreated?: (updatedSnapshot: AcademicWorkspaceSnapshot) => void;
}

export const CARD_SURFACE =
  "rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_30px_rgba(2,6,23,0.45)]";

export const INPUT_BASE =
  "w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#29D8F5]";

const DEPARTMENT_OPTIONS = [
  "Mathematics",
  "Languages",
  "Science",
  "Social Studies",
  "Computer Science",
  "Arts & Humanities",
  "Physical Education",
  "General",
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

const ASSESSMENT_OPTIONS = [
  "Theory",
  "Theory + Practical",
  "Practical / Lab",
  "Project / Activity",
];

export const SUBJECT_ICON_CHOICES: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: "math", label: "Calculator icon", Icon: Calculator },
  { id: "book", label: "Book icon", Icon: BookOpen },
  { id: "science", label: "Science lab icon", Icon: FlaskConical },
  { id: "globe", label: "Globe icon", Icon: Globe },
  { id: "computer", label: "Computer icon", Icon: Monitor },
  { id: "compass", label: "Compass icon", Icon: Compass },
  { id: "arts", label: "Palette icon", Icon: Palette },
  { id: "music", label: "Music icon", Icon: Music },
  { id: "sports", label: "Sports icon", Icon: Dumbbell },
  { id: "more", label: "General sparkle icon", Icon: Sparkles },
];

function mapTypeOptionToCategory(
  subjectType: SubjectTypeOption,
  assessmentType: string,
): "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC" {
  if (assessmentType === "Practical / Lab" && subjectType === "Elective") return "LAB";
  if (subjectType === "Elective") return "ELECTIVE";
  if (subjectType === "Optional") return "CO_SCHOLASTIC";
  return "CORE";
}

export function TeacherSelectorControl({
  ariaLabel,
  value,
  teachers,
  onChange,
  placeholderLabel = "Select teacher",
}: {
  ariaLabel: string;
  value: string;
  teachers: string[];
  onChange: (nextVal: string) => void;
  placeholderLabel?: string;
}) {
  const [customMode, setCustomMode] = useState(false);
  const showInput = customMode || (Boolean(value.trim()) && !teachers.includes(value));

  if (showInput) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          aria-label={ariaLabel}
          placeholder="Enter teacher name"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={INPUT_BASE}
        />
        <button
          type="button"
          onClick={() => setCustomMode(false)}
          className="shrink-0 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2.5 text-[11px] font-bold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
        >
          List
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <User
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]"
        aria-hidden="true"
      />
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => {
          if (e.target.value === "__CUSTOM__") {
            setCustomMode(true);
            return;
          }
          onChange(e.target.value);
        }}
        className={`${INPUT_BASE} pl-10`}
      >
        <option value="">{placeholderLabel}</option>
        {teachers.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
        <option value="__CUSTOM__">Custom Teacher...</option>
      </select>
    </div>
  );
}

export function AddSubjectPage({
  snapshot,
  teacherSuggestions = [],
  embedded = false,
  onCancel,
  onNavigateSection,
  onMutate,
  onCreated,
}: AddSubjectPageProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Subject Details
  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [subjectType, setSubjectType] = useState<SubjectTypeOption>("Core");
  const [department, setDepartment] = useState("");
  const [medium, setMedium] = useState("");

  // Class Assignment
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  // Teacher Assignment
  const [teacherTiming, setTeacherTiming] = useState<TeacherAssignTiming>("NOW");
  const [teacherScope, setTeacherScope] = useState<TeacherScopeMode>("SAME");
  const [sameTeacher, setSameTeacher] = useState("");
  const [perClassTeachers, setPerClassTeachers] = useState<Record<string, string>>({});

  // Additional Settings
  const [assessmentType, setAssessmentType] = useState("Theory");
  const [defaultMaxMarks, setDefaultMaxMarks] = useState(100);
  const [defaultPassMarks, setDefaultPassMarks] = useState(33);

  // Right Column Controls
  const [selectedIconId, setSelectedIconId] = useState("book");
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState("");

  const orderedClasses = useMemo(
    () => [...snapshot.classes].sort((a, b) => a.displayOrder - b.displayOrder),
    [snapshot.classes],
  );

  const subjectGroups = useMemo(
    () => snapshot.subjectGroups ?? [],
    [snapshot.subjectGroups],
  );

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

  const activeIconChoice = useMemo(
    () =>
      SUBJECT_ICON_CHOICES.find((c) => c.id === selectedIconId) ?? SUBJECT_ICON_CHOICES[1]!,
    [selectedIconId],
  );
  const PreviewIcon = activeIconChoice.Icon;

  const allClassesSelected =
    orderedClasses.length > 0 && selectedClassIds.length === orderedClasses.length;

  const handleToggleAllClasses = (checked: boolean) => {
    setSelectedClassIds(checked ? orderedClasses.map((c) => c.id) : []);
  };

  const resetFormFields = () => {
    setSubjectName("");
    setSubjectCode("");
    setDepartment("");
    setMedium("");
    setSubjectType("Core");
    setSelectedClassIds([]);
    setSameTeacher("");
    setPerClassTeachers({});
    setAssessmentType("Theory");
    setDefaultMaxMarks(100);
    setDefaultPassMarks(33);
    setIsActive(true);
    setDescription("");
    setSelectedIconId("book");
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
      throw new Error(json?.error?.message || "Unable to save subject.");
    }
    return json.snapshot as AcademicWorkspaceSnapshot;
  };

  const handleSave = async (addAnother: boolean) => {
    setErrorMsg(null);
    setSavedNotice(null);

    const cleanName = subjectName.trim();
    const cleanCode = subjectCode.trim().toUpperCase();
    if (!cleanName) {
      setErrorMsg("Please enter a Subject Name.");
      return;
    }
    if (!cleanCode) {
      setErrorMsg("Please enter a Subject Code.");
      return;
    }
    if (subjectGroups.length > 0 && !selectedGroupId) {
      setErrorMsg("Please select a Subject Group.");
      return;
    }
    if (!medium) {
      setErrorMsg("Please select a Medium.");
      return;
    }
    if (defaultPassMarks > defaultMaxMarks) {
      setErrorMsg("Passing Marks cannot exceed Default Marks.");
      return;
    }

    setSubmitting(true);
    try {
      const category = mapTypeOptionToCategory(subjectType, assessmentType);
      const afterSubSnap = await runApiMutation(
        {
          action: "CREATE_SUBJECT",
          code: cleanCode,
          name: cleanName,
          category,
          defaultMaxMarks,
          defaultPassMarks,
          academicYear: snapshot.activeAcademicYear,
          status: isActive ? "ACTIVE" : "ARCHIVED",
        },
        `Subject "${cleanName}" (${cleanCode}) created.`,
      );

      if (onMutate && !afterSubSnap) {
        return;
      }

      let latestSnap = afterSubSnap ?? snapshot;
      const createdSub = latestSnap.subjects.find(
        (s) => s.code.toUpperCase() === cleanCode || s.name.toLowerCase() === cleanName.toLowerCase(),
      );

      if (createdSub) {
        for (const clsId of selectedClassIds) {
          const clsNode = orderedClasses.find((c) => c.id === clsId);
          if (!clsNode) continue;
          const resolvedTeacher =
            teacherTiming === "LATER"
              ? null
              : teacherScope === "SAME"
                ? sameTeacher.trim() || null
                : perClassTeachers[clsId]?.trim() || null;

          const assignSnap = await runApiMutation(
            {
              action: "ASSIGN_CLASS_SUBJECT",
              classId: clsNode.id,
              className: clsNode.name,
              subjectId: createdSub.id,
              academicYear: snapshot.activeAcademicYear,
              teacherName: resolvedTeacher,
              weeklyPeriods: 5,
              maxMarks: defaultMaxMarks,
              passMarks: defaultPassMarks,
              isCompulsory: category === "CORE",
            },
            `Assigned ${cleanName} to ${clsNode.name}.`,
          );
          if (assignSnap) latestSnap = assignSnap;
        }

        if (selectedGroupId) {
          const targetGrp = subjectGroups.find((g) => g.id === selectedGroupId);
          if (targetGrp && !targetGrp.subjectIds.includes(createdSub.id)) {
            const grpSnap = await runApiMutation(
              {
                action: "UPSERT_SUBJECT_GROUP",
                id: targetGrp.id,
                academicYear: targetGrp.academicYear,
                name: targetGrp.name,
                code: targetGrp.code,
                category: targetGrp.category,
                subjectIds: [...targetGrp.subjectIds, createdSub.id],
                classNames: targetGrp.classNames,
                description: targetGrp.description,
                status: targetGrp.status ?? "ACTIVE",
              },
              `Added ${cleanName} to group "${targetGrp.name}".`,
            );
            if (grpSnap) latestSnap = grpSnap;
          }
        }
      }

      if (addAnother) {
        resetFormFields();
        setSavedNotice(`Saved "${cleanName}" (${cleanCode}). Ready to add another subject.`);
        if (!embedded) router.refresh();
        return;
      }

      if (onCreated) {
        onCreated(latestSnap);
      } else {
        router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/subjects`);
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save subject.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/subjects`);
  };

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb + Page Header (Standalone Route) */}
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
              href={`/${encodeURIComponent(snapshot.schoolSlug)}/academics/subjects`}
              className="hover:text-[#7A38E5] dark:hover:text-[#29D8F5]"
            >
              Subjects &amp; Groups
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
            <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Add Subject</span>
          </nav>

          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Add Subject
              </h1>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Create a new subject and assign it to a group, classes, teachers, and other academic settings.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Header Banner */}
      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Add Subject
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Create a new subject and assign it to a group, classes, teachers, and other academic settings.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onCancel) onCancel();
              else onNavigateSection?.("subjects");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Subjects &amp; Groups</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Main 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (Main Subject Configuration) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Card 1: Subject Details */}
          <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <span>Subject Details</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="add-subject-name"
                  className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  Subject Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="add-subject-name"
                  type="text"
                  placeholder="Enter subject name (e.g., Mathematics)"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  className={INPUT_BASE}
                />
              </div>

              <div>
                <label
                  htmlFor="add-subject-code"
                  className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  Subject Code <span className="text-rose-500">*</span>
                </label>
                <input
                  id="add-subject-code"
                  type="text"
                  maxLength={30}
                  placeholder="Enter subject code (e.g., MATH)"
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value.toUpperCase())}
                  className={INPUT_BASE}
                />
              </div>

              <div>
                <label
                  htmlFor="add-subject-group"
                  className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  Subject Group {subjectGroups.length > 0 && <span className="text-rose-500">*</span>}
                </label>
                <div className="relative">
                  <Layers
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <select
                    id="add-subject-group"
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    className={`${INPUT_BASE} pl-10`}
                  >
                    <option value="">
                      {subjectGroups.length > 0
                        ? "Select subject group"
                        : "No group yet (Catalog Only)"}
                    </option>
                    {subjectGroups.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.name} ({grp.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <fieldset>
                <legend className="text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]">
                  Subject Type <span className="text-rose-500">*</span>
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {(["Core", "Elective", "Optional"] as const).map((opt) => {
                    const active = subjectType === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSubjectType(opt)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                          active
                            ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#29D8F5] dark:bg-[#1D1538] dark:text-[#29D8F5]"
                            : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5]/60 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                        }`}
                      >
                        <span
                          className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                            active
                              ? "border-[#7A38E5] dark:border-[#29D8F5]"
                              : "border-[#CBD5E1] dark:border-[#475569]"
                          }`}
                        >
                          {active && (
                            <span className="h-2 w-2 rounded-full bg-[#7A38E5] dark:bg-[#29D8F5]" />
                          )}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <label
                  htmlFor="add-subject-dept"
                  className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  Department (Optional)
                </label>
                <div className="relative">
                  <Building2
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B] dark:text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <select
                    id="add-subject-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className={`${INPUT_BASE} pl-10`}
                  >
                    <option value="">Select department</option>
                    {DEPARTMENT_OPTIONS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-subject-medium"
                  className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  Medium <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Globe
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <select
                    id="add-subject-medium"
                    value={medium}
                    onChange={(e) => setMedium(e.target.value)}
                    className={`${INPUT_BASE} pl-10`}
                  >
                    <option value="">Select medium</option>
                    {MEDIUM_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Card 2: Class Assignment */}
          <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Users className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <span>Class Assignment</span>
                </h3>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Select the classes in which this subject will be offered.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1.5 text-xs font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={allClassesSelected}
                  onChange={(e) => handleToggleAllClasses(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                />
                <span>Select All</span>
              </label>
            </div>

            {orderedClasses.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] py-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No classes created for {snapshot.activeAcademicYear} yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {orderedClasses.map((cls) => {
                  const checked = selectedClassIds.includes(cls.id);
                  return (
                    <label
                      key={cls.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                        checked
                          ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#29D8F5] dark:bg-[#1D1538] dark:text-[#29D8F5]"
                          : "border-[#E2E8F0] bg-[#F7F9FC] text-[#0F172A] hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Assign ${cls.name}`}
                        checked={checked}
                        onChange={() =>
                          setSelectedClassIds((prev) =>
                            prev.includes(cls.id)
                              ? prev.filter((id) => id !== cls.id)
                              : [...prev, cls.id],
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                      />
                      <span className="truncate">{cls.name.replace(/^Class\s+/i, "")}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          {/* Card 3: Teacher Assignment */}
          <section className="rounded-[20px] border border-[#E4D8FD] bg-[#F6F2FF]/45 p-4 sm:p-4 space-y-3.5 dark:border-[#4C2C96] dark:bg-[#1D1538]/45">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <UserCheck
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <span>Teacher Assignment</span>
                </h3>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Assign teacher(s) to teach this subject. You can assign different teachers for different classes.
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  role="radio"
                  aria-checked={teacherTiming === "NOW"}
                  onClick={() => setTeacherTiming("NOW")}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    teacherTiming === "NOW"
                      ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#29D8F5] dark:bg-[#1D1538] dark:text-[#29D8F5]"
                      : "border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  <span>Assign Teacher</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={teacherTiming === "LATER"}
                  onClick={() => setTeacherTiming("LATER")}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    teacherTiming === "LATER"
                      ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#29D8F5] dark:bg-[#1D1538] dark:text-[#29D8F5]"
                      : "border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  <span>Later</span>
                </button>
                <span
                  title="You can also update subject teachers anytime in Teacher Assignments."
                  className="text-[#64748B] dark:text-[#94A3B8]"
                >
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>

            {teacherTiming === "NOW" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={teacherScope === "SAME"}
                    onClick={() => setTeacherScope("SAME")}
                    className={`inline-flex items-center gap-2 cursor-pointer ${
                      teacherScope === "SAME"
                        ? "text-[#0F172A] dark:text-[#F8FAFC]"
                        : "text-[#64748B] dark:text-[#94A3B8]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        teacherScope === "SAME"
                          ? "border-[#7A38E5] dark:border-[#29D8F5]"
                          : "border-[#CBD5E1] dark:border-[#475569]"
                      }`}
                    >
                      {teacherScope === "SAME" && (
                        <span className="h-2 w-2 rounded-full bg-[#7A38E5] dark:bg-[#29D8F5]" />
                      )}
                    </span>
                    <span>Same Teacher for All Selected Classes</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={teacherScope === "DIFFERENT"}
                    onClick={() => setTeacherScope("DIFFERENT")}
                    className={`inline-flex items-center gap-2 cursor-pointer ${
                      teacherScope === "DIFFERENT"
                        ? "text-[#0F172A] dark:text-[#F8FAFC]"
                        : "text-[#64748B] dark:text-[#94A3B8]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        teacherScope === "DIFFERENT"
                          ? "border-[#7A38E5] dark:border-[#29D8F5]"
                          : "border-[#CBD5E1] dark:border-[#475569]"
                      }`}
                    >
                      {teacherScope === "DIFFERENT" && (
                        <span className="h-2 w-2 rounded-full bg-[#7A38E5] dark:bg-[#29D8F5]" />
                      )}
                    </span>
                    <span>Different Teacher for Each Class</span>
                  </button>
                </div>

                {teacherScope === "SAME" ? (
                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]">
                      Assign Teacher <span className="text-rose-500">*</span>
                    </label>
                    <TeacherSelectorControl
                      ariaLabel="Assign teacher for all classes"
                      value={sameTeacher}
                      teachers={combinedTeachers}
                      onChange={setSameTeacher}
                    />
                  </div>
                ) : selectedClassIds.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 px-3 py-3 text-xs font-medium text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222]/60 dark:text-[#94A3B8]">
                    Select at least one class in Class Assignment above to set per-class teachers.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedClassIds.map((clsId) => {
                      const cls = orderedClasses.find((c) => c.id === clsId);
                      if (!cls) return null;
                      return (
                        <div
                          key={clsId}
                          className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 space-y-1.5 dark:border-[#334155] dark:bg-[#0B1222]"
                        >
                          <p className="text-[11px] font-extrabold text-[#4666E5] dark:text-[#29D8F5]">
                            {cls.name}
                          </p>
                          <TeacherSelectorControl
                            ariaLabel={`Teacher for ${cls.name}`}
                            value={perClassTeachers[clsId] ?? ""}
                            teachers={combinedTeachers}
                            onChange={(nextVal) =>
                              setPerClassTeachers((prev) => ({ ...prev, [clsId]: nextVal }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Card 4: Additional Settings */}
          <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-3.5`}>
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Settings className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Additional Settings</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="add-subject-assessment"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  <BarChart3
                    className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <span>Assessment Type</span>
                </label>
                <select
                  id="add-subject-assessment"
                  value={assessmentType}
                  onChange={(e) => setAssessmentType(e.target.value)}
                  className={INPUT_BASE}
                >
                  {ASSESSMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-subject-max-marks"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  <Award
                    className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <span>Default Marks</span>
                </label>
                <input
                  id="add-subject-max-marks"
                  type="number"
                  min={1}
                  max={1000}
                  value={defaultMaxMarks}
                  onChange={(e) => setDefaultMaxMarks(Math.max(1, Number(e.target.value) || 100))}
                  className={INPUT_BASE}
                />
              </div>

              <div>
                <label
                  htmlFor="add-subject-pass-marks"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                >
                  <Percent
                    className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <span>Passing Marks (%)</span>
                </label>
                <input
                  id="add-subject-pass-marks"
                  type="number"
                  min={0}
                  max={1000}
                  value={defaultPassMarks}
                  onChange={(e) => setDefaultPassMarks(Math.max(0, Number(e.target.value) || 0))}
                  className={INPUT_BASE}
                />
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (Subject Icon + Status + Description) */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Card R1: Subject Icon Picker */}
          <section className={`${CARD_SURFACE} p-4 text-center space-y-4`}>
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#F6F2FF] to-[#EFFAFF] text-[#7A38E5] shadow-xs ring-2 ring-[#E4D8FD] dark:from-[#1D1538] dark:to-[#0A2236] dark:text-[#29D8F5] dark:ring-[#4C2C96]">
              <PreviewIcon className="h-8 w-8" aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute -right-1 bottom-0 flex h-6 w-6 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#4666E5] shadow-2xs dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
              >
                <Pencil className="h-3 w-3" />
              </span>
            </div>

            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Subject Icon
              </h3>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                Choose an icon for this subject.
              </p>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {SUBJECT_ICON_CHOICES.map(({ id, label, Icon }) => {
                const active = selectedIconId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    aria-pressed={active}
                    onClick={() => setSelectedIconId(id)}
                    className={`flex h-10 items-center justify-center rounded-xl border transition cursor-pointer ${
                      active
                        ? "border-[#7A38E5] bg-[#F6F2FF] text-[#7A38E5] ring-2 ring-[#7A38E5]/20 dark:border-[#29D8F5] dark:bg-[#1D1538] dark:text-[#29D8F5]"
                        : "border-[#E2E8F0] bg-[#F7F9FC] text-[#475569] hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card R2: Subject Status Toggle */}
          <section className={`${CARD_SURFACE} flex items-center justify-between gap-3 p-4`}>
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Sparkles className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Subject Status</span>
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Subject active status"
                onClick={() => setIsActive((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                  isActive
                    ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition ${
                    isActive ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isActive ? "Active" : "Inactive"}
              </span>
            </div>
          </section>

          {/* Card R3: Description (Optional) */}
          <section className={`${CARD_SURFACE} p-4 space-y-2.5`}>
            <label
              htmlFor="add-subject-description"
              className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              <FileText className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Description (Optional)</span>
            </label>
            <div className="relative">
              <textarea
                id="add-subject-description"
                rows={4}
                maxLength={250}
                placeholder="Enter a short description about this subject..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${INPUT_BASE} pb-4 resize-none`}
              />
              <span className="pointer-events-none absolute bottom-2 right-3 text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {description.length} / 250
              </span>
            </div>
          </section>
        </aside>
      </div>

      {/* Bottom Sticky Action Footer */}
      <div
        className={`${CARD_SURFACE} flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-4`}
      >
        <button
          type="button"
          disabled={submitting}
          onClick={handleCancel}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancel</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Add Another</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Save Subject</span>
          </button>
        </div>
      </div>
    </div>
  );
}
