"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderTree,
  GraduationCap,
  Home,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AcademicNavSection,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { CalendarEventType, SchoolCalendarEventRecord } from "@/modules/attendance/types";
import { AcademicTermsPanel } from "./academic-terms-subject-groups";
import { AcademicTimetablePanel } from "./academic-timetable-panel";
import { AcademicCalendarEventsPanel } from "./academic-calendar-events-panel";
import {
  AcademicsOverviewDashboard,
  type AcademicQuickActionKey,
} from "./academics-overview-dashboard";
import {
  AcademicSubjectsGroupsHub,
  AcademicTeacherAssignmentsPanel,
} from "./academic-subjects-assignments-panels";

const CONTROL_INPUT =
  "rounded-[12px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-medium text-[#1B1D45] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF] dark:placeholder:text-[#7C83AA] dark:focus:border-[#8B5CF6]";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function formatSessionDate(value: string | null | undefined): string {
  if (!value) return "Not configured";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AcademicsManagementWorkspace({
  mode = "school",
  schoolId,
  initialSnapshot,
  initialSection = "overview",
  permissions,
  onNavigateSection,
}: {
  mode?: "school" | "platform";
  schoolId?: string;
  initialSnapshot: AcademicWorkspaceSnapshot;
  initialSection?: AcademicNavSection;
  permissions: {
    canWrite: boolean;
    canManageSettings: boolean;
  };
  entitlements?: EffectiveTenantEntitlements;
  onNavigateSection?: (sec: AcademicNavSection) => void;
}) {
  const apiBase =
    mode === "platform" && schoolId
      ? `/api/platform/schools/${encodeURIComponent(schoolId)}/academics`
      : "/api/school/academics";
  const [snapshot, setSnapshot] = useState<AcademicWorkspaceSnapshot>(initialSnapshot);
  const [section, setSection] = useState<AcademicNavSection>(initialSection);
  const [calendarEvents, setCalendarEvents] = useState<SchoolCalendarEventRecord[]>([]);
  const [loadingCalendarEvents, setLoadingCalendarEvents] = useState(mode === "school");
  const [calendarDefaultEventType, setCalendarDefaultEventType] =
    useState<CalendarEventType>("ACADEMIC");
  const [quickOpenSubjectAdd, setQuickOpenSubjectAdd] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (mode !== "school") {
      setLoadingCalendarEvents(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/school/attendance/calendar");
        const data = await res.json();
        if (active && res.ok && Array.isArray(data.events)) {
          setCalendarEvents(data.events as SchoolCalendarEventRecord[]);
        }
      } catch {
        // Ignore network error when offline/unit tests stub global fetch
      } finally {
        if (active) setLoadingCalendarEvents(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode]);

  // Tree Explorer selection state
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialSnapshot.classes[0]?.id ?? "",
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    initialSnapshot.classes[0]?.sections[0]?.id ?? "",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialSnapshot.classes[0]?.sections[0]?.students[0]?.id ?? "",
  );
  const [classSearch, setClassSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [expandedClassIds, setExpandedClassIds] = useState<Record<string, boolean>>({});
  const [showQuickAddSection, setShowQuickAddSection] = useState(false);
  const [showQuickAddSubject, setShowQuickAddSubject] = useState(false);
  const [quickSectionName, setQuickSectionName] = useState("");
  const [quickSectionTeacher, setQuickSectionTeacher] = useState("");
  const [quickSectionCapacity, setQuickSectionCapacity] = useState(40);
  const [quickSubjectCode, setQuickSubjectCode] = useState("");
  const [quickSubjectName, setQuickSubjectName] = useState("");

  // Classes & Subjects (Tab 2) state
  const [classesSubTab, setClassesSubTab] = useState<"subjects" | "details">("subjects");
  const [showAddClassForm, setShowAddClassForm] = useState(false);
  const [showAddSubjectPanel, setShowAddSubjectPanel] = useState(false);
  const [showManageClassMenu, setShowManageClassMenu] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState("");
  const [subjectCategoryFilter, setSubjectCategoryFilter] = useState<
    "ALL" | "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC"
  >("ALL");
  const [subjectStatusFilter, setSubjectStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);

  // Sections & Teachers (Tab 3) state
  const [sectionsSubTab, setSectionsSubTab] = useState<"sections" | "teachers">("sections");
  const [showAddSectionPanel, setShowAddSectionPanel] = useState(false);
  const [showSectionsManageMenu, setShowSectionsManageMenu] = useState(false);
  const [sectionSearch, setSectionSearch] = useState("");
  const [sectionAssignFilter, setSectionAssignFilter] = useState<"ALL" | "ASSIGNED" | "UNASSIGNED">("ALL");
  const [sectionStatusFilter, setSectionStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const [selectedSectionRowIds, setSelectedSectionRowIds] = useState<string[]>([]);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editSectionTeacher, setEditSectionTeacher] = useState("");
  const [editSectionCapacity, setEditSectionCapacity] = useState(40);
  const [editSectionRoom, setEditSectionRoom] = useState("");

  // Quick inline creation states
  const [newClassName, setNewClassName] = useState("");
  const [newClassDept, setNewClassDept] = useState("General");
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionTeacher, setNewSectionTeacher] = useState("");
  const [newSectionCapacity, setNewSectionCapacity] = useState(40);
  const [newSubjectCode, setNewSubjectCode] = useState("");
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectCategory, setNewSubjectCategory] = useState<
    "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC"
  >("CORE");
  const [newSubjectClassTarget, setNewSubjectClassTarget] = useState<string>("NONE");
  const [newSubjectMultiClassIds, setNewSubjectMultiClassIds] = useState<string[]>([]);
  const [mapSubjectId, setMapSubjectId] = useState(initialSnapshot.subjects[0]?.id ?? "");
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionStartDate, setNewSessionStartDate] = useState("");
  const [newSessionEndDate, setNewSessionEndDate] = useState("");
  const [newSessionStatus, setNewSessionStatus] = useState<"UPCOMING" | "ACTIVE" | "ARCHIVED">("UPCOMING");

  // Academic Years (Tab 4) state
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialSnapshot.sessions.find((s) => s.isCurrent)?.id ??
      initialSnapshot.sessions[0]?.id ??
      "",
  );
  const [sessionSearch, setSessionSearch] = useState("");
  const [showAddSessionForm, setShowAddSessionForm] = useState(false);
  const [yearsSubTab, setYearsSubTab] = useState<"overview" | "terms" | "dates" | "promotion">("overview");
  const [allowAdmissionsBySession, setAllowAdmissionsBySession] = useState<Record<string, boolean>>({});

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return snapshot.classes;
    return snapshot.classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subjects.some((s) => s.subjectName.toLowerCase().includes(q)),
    );
  }, [snapshot.classes, classSearch]);

  const activeClass = useMemo(
    () =>
      snapshot.classes.find((c) => c.id === selectedClassId) ??
      snapshot.classes[0] ??
      null,
    [snapshot.classes, selectedClassId],
  );

  const activeSection = useMemo(
    () =>
      activeClass?.sections.find((s) => s.id === selectedSectionId) ??
      activeClass?.sections[0] ??
      null,
    [activeClass, selectedSectionId],
  );

  const visibleStudents = useMemo(() => {
    const list = activeSection?.students ?? [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q),
    );
  }, [activeSection, studentSearch]);

  const activeStudent = useMemo(
    () =>
      visibleStudents.find((s) => s.id === selectedStudentId) ??
      visibleStudents[0] ??
      null,
    [visibleStudents, selectedStudentId],
  );

  const filteredClassSubjects = useMemo(() => {
    const list = activeClass?.subjects ?? [];
    const q = subjectSearch.trim().toLowerCase();
    return list.filter((sub) => {
      const matchesQuery =
        !q ||
        sub.subjectName.toLowerCase().includes(q) ||
        sub.subjectCode.toLowerCase().includes(q);
      const matchesCategory =
        subjectCategoryFilter === "ALL" || sub.subjectCategory === subjectCategoryFilter;
      const matchesStatus =
        subjectStatusFilter === "ALL" ||
        (subjectStatusFilter === "ACTIVE" ? sub.isActive : !sub.isActive);
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [activeClass, subjectSearch, subjectCategoryFilter, subjectStatusFilter]);

  const filteredClassSections = useMemo(() => {
    const list = activeClass?.sections ?? [];
    const q = sectionSearch.trim().toLowerCase();
    return list.filter((sec) => {
      const matchesQuery =
        !q ||
        sec.name.toLowerCase().includes(q) ||
        `section ${sec.name}`.toLowerCase().includes(q) ||
        (sec.classTeacherName ?? "").toLowerCase().includes(q) ||
        (sec.roomNumber ?? "").toLowerCase().includes(q);
      const hasTeacher = Boolean(sec.classTeacherName?.trim());
      const matchesAssign =
        sectionAssignFilter === "ALL" ||
        (sectionAssignFilter === "ASSIGNED" ? hasTeacher : !hasTeacher);
      const matchesStatus =
        sectionStatusFilter === "ALL" || sec.status === sectionStatusFilter;
      return matchesQuery && matchesAssign && matchesStatus;
    });
  }, [activeClass, sectionSearch, sectionAssignFilter, sectionStatusFilter]);

  const assignedClassTeachersCount = useMemo(
    () => (activeClass?.sections ?? []).filter((s) => Boolean(s.classTeacherName?.trim())).length,
    [activeClass],
  );

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return snapshot.sessions;
    return snapshot.sessions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q),
    );
  }, [snapshot.sessions, sessionSearch]);

  const activeSession = useMemo(
    () =>
      snapshot.sessions.find((s) => s.id === selectedSessionId) ??
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear) ??
      snapshot.sessions.find((s) => s.isCurrent) ??
      snapshot.sessions[0] ??
      null,
    [snapshot.sessions, snapshot.activeAcademicYear, selectedSessionId],
  );

  const handleSessionChange = async (year: string) => {
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBase}?academicYear=${encodeURIComponent(year)}`,
      );
      const json = await res.json();
      if (res.ok && json?.snapshot) {
        setSnapshot(json.snapshot);
        setSelectedClassId(json.snapshot.classes[0]?.id ?? "");
        setSelectedSectionId(json.snapshot.classes[0]?.sections[0]?.id ?? "");
        setSelectedStudentId(
          json.snapshot.classes[0]?.sections[0]?.students[0]?.id ?? "",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const runMutation = async (payload: Record<string, unknown>, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Update failed.");
      }
      setSnapshot(json.snapshot);
      notify("ok", okMsg);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const switchSection = (next: AcademicNavSection) => {
    setSection(next);
    onNavigateSection?.(next);
  };

  const handleQuickAction = (action: AcademicQuickActionKey) => {
    switch (action) {
      case "new-year":
        setShowAddSessionForm(true);
        switchSection("years");
        break;
      case "add-class":
        setShowAddClassForm(true);
        switchSection("classes");
        break;
      case "add-subject":
        setQuickOpenSubjectAdd(true);
        switchSection("subjects");
        break;
      case "assign-teacher":
        switchSection("assignments");
        break;
      case "create-timetable":
        switchSection("timetable");
        break;
      case "add-holiday":
        setCalendarDefaultEventType("HOLIDAY");
        switchSection("calendar");
        break;
      case "create-event":
      case "manage-visibility":
        setCalendarDefaultEventType("ACADEMIC");
        switchSection("events");
        break;
    }
  };

  const SECTION_BREADCRUMB_LABELS: Record<AcademicNavSection, string> = {
    overview: "Overview",
    explorer: "Class Tree",
    years: "Academic Year & Terms",
    classes: "Classes & Sections",
    subjects: "Subjects & Groups",
    assignments: "Teacher Assignments",
    sections: "Sections & Teachers",
    timetable: "Timetable",
    calendar: "Academic Calendar",
    events: "School Events",
  };

  const renderClassesSidebar = (onInspectClass?: () => void) => (
    <div className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-5 space-y-3.5`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-[#08093B] dark:text-[#F3F5FF]" />
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Classes</h2>
        </div>
        {permissions.canWrite && (
          <button
            type="button"
            onClick={() => setShowAddClassForm((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-[12px] border border-[#C7BDF8] bg-white px-3 py-1.5 text-xs font-bold text-[#4F27E8] shadow-xs transition hover:border-[#663CF6] hover:bg-[#F5F1FE] dark:border-[#4B3F8F] dark:bg-[#191D3D] dark:text-[#CBB8FF] dark:hover:border-[#8B5CF6] dark:hover:bg-[#252052] cursor-pointer"
          >
            {showAddClassForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Class</span>
              </>
            )}
          </button>
        )}
      </div>

      {showAddClassForm && permissions.canWrite && (
        <div className="rounded-[16px] border border-[#D8C8FF] bg-[#F7F4FF]/90 p-3 space-y-2.5 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90">
          <p className="text-[11px] font-extrabold text-[#4F27E8] dark:text-[#CBB8FF]">
            Create Class ({snapshot.activeAcademicYear})
          </p>
          <input
            type="text"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            placeholder="Class Name (e.g., Class X)"
            aria-label="New class name"
            className={`${CONTROL_INPUT} w-full`}
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newClassDept}
              onChange={(e) => setNewClassDept(e.target.value)}
              placeholder="Department (General)"
              aria-label="New class department"
              className={`${CONTROL_INPUT} flex-1 min-w-0`}
            />
            <button
              type="button"
              disabled={busy || !newClassName.trim()}
              onClick={async () => {
                const clsName = newClassName.trim();
                await runMutation(
                  {
                    action: "CREATE_CLASS",
                    academicYear: snapshot.activeAcademicYear,
                    name: clsName,
                    department: newClassDept.trim() || "General",
                    displayOrder: snapshot.classes.length + 1,
                    defaultSections: ["A", "B"],
                  },
                  `Class "${clsName}" created.`,
                );
                setNewClassName("");
                setShowAddClassForm(false);
              }}
              className="inline-flex items-center gap-1 rounded-[12px] bg-[#663CF6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create</span>
            </button>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
        <input
          type="search"
          value={classSearch}
          onChange={(e) => setClassSearch(e.target.value)}
          placeholder="Search class..."
          className={`${CONTROL_INPUT} w-full pl-8`}
        />
      </div>

      {filteredClasses.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
          No classes found.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
          {filteredClasses.map((cls) => {
            const isSelected = activeClass?.id === cls.id;
            const isExpanded = Boolean(expandedClassIds[cls.id]);
            return (
              <div key={cls.id} className="space-y-1">
                <div
                  className={`flex items-center justify-between gap-1.5 rounded-[14px] border px-2 py-2.5 transition ${
                    isSelected
                      ? "border-[#D5C7FE] bg-[#F4EEFF] shadow-[0_2px_10px_rgba(102,60,246,0.08)] dark:border-[#5D45B8] dark:bg-[#221B4B]"
                      : "border-transparent bg-transparent hover:border-[#DFE3F5] hover:bg-[#FAF8FE] dark:hover:border-[#272B4D] dark:hover:bg-[#1A1E3D]"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={isExpanded ? `Collapse ${cls.name}` : `Expand ${cls.name}`}
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedClassIds((prev) => ({ ...prev, [cls.id]: !prev[cls.id] }))
                    }
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#76799C] hover:bg-white/80 hover:text-[#663CF6] dark:text-[#9DA6CC] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      const firstSec = cls.sections[0];
                      setSelectedSectionId(firstSec?.id ?? "");
                      setSelectedStudentId(firstSec?.students[0]?.id ?? "");
                      setSelectedSubjectIds([]);
                      setSelectedSectionRowIds([]);
                      setEditingSectionId(null);
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {isSelected ? (
                        <FolderOpen className="h-4 w-4 shrink-0 text-[#663CF6] dark:text-[#C4B5FD]" />
                      ) : (
                        <Folder className="h-4 w-4 shrink-0 text-[#76799C] dark:text-[#9DA6CC]" />
                      )}
                      <span
                        className={`truncate text-xs font-extrabold ${
                          isSelected
                            ? "text-[#5B2EDB] dark:text-[#E2D9FF]"
                            : "text-[#1B1D45] dark:text-[#DCE1F9]"
                        }`}
                      >
                        {cls.name}
                      </span>
                    </span>

                    <span
                      className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                        isSelected
                          ? "bg-[#E5DBFF] text-[#5B2EDB] dark:bg-[#35296E] dark:text-[#D9CEFF]"
                          : "bg-[#F1F3FA] text-[#64688D] dark:bg-[#1F2445] dark:text-[#9DA6CC]"
                      }`}
                    >
                      {cls.studentCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Inspect ${cls.name} details`}
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      onInspectClass?.();
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#76799C] hover:bg-white/80 hover:text-[#663CF6] dark:text-[#9DA6CC] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isExpanded && (
                  <div className="ml-8 space-y-1 border-l border-[#DFE3F5] pl-2.5 text-[11px] text-[#64688D] dark:border-[#272B4D] dark:text-[#9DA6CC]">
                    <p className="py-0.5">
                      {cls.department} &middot; {cls.sections.length} sections &middot;{" "}
                      {cls.subjects.length} subjects
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Breadcrumb & Compact Academics Header Row */}
      <div className="space-y-2.5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 text-[11px] font-medium text-[#76799C] dark:text-[#9DA6CC]"
        >
          <Link
            href={`/${encodeURIComponent(snapshot.schoolSlug)}`}
            className="inline-flex items-center gap-1 hover:text-[#663CF6] dark:hover:text-[#C4B5FD]"
          >
            <Home className="h-3 w-3" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
          {section === "overview" ? (
            <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">Academics</span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => switchSection("overview")}
                className="hover:text-[#663CF6] cursor-pointer dark:hover:text-[#C4B5FD]"
              >
                Academics
              </button>
              <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                {SECTION_BREADCRUMB_LABELS[section]}
              </span>
            </>
          )}
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#EDE7FF] text-[#663CF6] dark:border-[#3B2E73] dark:bg-[#221A46] dark:text-[#C4B5FD]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
                Academics
              </h1>
              <p className="text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
                Manage academic year, classes, subjects, teacher assignments, timetable, calendar and school events.
              </p>
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2 self-start sm:self-auto rounded-xl border border-[#D6DBF0]/90 bg-white/95 px-3 py-1.5 shadow-2xs dark:border-[#343B6B] dark:bg-[#141731]/95">
            <Calendar
              className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA] shrink-0"
              aria-hidden="true"
            />
            <label
              htmlFor="academic-year-select"
              className="text-[11px] font-bold text-[#4D5072] dark:text-[#9DA6CC] whitespace-nowrap"
            >
              Academic Year:
            </label>
            <select
              id="academic-year-select"
              aria-label="Select academic year"
              value={snapshot.activeAcademicYear}
              onChange={(e) => handleSessionChange(e.target.value)}
              className="bg-transparent pr-1 text-xs font-extrabold text-[#08093B] focus:outline-none cursor-pointer dark:bg-[#141731] dark:text-[#F3F5FF]"
            >
              {snapshot.sessions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                  {s.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </select>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#663CF6] dark:text-[#A78BFA]" />}
          </div>
        </div>
      </div>

      {/* Section Navigation Pills (shown on sub-sections for 0ms cross-navigation) */}
      {section !== "overview" && (
        <div
          className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#DFE3F5] bg-white/95 p-1.5 shadow-2xs dark:border-[#272B4D] dark:bg-[#141731]/95"
          role="tablist"
          aria-label="Academics workspace sections"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "years", label: "Academic Year & Terms" },
              { id: "classes", label: "Classes & Sections" },
              { id: "subjects", label: "Subjects & Groups" },
              { id: "assignments", label: "Teacher Assignments" },
              { id: "timetable", label: "Timetable" },
              { id: "calendar", label: "Academic Calendar" },
              { id: "events", label: "School Events" },
            ] as const
          ).map((tab) => {
            const active =
              section === tab.id ||
              (tab.id === "classes" && (section === "explorer" || section === "sections"));
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchSection(tab.id)}
                className={`rounded-[10px] px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white shadow-xs"
                    : "text-[#4D5072] hover:bg-[#F5F7FD] hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:bg-[#1B2042] dark:hover:text-[#F3F5FF]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 0: ACADEMICS OVERVIEW DASHBOARD */}
      {section === "overview" && (
        <AcademicsOverviewDashboard
          snapshot={snapshot}
          events={calendarEvents}
          loadingEvents={loadingCalendarEvents}
          onNavigateSection={switchSection}
          onQuickAction={handleQuickAction}
        />
      )}

      {/* Sub-mode switcher for Classes & Sections */}
      {(section === "classes" || section === "sections" || section === "explorer") && (
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "classes", label: "Classes Overview" },
              { id: "sections", label: "Sections & Rooms" },
              { id: "explorer", label: "Academic Structure Tree" },
            ] as const
          ).map((modeBtn) => (
            <button
              key={modeBtn.id}
              type="button"
              onClick={() => switchSection(modeBtn.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                section === modeBtn.id
                  ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B35F5] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                  : "border-[#DFE3F5] bg-white text-[#4D5072] hover:border-[#663CF6] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9DA6CC]"
              }`}
            >
              {modeBtn.label}
            </button>
          ))}
        </div>
      )}

      {/* TAB 1: INTERACTIVE TREE EXPLORER (2-Panel Master-Detail Bento) */}
      {section === "explorer" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Academic Structure Tree */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-3 p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Academic Structure
              </h2>
              <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-bold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                {filteredClasses.length}
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
              <input
                type="search"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Filter class or subject..."
                className={`${CONTROL_INPUT} w-full pl-8`}
              />
            </div>

            {filteredClasses.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]">
                No classes match &ldquo;{classSearch}&rdquo;.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredClasses.map((cls) => {
                  const isSelected = activeClass?.id === cls.id;
                  const isExpanded = Boolean(expandedClassIds[cls.id]);
                  return (
                    <div key={cls.id} className="space-y-1">
                      <div
                        className={`flex items-center justify-between gap-1.5 rounded-[14px] border px-2 py-2 transition ${
                          isSelected
                            ? "border-[#D5C7FE] bg-[#F4EEFF] shadow-[0_2px_10px_rgba(102,60,246,0.08)] dark:border-[#5D45B8] dark:bg-[#221B4B]"
                            : "border-transparent bg-transparent hover:border-[#DFE3F5] hover:bg-[#FAF8FE] dark:hover:border-[#272B4D] dark:hover:bg-[#1A1E3D]"
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={isExpanded ? `Collapse ${cls.name}` : `Expand ${cls.name}`}
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedClassIds((prev) => ({ ...prev, [cls.id]: !prev[cls.id] }))
                          }
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#76799C] hover:bg-white/80 hover:text-[#663CF6] dark:text-[#9DA6CC] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClassId(cls.id);
                            const firstSec = cls.sections[0];
                            setSelectedSectionId(firstSec?.id ?? "");
                            setSelectedStudentId(firstSec?.students[0]?.id ?? "");
                            setShowQuickAddSection(false);
                            setShowQuickAddSubject(false);
                          }}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {isSelected ? (
                              <FolderOpen className="h-4 w-4 shrink-0 text-[#663CF6] dark:text-[#C4B5FD]" />
                            ) : (
                              <Folder className="h-4 w-4 shrink-0 text-[#76799C] dark:text-[#9DA6CC]" />
                            )}
                            <span
                              className={`truncate text-xs font-extrabold ${
                                isSelected
                                  ? "text-[#5B2EDB] dark:text-[#E2D9FF]"
                                  : "text-[#1B1D45] dark:text-[#DCE1F9]"
                              }`}
                            >
                              {cls.name}
                            </span>
                          </span>

                          <span
                            className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                              isSelected
                                ? "bg-[#E5DBFF] text-[#5B2EDB] dark:bg-[#35296E] dark:text-[#D9CEFF]"
                                : "bg-[#F1F3FA] text-[#64688D] dark:bg-[#1F2445] dark:text-[#9DA6CC]"
                            }`}
                          >
                            {cls.studentCount}
                          </span>
                        </button>
                      </div>

                      {isExpanded && cls.sections.length > 0 && (
                        <div className="ml-6 space-y-1 border-l border-[#DFE3F5] pl-2.5 dark:border-[#272B4D]">
                          {cls.sections.map((sec) => {
                            const isSecSel = isSelected && activeSection?.id === sec.id;
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => {
                                  setSelectedClassId(cls.id);
                                  setSelectedSectionId(sec.id);
                                  setSelectedStudentId(sec.students[0]?.id ?? "");
                                }}
                                className={`flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                  isSecSel
                                    ? "bg-[#EDE7FF] text-[#5B2EDB] dark:bg-[#2B225B] dark:text-[#E2D9FF]"
                                    : "text-[#4D5072] hover:bg-[#FAF8FE] hover:text-[#5B2EDB] dark:text-[#9DA6CC] dark:hover:bg-[#1A1E3D] dark:hover:text-[#D9CEFF]"
                                }`}
                              >
                                <span className="truncate">Section {sec.name}</span>
                                <span className="text-[10px] opacity-80">{sec.students.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Selected Class Overview Bento */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-9 p-5 sm:p-6 space-y-4`}>
            {/* Overview Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {activeClass ? `${activeClass.name} Overview` : "Class Overview"}
                </h2>
                <p className="text-xs text-[#64688D] dark:text-[#9DA6CC]">
                  Manage subjects, sections, students and guardians for{" "}
                  {activeClass?.name ?? "your selected class"}.
                </p>
              </div>

              {permissions.canWrite && activeClass && (
                <button
                  type="button"
                  onClick={() => setShowQuickAddSection((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#C7BDF8] bg-white px-3.5 py-2 text-xs font-bold text-[#4F27E8] shadow-xs transition hover:border-[#663CF6] hover:bg-[#F5F1FE] dark:border-[#4B3F8F] dark:bg-[#191D3D] dark:text-[#CBB8FF] dark:hover:border-[#8B5CF6] dark:hover:bg-[#252052] cursor-pointer"
                >
                  {showQuickAddSection ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Section</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Inline Quick Add Section Bar */}
            {showQuickAddSection && permissions.canWrite && activeClass && (
              <div className="rounded-[16px] border border-[#D8C8FF] bg-[#F7F4FF]/90 p-3.5 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={quickSectionName}
                    onChange={(e) => setQuickSectionName(e.target.value)}
                    placeholder="Section name (e.g., B)"
                    aria-label="New section name"
                    className={`${CONTROL_INPUT} w-40`}
                  />
                  <input
                    type="text"
                    value={quickSectionTeacher}
                    onChange={(e) => setQuickSectionTeacher(e.target.value)}
                    placeholder="Class teacher (optional)"
                    aria-label="Class teacher name"
                    className={`${CONTROL_INPUT} flex-1 min-w-[160px]`}
                  />
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={quickSectionCapacity}
                    onChange={(e) => setQuickSectionCapacity(Number(e.target.value) || 40)}
                    aria-label="Section capacity"
                    className={`${CONTROL_INPUT} w-24`}
                  />
                  <button
                    type="button"
                    disabled={busy || !quickSectionName.trim()}
                    onClick={async () => {
                      const cleanName = quickSectionName.trim();
                      await runMutation(
                        {
                          action: "CREATE_SECTION",
                          classId: activeClass.id,
                          className: activeClass.name,
                          academicYear: snapshot.activeAcademicYear,
                          name: cleanName,
                          capacity: quickSectionCapacity,
                          classTeacherName: quickSectionTeacher.trim() || null,
                        },
                        `Section ${cleanName} added to ${activeClass.name}.`,
                      );
                      setQuickSectionName("");
                      setQuickSectionTeacher("");
                      setShowQuickAddSection(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Section</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2x2 Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Top-Left: Subjects */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 flex flex-col justify-between gap-3 min-h-[190px] dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      Subjects ({activeClass?.subjects.length ?? 0})
                    </h3>
                  </div>
                  {permissions.canWrite && activeClass && activeClass.subjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowQuickAddSubject((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-[10px] bg-[#EFEAFF] px-2.5 py-1 text-[11px] font-bold text-[#5B2EDB] hover:bg-[#E4DCFF] dark:bg-[#251D4A] dark:text-[#CBB8FF] dark:hover:bg-[#312661] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{showQuickAddSubject ? "Close" : "Add Subject"}</span>
                    </button>
                  )}
                </div>

                {activeClass && activeClass.subjects.length === 0 && !showQuickAddSubject ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
                    <p className="text-xs font-medium text-[#64688D] dark:text-[#9DA6CC]">
                      No subjects mapped to {activeClass.name} yet.
                    </p>
                    {permissions.canWrite && (
                      <button
                        type="button"
                        onClick={() => setShowQuickAddSubject(true)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-[12px] bg-[#EFEAFF] px-4 py-2 text-xs font-bold text-[#5B2EDB] transition hover:bg-[#E4DCFF] dark:bg-[#251D4A] dark:text-[#CBB8FF] dark:hover:bg-[#312661] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Subject</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[190px] overflow-y-auto pr-0.5">
                    {activeClass?.subjects.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded-[14px] border border-[#DFE3F5] bg-white px-3 py-2 text-xs dark:border-[#272B4D] dark:bg-[#141731]"
                      >
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                            {sub.subjectName}{" "}
                            <span className="font-mono text-[10px] text-[#663CF6] dark:text-[#C4B5FD]">
                              ({sub.subjectCode})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#64688D] dark:text-[#9DA6CC]">
                            {sub.teacherName || "Teacher TBD"} &middot; {sub.weeklyPeriods}/wk
                          </p>
                        </div>
                        {permissions.canWrite && (
                          <button
                            type="button"
                            onClick={() =>
                              runMutation(
                                { action: "REMOVE_CLASS_SUBJECT", assignmentId: sub.id },
                                `Removed ${sub.subjectName}.`,
                              )
                            }
                            aria-label={`Remove ${sub.subjectName}`}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {showQuickAddSubject && permissions.canWrite && activeClass && (
                  <div className="pt-2.5 border-t border-[#DFE3F5] dark:border-[#232746] space-y-2">
                    {snapshot.subjects.length > 0 && (
                      <div className="flex gap-1.5">
                        <select
                          aria-label="Map subject to class"
                          value={mapSubjectId}
                          onChange={(e) => setMapSubjectId(e.target.value)}
                          className={`${CONTROL_INPUT} flex-1 min-w-0`}
                        >
                          {snapshot.subjects.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name} ({sub.code})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !mapSubjectId}
                          onClick={async () => {
                            await runMutation(
                              {
                                action: "ASSIGN_CLASS_SUBJECT",
                                classId: activeClass.id,
                                className: activeClass.name,
                                subjectId: mapSubjectId,
                                academicYear: snapshot.activeAcademicYear,
                                teacherName: null,
                                weeklyPeriods: 5,
                                maxMarks: 100,
                                passMarks: 33,
                                isCompulsory: true,
                              },
                              `Mapped subject to ${activeClass.name}.`,
                            );
                            setShowQuickAddSubject(false);
                          }}
                          className="rounded-[12px] bg-[#663CF6] px-3 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
                        >
                          + Map
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      <input
                        type="text"
                        value={quickSubjectCode}
                        onChange={(e) => setQuickSubjectCode(e.target.value)}
                        placeholder="Code (ENG)"
                        aria-label="Quick subject code"
                        className={`${CONTROL_INPUT} w-24`}
                      />
                      <input
                        type="text"
                        value={quickSubjectName}
                        onChange={(e) => setQuickSubjectName(e.target.value)}
                        placeholder="New Subject Name"
                        aria-label="Quick subject name"
                        className={`${CONTROL_INPUT} flex-1 min-w-[120px]`}
                      />
                      <button
                        type="button"
                        disabled={busy || !quickSubjectCode.trim() || !quickSubjectName.trim()}
                        onClick={async () => {
                          const sName = quickSubjectName.trim();
                          await runMutation(
                            {
                              action: "CREATE_SUBJECT",
                              code: quickSubjectCode.trim(),
                              name: sName,
                              category: "CORE",
                              defaultMaxMarks: 100,
                              defaultPassMarks: 33,
                              academicYear: snapshot.activeAcademicYear,
                              classIds: [activeClass.id],
                              classNames: [activeClass.name],
                            },
                            `Subject "${sName}" added to ${activeClass.name}.`,
                          );
                          setQuickSubjectCode("");
                          setQuickSubjectName("");
                          setShowQuickAddSubject(false);
                        }}
                        className="rounded-[12px] bg-[#EFEAFF] px-3 py-2 text-xs font-bold text-[#5B2EDB] hover:bg-[#E4DCFF] disabled:opacity-50 dark:bg-[#251D4A] dark:text-[#CBB8FF] cursor-pointer"
                      >
                        Create &amp; Map
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Top-Right: Sections */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[190px] dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                  <h3 className="text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                    Sections ({activeClass?.sections.length ?? 0})
                  </h3>
                </div>

                {!activeClass || activeClass.sections.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
                    No sections configured for this class yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[190px] overflow-y-auto pr-0.5">
                    {activeClass.sections.map((sec) => {
                      const isSel = activeSection?.id === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setSelectedSectionId(sec.id);
                            setSelectedStudentId(sec.students[0]?.id ?? "");
                          }}
                          className={`w-full rounded-[14px] border px-3.5 py-2.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                            isSel
                              ? "border-[#663CF6]/70 bg-white shadow-[0_4px_14px_rgba(102,60,246,0.08)] dark:border-[#8B5CF6] dark:bg-[#191D3E]"
                              : "border-[#DFE3F5] bg-white/80 hover:border-[#9B76FF] dark:border-[#272B4D] dark:bg-[#141731]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                              Section {sec.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#64688D] truncate dark:text-[#9DA6CC]">
                              {sec.classTeacherName || "Class Teacher Unassigned"}
                              {sec.roomNumber ? ` · Room ${sec.roomNumber}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[11px] font-bold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                              {sec.students.length} / {sec.capacity}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9DA6CC]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom-Left: Students in Selected Section */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[220px] dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="h-4 w-4 shrink-0 text-[#663CF6] dark:text-[#A78BFA]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                      Students {activeSection ? `(${activeClass?.name} - ${activeSection.name})` : ""}
                    </h3>
                  </div>
                  <span className="inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-[#EDE7FF] px-2 text-[11px] font-bold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                    {visibleStudents.length}
                  </span>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search student or Adm No..."
                    className={`${CONTROL_INPUT} w-full pl-8`}
                  />
                </div>

                {visibleStudents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
                    No students in this section yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-0.5">
                    {visibleStudents.map((stu) => {
                      const isSel = activeStudent?.id === stu.id;
                      return (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() => setSelectedStudentId(stu.id)}
                          className={`w-full rounded-[14px] border px-3 py-2.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                            isSel
                              ? "border-[#663CF6]/70 bg-white shadow-[0_4px_14px_rgba(102,60,246,0.08)] dark:border-[#8B5CF6] dark:bg-[#191D3E]"
                              : "border-[#DFE3F5] bg-white/80 hover:border-[#9B76FF] dark:border-[#272B4D] dark:bg-[#141731]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                                isSel
                                  ? "bg-[#EDE7FF] text-[#5B2EDB] dark:bg-[#2F2566] dark:text-[#D9CEFF]"
                                  : "bg-[#EEF1FA] text-[#1B1D45] dark:bg-[#1F2445] dark:text-[#DCE1F9]"
                              }`}
                            >
                              {getInitials(stu.studentName)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                                {stu.studentName}
                              </p>
                              <p className="text-[11px] font-medium text-[#64688D] truncate dark:text-[#9DA6CC]">
                                {stu.admissionNumber}
                                {stu.rollNumber ? ` · Roll #${stu.rollNumber}` : ""}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#76799C] dark:text-[#9DA6CC]" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom-Right: Parents & Guardians */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[220px] dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      Parents &amp; Guardians
                    </h3>
                  </div>
                  {activeStudent && (
                    <Link
                      href={`/${encodeURIComponent(snapshot.schoolSlug)}/students/profile/${encodeURIComponent(activeStudent.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4D5072] hover:text-[#663CF6] dark:text-[#9DA6CC] dark:hover:text-[#C4B5FD]"
                    >
                      <span>Student 360&deg;</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>

                {!activeStudent ? (
                  <p className="py-10 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
                    Select a student to inspect linked parents and guardians.
                  </p>
                ) : activeStudent.guardians.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
                    No parents or guardians linked to {activeStudent.studentName} yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-0.5">
                    {activeStudent.guardians.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-[14px] border border-[#DFE3F5] bg-white p-3.5 space-y-2.5 shadow-2xs dark:border-[#272B4D] dark:bg-[#141731]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/${encodeURIComponent(snapshot.schoolSlug)}/parents/${encodeURIComponent(g.id)}`}
                              className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-extrabold text-[#08093B] hover:text-[#663CF6] dark:text-[#F3F5FF] dark:hover:text-[#C4B5FD]"
                            >
                              <span className="truncate">{g.fullName}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </Link>
                            <p className="text-[11px] font-medium text-[#64688D] dark:text-[#9DA6CC]">
                              {g.relation} {g.isPrimary ? "· Primary" : ""}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {g.portalStatus.replace("_", " ")}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-[#4D5072] dark:text-[#B4BDD9]">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" />
                            {g.phone}
                          </span>
                          {g.email && (
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Mail className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" />
                              {g.email}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          {g.restrictedContact ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              <ShieldAlert className="h-3 w-3" /> Custody Alert
                            </span>
                          ) : g.canPickup ? (
                            <span className="rounded-lg bg-[#EDE7FF] px-2.5 py-1 text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                              Pickup OK
                            </span>
                          ) : null}
                          {g.isFeePayer && (
                            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              Fee Payer
                            </span>
                          )}
                        </div>

                        {g.siblingNames.length > 0 && (
                          <p className="text-[11px] font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                            Siblings: {g.siblingNames.join(", ")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLASSES & SUBJECTS MANAGEMENT (2-Panel Master-Detail) */}
      {section === "classes" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Classes List + Add Class */}
          {renderClassesSidebar(() => setClassesSubTab("details"))}

          {/* Right Panel: Selected Class Subjects & Details */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-8 p-5 sm:p-6 space-y-4`}>
            {/* Top Class Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                    {activeClass?.name ?? "Select a Class"}
                  </h2>
                  <p className="text-xs font-medium text-[#64688D] dark:text-[#9DA6CC]">
                    Academic Year:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {snapshot.activeAcademicYear}
                    </span>
                    <span className="mx-2 text-[#CAD0EB] dark:text-[#343B6B]">|</span>
                    Sections:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {activeClass?.sections.length ?? 0}
                    </span>
                    <span className="mx-2 text-[#CAD0EB] dark:text-[#343B6B]">|</span>
                    Subjects:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {activeClass?.subjects.length ?? 0}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 relative">
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={showManageClassMenu}
                    onClick={() => setShowManageClassMenu((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs font-bold text-[#1B1D45] shadow-xs transition hover:border-[#663CF6] hover:text-[#663CF6] dark:border-[#313761] dark:bg-[#191D3D] dark:text-[#DCE1F9] dark:hover:border-[#8B5CF6] dark:hover:text-[#CBB8FF] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Manage Class</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>

                  {showManageClassMenu && (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-[14px] border border-[#D6DBF0] bg-white p-1.5 shadow-lg z-20 dark:border-[#2C3159] dark:bg-[#141731]">
                      <button
                        type="button"
                        onClick={() => {
                          setClassesSubTab("details");
                          setShowManageClassMenu(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <Info className="h-3.5 w-3.5" />
                        <span>Class Details &amp; Catalog</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowManageClassMenu(false);
                          switchSection("explorer");
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <FolderTree className="h-3.5 w-3.5" />
                        <span>Open in Explorer Tree</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowManageClassMenu(false);
                          switchSection("sections");
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Sections &amp; Teachers</span>
                      </button>
                    </div>
                  )}
                </div>

                {permissions.canWrite && activeClass && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewSubjectClassTarget(activeClass.id);
                      setShowAddSubjectPanel((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#663CF6] to-[#7C5CFC] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_16px_rgba(102,60,246,0.28)] transition hover:brightness-105 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Subject</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Tabs: Subjects | Class Details */}
            <div
              className="flex items-center gap-6 border-b border-[#DFE3F5] dark:border-[#232746]"
              role="tablist"
              aria-label="Class management view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={classesSubTab === "subjects"}
                onClick={() => setClassesSubTab("subjects")}
                className={`inline-flex items-center gap-2 border-b-2 pb-2.5 -mb-px text-xs font-extrabold transition cursor-pointer ${
                  classesSubTab === "subjects"
                    ? "border-[#663CF6] text-[#5B2EDB] dark:border-[#8B5CF6] dark:text-[#CBB8FF]"
                    : "border-transparent text-[#64688D] hover:text-[#1B1D45] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Subjects</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={classesSubTab === "details"}
                onClick={() => setClassesSubTab("details")}
                className={`inline-flex items-center gap-2 border-b-2 pb-2.5 -mb-px text-xs font-extrabold transition cursor-pointer ${
                  classesSubTab === "details"
                    ? "border-[#663CF6] text-[#5B2EDB] dark:border-[#8B5CF6] dark:text-[#CBB8FF]"
                    : "border-transparent text-[#64688D] hover:text-[#1B1D45] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>Class Details</span>
              </button>
            </div>

            {/* Expandable Add / Map Subject Panel */}
            {showAddSubjectPanel && permissions.canWrite && activeClass && (
              <div className="rounded-[16px] border border-[#D8C8FF] bg-[#F7F4FF]/90 p-4 space-y-3 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-[#4F27E8] dark:text-[#CBB8FF]">
                    Add or Map Subject &mdash; {activeClass.name}
                  </h3>
                  <button
                    type="button"
                    aria-label="Close add subject panel"
                    onClick={() => setShowAddSubjectPanel(false)}
                    className="rounded-lg p-1 text-[#64688D] hover:bg-white/70 hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:bg-[#252052] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {snapshot.subjects.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DFE3F5] bg-white/80 p-2.5 dark:border-[#272B4D] dark:bg-[#141731]/80">
                    <span className="text-[11px] font-bold text-[#4D5072] dark:text-[#9DA6CC]">
                      Map Existing:
                    </span>
                    <select
                      aria-label="Map existing catalog subject"
                      value={mapSubjectId}
                      onChange={(e) => setMapSubjectId(e.target.value)}
                      className={`${CONTROL_INPUT} flex-1 min-w-[180px]`}
                    >
                      {snapshot.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} ({sub.code})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !mapSubjectId}
                      onClick={async () => {
                        await runMutation(
                          {
                            action: "ASSIGN_CLASS_SUBJECT",
                            classId: activeClass.id,
                            className: activeClass.name,
                            subjectId: mapSubjectId,
                            academicYear: snapshot.activeAcademicYear,
                            teacherName: null,
                            weeklyPeriods: 5,
                            maxMarks: 100,
                            passMarks: 33,
                            isCompulsory: true,
                          },
                          `Mapped subject to ${activeClass.name}.`,
                        );
                        setShowAddSubjectPanel(false);
                      }}
                      className="rounded-[10px] bg-[#663CF6] px-3 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
                    >
                      + Map to {activeClass.name}
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newSubjectCode}
                      onChange={(e) => setNewSubjectCode(e.target.value)}
                      placeholder="Code (PHY)"
                      className={`${CONTROL_INPUT} w-28`}
                    />
                    <input
                      type="text"
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="Subject Name (Physics)"
                      className={`${CONTROL_INPUT} flex-1 min-w-[150px]`}
                    />
                    <select
                      aria-label="Subject category"
                      value={newSubjectCategory}
                      onChange={(e) =>
                        setNewSubjectCategory(e.target.value as typeof newSubjectCategory)
                      }
                      className={CONTROL_INPUT}
                    >
                      <option value="CORE">Core</option>
                      <option value="ELECTIVE">Elective</option>
                      <option value="LAB">Lab</option>
                      <option value="CO_SCHOLASTIC">Co-Scholastic</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select class for subject"
                      value={newSubjectClassTarget}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewSubjectClassTarget(val);
                        if (val !== "MULTI") {
                          setNewSubjectMultiClassIds([]);
                        }
                      }}
                      className={`${CONTROL_INPUT} flex-1 min-w-[180px]`}
                    >
                      <option value="NONE">Catalog Only (Assign Class Later)</option>
                      <option value="ALL">All Classes ({snapshot.classes.length})</option>
                      <option value="MULTI">Select Multiple Classes...</option>
                      {snapshot.classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busy || !newSubjectCode.trim() || !newSubjectName.trim()}
                      onClick={async () => {
                        const selectedClasses =
                          newSubjectClassTarget === "ALL"
                            ? snapshot.classes
                            : newSubjectClassTarget === "MULTI"
                              ? snapshot.classes.filter((c) =>
                                  newSubjectMultiClassIds.includes(c.id),
                                )
                              : newSubjectClassTarget !== "NONE"
                                ? snapshot.classes.filter((c) => c.id === newSubjectClassTarget)
                                : [];

                        await runMutation(
                          {
                            action: "CREATE_SUBJECT",
                            code: newSubjectCode.trim(),
                            name: newSubjectName.trim(),
                            category: newSubjectCategory,
                            defaultMaxMarks: 100,
                            defaultPassMarks: 33,
                            academicYear: snapshot.activeAcademicYear,
                            ...(selectedClasses.length > 0
                              ? {
                                  classIds: selectedClasses.map((c) => c.id),
                                  classNames: selectedClasses.map((c) => c.name),
                                }
                              : {}),
                          },
                          selectedClasses.length > 0
                            ? `Subject "${newSubjectName.trim()}" added & assigned to ${selectedClasses.length} class(es).`
                            : `Subject "${newSubjectName.trim()}" added.`,
                        );
                        setNewSubjectCode("");
                        setNewSubjectName("");
                        setNewSubjectClassTarget(activeClass.id);
                        setNewSubjectMultiClassIds([]);
                        setShowAddSubjectPanel(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-60 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Save Subject</span>
                    </button>
                  </div>

                  {newSubjectClassTarget === "MULTI" && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {snapshot.classes.map((cls) => {
                        const checked = newSubjectMultiClassIds.includes(cls.id);
                        return (
                          <label
                            key={cls.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                              checked
                                ? "border-[#663CF6] bg-[#EDE7FF] text-[#663CF6] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                                : "border-[#D6DBF0] bg-white text-[#4D5072] dark:border-[#313761] dark:bg-[#141731] dark:text-[#9DA6CC]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setNewSubjectMultiClassIds((prev) =>
                                  e.target.checked
                                    ? [...prev, cls.id]
                                    : prev.filter((id) => id !== cls.id),
                                );
                              }}
                              className="rounded accent-[#663CF6]"
                            />
                            <span>{cls.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sub-Tab 1: Subjects Table + Filters */}
            {classesSubTab === "subjects" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
                    <input
                      type="search"
                      value={subjectSearch}
                      onChange={(e) => setSubjectSearch(e.target.value)}
                      placeholder="Search subject..."
                      className={`${CONTROL_INPUT} w-full pl-8`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by subject category"
                      value={subjectCategoryFilter}
                      onChange={(e) =>
                        setSubjectCategoryFilter(e.target.value as typeof subjectCategoryFilter)
                      }
                      className={CONTROL_INPUT}
                    >
                      <option value="ALL">All Subjects</option>
                      <option value="CORE">Core</option>
                      <option value="ELECTIVE">Elective</option>
                      <option value="LAB">Lab</option>
                      <option value="CO_SCHOLASTIC">Co-Scholastic</option>
                    </select>

                    <select
                      aria-label="Filter by subject status"
                      value={subjectStatusFilter}
                      onChange={(e) =>
                        setSubjectStatusFilter(e.target.value as typeof subjectStatusFilter)
                      }
                      className={CONTROL_INPUT}
                    >
                      <option value="ALL">All Status</option>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-[16px] border border-[#DFE3F5] bg-white dark:border-[#272B4D] dark:bg-[#10142C]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAF9FF] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#161938] dark:text-[#9DA6CC] dark:border-[#272B4D]">
                      <tr>
                        <th className="w-10 px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label="Select all subjects"
                            checked={
                              filteredClassSubjects.length > 0 &&
                              selectedSubjectIds.length === filteredClassSubjects.length
                            }
                            onChange={(e) =>
                              setSelectedSubjectIds(
                                e.target.checked ? filteredClassSubjects.map((s) => s.id) : [],
                              )
                            }
                            className="rounded accent-[#663CF6]"
                          />
                        </th>
                        <th className="px-3 py-3">#</th>
                        <th className="px-3 py-3">Subject Name</th>
                        <th className="px-3 py-3">Subject Code</th>
                        <th className="px-3 py-3">Type</th>
                        <th className="px-3 py-3">Assigned Sections</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                      </tr>
                    </thead>

                    {filteredClassSubjects.length > 0 && (
                      <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
                        {filteredClassSubjects.map((sub, idx) => {
                          const isChecked = selectedSubjectIds.includes(sub.id);
                          const sectionLabels =
                            activeClass && activeClass.sections.length > 0
                              ? activeClass.sections.map((s) => s.name).join(", ")
                              : "All Sections";
                          return (
                            <tr
                              key={sub.id}
                              className="hover:bg-[#FAF8FE]/80 dark:hover:bg-[#181C3B]"
                            >
                              <td className="px-3 py-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${sub.subjectName}`}
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setSelectedSubjectIds((prev) =>
                                      e.target.checked
                                        ? [...prev, sub.id]
                                        : prev.filter((id) => id !== sub.id),
                                    )
                                  }
                                  className="rounded accent-[#663CF6]"
                                />
                              </td>
                              <td className="px-3 py-3 font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                                  {sub.subjectName}
                                </p>
                                <p className="text-[10px] text-[#64688D] dark:text-[#9DA6CC]">
                                  {sub.teacherName || "Teacher TBD"} &middot; {sub.weeklyPeriods}/wk
                                </p>
                              </td>
                              <td className="px-3 py-3">
                                <span className="rounded-md bg-[#F1F3FA] px-2 py-0.5 font-mono text-[11px] font-bold text-[#663CF6] dark:bg-[#1F2445] dark:text-[#C4B5FD]">
                                  {sub.subjectCode}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                                  {sub.subjectCategory.replace("_", " ")}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-semibold text-[#4D5072] dark:text-[#B4BDD9]">
                                {sectionLabels}
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                    sub.isActive
                                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                      : "bg-slate-100 text-slate-600 dark:bg-[#1F2445] dark:text-[#9DA6CC]"
                                  }`}
                                >
                                  {sub.isActive ? "ACTIVE" : "INACTIVE"}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-right">
                                {permissions.canWrite && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runMutation(
                                        { action: "REMOVE_CLASS_SUBJECT", assignmentId: sub.id },
                                        `Removed ${sub.subjectName}.`,
                                      )
                                    }
                                    aria-label={`Remove ${sub.subjectName}`}
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    )}
                  </table>

                  {filteredClassSubjects.length === 0 && (
                    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4EEFF] text-[#7C5CFC] dark:bg-[#251D4A] dark:text-[#A78BFA]">
                        <BookOpen className="h-7 w-7" />
                      </div>
                      <p className="mt-3 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        No subjects added yet
                      </p>
                      <p className="mt-1 max-w-sm text-xs text-[#64688D] dark:text-[#9DA6CC]">
                        Add subjects to the {activeClass?.name ?? "selected"} class for the selected
                        academic year.
                      </p>
                      {permissions.canWrite && activeClass && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewSubjectClassTarget(activeClass.id);
                            setShowAddSubjectPanel(true);
                          }}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#663CF6] to-[#7C5CFC] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_16px_rgba(102,60,246,0.28)] hover:brightness-105 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Subject</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sub-Tab 2: Class Details & School Subject Catalog */}
            {classesSubTab === "details" && (
              <div className="space-y-5">
                {activeClass && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                      <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                        Department
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {activeClass.department}
                      </p>
                    </div>
                    <div className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                      <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                        Sections
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {activeClass.sections.length}
                      </p>
                    </div>
                    <div className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                      <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                        Students
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {activeClass.studentCount}
                      </p>
                    </div>
                    <div className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                      <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                        Linked Guardians
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {activeClass.guardianCount}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
                    Subject Catalog ({snapshot.subjects.length})
                  </h3>
                  {snapshot.subjects.length === 0 ? (
                    <p className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 text-xs text-[#64688D] dark:border-[#272B4D] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                      No school-wide subjects created yet. Click &ldquo;+ Add Subject&rdquo; above
                      to build your curriculum catalog.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {snapshot.subjects.map((sub) => {
                        const mappedClasses = snapshot.classes.filter((c) =>
                          c.subjects.some((cs) => cs.subjectId === sub.id),
                        );
                        return (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
                          >
                            <div>
                              <p className="font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                                {sub.name}{" "}
                                <span className="font-mono text-[10px] text-[#663CF6] dark:text-[#C4B5FD]">
                                  ({sub.code})
                                </span>
                              </p>
                              <p className="text-[10px] text-[#64688D] dark:text-[#9DA6CC]">
                                {sub.category} &middot; Pass {sub.defaultPassMarks}/
                                {sub.defaultMaxMarks}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {mappedClasses.length === 0 ? (
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-[#64688D] dark:bg-[#1B1F3F] dark:text-[#9DA6CC]">
                                  Unassigned
                                </span>
                              ) : (
                                mappedClasses.map((mc) => (
                                  <span
                                    key={mc.id}
                                    className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                                  >
                                    {mc.name}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SECTIONS & TEACHERS (2-Panel Master-Detail) */}
      {section === "sections" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Classes List + Add Class */}
          {renderClassesSidebar(() => setSectionsSubTab("teachers"))}

          {/* Right Panel: Selected Class Sections & Teachers */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-8 p-5 sm:p-6 space-y-4`}>
            {/* Top Class Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                    {activeClass?.name ?? "Select a Class"}
                  </h2>
                  <p className="text-xs font-medium text-[#64688D] dark:text-[#9DA6CC]">
                    Academic Year:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {snapshot.activeAcademicYear}
                    </span>
                    <span className="mx-2 text-[#CAD0EB] dark:text-[#343B6B]">|</span>
                    Sections:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {activeClass?.sections.length ?? 0}
                    </span>
                    <span className="mx-2 text-[#CAD0EB] dark:text-[#343B6B]">|</span>
                    Class Teacher:{" "}
                    <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {assignedClassTeachersCount}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 relative">
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={showSectionsManageMenu}
                    onClick={() => setShowSectionsManageMenu((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs font-bold text-[#1B1D45] shadow-xs transition hover:border-[#663CF6] hover:text-[#663CF6] dark:border-[#313761] dark:bg-[#191D3D] dark:text-[#DCE1F9] dark:hover:border-[#8B5CF6] dark:hover:text-[#CBB8FF] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Manage Class</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>

                  {showSectionsManageMenu && (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-[14px] border border-[#D6DBF0] bg-white p-1.5 shadow-lg z-20 dark:border-[#2C3159] dark:bg-[#141731]">
                      <button
                        type="button"
                        onClick={() => {
                          setSectionsSubTab("teachers");
                          setShowSectionsManageMenu(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>View Mapped Teachers</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSectionsManageMenu(false);
                          switchSection("classes");
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Classes &amp; Subjects</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSectionsManageMenu(false);
                          switchSection("explorer");
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F1FE] hover:text-[#5B2EDB] dark:text-[#DCE1F9] dark:hover:bg-[#221B4B] cursor-pointer"
                      >
                        <FolderTree className="h-3.5 w-3.5" />
                        <span>Open in Explorer Tree</span>
                      </button>
                    </div>
                  )}
                </div>

                {permissions.canWrite && activeClass && (
                  <button
                    type="button"
                    onClick={() => setShowAddSectionPanel((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#663CF6] to-[#7C5CFC] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_16px_rgba(102,60,246,0.28)] transition hover:brightness-105 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Section</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Tabs: Sections | Teachers */}
            <div
              className="flex items-center gap-6 border-b border-[#DFE3F5] dark:border-[#232746]"
              role="tablist"
              aria-label="Section and teacher management view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sectionsSubTab === "sections"}
                onClick={() => setSectionsSubTab("sections")}
                className={`inline-flex items-center gap-2 border-b-2 pb-2.5 -mb-px text-xs font-extrabold transition cursor-pointer ${
                  sectionsSubTab === "sections"
                    ? "border-[#663CF6] text-[#5B2EDB] dark:border-[#8B5CF6] dark:text-[#CBB8FF]"
                    : "border-transparent text-[#64688D] hover:text-[#1B1D45] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Sections</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sectionsSubTab === "teachers"}
                onClick={() => setSectionsSubTab("teachers")}
                className={`inline-flex items-center gap-2 border-b-2 pb-2.5 -mb-px text-xs font-extrabold transition cursor-pointer ${
                  sectionsSubTab === "teachers"
                    ? "border-[#663CF6] text-[#5B2EDB] dark:border-[#8B5CF6] dark:text-[#CBB8FF]"
                    : "border-transparent text-[#64688D] hover:text-[#1B1D45] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Teachers</span>
              </button>
            </div>

            {/* Expandable Add Section Panel */}
            {showAddSectionPanel && permissions.canWrite && activeClass && (
              <div className="rounded-[16px] border border-[#D8C8FF] bg-[#F7F4FF]/90 p-4 space-y-3 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-[#4F27E8] dark:text-[#CBB8FF]">
                    Add Section &mdash; {activeClass.name} ({snapshot.activeAcademicYear})
                  </h3>
                  <button
                    type="button"
                    aria-label="Close add section panel"
                    onClick={() => setShowAddSectionPanel(false)}
                    className="rounded-lg p-1 text-[#64688D] hover:bg-white/70 hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:bg-[#252052] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newSectionName}
                    onChange={(e) => setNewSectionName(e.target.value)}
                    placeholder="Section (e.g., B)"
                    aria-label="Section name"
                    className={`${CONTROL_INPUT} w-32`}
                  />
                  <input
                    type="text"
                    value={newSectionTeacher}
                    onChange={(e) => setNewSectionTeacher(e.target.value)}
                    placeholder="Class Teacher Name"
                    aria-label="Section class teacher"
                    className={`${CONTROL_INPUT} flex-1 min-w-[160px]`}
                  />
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={newSectionCapacity}
                    onChange={(e) => setNewSectionCapacity(Number(e.target.value) || 40)}
                    aria-label="Section student capacity"
                    className={`${CONTROL_INPUT} w-24`}
                  />
                  <button
                    type="button"
                    disabled={busy || !newSectionName.trim()}
                    onClick={async () => {
                      const cleanName = newSectionName.trim();
                      await runMutation(
                        {
                          action: "CREATE_SECTION",
                          classId: activeClass.id,
                          className: activeClass.name,
                          academicYear: snapshot.activeAcademicYear,
                          name: cleanName,
                          capacity: newSectionCapacity,
                          classTeacherName: newSectionTeacher.trim() || null,
                        },
                        `Section ${cleanName} added to ${activeClass.name}.`,
                      );
                      setNewSectionName("");
                      setNewSectionTeacher("");
                      setShowAddSectionPanel(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Section</span>
                  </button>
                </div>
              </div>
            )}

            {/* Sub-Tab 1: Sections Table + Filters */}
            {sectionsSubTab === "sections" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
                    <input
                      type="search"
                      value={sectionSearch}
                      onChange={(e) => setSectionSearch(e.target.value)}
                      placeholder="Search section..."
                      className={`${CONTROL_INPUT} w-full pl-8`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter sections by teacher assignment"
                      value={sectionAssignFilter}
                      onChange={(e) =>
                        setSectionAssignFilter(e.target.value as typeof sectionAssignFilter)
                      }
                      className={CONTROL_INPUT}
                    >
                      <option value="ALL">All Sections</option>
                      <option value="ASSIGNED">With Class Teacher</option>
                      <option value="UNASSIGNED">Unassigned Teacher</option>
                    </select>

                    <select
                      aria-label="Filter sections by status"
                      value={sectionStatusFilter}
                      onChange={(e) =>
                        setSectionStatusFilter(e.target.value as typeof sectionStatusFilter)
                      }
                      className={CONTROL_INPUT}
                    >
                      <option value="ALL">All Status</option>
                      <option value="ACTIVE">Active</option>
                      <option value="ARCHIVED">Archived</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-[16px] border border-[#DFE3F5] bg-white dark:border-[#272B4D] dark:bg-[#10142C]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAF9FF] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#161938] dark:text-[#9DA6CC] dark:border-[#272B4D]">
                      <tr>
                        <th className="w-10 px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label="Select all sections"
                            checked={
                              filteredClassSections.length > 0 &&
                              selectedSectionRowIds.length === filteredClassSections.length
                            }
                            onChange={(e) =>
                              setSelectedSectionRowIds(
                                e.target.checked ? filteredClassSections.map((s) => s.id) : [],
                              )
                            }
                            className="rounded accent-[#663CF6]"
                          />
                        </th>
                        <th className="px-3 py-3">#</th>
                        <th className="px-3 py-3">Section Name</th>
                        <th className="px-3 py-3">Class Teacher</th>
                        <th className="px-3 py-3">Students</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                      </tr>
                    </thead>

                    {filteredClassSections.length > 0 && (
                      <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
                        {filteredClassSections.map((sec, idx) => {
                          const isChecked = selectedSectionRowIds.includes(sec.id);
                          const isEditing = editingSectionId === sec.id;
                          return (
                            <React.Fragment key={sec.id}>
                              <tr className="hover:bg-[#FAF8FE]/80 dark:hover:bg-[#181C3B]">
                                <td className="px-3 py-3">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select Section ${sec.name}`}
                                    checked={isChecked}
                                    onChange={(e) =>
                                      setSelectedSectionRowIds((prev) =>
                                        e.target.checked
                                          ? [...prev, sec.id]
                                          : prev.filter((id) => id !== sec.id),
                                      )
                                    }
                                    className="rounded accent-[#663CF6]"
                                  />
                                </td>
                                <td className="px-3 py-3 font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSectionId(sec.id);
                                      setSelectedStudentId(sec.students[0]?.id ?? "");
                                      switchSection("explorer");
                                    }}
                                    className="font-extrabold text-[#5B2EDB] hover:underline dark:text-[#C4B5FD] cursor-pointer"
                                  >
                                    Section {sec.name}
                                  </button>
                                  {sec.roomNumber && (
                                    <p className="text-[10px] text-[#64688D] dark:text-[#9DA6CC]">
                                      Room {sec.roomNumber}
                                    </p>
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {sec.classTeacherName ? (
                                    <div className="flex items-center gap-2.5">
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EDE7FF] text-[10px] font-extrabold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#D9CEFF]">
                                        {getInitials(sec.classTeacherName)}
                                      </span>
                                      <span className="font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                                        {sec.classTeacherName}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-xs italic text-[#76799C] dark:text-[#9DA6CC]">
                                      Unassigned
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  <span
                                    title={`${sec.students.length} / ${sec.capacity} capacity`}
                                    className="inline-flex min-w-[28px] items-center justify-center rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                                  >
                                    {sec.students.length}
                                  </span>
                                </td>
                                <td className="px-3 py-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                      sec.status === "ACTIVE"
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : "bg-slate-100 text-slate-600 dark:bg-[#1F2445] dark:text-[#9DA6CC]"
                                    }`}
                                  >
                                    {sec.status === "ACTIVE" ? "Active" : "Archived"}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right">
                                  {permissions.canWrite && (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label={`Edit Section ${sec.name}`}
                                        onClick={() => {
                                          if (isEditing) {
                                            setEditingSectionId(null);
                                          } else {
                                            setEditingSectionId(sec.id);
                                            setEditSectionTeacher(sec.classTeacherName ?? "");
                                            setEditSectionCapacity(sec.capacity);
                                            setEditSectionRoom(sec.roomNumber ?? "");
                                          }
                                        }}
                                        className="rounded-lg p-1.5 text-[#5B2EDB] hover:bg-[#EDE7FF] dark:text-[#C4B5FD] dark:hover:bg-[#251D4A] cursor-pointer"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={
                                          sec.status === "ACTIVE"
                                            ? `Archive Section ${sec.name}`
                                            : `Restore Section ${sec.name}`
                                        }
                                        onClick={() =>
                                          runMutation(
                                            {
                                              action: "UPDATE_SECTION",
                                              sectionId: sec.id,
                                              status:
                                                sec.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                                            },
                                            `Section ${sec.name} ${
                                              sec.status === "ACTIVE" ? "archived" : "restored"
                                            }.`,
                                          )
                                        }
                                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>

                              {isEditing && permissions.canWrite && (
                                <tr className="bg-[#F7F4FF]/80 dark:bg-[#1B183E]/70">
                                  <td colSpan={7} className="px-4 py-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <input
                                        type="text"
                                        value={editSectionTeacher}
                                        onChange={(e) => setEditSectionTeacher(e.target.value)}
                                        placeholder="Class Teacher Name"
                                        aria-label={`Edit teacher for Section ${sec.name}`}
                                        className={`${CONTROL_INPUT} flex-1 min-w-[160px]`}
                                      />
                                      <input
                                        type="text"
                                        value={editSectionRoom}
                                        onChange={(e) => setEditSectionRoom(e.target.value)}
                                        placeholder="Room (e.g., 204)"
                                        aria-label={`Edit room for Section ${sec.name}`}
                                        className={`${CONTROL_INPUT} w-32`}
                                      />
                                      <input
                                        type="number"
                                        min={1}
                                        max={200}
                                        value={editSectionCapacity}
                                        onChange={(e) =>
                                          setEditSectionCapacity(Number(e.target.value) || 40)
                                        }
                                        aria-label={`Edit capacity for Section ${sec.name}`}
                                        className={`${CONTROL_INPUT} w-24`}
                                      />
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={async () => {
                                          await runMutation(
                                            {
                                              action: "UPDATE_SECTION",
                                              sectionId: sec.id,
                                              classTeacherName: editSectionTeacher.trim() || null,
                                              roomNumber: editSectionRoom.trim() || null,
                                              capacity: editSectionCapacity,
                                            },
                                            `Updated Section ${sec.name}.`,
                                          );
                                          setEditingSectionId(null);
                                        }}
                                        className="rounded-[10px] bg-[#663CF6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSectionId(null)}
                                        className="rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#4D5072] dark:border-[#313761] dark:bg-[#141731] dark:text-[#9DA6CC] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    )}
                  </table>

                  {filteredClassSections.length === 0 && (
                    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4EEFF] text-[#7C5CFC] dark:bg-[#251D4A] dark:text-[#A78BFA]">
                        <Layers className="h-7 w-7" />
                      </div>
                      <p className="mt-3 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        No sections matched
                      </p>
                      <p className="mt-1 max-w-sm text-xs text-[#64688D] dark:text-[#9DA6CC]">
                        Add a section or adjust your search/filters for{" "}
                        {activeClass?.name ?? "this class"}.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sub-Tab 2: Teachers Assigned to Selected Class */}
            {sectionsSubTab === "teachers" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
                    Class &amp; Subject Teachers &mdash; {activeClass?.name ?? "Class"}
                  </h3>
                  <Link
                    href={`/${encodeURIComponent(snapshot.schoolSlug)}/teachers`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#663CF6] hover:underline dark:text-[#C4B5FD]"
                  >
                    <span>Open Teachers Directory</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {/* Class Teachers Grid */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[#64688D] dark:text-[#9DA6CC]">
                    Section Class Teachers ({activeClass?.sections.length ?? 0})
                  </p>
                  {!activeClass || activeClass.sections.length === 0 ? (
                    <p className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 text-xs text-[#64688D] dark:border-[#272B4D] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                      No sections configured for this class yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeClass.sections.map((sec) => (
                        <div
                          key={sec.id}
                          className="flex items-center justify-between gap-3 rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-3.5 dark:border-[#272B4D] dark:bg-[#10142C]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EDE7FF] text-xs font-extrabold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#D9CEFF]">
                              {sec.classTeacherName ? getInitials(sec.classTeacherName) : "?"}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#08093B] truncate dark:text-[#F3F5FF]">
                                {sec.classTeacherName || "Class Teacher Unassigned"}
                              </p>
                              <p className="text-[11px] text-[#64688D] dark:text-[#9DA6CC]">
                                Section {sec.name} &middot; {sec.students.length}/{sec.capacity}{" "}
                                students
                              </p>
                            </div>
                          </div>
                          {permissions.canWrite && (
                            <button
                              type="button"
                              onClick={() => {
                                setSectionsSubTab("sections");
                                setEditingSectionId(sec.id);
                                setEditSectionTeacher(sec.classTeacherName ?? "");
                                setEditSectionCapacity(sec.capacity);
                                setEditSectionRoom(sec.roomNumber ?? "");
                              }}
                              className="rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B2EDB] hover:border-[#663CF6] dark:border-[#313761] dark:bg-[#141731] dark:text-[#CBB8FF] cursor-pointer"
                            >
                              Assign
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Subject Teachers List */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[#64688D] dark:text-[#9DA6CC]">
                    Subject Teachers ({activeClass?.subjects.length ?? 0})
                  </p>
                  {!activeClass || activeClass.subjects.length === 0 ? (
                    <p className="rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 text-xs text-[#64688D] dark:border-[#272B4D] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                      No subjects mapped to {activeClass?.name ?? "this class"} yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeClass.subjects.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-3 rounded-[14px] border border-[#DFE3F5] bg-[#FAF9FF] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
                        >
                          <div>
                            <p className="font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                              {sub.subjectName}{" "}
                              <span className="font-mono text-[10px] text-[#663CF6] dark:text-[#C4B5FD]">
                                ({sub.subjectCode})
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64688D] dark:text-[#9DA6CC]">
                              {sub.teacherName || "Subject Teacher TBD"} &middot;{" "}
                              {sub.weeklyPeriods} periods/wk
                            </p>
                          </div>
                          <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                            {sub.subjectCategory}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ACADEMIC YEARS (2-Panel Master-Detail) */}
      {section === "years" && (
        <>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Academic Years List */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-5 space-y-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#08093B] dark:text-[#F3F5FF]" />
                <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  Academic Years
                </h2>
              </div>
              {permissions.canManageSettings && (
                <button
                  type="button"
                  onClick={() => setShowAddSessionForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-[12px] border border-[#C7BDF8] bg-white px-3 py-1.5 text-xs font-bold text-[#4F27E8] shadow-xs transition hover:border-[#663CF6] hover:bg-[#F5F1FE] dark:border-[#4B3F8F] dark:bg-[#191D3D] dark:text-[#CBB8FF] dark:hover:border-[#8B5CF6] dark:hover:bg-[#252052] cursor-pointer"
                >
                  {showAddSessionForm ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Academic Year</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {showAddSessionForm && permissions.canManageSettings && (
              <div className="rounded-[16px] border border-[#D8C8FF] bg-[#F7F4FF]/90 p-3 space-y-2.5 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90">
                <p className="text-[11px] font-extrabold text-[#4F27E8] dark:text-[#CBB8FF]">
                  Create Academic Session
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSessionName}
                    onChange={(e) => setNewSessionName(e.target.value)}
                    placeholder="2027-2028"
                    aria-label="New academic year name"
                    className={`${CONTROL_INPUT} flex-1 min-w-0`}
                  />
                  <select
                    aria-label="New academic year status"
                    value={newSessionStatus}
                    onChange={(e) =>
                      setNewSessionStatus(e.target.value as typeof newSessionStatus)
                    }
                    className={CONTROL_INPUT}
                  >
                    <option value="UPCOMING">Upcoming</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ARCHIVED">Completed</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={newSessionStartDate}
                    onChange={(e) => setNewSessionStartDate(e.target.value)}
                    aria-label="Start date"
                    className={CONTROL_INPUT}
                  />
                  <input
                    type="date"
                    value={newSessionEndDate}
                    onChange={(e) => setNewSessionEndDate(e.target.value)}
                    aria-label="End date"
                    className={CONTROL_INPUT}
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !newSessionName.trim()}
                  onClick={async () => {
                    const cleanYear = newSessionName.trim();
                    await runMutation(
                      {
                        action: "CREATE_SESSION",
                        name: cleanYear,
                        startDate: newSessionStartDate || null,
                        endDate: newSessionEndDate || null,
                        isCurrent: false,
                        status: newSessionStatus,
                      },
                      `Session "${cleanYear}" added.`,
                    );
                    setNewSessionName("");
                    setNewSessionStartDate("");
                    setNewSessionEndDate("");
                    setShowAddSessionForm(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Session</span>
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C] dark:text-[#7C83AA]" />
              <input
                type="search"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Search academic year..."
                className={`${CONTROL_INPUT} w-full pl-8`}
              />
            </div>

            {filteredSessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64688D] dark:text-[#9DA6CC]">
                No academic years match &ldquo;{sessionSearch}&rdquo;.
              </p>
            ) : (
              <div className="space-y-2 max-h-[480px] overflow-y-auto pr-0.5">
                {filteredSessions.map((s) => {
                  const isSel = activeSession?.id === s.id;
                  const badgeLabel = s.isCurrent
                    ? "Current"
                    : s.status === "ARCHIVED"
                      ? "Completed"
                      : s.status === "UPCOMING"
                        ? "Upcoming"
                        : "Active";
                  const badgeClass = s.isCurrent
                    ? "bg-[#E5DBFF] text-[#5B2EDB] dark:bg-[#35296E] dark:text-[#D9CEFF]"
                    : s.status === "ARCHIVED" || s.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300";

                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 rounded-[14px] border px-3 py-2.5 transition ${
                        isSel
                          ? "border-[#D5C7FE] bg-[#F4EEFF] shadow-[0_2px_10px_rgba(102,60,246,0.08)] dark:border-[#5D45B8] dark:bg-[#221B4B]"
                          : "border-[#EEF1FA] bg-white/80 hover:border-[#D5C7FE] hover:bg-[#FAF8FE] dark:border-[#232746] dark:bg-[#10142C] dark:hover:border-[#4B3F8F] dark:hover:bg-[#1A1E3D]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSessionId(s.id);
                          if (s.name !== snapshot.activeAcademicYear) {
                            void handleSessionChange(s.name);
                          }
                        }}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Calendar
                            className={`h-4 w-4 shrink-0 ${
                              isSel
                                ? "text-[#663CF6] dark:text-[#C4B5FD]"
                                : "text-[#64688D] dark:text-[#9DA6CC]"
                            }`}
                          />
                          <span
                            className={`truncate text-xs font-extrabold ${
                              isSel
                                ? "text-[#5B2EDB] dark:text-[#E2D9FF]"
                                : "text-[#1B1D45] dark:text-[#DCE1F9]"
                            }`}
                          >
                            {s.name}
                          </span>
                        </span>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
                        >
                          {badgeLabel}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Inspect ${s.name} dates`}
                        onClick={() => {
                          setSelectedSessionId(s.id);
                          setYearsSubTab("dates");
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#76799C] hover:bg-white/80 hover:text-[#663CF6] dark:text-[#9DA6CC] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Selected Academic Year Details & Configuration */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-8 p-5 sm:p-6 space-y-4`}>
            {/* Top Year Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                  <Calendar className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {activeSession?.name ?? snapshot.activeAcademicYear}
                    </h2>
                    {activeSession?.isCurrent ? (
                      <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        Current Year
                      </span>
                    ) : activeSession ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#4D5072] dark:bg-[#1F2445] dark:text-[#9DA6CC]">
                        {activeSession.status}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs font-medium text-[#64688D] dark:text-[#9DA6CC]">
                    Academic Year Details &amp; Configuration
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setYearsSubTab("dates")}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs font-bold text-[#1B1D45] shadow-xs transition hover:border-[#663CF6] hover:text-[#663CF6] dark:border-[#313761] dark:bg-[#191D3D] dark:text-[#DCE1F9] dark:hover:border-[#8B5CF6] dark:hover:text-[#CBB8FF] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Year</span>
                </button>
                <button
                  type="button"
                  aria-label="View promotion rules"
                  onClick={() => setYearsSubTab("promotion")}
                  className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#D6DBF0] bg-white text-[#4D5072] shadow-xs transition hover:border-[#663CF6] hover:text-[#663CF6] dark:border-[#313761] dark:bg-[#191D3D] dark:text-[#9DA6CC] dark:hover:border-[#8B5CF6] cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sub-Tabs: Overview | Terms | Date Configuration | Promotion Rules */}
            <div
              className="flex flex-wrap items-center gap-5 border-b border-[#DFE3F5] dark:border-[#232746]"
              role="tablist"
              aria-label="Academic year configuration sections"
            >
              {(
                [
                  { id: "overview", label: "Overview", icon: LayoutGrid },
                  { id: "terms", label: "Terms", icon: Calendar },
                  { id: "dates", label: "Date Configuration", icon: CalendarRange },
                  { id: "promotion", label: "Promotion Rules", icon: ArrowLeftRight },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = yearsSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setYearsSubTab(tab.id)}
                    className={`inline-flex items-center gap-2 border-b-2 pb-2.5 -mb-px text-xs font-extrabold transition cursor-pointer ${
                      isActive
                        ? "border-[#663CF6] text-[#5B2EDB] dark:border-[#8B5CF6] dark:text-[#CBB8FF]"
                        : "border-transparent text-[#64688D] hover:text-[#1B1D45] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sub-Tab 1: Overview */}
            {yearsSubTab === "overview" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left Card: Year Information */}
                <div className="lg:col-span-6 rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-[#08093B] dark:text-[#F3F5FF]" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      Year Information
                    </h3>
                  </div>

                  <dl className="divide-y divide-[#EEF1FA] text-xs dark:divide-[#232746]">
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#64688D] dark:text-[#9DA6CC]">
                        Academic Year
                      </dt>
                      <dd className="font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {activeSession?.name ?? snapshot.activeAcademicYear}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#64688D] dark:text-[#9DA6CC]">Status</dt>
                      <dd>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            activeSession?.isCurrent
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-[#EDE7FF] text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                          }`}
                        >
                          {activeSession?.isCurrent
                            ? "Current"
                            : activeSession?.status ?? "ACTIVE"}
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#64688D] dark:text-[#9DA6CC]">Start Date</dt>
                      <dd className="inline-flex items-center gap-1.5 font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                        <Calendar className="h-3.5 w-3.5 text-[#64688D] dark:text-[#9DA6CC]" />
                        <span>{formatSessionDate(activeSession?.startDate)}</span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#64688D] dark:text-[#9DA6CC]">End Date</dt>
                      <dd className="inline-flex items-center gap-1.5 font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                        <Calendar className="h-3.5 w-3.5 text-[#64688D] dark:text-[#9DA6CC]" />
                        <span>{formatSessionDate(activeSession?.endDate)}</span>
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4 pt-2.5">
                      <dt className="font-medium text-[#64688D] dark:text-[#9DA6CC] shrink-0">
                        Description
                      </dt>
                      <dd className="text-right font-medium text-[#1B1D45] dark:text-[#DCE1F9]">
                        Main academic session for{" "}
                        {activeSession?.name ?? snapshot.activeAcademicYear}.
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Right Column: Year Summary + Year Settings */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-[#08093B] dark:text-[#F3F5FF]" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        Year Summary
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-3 rounded-[14px] border border-[#DDD6FE] bg-gradient-to-br from-[#F7F4FF] to-[#EFEAFF] p-3 dark:border-[#372D6B] dark:from-[#1B183E] dark:to-[#221A4A]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#663CF6] dark:bg-[#2B225B] dark:text-[#CBB8FF]">
                          <GraduationCap className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#08093B] dark:text-[#F3F5FF]">
                            {snapshot.kpis.totalClasses}
                          </p>
                          <p className="text-[11px] font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                            Classes
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-[#FDE68A] bg-gradient-to-br from-[#FFFDF3] to-[#FEF3C7]/80 p-3 dark:border-amber-900/70 dark:from-[#241E14] dark:to-[#2B2316]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                          <Layers className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#08093B] dark:text-[#F3F5FF]">
                            {snapshot.kpis.totalSections}
                          </p>
                          <p className="text-[11px] font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                            Sections
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-[#BAE6FD] bg-gradient-to-br from-[#F2FAFF] to-[#E0F2FE]/80 p-3 dark:border-[#1E476E] dark:from-[#11223E] dark:to-[#122949]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                          <BookOpen className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#08093B] dark:text-[#F3F5FF]">
                            {snapshot.kpis.totalSubjects}
                          </p>
                          <p className="text-[11px] font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                            Subjects
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-emerald-200 bg-gradient-to-br from-[#F2FDF7] to-[#DCFCE7]/80 p-3 dark:border-emerald-900/70 dark:from-[#0F262B] dark:to-[#102E30]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <Users className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#08093B] dark:text-[#F3F5FF]">
                            {snapshot.kpis.totalStudents}
                          </p>
                          <p className="text-[11px] font-semibold text-[#64688D] dark:text-[#9DA6CC]">
                            Students
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Year Settings Card */}
                  <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                    <div className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-[#08093B] dark:text-[#F3F5FF]" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        Year Settings
                      </h3>
                    </div>

                    <div className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
                      <div className="flex items-center justify-between gap-3 py-2.5">
                        <span className="text-xs font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                          Set as Current Academic Year
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(activeSession?.isCurrent)}
                          aria-label="Set as Current Academic Year"
                          disabled={
                            busy ||
                            !permissions.canManageSettings ||
                            !activeSession ||
                            activeSession.isCurrent
                          }
                          onClick={() => {
                            if (activeSession && !activeSession.isCurrent) {
                              void runMutation(
                                { action: "SET_CURRENT_SESSION", sessionId: activeSession.id },
                                `${activeSession.name} set as active academic year.`,
                              );
                            }
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition cursor-pointer disabled:cursor-default ${
                            activeSession?.isCurrent
                              ? "border-[#663CF6] bg-[#663CF6] dark:border-[#7C5CFF] dark:bg-[#7C5CFF]"
                              : "border-[#CAD0EB] bg-[#E8ECF8] dark:border-[#343B6B] dark:bg-[#1E2244]"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                              activeSession?.isCurrent ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2.5">
                        <span className="text-xs font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                          Allow New Admissions in this Year
                        </span>
                        {(() => {
                          const sId = activeSession?.id ?? "default";
                          const isAllowed =
                            allowAdmissionsBySession[sId] ??
                            activeSession?.status !== "ARCHIVED";
                          return (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isAllowed}
                              aria-label="Allow New Admissions in this Year"
                              disabled={!permissions.canManageSettings}
                              onClick={() => {
                                const next = !isAllowed;
                                setAllowAdmissionsBySession((prev) => ({
                                  ...prev,
                                  [sId]: next,
                                }));
                                notify(
                                  "ok",
                                  next
                                    ? `New admissions enabled for ${activeSession?.name ?? snapshot.activeAcademicYear}.`
                                    : `New admissions paused for ${activeSession?.name ?? snapshot.activeAcademicYear}.`,
                                );
                              }}
                              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition cursor-pointer disabled:opacity-60 ${
                                isAllowed
                                  ? "border-[#663CF6] bg-[#663CF6] dark:border-[#7C5CFF] dark:bg-[#7C5CFF]"
                                  : "border-[#CAD0EB] bg-[#E8ECF8] dark:border-[#343B6B] dark:bg-[#1E2244]"
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                                  isAllowed ? "translate-x-6" : "translate-x-1"
                                }`}
                              />
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-Tab 2: Terms */}
            {yearsSubTab === "terms" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  {
                    name: "Term 1 (First Half)",
                    window: `${formatSessionDate(activeSession?.startDate)} — Mid-Session`,
                    status: activeSession?.isCurrent ? "Active" : activeSession?.status ?? "Planned",
                  },
                  {
                    name: "Term 2 (Annual Assessment)",
                    window: `Mid-Session — ${formatSessionDate(activeSession?.endDate)}`,
                    status: activeSession?.status === "ARCHIVED" ? "Completed" : "Scheduled",
                  },
                ].map((term) => (
                  <div
                    key={term.name}
                    className="rounded-[16px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 space-y-2 dark:border-[#272B4D] dark:bg-[#10142C]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {term.name}
                      </p>
                      <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B2EDB] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {term.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#64688D] dark:text-[#9DA6CC]">
                      {term.window}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Sub-Tab 3: Date Configuration */}
            {yearsSubTab === "dates" && (
              <div className="rounded-[16px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 sm:p-5 space-y-4 dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      Session Calendar &amp; Boundaries ({activeSession?.name ?? snapshot.activeAcademicYear})
                    </h3>
                    <p className="text-[11px] text-[#64688D] dark:text-[#9DA6CC]">
                      Historical academic years preserve past enrollments, classes, and fee ledgers safely.
                    </p>
                  </div>
                  {permissions.canManageSettings && (
                    <button
                      type="button"
                      onClick={() => setShowAddSessionForm(true)}
                      className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#663CF6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>New Academic Session</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-[14px] border border-[#DFE3F5] bg-white p-3.5 dark:border-[#272B4D] dark:bg-[#141731]">
                    <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                      Start Date
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {formatSessionDate(activeSession?.startDate)}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#DFE3F5] bg-white p-3.5 dark:border-[#272B4D] dark:bg-[#141731]">
                    <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                      End Date
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {formatSessionDate(activeSession?.endDate)}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#DFE3F5] bg-white p-3.5 dark:border-[#272B4D] dark:bg-[#141731]">
                    <p className="text-[10px] font-bold uppercase text-[#64688D] dark:text-[#9DA6CC]">
                      Session Status
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {activeSession?.isCurrent ? "Current Default" : activeSession?.status ?? "ACTIVE"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-Tab 4: Promotion Rules */}
            {yearsSubTab === "promotion" && (
              <div className="rounded-[16px] border border-[#DFE3F5] bg-[#FAF9FF] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 dark:border-[#272B4D] dark:bg-[#10142C]">
                <div className="space-y-1 max-w-lg">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                    Student Promotion &amp; Session Rollover Rules
                  </h3>
                  <p className="text-xs text-[#64688D] dark:text-[#9DA6CC]">
                    Configure automatic grade advancement, retention rules, and section rollover
                    from {activeSession?.name ?? snapshot.activeAcademicYear} into the next academic year.
                  </p>
                </div>
                <Link
                  href={`/${encodeURIComponent(snapshot.schoolSlug)}/students/promotion`}
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#663CF6] to-[#7C5CFC] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_16px_rgba(102,60,246,0.28)] hover:brightness-105"
                >
                  <span>Open Promotion Engine</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className="mt-5">
          <AcademicTermsPanel
            academicYear={snapshot.activeAcademicYear}
            terms={snapshot.terms ?? []}
            canManageSettings={permissions.canManageSettings}
            busy={busy}
            onMutate={runMutation}
          />
        </div>
        </>
      )}

      {/* TAB 5: SUBJECTS & GROUPS */}
      {section === "subjects" && (
        <AcademicSubjectsGroupsHub
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          defaultAddOpen={quickOpenSubjectAdd}
          onMutate={runMutation}
        />
      )}

      {/* TAB 6: TEACHER ASSIGNMENTS */}
      {section === "assignments" && (
        <AcademicTeacherAssignmentsPanel
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          onMutate={runMutation}
        />
      )}

      {/* TAB 7: BASIC TIMETABLE CREATION & PUBLICATION */}
      {section === "timetable" && (
        <AcademicTimetablePanel
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          canManageSettings={permissions.canManageSettings}
          busy={busy}
          onMutate={runMutation}
        />
      )}

      {/* TAB 8: ACADEMIC CALENDAR, WORKING DAYS & HOLIDAYS */}
      {section === "calendar" && (
        <AcademicCalendarEventsPanel
          snapshot={snapshot}
          canManageSettings={permissions.canManageSettings}
          canWrite={permissions.canWrite}
          busy={busy}
          sharedEvents={calendarEvents}
          sharedLoadingEvents={loadingCalendarEvents}
          onSharedEventsChange={setCalendarEvents}
          defaultEventType={calendarDefaultEventType}
          focusMode="calendar"
          onMutateStructure={runMutation}
        />
      )}

      {/* TAB 9: SCHOOL EVENTS & AUDIENCE VISIBILITY */}
      {section === "events" && (
        <AcademicCalendarEventsPanel
          snapshot={snapshot}
          canManageSettings={permissions.canManageSettings}
          canWrite={permissions.canWrite}
          busy={busy}
          sharedEvents={calendarEvents}
          sharedLoadingEvents={loadingCalendarEvents}
          onSharedEventsChange={setCalendarEvents}
          defaultEventType={calendarDefaultEventType}
          focusMode="events"
          onMutateStructure={runMutation}
        />
      )}
    </div>
  );
}
