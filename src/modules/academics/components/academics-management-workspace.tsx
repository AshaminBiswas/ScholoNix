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
import { AcademicClassesSectionsPanel } from "./academic-classes-sections-panel";
import {
  AcademicsOverviewDashboard,
  type AcademicQuickActionKey,
} from "./academics-overview-dashboard";
import {
  AcademicSubjectsGroupsHub,
  AcademicTeacherAssignmentsPanel,
} from "./academic-subjects-assignments-panels";

const CONTROL_INPUT =
  "rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#1E293B] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#1FA2FF]";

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

  // Quick action triggers into Classes & Sections
  const [showAddClassForm, setShowAddClassForm] = useState(false);

  // Quick inline creation states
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
    if (next !== "classes") {
      setShowAddClassForm(false);
    }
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
    sections: "Classes & Sections",
    timetable: "Timetable",
    calendar: "Academic Calendar",
    events: "School Events",
  };

  const isClassesSection = section === "classes" || section === "sections";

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
          className="flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
        >
          <Link
            href={`/${encodeURIComponent(snapshot.schoolSlug)}`}
            className="inline-flex items-center gap-1 hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]"
          >
            <Home className="h-3 w-3" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
          {section === "overview" ? (
            <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Academics</span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => switchSection("overview")}
                className="hover:text-[#7A38E5] cursor-pointer dark:hover:text-[#C4B5FD]"
              >
                Academics
              </button>
              <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {SECTION_BREADCRUMB_LABELS[section]}
              </span>
            </>
          )}
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#221A46] dark:text-[#C4B5FD]">
              {isClassesSection ? (
                <Layers className="h-5 w-5" aria-hidden="true" />
              ) : (
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                {isClassesSection ? "Classes & Sections" : "Academics"}
              </h1>
              {isClassesSection && (
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Create and manage classes, sections and class structure for the academic year.
                </p>
              )}
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2 self-start sm:self-auto rounded-xl border border-[#E2E8F0]/90 bg-white/95 px-3 py-1.5 shadow-2xs dark:border-[#334155] dark:bg-[#0F172A]/95">
            <Calendar
              className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5] shrink-0"
              aria-hidden="true"
            />
            <label
              htmlFor="academic-year-select"
              className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] whitespace-nowrap"
            >
              Academic Year:
            </label>
            <select
              id="academic-year-select"
              aria-label="Select academic year"
              value={snapshot.activeAcademicYear}
              onChange={(e) => handleSessionChange(e.target.value)}
              className="bg-transparent pr-1 text-xs font-extrabold text-[#0F172A] focus:outline-none cursor-pointer dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              {snapshot.sessions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                  {s.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </select>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7A38E5] dark:text-[#29D8F5]" />}
          </div>
        </div>
      </div>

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

      {/* Sub-mode switcher when viewing the legacy Academic Structure Tree */}
      {section === "explorer" && (
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "classes", label: "Classes & Sections" },
              { id: "explorer", label: "Academic Structure Tree" },
            ] as const
          ).map((modeBtn) => (
            <button
              key={modeBtn.id}
              type="button"
              onClick={() => switchSection(modeBtn.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                section === modeBtn.id
                  ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#1FA2FF] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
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
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Academic Structure
              </h2>
              <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                {filteredClasses.length}
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#64748B]" />
              <input
                type="search"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Filter class or subject..."
                className={`${CONTROL_INPUT} w-full pl-8`}
              />
            </div>

            {filteredClasses.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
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
                            ? "border-[#E4D8FD] bg-[#F6F2FF] shadow-[0_2px_10px_rgba(122, 56, 229,0.08)] dark:border-[#5D45B8] dark:bg-[#1D1538]"
                            : "border-transparent bg-transparent hover:border-[#E2E8F0] hover:bg-[#F6F2FF] dark:hover:border-[#1E293B] dark:hover:bg-[#1A1E3D]"
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={isExpanded ? `Collapse ${cls.name}` : `Expand ${cls.name}`}
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedClassIds((prev) => ({ ...prev, [cls.id]: !prev[cls.id] }))
                          }
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#64748B] hover:bg-white/80 hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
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
                              <FolderOpen className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]" />
                            ) : (
                              <Folder className="h-4 w-4 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                            )}
                            <span
                              className={`truncate text-xs font-extrabold ${
                                isSelected
                                  ? "text-[#4666E5] dark:text-[#E2D9FF]"
                                  : "text-[#1E293B] dark:text-[#E2E8F0]"
                              }`}
                            >
                              {cls.name}
                            </span>
                          </span>

                          <span
                            className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                              isSelected
                                ? "bg-[#E4D8FD] text-[#4666E5] dark:bg-[#35296E] dark:text-[#D9CEFF]"
                                : "bg-[#F7F9FC] text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]"
                            }`}
                          >
                            {cls.studentCount}
                          </span>
                        </button>
                      </div>

                      {isExpanded && cls.sections.length > 0 && (
                        <div className="ml-6 space-y-1 border-l border-[#E2E8F0] pl-2.5 dark:border-[#1E293B]">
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
                                    ? "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#2B225B] dark:text-[#E2D9FF]"
                                    : "text-[#475569] hover:bg-[#F6F2FF] hover:text-[#4666E5] dark:text-[#94A3B8] dark:hover:bg-[#1A1E3D] dark:hover:text-[#D9CEFF]"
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
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeClass ? `${activeClass.name} Overview` : "Class Overview"}
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Manage subjects, sections, students and guardians for{" "}
                  {activeClass?.name ?? "your selected class"}.
                </p>
              </div>

              {permissions.canWrite && activeClass && (
                <button
                  type="button"
                  onClick={() => setShowQuickAddSection((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E4D8FD] bg-white px-3.5 py-2 text-xs font-bold text-[#4666E5] shadow-xs transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#4C2C96] dark:bg-[#162036] dark:text-[#D8C8FE] dark:hover:border-[#1FA2FF] dark:hover:bg-[#252052] cursor-pointer"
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
              <div className="rounded-[16px] border border-[#E4D8FD] bg-[#F6F2FF]/90 p-3.5 dark:border-[#4C2C96] dark:bg-[#1D1538]/90">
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
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-60 cursor-pointer"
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
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 flex flex-col justify-between gap-3 min-h-[190px] dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Subjects ({activeClass?.subjects.length ?? 0})
                    </h3>
                  </div>
                  {permissions.canWrite && activeClass && activeClass.subjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowQuickAddSubject((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-[10px] bg-[#EFEAFF] px-2.5 py-1 text-[11px] font-bold text-[#4666E5] hover:bg-[#E4DCFF] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:hover:bg-[#312661] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{showQuickAddSubject ? "Close" : "Add Subject"}</span>
                    </button>
                  )}
                </div>

                {activeClass && activeClass.subjects.length === 0 && !showQuickAddSubject ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
                    <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      No subjects mapped to {activeClass.name} yet.
                    </p>
                    {permissions.canWrite && (
                      <button
                        type="button"
                        onClick={() => setShowQuickAddSubject(true)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-[12px] bg-[#EFEAFF] px-4 py-2 text-xs font-bold text-[#4666E5] transition hover:bg-[#E4DCFF] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:hover:bg-[#312661] cursor-pointer"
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
                        className="flex items-center justify-between gap-2 rounded-[14px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
                      >
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                            {sub.subjectName}{" "}
                            <span className="font-mono text-[10px] text-[#7A38E5] dark:text-[#C4B5FD]">
                              ({sub.subjectCode})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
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
                  <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2">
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
                          className="rounded-[12px] bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#4666E5] cursor-pointer"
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
                        className="rounded-[12px] bg-[#EFEAFF] px-3 py-2 text-xs font-bold text-[#4666E5] hover:bg-[#E4DCFF] disabled:opacity-50 dark:bg-[#1D1538] dark:text-[#D8C8FE] cursor-pointer"
                      >
                        Create &amp; Map
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Top-Right: Sections */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[190px] dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <h3 className="text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Sections ({activeClass?.sections.length ?? 0})
                  </h3>
                </div>

                {!activeClass || activeClass.sections.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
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
                              ? "border-[#7A38E5]/70 bg-white shadow-[0_4px_14px_rgba(122, 56, 229,0.08)] dark:border-[#1FA2FF] dark:bg-[#191D3E]"
                              : "border-[#E2E8F0] bg-white/80 hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0F172A]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              Section {sec.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#475569] truncate dark:text-[#94A3B8]">
                              {sec.classTeacherName || "Class Teacher Unassigned"}
                              {sec.roomNumber ? ` · Room ${sec.roomNumber}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {sec.students.length} / {sec.capacity}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom-Left: Students in Selected Section */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[220px] dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                      Students {activeSection ? `(${activeClass?.name} - ${activeSection.name})` : ""}
                    </h3>
                  </div>
                  <span className="inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] px-2 text-[11px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    {visibleStudents.length}
                  </span>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#64748B]" />
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search student or Adm No..."
                    className={`${CONTROL_INPUT} w-full pl-8`}
                  />
                </div>

                {visibleStudents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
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
                              ? "border-[#7A38E5]/70 bg-white shadow-[0_4px_14px_rgba(122, 56, 229,0.08)] dark:border-[#1FA2FF] dark:bg-[#191D3E]"
                              : "border-[#E2E8F0] bg-white/80 hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0F172A]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                                isSel
                                  ? "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#2F2566] dark:text-[#D9CEFF]"
                                  : "bg-[#F7F9FC] text-[#1E293B] dark:bg-[#162036] dark:text-[#E2E8F0]"
                              }`}
                            >
                              {getInitials(stu.studentName)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                                {stu.studentName}
                              </p>
                              <p className="text-[11px] font-medium text-[#475569] truncate dark:text-[#94A3B8]">
                                {stu.admissionNumber}
                                {stu.rollNumber ? ` · Roll #${stu.rollNumber}` : ""}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom-Right: Parents & Guardians */}
              <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 space-y-3 min-h-[220px] dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <h3 className="text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Parents &amp; Guardians
                    </h3>
                  </div>
                  {activeStudent && (
                    <Link
                      href={`/${encodeURIComponent(snapshot.schoolSlug)}/students/profile/${encodeURIComponent(activeStudent.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569] hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:text-[#C4B5FD]"
                    >
                      <span>Student 360&deg;</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>

                {!activeStudent ? (
                  <p className="py-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                    Select a student to inspect linked parents and guardians.
                  </p>
                ) : activeStudent.guardians.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                    No parents or guardians linked to {activeStudent.studentName} yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-0.5">
                    {activeStudent.guardians.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5 space-y-2.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/${encodeURIComponent(snapshot.schoolSlug)}/parents/${encodeURIComponent(g.id)}`}
                              className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-extrabold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                            >
                              <span className="truncate">{g.fullName}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </Link>
                            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                              {g.relation} {g.isPrimary ? "· Primary" : ""}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {g.portalStatus.replace("_", " ")}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                            {g.phone}
                          </span>
                          {g.email && (
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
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
                            <span className="rounded-lg bg-[#F6F2FF] px-2.5 py-1 text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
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
                          <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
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

      {/* TAB 2 & 3: CLASSES & SECTIONS MANAGEMENT */}
      {(section === "classes" || section === "sections") && (
        <AcademicClassesSectionsPanel
          key={section === "sections" ? "sections-mode" : "classes-mode"}
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          initialViewMode={section === "sections" ? "sections" : "classes"}
          defaultAddClassOpen={showAddClassForm}
          onMutate={runMutation}
          onNavigateSection={switchSection}
        />
      )}

      {/* TAB 4: ACADEMIC YEARS (2-Panel Master-Detail) */}
      {section === "years" && (
        <>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Academic Years List */}
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-5 space-y-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#0F172A] dark:text-[#F8FAFC]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Academic Years
                </h2>
              </div>
              {permissions.canManageSettings && (
                <button
                  type="button"
                  onClick={() => setShowAddSessionForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-[12px] border border-[#E4D8FD] bg-white px-3 py-1.5 text-xs font-bold text-[#4666E5] shadow-xs transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#4C2C96] dark:bg-[#162036] dark:text-[#D8C8FE] dark:hover:border-[#1FA2FF] dark:hover:bg-[#252052] cursor-pointer"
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
              <div className="rounded-[16px] border border-[#E4D8FD] bg-[#F6F2FF]/90 p-3 space-y-2.5 dark:border-[#4C2C96] dark:bg-[#1D1538]/90">
                <p className="text-[11px] font-extrabold text-[#4666E5] dark:text-[#D8C8FE]">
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
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Session</span>
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#64748B]" />
              <input
                type="search"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Search academic year..."
                className={`${CONTROL_INPUT} w-full pl-8`}
              />
            </div>

            {filteredSessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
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
                    ? "bg-[#E4D8FD] text-[#4666E5] dark:bg-[#35296E] dark:text-[#D9CEFF]"
                    : s.status === "ARCHIVED" || s.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300";

                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 rounded-[14px] border px-3 py-2.5 transition ${
                        isSel
                          ? "border-[#E4D8FD] bg-[#F6F2FF] shadow-[0_2px_10px_rgba(122, 56, 229,0.08)] dark:border-[#5D45B8] dark:bg-[#1D1538]"
                          : "border-[#F7F9FC] bg-white/80 hover:border-[#E4D8FD] hover:bg-[#F6F2FF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#4C2C96] dark:hover:bg-[#1A1E3D]"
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
                                ? "text-[#7A38E5] dark:text-[#C4B5FD]"
                                : "text-[#475569] dark:text-[#94A3B8]"
                            }`}
                          />
                          <span
                            className={`truncate text-xs font-extrabold ${
                              isSel
                                ? "text-[#4666E5] dark:text-[#E2D9FF]"
                                : "text-[#1E293B] dark:text-[#E2E8F0]"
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
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#64748B] hover:bg-white/80 hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#2B245C] dark:hover:text-[#C4B5FD] cursor-pointer"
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
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Calendar className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {activeSession?.name ?? snapshot.activeAcademicYear}
                    </h2>
                    {activeSession?.isCurrent ? (
                      <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        Current Year
                      </span>
                    ) : activeSession ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                        {activeSession.status}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Academic Year Details &amp; Configuration
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setYearsSubTab("dates")}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] shadow-xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] dark:hover:text-[#D8C8FE] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Year</span>
                </button>
                <button
                  type="button"
                  aria-label="View promotion rules"
                  onClick={() => setYearsSubTab("promotion")}
                  className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#E2E8F0] bg-white text-[#475569] shadow-xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#162036] dark:text-[#94A3B8] dark:hover:border-[#1FA2FF] cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sub-Tabs: Overview | Terms | Date Configuration | Promotion Rules */}
            <div
              className="flex flex-wrap items-center gap-5 border-b border-[#E2E8F0] dark:border-[#1E293B]"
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
                        ? "border-[#7A38E5] text-[#4666E5] dark:border-[#1FA2FF] dark:text-[#D8C8FE]"
                        : "border-transparent text-[#475569] hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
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
                <div className="lg:col-span-6 rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-[#0F172A] dark:text-[#F8FAFC]" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Year Information
                    </h3>
                  </div>

                  <dl className="divide-y divide-[#F7F9FC] text-xs dark:divide-[#1E293B]">
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#475569] dark:text-[#94A3B8]">
                        Academic Year
                      </dt>
                      <dd className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {activeSession?.name ?? snapshot.activeAcademicYear}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#475569] dark:text-[#94A3B8]">Status</dt>
                      <dd>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            activeSession?.isCurrent
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                          }`}
                        >
                          {activeSession?.isCurrent
                            ? "Current"
                            : activeSession?.status ?? "ACTIVE"}
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#475569] dark:text-[#94A3B8]">Start Date</dt>
                      <dd className="inline-flex items-center gap-1.5 font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        <Calendar className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
                        <span>{formatSessionDate(activeSession?.startDate)}</span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-medium text-[#475569] dark:text-[#94A3B8]">End Date</dt>
                      <dd className="inline-flex items-center gap-1.5 font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        <Calendar className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
                        <span>{formatSessionDate(activeSession?.endDate)}</span>
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4 pt-2.5">
                      <dt className="font-medium text-[#475569] dark:text-[#94A3B8] shrink-0">
                        Description
                      </dt>
                      <dd className="text-right font-medium text-[#1E293B] dark:text-[#E2E8F0]">
                        Main academic session for{" "}
                        {activeSession?.name ?? snapshot.activeAcademicYear}.
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Right Column: Year Summary + Year Settings */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-[#0F172A] dark:text-[#F8FAFC]" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Year Summary
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-3 rounded-[14px] border border-[#E4D8FD] bg-gradient-to-br from-[#F6F2FF] to-[#EFEAFF] p-3 dark:border-[#372D6B] dark:from-[#1D1538] dark:to-[#221A4A]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#7A38E5] dark:bg-[#2B225B] dark:text-[#D8C8FE]">
                          <GraduationCap className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                            {snapshot.kpis.totalClasses}
                          </p>
                          <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            Classes
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-[#FDE68A] bg-gradient-to-br from-[#FFFDF3] to-[#FEF3C7]/80 p-3 dark:border-amber-900/70 dark:from-[#241E14] dark:to-[#2B2316]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                          <Layers className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                            {snapshot.kpis.totalSections}
                          </p>
                          <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            Sections
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-[#CBEBFA] bg-gradient-to-br from-[#F2FAFF] to-[#EFFAFF]/80 p-3 dark:border-[#164E63] dark:from-[#11223E] dark:to-[#122949]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                          <BookOpen className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                            {snapshot.kpis.totalSubjects}
                          </p>
                          <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            Subjects
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[14px] border border-emerald-200 bg-gradient-to-br from-[#F2FDF7] to-[#DCFCE7]/80 p-3 dark:border-emerald-900/70 dark:from-[#0F262B] dark:to-[#102E30]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <Users className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-base font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                            {snapshot.kpis.totalStudents}
                          </p>
                          <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            Students
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Year Settings Card */}
                  <div className="rounded-[18px] border border-[#E3E7F7] bg-[#FCFCFF] p-4 sm:p-5 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <div className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-[#0F172A] dark:text-[#F8FAFC]" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Year Settings
                      </h3>
                    </div>

                    <div className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                      <div className="flex items-center justify-between gap-3 py-2.5">
                        <span className="text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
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
                              ? "border-[#7A38E5] bg-[#7A38E5] dark:border-[#8D54F0] dark:bg-[#8D54F0]"
                              : "border-[#CBD5E1] bg-[#E8ECF8] dark:border-[#334155] dark:bg-[#1E2244]"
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
                        <span className="text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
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
                                  ? "border-[#7A38E5] bg-[#7A38E5] dark:border-[#8D54F0] dark:bg-[#8D54F0]"
                                  : "border-[#CBD5E1] bg-[#E8ECF8] dark:border-[#334155] dark:bg-[#1E2244]"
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
                    className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 space-y-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {term.name}
                      </p>
                      <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {term.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      {term.window}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Sub-Tab 3: Date Configuration */}
            {yearsSubTab === "dates" && (
              <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 sm:p-5 space-y-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Session Calendar &amp; Boundaries ({activeSession?.name ?? snapshot.activeAcademicYear})
                    </h3>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Historical academic years preserve past enrollments, classes, and fee ledgers safely.
                    </p>
                  </div>
                  {permissions.canManageSettings && (
                    <button
                      type="button"
                      onClick={() => setShowAddSessionForm(true)}
                      className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4666E5] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>New Academic Session</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      Start Date
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatSessionDate(activeSession?.startDate)}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      End Date
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatSessionDate(activeSession?.endDate)}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      Session Status
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {activeSession?.isCurrent ? "Current Default" : activeSession?.status ?? "ACTIVE"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-Tab 4: Promotion Rules */}
            {yearsSubTab === "promotion" && (
              <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="space-y-1 max-w-lg">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Student Promotion &amp; Session Rollover Rules
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                    Configure automatic grade advancement, retention rules, and section rollover
                    from {activeSession?.name ?? snapshot.activeAcademicYear} into the next academic year.
                  </p>
                </div>
                <Link
                  href={`/${encodeURIComponent(snapshot.schoolSlug)}/students/promotion`}
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_16px_rgba(122, 56, 229,0.28)] hover:brightness-105"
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
