"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Dumbbell,
  FlaskConical,
  Globe,
  GraduationCap,
  Home,
  Languages,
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
  Star,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AcademicNavSection, AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import {
  CARD_SURFACE,
  INPUT_BASE,
  TeacherSelectorControl,
} from "./add-subject-page";

type GroupCategory = "CORE" | "ELECTIVE" | "STREAM" | "CO_SCHOLASTIC";

type GroupTypeId =
  | "CORE"
  | "LANGUAGES"
  | "SCIENCE"
  | "SOCIAL_SCIENCE"
  | "SKILL"
  | "OPTIONAL"
  | "CUSTOM";

type GroupColorId = "purple" | "blue" | "green" | "orange" | "pink" | "slate";

export interface AddSubjectGroupPageProps {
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

const GROUP_TYPE_OPTIONS: Array<{
  id: GroupTypeId;
  label: string;
  category: GroupCategory;
  defaultIconId: string;
  defaultColorId: GroupColorId;
}> = [
  {
    id: "CORE",
    label: "Core",
    category: "CORE",
    defaultIconId: "book",
    defaultColorId: "purple",
  },
  {
    id: "LANGUAGES",
    label: "Languages",
    category: "CORE",
    defaultIconId: "languages",
    defaultColorId: "orange",
  },
  {
    id: "SCIENCE",
    label: "Science",
    category: "STREAM",
    defaultIconId: "science",
    defaultColorId: "green",
  },
  {
    id: "SOCIAL_SCIENCE",
    label: "Social Science",
    category: "STREAM",
    defaultIconId: "globe",
    defaultColorId: "blue",
  },
  {
    id: "SKILL",
    label: "Skill & Co-curricular",
    category: "CO_SCHOLASTIC",
    defaultIconId: "arts",
    defaultColorId: "pink",
  },
  {
    id: "OPTIONAL",
    label: "Optional",
    category: "ELECTIVE",
    defaultIconId: "star",
    defaultColorId: "purple",
  },
  {
    id: "CUSTOM",
    label: "Custom",
    category: "STREAM",
    defaultIconId: "more",
    defaultColorId: "slate",
  },
];

const GROUP_COLOR_SWATCHES: Array<{
  id: GroupColorId;
  label: string;
  swatchClass: string;
  previewClass: string;
}> = [
  {
    id: "purple",
    label: "Purple",
    swatchClass: "bg-[#6D35F5] focus-visible:ring-[#6D35F5]",
    previewClass:
      "bg-[#EFEAFF] text-[#5B21B6] border border-[#DDD6FE] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD] dark:border-[#5B21B6]",
  },
  {
    id: "blue",
    label: "Blue",
    swatchClass: "bg-[#2589F5] focus-visible:ring-[#2589F5]",
    previewClass:
      "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] dark:bg-[#1E3A8A]/60 dark:text-[#93C5FD] dark:border-[#1D4ED8]",
  },
  {
    id: "green",
    label: "Green",
    swatchClass: "bg-[#22C55E] focus-visible:ring-[#22C55E]",
    previewClass:
      "bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0] dark:bg-[#064E3B]/60 dark:text-[#6EE7B7] dark:border-[#047857]",
  },
  {
    id: "orange",
    label: "Orange",
    swatchClass: "bg-[#F59E0B] focus-visible:ring-[#F59E0B]",
    previewClass:
      "bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] dark:bg-[#78350F]/55 dark:text-[#FCD34D] dark:border-[#B45309]",
  },
  {
    id: "pink",
    label: "Pink",
    swatchClass: "bg-[#EC4899] focus-visible:ring-[#EC4899]",
    previewClass:
      "bg-[#FDF2F8] text-[#BE185D] border border-[#FBCFE8] dark:bg-[#831843]/55 dark:text-[#F9A8D4] dark:border-[#BE185D]",
  },
  {
    id: "slate",
    label: "Slate",
    swatchClass: "bg-[#94A3B8] focus-visible:ring-[#64748B]",
    previewClass:
      "bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:border-[#475569]",
  },
];

const GROUP_ICON_CHOICES: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: "book", label: "Book icon", Icon: BookOpen },
  { id: "languages", label: "Languages icon", Icon: Languages },
  { id: "science", label: "Science icon", Icon: FlaskConical },
  { id: "globe", label: "Globe icon", Icon: Globe },
  { id: "math", label: "Calculator icon", Icon: Calculator },
  { id: "computer", label: "Computer icon", Icon: Monitor },
  { id: "compass", label: "Compass icon", Icon: Compass },
  { id: "arts", label: "Palette icon", Icon: Palette },
  { id: "music", label: "Music icon", Icon: Music },
  { id: "sports", label: "Sports icon", Icon: Dumbbell },
  { id: "star", label: "Star icon", Icon: Star },
  { id: "more", label: "Sparkles icon", Icon: Sparkles },
];

const ASSESSMENT_OPTIONS = [
  "Theory",
  "Theory + Practical",
  "Practical / Lab",
  "Project / Activity",
];

function formatShortClassName(name: string): string {
  return name.replace(/^class\s+/i, "").trim() || name;
}

export function AddSubjectGroupPage({
  snapshot,
  teacherSuggestions = [],
  embedded = false,
  onCancel,
  onNavigateSection,
  onMutate,
  onCreated,
}: AddSubjectGroupPageProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Group Details
  const [groupName, setGroupName] = useState("");
  const [groupCode, setGroupCode] = useState("");
  const [groupType, setGroupType] = useState<GroupTypeId>("CORE");
  const [description, setDescription] = useState("");

  // Applicable Classes
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  // Default Teacher Assignment
  const [defaultTeacher, setDefaultTeacher] = useState("");

  // Group Icon & Color
  const [selectedIconId, setSelectedIconId] = useState("book");
  const [selectedColorId, setSelectedColorId] = useState<GroupColorId>("purple");
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [colorManuallyPicked, setColorManuallyPicked] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  // Group Status
  const [isActive, setIsActive] = useState(true);

  // Group Settings
  const [allowTeacherAssignment, setAllowTeacherAssignment] = useState(true);
  const [enableMarksSettings, setEnableMarksSettings] = useState(false);
  const [defaultAssessmentType, setDefaultAssessmentType] = useState("Theory");
  const [defaultMaxMarks, setDefaultMaxMarks] = useState(100);
  const [defaultPassMarks, setDefaultPassMarks] = useState(33);
  const [useAsDefaultGroup, setUseAsDefaultGroup] = useState(false);

  const orderedClasses = useMemo(
    () => [...snapshot.classes].sort((a, b) => a.displayOrder - b.displayOrder),
    [snapshot.classes],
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

  const activeTypeConfig = useMemo(
    () => GROUP_TYPE_OPTIONS.find((opt) => opt.id === groupType) ?? GROUP_TYPE_OPTIONS[0]!,
    [groupType],
  );

  const activeIconChoice = useMemo(
    () =>
      GROUP_ICON_CHOICES.find((choice) => choice.id === selectedIconId) ??
      GROUP_ICON_CHOICES[0]!,
    [selectedIconId],
  );
  const PreviewIcon = activeIconChoice.Icon;

  const activeColorConfig = useMemo(
    () =>
      GROUP_COLOR_SWATCHES.find((swatch) => swatch.id === selectedColorId) ??
      GROUP_COLOR_SWATCHES[0]!,
    [selectedColorId],
  );

  const allClassesSelected =
    orderedClasses.length > 0 && selectedClassIds.length === orderedClasses.length;

  const handleToggleAllClasses = (checked: boolean) => {
    setSelectedClassIds(checked ? orderedClasses.map((c) => c.id) : []);
  };

  const handleSelectGroupType = (option: (typeof GROUP_TYPE_OPTIONS)[number]) => {
    setGroupType(option.id);
    if (!iconManuallyPicked) {
      setSelectedIconId(option.defaultIconId);
    }
    if (!colorManuallyPicked) {
      setSelectedColorId(option.defaultColorId);
    }
  };

  const resetFormFields = () => {
    setGroupName("");
    setGroupCode("");
    setGroupType("CORE");
    setDescription("");
    setSelectedClassIds([]);
    setDefaultTeacher("");
    setSelectedIconId("book");
    setSelectedColorId("purple");
    setIconManuallyPicked(false);
    setColorManuallyPicked(false);
    setIconPickerOpen(false);
    setIsActive(true);
    setAllowTeacherAssignment(true);
    setEnableMarksSettings(false);
    setDefaultAssessmentType("Theory");
    setDefaultMaxMarks(100);
    setDefaultPassMarks(33);
    setUseAsDefaultGroup(false);
  };

  const handleCancelClick = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/subjects`);
  };

  const validate = (): string | null => {
    if (!groupName.trim()) return "Please enter a Group Name.";
    if (!groupCode.trim()) return "Please enter a Group Code.";
    if (enableMarksSettings && (defaultPassMarks < 0 || defaultPassMarks > defaultMaxMarks)) {
      return "Passing marks must be between 0 and default maximum marks.";
    }
    return null;
  };

  const handleSubmit = async (addAnother: boolean) => {
    setErrorMsg(null);
    setSavedNotice(null);

    const validationError = validate();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const trimmedName = groupName.trim();
    const upperCode = groupCode.trim().toUpperCase();
    const targetClassNames = orderedClasses
      .filter((c) => selectedClassIds.includes(c.id))
      .map((c) => c.name);

    const payload: Record<string, unknown> = {
      action: "UPSERT_SUBJECT_GROUP",
      academicYear: snapshot.activeAcademicYear,
      name: trimmedName,
      code: upperCode,
      category: activeTypeConfig.category,
      subjectIds: [],
      classNames: targetClassNames,
      description: description.trim() || null,
      status: isActive ? "ACTIVE" : "INACTIVE",
    };

    setSubmitting(true);
    try {
      let updatedSnapshot: AcademicWorkspaceSnapshot | null = null;
      if (onMutate) {
        const result = await onMutate(
          payload,
          `Subject group "${trimmedName}" (${upperCode}) created.`,
        );
        updatedSnapshot = (result as AcademicWorkspaceSnapshot | undefined) ?? snapshot;
      } else {
        const res = await fetch("/api/school/academics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          error?: string;
          snapshot?: AcademicWorkspaceSnapshot;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "Failed to create subject group.");
        }
        updatedSnapshot = data.snapshot ?? snapshot;
      }

      if (addAnother) {
        resetFormFields();
        setSavedNotice(
          `Subject group "${trimmedName}" saved. Ready to add another group.`,
        );
        return;
      }

      if (onCreated) {
        onCreated(updatedSnapshot);
        return;
      }

      router.push(`/${encodeURIComponent(snapshot.schoolSlug)}/academics/subjects`);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save subject group.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Page Header */}
      <div className="space-y-3">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
        >
          {embedded ? (
            <button
              type="button"
              onClick={() => onNavigateSection?.("overview")}
              className="inline-flex items-center gap-1 hover:text-[#4666E5] dark:hover:text-[#29D8F5] cursor-pointer transition-colors"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
          ) : (
            <Link
              href={`/${snapshot.schoolSlug}/dashboard`}
              className="inline-flex items-center gap-1 hover:text-[#4666E5] dark:hover:text-[#29D8F5] transition-colors"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </Link>
          )}
          <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true" />
          {embedded ? (
            <button
              type="button"
              onClick={() => onNavigateSection?.("overview")}
              className="hover:text-[#4666E5] dark:hover:text-[#29D8F5] cursor-pointer transition-colors"
            >
              Academics
            </button>
          ) : (
            <Link
              href={`/${snapshot.schoolSlug}/academics`}
              className="hover:text-[#4666E5] dark:hover:text-[#29D8F5] transition-colors"
            >
              Academics
            </Link>
          )}
          <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true" />
          {embedded ? (
            <button
              type="button"
              onClick={handleCancelClick}
              className="hover:text-[#4666E5] dark:hover:text-[#29D8F5] cursor-pointer transition-colors"
            >
              Subjects &amp; Groups
            </button>
          ) : (
            <Link
              href={`/${snapshot.schoolSlug}/academics/subjects`}
              className="hover:text-[#4666E5] dark:hover:text-[#29D8F5] transition-colors"
            >
              Subjects &amp; Groups
            </Link>
          )}
          <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true" />
          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Add Subject Group</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-[#6D4DF5] via-[#7A38E5] to-[#5F26C8] text-white shadow-[0_8px_18px_rgba(122,56,229,0.28)]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              {embedded ? (
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Add Subject Group
                </h2>
              ) : (
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Add Subject Group
                </h1>
              )}
              <p className="text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                Create a new subject group to organize related subjects (e.g., Core, Languages, Science) and set its academic settings.
              </p>
            </div>
          </div>

          {embedded && (
            <button
              type="button"
              onClick={handleCancelClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#334155] hover:border-[#7A38E5]/40 hover:text-[#7A38E5] cursor-pointer transition-all dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1] dark:hover:text-[#29D8F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Subjects &amp; Groups
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit(false);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Section 1: Group Details */}
            <section className={`${CARD_SURFACE} p-5 space-y-4`}>
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Group Details
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="group-name-input"
                    className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                  >
                    Group Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="group-name-input"
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Enter group name (e.g., Core Subjects)"
                    maxLength={100}
                    className={INPUT_BASE}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="group-code-input"
                    className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                  >
                    Group Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="group-code-input"
                    type="text"
                    value={groupCode}
                    onChange={(e) => setGroupCode(e.target.value)}
                    onBlur={() => setGroupCode((prev) => prev.trim().toUpperCase())}
                    placeholder="Enter group code (e.g., CORE)"
                    maxLength={30}
                    className={`${INPUT_BASE} uppercase`}
                  />
                </div>
              </div>

              {/* Group Type radio pills */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Group Type <span className="text-rose-500">*</span>
                </span>
                <div
                  role="radiogroup"
                  aria-label="Group Type"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
                >
                  {GROUP_TYPE_OPTIONS.map((opt) => {
                    const selected = groupType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSelectGroupType(opt)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer text-left ${
                          selected
                            ? "border-[#7A38E5] bg-[#EDE9FE] text-[#4C1D95] shadow-xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/75 dark:text-[#E9D5FF]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#C4B5FD] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            selected
                              ? "border-[#6D35F5] bg-[#6D35F5]"
                              : "border-[#94A3B8] dark:border-[#64748B]"
                          }`}
                        >
                          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description (Optional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="group-desc-input"
                  className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="group-desc-input"
                  rows={3}
                  maxLength={250}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter a short description about this group..."
                  className={`${INPUT_BASE} resize-none`}
                />
                <div className="flex justify-end">
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {description.length} / 250
                  </span>
                </div>
              </div>
            </section>

            {/* Section 2: Applicable Classes */}
            <section className={`${CARD_SURFACE} p-5 space-y-3.5`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#1E1B4B] dark:text-[#818CF8]">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Applicable Classes
                    </h2>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Select the classes where this subject group will be available.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    aria-label="Select All Classes"
                    checked={allClassesSelected}
                    onChange={(e) => handleToggleAllClasses(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#6D35F5]"
                  />
                  <span>Select All</span>
                </label>
              </div>

              {orderedClasses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                  No classes configured yet for {snapshot.activeAcademicYear}. You can add classes later.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {orderedClasses.map((cls) => {
                    const checked = selectedClassIds.includes(cls.id);
                    const shortLabel = formatShortClassName(cls.name);
                    return (
                      <label
                        key={cls.id}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-all ${
                          checked
                            ? "border-[#7A38E5] bg-[#F5F3FF] text-[#4C1D95] shadow-2xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/60 dark:text-[#DDD6FE]"
                            : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#C4B5FD] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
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
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#6D35F5]"
                        />
                        <span className="truncate">{shortLabel}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Default Teacher Assignment (Optional) */}
            <section className={`${CARD_SURFACE} p-5 space-y-3`}>
              <div className="flex items-start gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Default Teacher Assignment (Optional)
                  </h2>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Set a default teacher for subjects in this group. This can be changed later for individual subjects.
                  </p>
                </div>
              </div>

              {!allowTeacherAssignment ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  Teacher assignment is currently disabled in Group Settings. Enable{" "}
                  <span className="font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    Allow teacher assignment for subjects in this group
                  </span>{" "}
                  to select a default teacher.
                </div>
              ) : (
                <TeacherSelectorControl
                  ariaLabel="Default Teacher"
                  placeholderLabel="Select default teacher"
                  value={defaultTeacher}
                  teachers={combinedTeachers}
                  onChange={setDefaultTeacher}
                />
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Group Icon & Color Card */}
            <section className={`${CARD_SURFACE} p-5 space-y-4`}>
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Group Icon &amp; Color
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center sm:items-start lg:items-center xl:items-start gap-4">
                {/* Preview & Change Icon button */}
                <div className="flex flex-col items-center gap-2.5 shrink-0">
                  <div
                    className={`flex h-20 w-20 items-center justify-center rounded-2xl transition-all shadow-2xs ${activeColorConfig.previewClass}`}
                  >
                    <PreviewIcon className="h-9 w-9" aria-hidden="true" />
                  </div>
                  <button
                    type="button"
                    aria-expanded={iconPickerOpen}
                    onClick={() => setIconPickerOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-bold text-[#334155] hover:border-[#7A38E5]/50 hover:text-[#6D35F5] cursor-pointer transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:text-[#29D8F5]"
                  >
                    <Pencil className="h-3 w-3 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <span>Change Icon</span>
                  </button>
                </div>

                {/* Color Palette Swatches */}
                <div className="flex-1 space-y-2 w-full">
                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    Group Color
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {GROUP_COLOR_SWATCHES.map((swatch) => {
                      const active = selectedColorId === swatch.id;
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          aria-label={`Select ${swatch.label} color`}
                          aria-pressed={active}
                          onClick={() => {
                            setSelectedColorId(swatch.id);
                            setColorManuallyPicked(true);
                          }}
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F172A] ${
                            swatch.swatchClass
                          } ${
                            active
                              ? "ring-2 ring-offset-2 ring-[#6D35F5] scale-105 dark:ring-[#A78BFA] dark:ring-offset-[#0F172A]"
                              : "hover:scale-105 opacity-90 hover:opacity-100"
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Expandable Inline Icon Picker Grid */}
              {iconPickerOpen && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Select Group Icon
                  </p>
                  <div className="grid grid-cols-6 gap-2">
                    {GROUP_ICON_CHOICES.map((choice) => {
                      const IconComponent = choice.Icon;
                      const selected = selectedIconId === choice.id;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          aria-label={choice.label}
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedIconId(choice.id);
                            setIconManuallyPicked(true);
                            setIconPickerOpen(false);
                          }}
                          className={`flex h-9 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                            selected
                              ? "border-[#7A38E5] bg-[#EDE9FE] text-[#5B21B6] shadow-xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]"
                              : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#C4B5FD] hover:text-[#6D35F5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
                          }`}
                        >
                          <IconComponent className="h-4 w-4" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Group Status Card */}
            <section className={`${CARD_SURFACE} p-4 flex items-center justify-between gap-3`}>
              <div className="flex items-start gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Group Status
                  </h2>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Enable or disable this subject group.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  aria-label="Group Status Active"
                  onClick={() => setIsActive((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    isActive
                      ? "bg-[#6D35F5]"
                      : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                      isActive ? "translate-x-5.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <span
                  className={`text-xs font-extrabold ${
                    isActive
                      ? "text-[#0F172A] dark:text-[#F8FAFC]"
                      : "text-[#64748B] dark:text-[#94A3B8]"
                  }`}
                >
                  {isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </section>

            {/* Group Settings Card */}
            <section className={`${CARD_SURFACE} p-5 space-y-3.5`}>
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Group Settings
                </h2>
              </div>

              <div className="space-y-3">
                <label className="flex items-start gap-2.5 rounded-xl border border-transparent p-1.5 hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60 cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={allowTeacherAssignment}
                    onChange={(e) => setAllowTeacherAssignment(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#6D35F5]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Allow teacher assignment for subjects in this group
                    </span>
                    <span className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Enable assigning teachers to subjects under this group.
                    </span>
                  </span>
                </label>

                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 rounded-xl border border-transparent p-1.5 hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={enableMarksSettings}
                      onChange={(e) => setEnableMarksSettings(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#6D35F5]"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Enable marks &amp; assessment settings
                      </span>
                      <span className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Set default marks, passing marks and assessment type for this group.
                      </span>
                    </span>
                  </label>

                  {enableMarksSettings && (
                    <div className="ml-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="space-y-1">
                        <label
                          htmlFor="group-assessment-select"
                          className="block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                        >
                          Assessment Type
                        </label>
                        <select
                          id="group-assessment-select"
                          value={defaultAssessmentType}
                          onChange={(e) => setDefaultAssessmentType(e.target.value)}
                          className={INPUT_BASE}
                        >
                          {ASSESSMENT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="group-max-marks"
                            className="flex items-center gap-1 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                          >
                            <Award className="h-3 w-3 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                            <span>Default Marks</span>
                          </label>
                          <input
                            id="group-max-marks"
                            type="number"
                            min={10}
                            max={1000}
                            value={defaultMaxMarks}
                            onChange={(e) => setDefaultMaxMarks(Number(e.target.value) || 0)}
                            className={INPUT_BASE}
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="group-pass-marks"
                            className="flex items-center gap-1 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                          >
                            <Percent className="h-3 w-3 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                            <span>Passing Marks (%)</span>
                          </label>
                          <input
                            id="group-pass-marks"
                            type="number"
                            min={0}
                            max={defaultMaxMarks}
                            value={defaultPassMarks}
                            onChange={(e) => setDefaultPassMarks(Number(e.target.value) || 0)}
                            className={INPUT_BASE}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-transparent p-1.5 hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60 cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={useAsDefaultGroup}
                    onChange={(e) => setUseAsDefaultGroup(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#6D35F5]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Use as default group
                    </span>
                    <span className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Make this the default group for new subjects.
                    </span>
                  </span>
                </label>
              </div>
            </section>
          </div>
        </div>

        {/* Bottom Sticky-feeling Footer Actions */}
        <footer
          className={`${CARD_SURFACE} px-5 py-3.5 flex flex-wrap items-center justify-between gap-3`}
        >
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-60 transition-colors dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:text-[#6D35F5] cursor-pointer disabled:opacity-60 transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:text-[#29D8F5]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save &amp; Add Another</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(109,53,245,0.3)] hover:brightness-110 cursor-pointer disabled:opacity-60 transition-all"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{submitting ? "Saving..." : "Save Group"}</span>
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
