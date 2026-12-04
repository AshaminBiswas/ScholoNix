"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Check,
  Flag,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_EVENT_CATEGORIES,
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  EVENT_SUB_TYPES,
  EVENT_SUB_TYPE_LABELS,
  computeExamScheduleStatus,
  formatAcademicDateSpan,
  formatCalendarApplicableLabel,
  inferEventCategoryName,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
  type EventCategoryItem,
  type EventSubType,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";
import { CALENDAR_INPUT_CLS, CalendarToggleSwitch } from "./calendar-tab-primitives";

const CATEGORY_COLOR_PILL: Record<EventCategoryItem["color"], string> = {
  violet: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const EVENT_LIFECYCLE_STYLE: Record<
  "ONGOING" | "UPCOMING" | "PLANNED" | "COMPLETED",
  { label: string; cls: string }
> = {
  COMPLETED: {
    label: "Completed",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  UPCOMING: {
    label: "Upcoming",
    cls: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  },
  ONGOING: {
    label: "Ongoing",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  PLANNED: {
    label: "Planned",
    cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
};

export function EventsActivitiesTab({
  snapshot,
  canManageSettings,
  canWrite,
  busy,
  events,
  workingWeekdays,
  alternateSaturdaysOff,
  periodsPerDay,
  onEventsChange,
  onMutateStructure,
  todayIso,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  canWrite: boolean;
  busy: boolean;
  events: Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>;
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  onEventsChange: React.Dispatch<React.SetStateAction<SchoolCalendarEventRecord[]>>;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
  todayIso: string;
}) {
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = useMemo(
    () => ({
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(initialCfg.extended ?? {}),
    }),
    [initialCfg.extended],
  );

  // Categories State
  const [categories, setCategories] = useState<EventCategoryItem[]>(
    ext.eventCategories && ext.eventCategories.length > 0
      ? ext.eventCategories
      : DEFAULT_EVENT_CATEGORIES,
  );

  const activeCategoryOptions = useMemo(
    () => categories.filter((c) => c.status === "ACTIVE"),
    [categories],
  );

  const classOptions = useMemo(
    () =>
      (snapshot.classes ?? [])
        .filter((c) => !c.academicYear || c.academicYear === snapshot.activeAcademicYear)
        .map((c) => c.name),
    [snapshot.classes, snapshot.activeAcademicYear],
  );

  // Add / Edit Event Form State
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventName, setEventName] = useState("");
  const [selectedCategoryName, setSelectedCategoryName] = useState(
    activeCategoryOptions[0]?.name ?? "Academic",
  );
  const [eventSubType, setEventSubType] = useState<EventSubType>("SCHOOL_EVENT");
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [appAllClasses, setAppAllClasses] = useState(true);
  const [appStudents, setAppStudents] = useState(true);
  const [appTeachers, setAppTeachers] = useState(false);
  const [appParents, setAppParents] = useState(true);
  const [appStaff, setAppStaff] = useState(false);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [venue, setVenue] = useState("");
  const [description, setDescription] = useState("");
  const [formBusy, setFormBusy] = useState(false);

  // List Filter / Search State
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "UPCOMING" | "ONGOING" | "PLANNED" | "COMPLETED"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Event Configuration (5 Switches)
  const [includeInCalendar, setIncludeInCalendar] = useState(
    ext.eventIncludeInCalendar ?? true,
  );
  const [notifyStakeholders, setNotifyStakeholders] = useState(
    ext.eventNotifyStakeholders ?? true,
  );
  const [allowClassWiseEvents, setAllowClassWiseEvents] = useState(
    ext.eventAllowClassWise ?? true,
  );
  const [lockAfterCompletion, setLockAfterCompletion] = useState(
    ext.eventLockAfterCompletion ?? false,
  );
  const [syncWithTimetable, setSyncWithTimetable] = useState(
    ext.eventSyncWithTimetable ?? true,
  );

  // Category Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catDescription, setCatDescription] = useState("");
  const [catColor, setCatColor] = useState<EventCategoryItem["color"]>("violet");
  const [catStatus, setCatStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  // Events belonging to Events & Activities (`ACADEMIC`, `PTM`, `ACTIVITY`)
  const activityEvents = useMemo(() => {
    return events
      .filter((ev) => ev.eventType !== "HOLIDAY" && ev.eventType !== "EXAM")
      .map((ev) => {
        const resolvedCat = inferEventCategoryName(ev, categories);
        const catObj =
          categories.find((c) => c.name.toLowerCase() === resolvedCat.toLowerCase()) ??
          null;
        const lifecycleStatus = computeExamScheduleStatus(
          ev.startDate,
          ev.endDate,
          todayIso,
        );
        return {
          ...ev,
          resolvedCategory: resolvedCat,
          categoryColor: catObj?.color ?? ("violet" as EventCategoryItem["color"]),
          lifecycleStatus,
        };
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, categories, todayIso]);

  const kpis = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    for (const ev of activityEvents) {
      if (ev.lifecycleStatus === "COMPLETED") completed += 1;
      else upcoming += 1;
    }
    const baseParticipants =
      snapshot.kpis.totalStudents + snapshot.kpis.totalLinkedGuardians ||
      activityEvents.length * 40;
    return {
      totalEvents: activityEvents.length,
      upcomingEvents: upcoming,
      completedEvents: completed,
      eventCategoriesCount: activeCategoryOptions.length,
      totalParticipants: activityEvents.length > 0 ? baseParticipants : 0,
    };
  }, [
    activityEvents,
    activeCategoryOptions.length,
    snapshot.kpis.totalStudents,
    snapshot.kpis.totalLinkedGuardians,
  ]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activityEvents.filter((ev) => {
      if (
        categoryFilter !== "ALL" &&
        ev.resolvedCategory.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && ev.lifecycleStatus !== statusFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.resolvedCategory} ${ev.venue ?? ""} ${ev.description ?? ""} ${formatCalendarApplicableLabel(ev)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activityEvents, categoryFilter, statusFilter, searchQuery]);

  const resetEventForm = () => {
    setEditingEventId(null);
    setEventName("");
    setSelectedCategoryName(activeCategoryOptions[0]?.name ?? "Academic");
    setEventSubType("SCHOOL_EVENT");
    setStartDate(todayIso);
    setEndDate(todayIso);
    setAppAllClasses(true);
    setAppStudents(true);
    setAppTeachers(false);
    setAppParents(true);
    setAppStaff(false);
    setSelectedClasses([]);
    setVenue("");
    setDescription("");
  };

  const loadEventForEdit = (
    ev: SchoolCalendarEventRecord & { resolvedCategory: string },
  ) => {
    setStatusNotice(null);
    setEditingEventId(ev.id);
    setEventName(ev.title);
    setSelectedCategoryName(ev.resolvedCategory);
    setEventSubType(
      ev.eventSubType ?? (ev.eventType === "ACTIVITY" ? "ACTIVITY" : "SCHOOL_EVENT"),
    );
    setStartDate(ev.startDate.slice(0, 10));
    setEndDate((ev.endDate || ev.startDate).slice(0, 10));

    const scope = ev.classScope?.trim();
    const isAll =
      !scope || scope.toLowerCase() === "all" || scope.toLowerCase() === "all classes";
    setAppAllClasses(isAll);
    setSelectedClasses(
      !isAll && scope
        ? scope
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean)
        : [],
    );

    const roles = ev.audienceRoles ?? ["ALL"];
    if (roles.includes("ALL")) {
      setAppStudents(true);
      setAppTeachers(true);
      setAppParents(true);
      setAppStaff(true);
    } else {
      setAppStudents(roles.includes("STUDENTS"));
      setAppTeachers(roles.includes("TEACHERS"));
      setAppParents(roles.includes("PARENTS"));
      setAppStaff(roles.includes("ADMIN_STAFF"));
    }

    setVenue(ev.venue ?? "");
    setDescription(ev.description ?? "");
  };

  const buildAudienceRoles = (): CalendarAudienceRole[] => {
    if (appAllClasses && appStudents && appTeachers && appParents && appStaff) {
      return ["ALL"];
    }
    const roles: CalendarAudienceRole[] = [];
    if (appStudents) roles.push("STUDENTS");
    if (appTeachers) roles.push("TEACHERS");
    if (appParents) roles.push("PARENTS");
    if (appStaff) roles.push("ADMIN_STAFF");
    if (roles.length === 0) {
      return notifyStakeholders ? ["STUDENTS", "TEACHERS", "PARENTS"] : ["ALL"];
    }
    return roles;
  };

  const resolveCalendarDbType = (): CalendarEventType => {
    if (eventSubType === "ACTIVITY" || eventSubType === "COMPETITION") {
      return "ACTIVITY";
    }
    const catLower = selectedCategoryName.toLowerCase();
    if (catLower.includes("sport") || catLower.includes("co-curricular")) {
      return "ACTIVITY";
    }
    if (appParents && !appStudents && !appTeachers) return "PTM";
    return "ACADEMIC";
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    if (!eventName.trim()) {
      setStatusNotice({ ok: false, text: "Event Name is required." });
      return;
    }
    if (endDate < startDate) {
      setStatusNotice({ ok: false, text: "End Date must be on or after Start Date." });
      return;
    }

    const classScope = appAllClasses
      ? "All Classes"
      : selectedClasses.length > 0
        ? selectedClasses.join(", ")
        : "All Classes";

    const payload = {
      title: eventName.trim(),
      eventType: resolveCalendarDbType(),
      startDate,
      endDate,
      isAllDay: true,
      startTime: null,
      endTime: null,
      venue: venue.trim() || null,
      classScope,
      description: description.trim() || null,
      eventCategory: selectedCategoryName || "Other",
      eventSubType,
      audienceRoles: buildAudienceRoles(),
    };

    setFormBusy(true);
    try {
      const isEditing = Boolean(editingEventId);
      const res = await fetch("/api/school/attendance/calendar", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEditing ? { ...payload, id: editingEventId } : payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice({
          ok: false,
          text: json?.error?.message || json?.error || "Unable to save event / activity.",
        });
        return;
      }

      const saved = json.event as SchoolCalendarEventRecord;
      onEventsChange((prev) => {
        const filtered = isEditing ? prev.filter((item) => item.id !== saved.id) : prev;
        return [...filtered, saved].sort((a, b) => a.startDate.localeCompare(b.startDate));
      });
      setStatusNotice({
        ok: true,
        text: isEditing
          ? `Updated event "${saved.title}".`
          : `Added event "${saved.title}" to Academic Calendar.`,
      });
      resetEventForm();
    } catch {
      setStatusNotice({ ok: false, text: "Network error while saving event." });
    } finally {
      setFormBusy(false);
    }
  };

  const handleDeleteEvent = async (id: string, title: string) => {
    setStatusNotice(null);
    const res = await fetch(
      `/api/school/attendance/calendar?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      onEventsChange((prev) => prev.filter((item) => item.id !== id));
      if (editingEventId === id) resetEventForm();
      setStatusNotice({ ok: true, text: `Removed event "${title}".` });
    }
  };

  const openAddCategoryModal = () => {
    setEditingCatId(null);
    setCatName("");
    setCatDescription("");
    setCatColor("violet");
    setCatStatus("ACTIVE");
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: EventCategoryItem) => {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatDescription(cat.description);
    setCatColor(cat.color);
    setCatStatus(cat.status);
    setCatModalOpen(true);
  };

  const persistWorkingConfig = async (
    nextCats: EventCategoryItem[],
    message: string,
  ) => {
    await onMutateStructure(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay,
        periodDurationMinutes: initialCfg.periodDurationMinutes,
        schoolStartTime: initialCfg.schoolStartTime,
        extended: {
          ...ext,
          advIntEvents: includeInCalendar,
          eventCategories: nextCats,
          eventIncludeInCalendar: includeInCalendar,
          eventNotifyStakeholders: notifyStakeholders,
          eventAllowClassWise: allowClassWiseEvents,
          eventLockAfterCompletion: lockAfterCompletion,
          eventSyncWithTimetable: syncWithTimetable,
        },
      },
      message,
    );
  };

  const handleSaveCategoryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const item: EventCategoryItem = {
      id: editingCatId ?? `cat-${Date.now().toString(36)}`,
      name: catName.trim(),
      description: catDescription.trim(),
      color: catColor,
      status: catStatus,
    };
    const nextCats = editingCatId
      ? categories.map((c) => (c.id === editingCatId ? item : c))
      : [...categories, item];
    setCategories(nextCats);
    setCatModalOpen(false);
    await persistWorkingConfig(
      nextCats,
      editingCatId
        ? `Updated event category "${item.name}".`
        : `Added event category "${item.name}".`,
    );
  };

  const handleDeleteCategory = async (cat: EventCategoryItem) => {
    if (categories.length <= 1) return;
    const nextCats = categories.filter((c) => c.id !== cat.id);
    setCategories(nextCats);
    await persistWorkingConfig(nextCats, `Removed category "${cat.name}".`);
  };

  const handleResetDefaults = () => {
    setCategories(DEFAULT_EVENT_CATEGORIES.map((c) => ({ ...c })));
    setIncludeInCalendar(true);
    setNotifyStakeholders(true);
    setAllowClassWiseEvents(true);
    setLockAfterCompletion(false);
    setSyncWithTimetable(true);
    setStatusNotice({
      ok: true,
      text: "Restored default Event Configuration & Categories (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    setCategories(
      ext.eventCategories && ext.eventCategories.length > 0
        ? ext.eventCategories
        : DEFAULT_EVENT_CATEGORIES,
    );
    setIncludeInCalendar(ext.eventIncludeInCalendar ?? true);
    setNotifyStakeholders(ext.eventNotifyStakeholders ?? true);
    setAllowClassWiseEvents(ext.eventAllowClassWise ?? true);
    setLockAfterCompletion(ext.eventLockAfterCompletion ?? false);
    setSyncWithTimetable(ext.eventSyncWithTimetable ?? true);
    resetEventForm();
    setStatusNotice(null);
  };

  const handleSaveAllChanges = async () => {
    setStatusNotice(null);
    await persistWorkingConfig(
      categories,
      "Event Configuration and Event Categories saved.",
    );
    setStatusNotice({
      ok: true,
      text: "Saved Event Configuration, Categories, and Academic Calendar sync settings.",
    });
  };

  return (
    <div className="space-y-4">
      {/* 5 Bespoke KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.totalEvents}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Flag className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.upcomingEvents}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Upcoming Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.completedEvents}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Completed Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.eventCategoriesCount}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Event Categories
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Star className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.totalParticipants}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Participants
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Add / Edit Event / Activity Card */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-5 space-y-3.5`}
          aria-label={editingEventId ? "Edit Event or Activity" : "Add Event or Activity"}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {editingEventId ? "Edit Event / Activity" : "Add Event / Activity"}
              </h2>
            </div>
            {editingEventId && (
              <span className="rounded-full bg-[#EFEAFF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                Editing
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmitEvent(e)} className="space-y-3">
            <div>
              <label
                htmlFor="ev-name-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Event Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="ev-name-input"
                type="text"
                required
                disabled={!canWrite || formBusy}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., Annual Sports Day"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ev-category-select"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Event Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="ev-category-select"
                disabled={!canWrite || formBusy}
                value={selectedCategoryName}
                onChange={(e) => setSelectedCategoryName(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              >
                {activeCategoryOptions.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Event Type <span className="text-rose-500">*</span>
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {EVENT_SUB_TYPES.map((st) => (
                  <label
                    key={st}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]"
                  >
                    <input
                      type="radio"
                      name="eventSubType"
                      checked={eventSubType === st}
                      disabled={!canWrite || formBusy}
                      onChange={() => setEventSubType(st)}
                      className="h-3.5 w-3.5 accent-[#5B35F5]"
                    />
                    <span>{EVENT_SUB_TYPE_LABELS[st]}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ev-start-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ev-start-date"
                  type="date"
                  required
                  disabled={!canWrite || formBusy}
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate < nextStart) setEndDate(nextStart);
                  }}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
              <div>
                <label
                  htmlFor="ev-end-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  End Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ev-end-date"
                  type="date"
                  required
                  disabled={!canWrite || formBusy}
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Applicable For <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appAllClasses}
                    disabled={!canWrite || formBusy || !allowClassWiseEvents}
                    onChange={(e) => setAppAllClasses(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>All Classes</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appStudents}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppStudents(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>Students</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appTeachers}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppTeachers(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>Teachers</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appParents}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppParents(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>Parents</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appStaff}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppStaff(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>Staff</span>
                </label>
              </div>

              {!appAllClasses && classOptions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2 dark:border-[#334155] dark:bg-[#0B1222]">
                  {classOptions.map((clsName) => {
                    const checked = selectedClasses.includes(clsName);
                    return (
                      <button
                        key={clsName}
                        type="button"
                        onClick={() =>
                          setSelectedClasses((prev) =>
                            prev.includes(clsName)
                              ? prev.filter((c) => c !== clsName)
                              : [...prev, clsName],
                          )
                        }
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                          checked
                            ? "bg-[#5B35F5] text-white"
                            : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {clsName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="ev-venue-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Venue
              </label>
              <input
                id="ev-venue-input"
                type="text"
                disabled={!canWrite || formBusy}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g., School Ground"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ev-description-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <div className="relative">
                <textarea
                  id="ev-description-input"
                  rows={3}
                  maxLength={250}
                  disabled={!canWrite || formBusy}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Annual inter-house sports competition."
                  className={`${CALENDAR_INPUT_CLS} resize-none pb-6`}
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {description.length} / 250
                </span>
              </div>
            </div>

            {canWrite && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={resetEventForm}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  disabled={formBusy || busy}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingEventId ? "Update Event" : "Add Event"}</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* RIGHT COLUMN: Events & Activities List + Configuration & Event Categories */}
        <div className="xl:col-span-8 space-y-4">
          {/* Events & Activities List Card */}
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-3`}
            aria-label="Events and Activities List"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Events &amp; Activities List
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter events by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter events by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as
                        | "ALL"
                        | "UPCOMING"
                        | "ONGOING"
                        | "PLANNED"
                        | "COMPLETED",
                    )
                  }
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Status</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ONGOING">Ongoing</option>
                  <option value="PLANNED">Planned</option>
                  <option value="COMPLETED">Completed</option>
                </select>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search events"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events..."
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white pr-2.5 pl-8 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                  <tr>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      #
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Event / Activity
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Category
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Date
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Applicable For
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Status
                    </th>
                    <th className="px-2.5 py-2.5 text-right font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                  {filteredEvents.map((ev, idx) => {
                    const stBadge = EVENT_LIFECYCLE_STYLE[ev.lifecycleStatus];
                    const catPillCls =
                      CATEGORY_COLOR_PILL[ev.categoryColor] ?? CATEGORY_COLOR_PILL.violet;
                    const eventLocked =
                      lockAfterCompletion && ev.lifecycleStatus === "COMPLETED";
                    return (
                      <tr
                        key={ev.id}
                        className="hover:bg-[#FAF8FF] dark:hover:bg-[#171B36]"
                      >
                        <td className="px-2.5 py-2.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          <div className="flex items-center gap-1.5">
                            <span>{ev.title}</span>
                            {eventLocked && (
                              <Lock
                                className="h-3 w-3 text-[#64748B] dark:text-[#94A3B8]"
                                aria-label="Locked after completion"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${catPillCls}`}
                          >
                            {ev.resolvedCategory}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {formatAcademicDateSpan(ev.startDate, ev.endDate)}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {formatCalendarApplicableLabel(ev)}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${stBadge.cls}`}
                          >
                            {stBadge.label}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right">
                          {canWrite && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={eventLocked || formBusy}
                                title={
                                  eventLocked
                                    ? "Completed event is locked"
                                    : `Edit event ${ev.title}`
                                }
                                aria-label={`Edit event ${ev.title}`}
                                onClick={() => loadEventForEdit(ev)}
                                className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#EFEAFF] disabled:opacity-40 cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={eventLocked || formBusy}
                                title={
                                  eventLocked
                                    ? "Completed event is locked"
                                    : `Delete event ${ev.title}`
                                }
                                aria-label={`Delete event ${ev.title}`}
                                onClick={() => void handleDeleteEvent(ev.id, ev.title)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredEvents.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No events or activities match the selected filters. Add an event using the form on the left.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Split: Event Configuration & Event Categories */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Event Configuration Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-5 p-4 sm:p-5 space-y-3`}
              aria-label="Event Configuration"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Event Configuration
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Include events in academic calendar
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ev-cfg-include-calendar"
                    checked={includeInCalendar}
                    disabled={!canManageSettings}
                    onChange={setIncludeInCalendar}
                    label="Include events in academic calendar"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Notify students, parents and teachers
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ev-cfg-notify"
                    checked={notifyStakeholders}
                    disabled={!canManageSettings}
                    onChange={setNotifyStakeholders}
                    label="Notify students, parents and teachers"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Allow class-wise events
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ev-cfg-class-wise"
                    checked={allowClassWiseEvents}
                    disabled={!canManageSettings}
                    onChange={setAllowClassWiseEvents}
                    label="Allow class-wise events"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Lock event after completion
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ev-cfg-lock-completed"
                    checked={lockAfterCompletion}
                    disabled={!canManageSettings}
                    onChange={setLockAfterCompletion}
                    label="Lock event after completion"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Sync with timetable (if required)
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ev-cfg-sync-timetable"
                    checked={syncWithTimetable}
                    disabled={!canManageSettings}
                    onChange={setSyncWithTimetable}
                    label="Sync with timetable (if required)"
                  />
                </div>
              </div>
            </section>

            {/* Event Categories CRUD Table Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-7 p-4 sm:p-5 space-y-3`}
              aria-label="Event Categories"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Event Categories
                  </h2>
                </div>
                {canManageSettings && (
                  <button
                    type="button"
                    onClick={openAddCategoryModal}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Category</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                  <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                    <tr>
                      <th className="px-2.5 py-2 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                        #
                      </th>
                      <th className="px-2.5 py-2 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                        Category Name
                      </th>
                      <th className="px-2.5 py-2 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                        Description
                      </th>
                      <th className="px-2.5 py-2 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                        Status
                      </th>
                      <th className="px-2.5 py-2 text-right font-extrabold text-[#475569] dark:text-[#94A3B8]">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                    {categories.map((cat, idx) => (
                      <tr key={cat.id}>
                        <td className="px-2.5 py-2 font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="px-2.5 py-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {cat.name}
                        </td>
                        <td className="px-2.5 py-2 font-medium text-[#475569] dark:text-[#94A3B8]">
                          {cat.description || "—"}
                        </td>
                        <td className="px-2.5 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              cat.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {cat.status === "ACTIVE" ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          {canManageSettings && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit category ${cat.name}`}
                                onClick={() => openEditCategoryModal(cat)}
                                className="rounded-lg p-1 text-[#5B35F5] hover:bg-[#EFEAFF] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={categories.length <= 1 || busy}
                                aria-label={`Delete category ${cat.name}`}
                                onClick={() => void handleDeleteCategory(cat)}
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            statusNotice.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <button
          type="button"
          disabled={!canManageSettings || busy}
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
          <span>Reset to Default</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleCancelChanges}
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#94A3B8] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            Cancel
          </button>
          {canManageSettings && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveAllChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Changes</span>
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Event Category Modal */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h3
                id="cat-modal-title"
                className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {editingCatId ? "Edit Event Category" : "Add Event Category"}
              </h3>
              <button
                type="button"
                aria-label="Close category modal"
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveCategoryModal(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="cat-modal-name"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Category Name
                </label>
                <input
                  id="cat-modal-name"
                  type="text"
                  required
                  placeholder="e.g. Cultural"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>

              <div>
                <label
                  htmlFor="cat-modal-desc"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Description
                </label>
                <input
                  id="cat-modal-desc"
                  type="text"
                  placeholder="Short description..."
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="cat-modal-color"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Badge Color
                  </label>
                  <select
                    id="cat-modal-color"
                    value={catColor}
                    onChange={(e) =>
                      setCatColor(e.target.value as EventCategoryItem["color"])
                    }
                    className={CALENDAR_INPUT_CLS}
                  >
                    <option value="violet">Violet</option>
                    <option value="amber">Amber</option>
                    <option value="emerald">Emerald</option>
                    <option value="sky">Sky Blue</option>
                    <option value="rose">Rose</option>
                    <option value="slate">Slate</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="cat-modal-status"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Status
                  </label>
                  <select
                    id="cat-modal-status"
                    value={catStatus}
                    onChange={(e) =>
                      setCatStatus(e.target.value as "ACTIVE" | "INACTIVE")
                    }
                    className={CALENDAR_INPUT_CLS}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingCatId ? "Update Category" : "Save Category"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
