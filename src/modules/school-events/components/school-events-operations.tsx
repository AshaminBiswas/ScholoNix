"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Eye,
  Filter,
  Layers,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  formatEventCurrencyFromPaise,
  majorAmountToPaise,
  type SchoolEventAudienceRole,
  type SchoolEventCategoryColor,
  type SchoolEventCategoryRecord,
  type SchoolEventParticipantRecord,
  type SchoolEventRecord,
  type SchoolEventScheduleRecord,
  type SchoolEventsWorkspaceSnapshot,
  type SchoolEventStatusCode,
  type SchoolEventTypeCode,
} from "@/modules/school-events/types";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import { formatAcademicDateSpan } from "@/modules/academics/calendar-utils";
import {
  CATEGORY_COLOR_BADGE,
  EVENT_STATUS_BADGE,
  EVENTS_INPUT_CLS,
  EventsToggleSwitch,
} from "./school-events-primitives";

export type SchoolEventsMutator = (
  payload: SchoolEventMutationInput,
  successMessage: string,
) => Promise<boolean>;

interface EventFormDraft {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  eventType: SchoolEventTypeCode;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
  roomId: string;
  venueName: string;
  classScope: string;
  audienceRoles: SchoolEventAudienceRole[];
  organizerName: string;
  maxCapacity: string;
  expectedParticipants: string;
  budgetMajor: string;
  bannerTheme: string;
  isFeatured: boolean;
  syncToCalendar: boolean;
  status: SchoolEventStatusCode;
  description: string;
}

function createEmptyEventDraft(
  categories: SchoolEventCategoryRecord[],
  defaultSync: boolean,
): EventFormDraft {
  const firstCat = categories[0];
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: "",
    title: "",
    categoryId: firstCat?.id ?? "",
    categoryName: firstCat?.name ?? "General",
    eventType: "SCHOOL_EVENT",
    startDate: today,
    endDate: today,
    startTime: "09:00",
    endTime: "16:00",
    isAllDay: false,
    roomId: "",
    venueName: "",
    classScope: "All Classes",
    audienceRoles: ["ALL"],
    organizerName: "",
    maxCapacity: "",
    expectedParticipants: "100",
    budgetMajor: "0",
    bannerTheme: firstCat?.color ?? "violet",
    isFeatured: false,
    syncToCalendar: defaultSync,
    status: "UPCOMING",
    description: "",
  };
}

function eventToDraft(ev: SchoolEventRecord): EventFormDraft {
  return {
    id: ev.id,
    title: ev.title,
    categoryId: ev.categoryId ?? "",
    categoryName: ev.categoryName,
    eventType: ev.eventType,
    startDate: ev.startDate,
    endDate: ev.endDate,
    startTime: ev.startTime ?? "09:00",
    endTime: ev.endTime ?? "16:00",
    isAllDay: ev.isAllDay,
    roomId: ev.roomId ?? "",
    venueName: ev.venueName ?? "",
    classScope: ev.classScope ?? "All Classes",
    audienceRoles: ev.audienceRoles.length > 0 ? ev.audienceRoles : ["ALL"],
    organizerName: ev.organizerName ?? "",
    maxCapacity: ev.maxCapacity != null ? String(ev.maxCapacity) : "",
    expectedParticipants: String(ev.expectedParticipants ?? 0),
    budgetMajor: String(Math.round((ev.budgetPaise ?? 0) / 100)),
    bannerTheme: ev.bannerTheme || "violet",
    isFeatured: ev.isFeatured,
    syncToCalendar: ev.syncToCalendar,
    status: ev.status,
    description: ev.description ?? "",
  };
}

/* -------------------------------------------------------------------------- */
/* ALL EVENTS TAB                                                              */
/* -------------------------------------------------------------------------- */

export function SchoolEventsAllTab({
  snapshot,
  canWrite,
  busy,
  onCreateNew,
  onViewEvent,
  onEditEvent,
  onDeleteEvent,
  onManageParticipants,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onCreateNew: () => void;
  onViewEvent: (ev: SchoolEventRecord) => void;
  onEditEvent: (ev: SchoolEventRecord) => void;
  onDeleteEvent: (ev: SchoolEventRecord) => void;
  onManageParticipants: (eventId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.events.filter((ev) => {
      if (categoryFilter !== "ALL" && ev.categoryName !== categoryFilter) return false;
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && ev.eventType !== typeFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.venueName ?? "").toLowerCase().includes(q) ||
        ev.categoryName.toLowerCase().includes(q) ||
        (ev.organizerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [snapshot.events, search, categoryFilter, statusFilter, typeFilter]);

  const currency = snapshot.settings.defaultCurrency;

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="grid grid-cols-1 sm:grid-cols-4 lg:flex lg:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, venue, organizer..."
              className={`${EVENTS_INPUT_CLS} pl-10`}
            />
          </div>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={`${EVENTS_INPUT_CLS} !w-full sm:!w-auto shrink-0`}
          >
            <option value="ALL">All Categories</option>
            {snapshot.categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${EVENTS_INPUT_CLS} !w-full sm:!w-auto shrink-0`}
          >
            <option value="ALL">All Statuses</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="ONGOING">Ongoing</option>
            <option value="PLANNED">Planned</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`${EVENTS_INPUT_CLS} !w-full sm:!w-auto shrink-0`}
          >
            <option value="ALL">All Types</option>
            <option value="SCHOOL_EVENT">School Event</option>
            <option value="ACTIVITY">Activity</option>
            <option value="COMPETITION">Competition</option>
            <option value="WORKSHOP">Workshop</option>
            <option value="CELEBRATION">Celebration</option>
          </select>
        </div>

        {canWrite && (
          <button
            type="button"
            disabled={busy}
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Event
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            <Filter className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#A78BFA]" />
            Showing {filtered.length} of {snapshot.events.length} school events
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Event Name</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Date &amp; Time</th>
                <th className="py-2.5 pr-3">Venue</th>
                <th className="py-2.5 pr-3">Participants</th>
                <th className="py-2.5 pr-3">Budget</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No events match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ev, idx) => {
                  const statusCfg = EVENT_STATUS_BADGE[ev.status];
                  const catObj = snapshot.categories.find(
                    (c) => c.id === ev.categoryId || c.name === ev.categoryName,
                  );
                  const catColor = (catObj?.color ?? "violet") as SchoolEventCategoryColor;
                  const paxCount = Math.max(
                    ev.registeredParticipantsCount ?? 0,
                    ev.expectedParticipants ?? 0,
                  );

                  return (
                    <tr
                      key={ev.id}
                      className="transition hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                    >
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {ev.title}
                          </span>
                          {ev.isFeatured && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Featured
                            </span>
                          )}
                          {ev.syncToCalendar && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              Synced
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {ev.classScope || "All Classes"}
                          {ev.organizerName ? ` · Lead: ${ev.organizerName}` : ""}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CATEGORY_COLOR_BADGE[catColor]}`}
                        >
                          {ev.categoryName}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-[#334155] dark:text-[#CBD5E1]">
                        <div className="font-semibold">
                          {formatAcademicDateSpan(ev.startDate, ev.endDate)}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {ev.isAllDay
                            ? "All Day"
                            : ev.startTime && ev.endTime
                              ? `${ev.startTime} – ${ev.endTime}`
                              : "Full Day"}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        {ev.venueName || "TBD"}
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => onManageParticipants(ev.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2 py-1 font-bold text-[#0F172A] hover:bg-[#EFEAFF] hover:text-[#5B35F5] dark:bg-[#1E293B] dark:text-[#E2E8F0] dark:hover:bg-[#23194B] dark:hover:text-[#DDD6FE]"
                        >
                          <Users className="h-3 w-3 text-[#5B35F5] dark:text-[#A78BFA]" />
                          {paxCount.toLocaleString("en-IN")}
                        </button>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatEventCurrencyFromPaise(ev.budgetPaise, currency)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusCfg.cls}`}
                        >
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewEvent(ev)}
                            title="View Details"
                            className="rounded-lg p-1.5 text-[#5B35F5] transition hover:bg-[#EFEAFF] dark:text-[#A78BFA] dark:hover:bg-[#23194B]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onEditEvent(ev)}
                                title="Edit Event"
                                className="rounded-lg p-1.5 text-[#4338CA] transition hover:bg-indigo-50 disabled:opacity-50 dark:text-[#818CF8] dark:hover:bg-indigo-950/60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onDeleteEvent(ev)}
                                title="Delete Event"
                                className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CREATE / EDIT EVENT TAB                                                     */
/* -------------------------------------------------------------------------- */

export function SchoolEventsCreateTab({
  snapshot,
  academicSnapshot,
  editingEvent,
  canWrite,
  busy,
  onMutate,
  onDoneEditing,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  academicSnapshot: AcademicWorkspaceSnapshot;
  editingEvent: SchoolEventRecord | null;
  canWrite: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
  onDoneEditing: () => void;
}) {
  const [draft, setDraft] = useState<EventFormDraft>(() =>
    editingEvent
      ? eventToDraft(editingEvent)
      : createEmptyEventDraft(snapshot.categories, snapshot.settings.autoSyncCalendar),
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rooms = academicSnapshot.rooms ?? [];
  const classes = academicSnapshot.classes ?? [];

  const handleCategoryChange = (catName: string) => {
    const matched = snapshot.categories.find((c) => c.name === catName);
    setDraft((prev) => ({
      ...prev,
      categoryId: matched?.id ?? "",
      categoryName: catName,
      bannerTheme: matched?.color ?? prev.bannerTheme,
    }));
  };

  const handleRoomSelect = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    setDraft((prev) => ({
      ...prev,
      roomId,
      venueName: room ? `${room.name} (${room.location})` : prev.venueName,
      maxCapacity: room && !prev.maxCapacity ? String(room.capacity) : prev.maxCapacity,
    }));
  };

  const toggleAudienceRole = (role: SchoolEventAudienceRole) => {
    setDraft((prev) => {
      if (role === "ALL") {
        return { ...prev, audienceRoles: ["ALL"] };
      }
      const next = prev.audienceRoles.filter((r) => r !== "ALL");
      const exists = next.includes(role);
      const updated = exists ? next.filter((r) => r !== role) : [...next, role];
      return { ...prev, audienceRoles: updated.length > 0 ? updated : ["ALL"] };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!draft.title.trim()) {
      setErrorMsg("Event title is required.");
      return;
    }
    if (draft.endDate < draft.startDate) {
      setErrorMsg("End date cannot be earlier than start date.");
      return;
    }

    const ok = await onMutate(
      {
        action: "UPSERT_EVENT",
        id: draft.id || undefined,
        academicYear: snapshot.academicYear,
        categoryId: draft.categoryId || null,
        roomId: draft.roomId || null,
        title: draft.title.trim(),
        categoryName: draft.categoryName || "Academic",
        eventType: draft.eventType,
        startDate: draft.startDate,
        endDate: draft.endDate,
        startTime: draft.isAllDay ? null : draft.startTime || null,
        endTime: draft.isAllDay ? null : draft.endTime || null,
        isAllDay: draft.isAllDay,
        venueName: draft.venueName.trim() || null,
        classScope: draft.classScope.trim() || "All Classes",
        audienceRoles: draft.audienceRoles,
        organizerName: draft.organizerName.trim() || null,
        maxCapacity: draft.maxCapacity ? Number(draft.maxCapacity) : null,
        expectedParticipants: Math.max(0, Number(draft.expectedParticipants) || 0),
        budgetPaise: majorAmountToPaise(draft.budgetMajor),
        bannerTheme: draft.bannerTheme || "violet",
        isFeatured: draft.isFeatured,
        syncToCalendar: draft.syncToCalendar,
        status: draft.status,
        description: draft.description.trim() || null,
      },
      draft.id ? "School event updated successfully." : "New school event created successfully.",
    );

    if (ok) {
      onDoneEditing();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B35F5] dark:bg-[#23194B] dark:text-[#A78BFA]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {draft.id ? "Edit School Event" : "Create New School Event"}
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Linked with Academic Calendar, campus venues, participants &amp; budgets.
            </p>
          </div>
        </div>
        {draft.id && (
          <button
            type="button"
            onClick={() => {
              setDraft(createEmptyEventDraft(snapshot.categories, snapshot.settings.autoSyncCalendar));
              onDoneEditing();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Switch to New Event
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Event Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            disabled={!canWrite || busy}
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g., Annual Sports Day 2026"
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Category
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.categoryName}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className={EVENTS_INPUT_CLS}
          >
            {snapshot.categories.length === 0 ? (
              <option value="General">General (add categories in Categories tab)</option>
            ) : (
              snapshot.categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Event Type
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.eventType}
            onChange={(e) =>
              setDraft((p) => ({ ...p, eventType: e.target.value as SchoolEventTypeCode }))
            }
            className={EVENTS_INPUT_CLS}
          >
            <option value="SCHOOL_EVENT">School Event</option>
            <option value="ACTIVITY">Activity</option>
            <option value="COMPETITION">Competition</option>
            <option value="WORKSHOP">Workshop</option>
            <option value="CELEBRATION">Celebration</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Status
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.status}
            onChange={(e) =>
              setDraft((p) => ({ ...p, status: e.target.value as SchoolEventStatusCode }))
            }
            className={EVENTS_INPUT_CLS}
          >
            <option value="UPCOMING">Upcoming</option>
            <option value="PLANNED">Planned</option>
            <option value="ONGOING">Ongoing</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Organizer / Coordinator
          </label>
          <input
            type="text"
            disabled={!canWrite || busy}
            value={draft.organizerName}
            onChange={(e) => setDraft((p) => ({ ...p, organizerName: e.target.value }))}
            placeholder="e.g., Sports Department"
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Start Date <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            required
            disabled={!canWrite || busy}
            value={draft.startDate}
            onChange={(e) => setDraft((p) => ({ ...p, startDate: e.target.value }))}
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            End Date <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            required
            disabled={!canWrite || busy}
            value={draft.endDate}
            onChange={(e) => setDraft((p) => ({ ...p, endDate: e.target.value }))}
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Start Time
            </label>
            <input
              type="time"
              disabled={!canWrite || busy || draft.isAllDay}
              value={draft.startTime}
              onChange={(e) => setDraft((p) => ({ ...p, startTime: e.target.value }))}
              className={EVENTS_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              End Time
            </label>
            <input
              type="time"
              disabled={!canWrite || busy || draft.isAllDay}
              value={draft.endTime}
              onChange={(e) => setDraft((p) => ({ ...p, endTime: e.target.value }))}
              className={EVENTS_INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Link Campus Room (Optional)
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.roomId}
            onChange={(e) => handleRoomSelect(e.target.value)}
            className={EVENTS_INPUT_CLS}
          >
            <option value="">Custom Venue / Outdoor</option>
            {rooms.map((rm) => (
              <option key={rm.id} value={rm.id}>
                {rm.name} ({rm.type} · Cap {rm.capacity})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Venue Name
          </label>
          <input
            type="text"
            disabled={!canWrite || busy}
            value={draft.venueName}
            onChange={(e) => setDraft((p) => ({ ...p, venueName: e.target.value }))}
            placeholder="e.g., Main School Ground"
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Applicable Classes
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.classScope}
            onChange={(e) => setDraft((p) => ({ ...p, classScope: e.target.value }))}
            className={EVENTS_INPUT_CLS}
          >
            <option value="All Classes">All Classes</option>
            <option value="Primary Wing (I – V)">Primary Wing (I – V)</option>
            <option value="Middle School (VI – VIII)">Middle School (VI – VIII)</option>
            <option value="Senior Wing (IX – XII)">Senior Wing (IX – XII)</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.name}>
                Class {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Expected Participants
          </label>
          <input
            type="number"
            min={0}
            max={50000}
            disabled={!canWrite || busy}
            value={draft.expectedParticipants}
            onChange={(e) =>
              setDraft((p) => ({ ...p, expectedParticipants: e.target.value }))
            }
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Allocated Budget ({snapshot.settings.defaultCurrency === "USD" ? "$" : "₹"})
          </label>
          <input
            type="number"
            min={0}
            step="1"
            disabled={!canWrite || busy}
            value={draft.budgetMajor}
            onChange={(e) => setDraft((p) => ({ ...p, budgetMajor: e.target.value }))}
            className={EVENTS_INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Banner Spotlight Theme
          </label>
          <select
            disabled={!canWrite || busy}
            value={draft.bannerTheme}
            onChange={(e) => setDraft((p) => ({ ...p, bannerTheme: e.target.value }))}
            className={EVENTS_INPUT_CLS}
          >
            <option value="violet">Royal Violet (Sports / Flagship)</option>
            <option value="amber">Warm Amber (Celebration)</option>
            <option value="emerald">Emerald Green (Eco / Activity)</option>
            <option value="sky">Sky Cyan (Academic / Expo)</option>
            <option value="rose">Rose Crimson (Cultural)</option>
          </select>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
            Target Audience
          </span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "ALL", label: "All School" },
                { id: "STUDENTS", label: "Students" },
                { id: "TEACHERS", label: "Teachers" },
                { id: "PARENTS", label: "Parents" },
                { id: "ADMIN_STAFF", label: "Staff" },
              ] as const
            ).map((role) => {
              const active = draft.audienceRoles.includes(role.id);
              return (
                <button
                  key={role.id}
                  type="button"
                  disabled={!canWrite || busy}
                  onClick={() => toggleAudienceRole(role.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-[#5B35F5] bg-[#EFEAFF] text-[#5B21B6] dark:border-[#7A38E5] dark:bg-[#23194B] dark:text-[#DDD6FE]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]"
                  }`}
                >
                  {role.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
            <EventsToggleSwitch
              id="ev-all-day"
              label="All day event"
              checked={draft.isAllDay}
              disabled={!canWrite || busy}
              onChange={(v) => setDraft((p) => ({ ...p, isAllDay: v }))}
            />
            All-Day Event
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
            <EventsToggleSwitch
              id="ev-featured"
              label="Pin to spotlight carousel"
              checked={draft.isFeatured}
              disabled={!canWrite || busy}
              onChange={(v) => setDraft((p) => ({ ...p, isFeatured: v }))}
            />
            Feature Spotlight
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
            <EventsToggleSwitch
              id="ev-sync-cal"
              label="Sync with Academic Calendar"
              checked={draft.syncToCalendar}
              disabled={!canWrite || busy}
              onChange={(v) => setDraft((p) => ({ ...p, syncToCalendar: v }))}
            />
            Sync to Calendar
          </label>
        </div>
      </div>

      <div className="mt-4">
        <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
          Description &amp; Instructions (Optional)
        </label>
        <textarea
          rows={3}
          disabled={!canWrite || busy}
          value={draft.description}
          onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
          placeholder="Outline schedule highlights, uniform/reporting guidelines, chief guest details..."
          className={EVENTS_INPUT_CLS}
        />
      </div>

      {canWrite && (
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setDraft(createEmptyEventDraft(snapshot.categories, snapshot.settings.autoSyncCalendar))
            }
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
          >
            Reset Form
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {draft.id ? "Update Event" : "Publish Event"}
          </button>
        </div>
      )}
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* CATEGORIES TAB                                                              */
/* -------------------------------------------------------------------------- */

export function SchoolEventsCategoriesTab({
  snapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
}) {
  const [editId, setEditId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<SchoolEventCategoryColor>("violet");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  const resetForm = () => {
    setEditId("");
    setName("");
    setDescription("");
    setColor("violet");
    setStatus("ACTIVE");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_CATEGORY",
        id: editId || undefined,
        name: name.trim(),
        description: description.trim(),
        color,
        icon: "Calendar",
        status,
      },
      editId ? "Event category updated." : "Event category added.",
    );
    if (ok) resetForm();
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
      >
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <Layers className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
          {editId ? "Edit Category" : "Add Event Category"}
        </h3>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Category Name *
            </label>
            <input
              type="text"
              required
              disabled={!canWrite || busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Cultural Arts"
              className={EVENTS_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Badge Color
            </label>
            <select
              disabled={!canWrite || busy}
              value={color}
              onChange={(e) => setColor(e.target.value as SchoolEventCategoryColor)}
              className={EVENTS_INPUT_CLS}
            >
              <option value="violet">Royal Violet</option>
              <option value="amber">Warm Amber</option>
              <option value="emerald">Emerald Green</option>
              <option value="sky">Sky Blue</option>
              <option value="rose">Rose Pink</option>
              <option value="slate">Slate Neutral</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Status
            </label>
            <select
              disabled={!canWrite || busy}
              value={status}
              onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
              className={EVENTS_INPUT_CLS}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Description
            </label>
            <textarea
              rows={2}
              disabled={!canWrite || busy}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short scope of events in this category..."
              className={EVENTS_INPUT_CLS}
            />
          </div>
          {canWrite && (
            <div className="flex gap-2 pt-1">
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
              >
                {editId ? "Update Category" : "Add Category"}
              </button>
            </div>
          )}
        </div>
      </form>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Event Categories ({snapshot.categories.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Description</th>
                <th className="py-2 pr-3">Linked Events</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
              {snapshot.categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CATEGORY_COLOR_BADGE[cat.color]}`}
                    >
                      {cat.name}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                    {cat.description || "—"}
                  </td>
                  <td className="py-3 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {cat.eventsCount ?? 0}
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        cat.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {cat.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    {canWrite && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(cat.id);
                            setName(cat.name);
                            setDescription(cat.description);
                            setColor(cat.color);
                            setStatus(cat.status);
                          }}
                          title="Edit Category"
                          className="rounded-lg p-1.5 text-[#4338CA] hover:bg-indigo-50 dark:text-[#818CF8] dark:hover:bg-indigo-950/60"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onMutate(
                              { action: "DELETE_CATEGORY", categoryId: cat.id },
                              "Category deleted.",
                            )
                          }
                          title="Delete Category"
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EVENT SCHEDULE TAB                                                          */
/* -------------------------------------------------------------------------- */

export function SchoolEventsScheduleTab({
  snapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
}) {
  const [eventFilter, setEventFilter] = useState("ALL");
  const [editId, setEditId] = useState("");
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [sessionTitle, setSessionTitle] = useState("");
  const [scheduleDate, setScheduleDate] = useState(
    snapshot.events[0]?.startDate ?? new Date().toISOString().slice(0, 10),
  );
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [venueName, setVenueName] = useState("");
  const [coordinatorName, setCoordinatorName] = useState("");
  const [status, setStatus] = useState<SchoolEventScheduleRecord["status"]>("SCHEDULED");

  const visibleSchedules = useMemo(() => {
    return snapshot.schedules.filter((s) =>
      eventFilter === "ALL" ? true : s.eventId === eventFilter,
    );
  }, [snapshot.schedules, eventFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEventId = eventId || snapshot.events[0]?.id;
    if (!targetEventId || !sessionTitle.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_SCHEDULE",
        id: editId || undefined,
        eventId: targetEventId,
        sessionTitle: sessionTitle.trim(),
        scheduleDate,
        startTime,
        endTime,
        venueName: venueName.trim() || null,
        coordinatorName: coordinatorName.trim() || null,
        status,
        notes: null,
      },
      editId ? "Schedule slot updated." : "Schedule session added.",
    );
    if (ok) {
      setEditId("");
      setSessionTitle("");
      setVenueName("");
      setCoordinatorName("");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
      >
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <CalendarClock className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
          {editId ? "Edit Itinerary Slot" : "Add Session Slot"}
        </h3>
        {snapshot.events.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Create an event first before building its schedule itinerary.
          </p>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Parent Event *
              </label>
              <select
                disabled={!canWrite || busy}
                value={eventId || snapshot.events[0]?.id}
                onChange={(e) => setEventId(e.target.value)}
                className={EVENTS_INPUT_CLS}
              >
                {snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Session Title *
              </label>
              <input
                type="text"
                required
                disabled={!canWrite || busy}
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="e.g., March Past & Torch Lighting"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Date
              </label>
              <input
                type="date"
                required
                disabled={!canWrite || busy}
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Start
                </label>
                <input
                  type="time"
                  required
                  disabled={!canWrite || busy}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  End
                </label>
                <input
                  type="time"
                  required
                  disabled={!canWrite || busy}
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Venue / Stage
              </label>
              <input
                type="text"
                disabled={!canWrite || busy}
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g., Track Arena / Main Stage"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Coordinator
              </label>
              <input
                type="text"
                disabled={!canWrite || busy}
                value={coordinatorName}
                onChange={(e) => setCoordinatorName(e.target.value)}
                placeholder="e.g., Coach Verma"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Slot Status
              </label>
              <select
                disabled={!canWrite || busy}
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as SchoolEventScheduleRecord["status"])
                }
                className={EVENTS_INPUT_CLS}
              >
                <option value="SCHEDULED">Scheduled</option>
                <option value="ONGOING">Ongoing</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            {canWrite && (
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
              >
                {editId ? "Update Schedule Slot" : "Add to Itinerary"}
              </button>
            )}
          </div>
        )}
      </form>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Event Timeline &amp; Run-of-Show ({visibleSchedules.length})
          </h3>
          <select
            aria-label="Filter schedules by event"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className={`${EVENTS_INPUT_CLS} w-auto`}
          >
            <option value="ALL">All Events</option>
            {snapshot.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2.5">
          {visibleSchedules.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] py-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No scheduled sessions yet. Add itinerary slots from the form.
            </div>
          ) : (
            visibleSchedules.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#EFEAFF] px-2 py-0.5 text-[11px] font-bold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                      {slot.scheduleDate} · {slot.startTime}–{slot.endTime}
                    </span>
                    <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {slot.sessionTitle}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {slot.status}
                    </span>
                  </div>
                  <p className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {slot.eventTitle || "School Event"}
                    </span>
                    {slot.venueName && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {slot.venueName}
                      </span>
                    )}
                    {slot.coordinatorName && <span>Lead: {slot.coordinatorName}</span>}
                  </p>
                </div>

                {canWrite && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(slot.id);
                        setEventId(slot.eventId);
                        setSessionTitle(slot.sessionTitle);
                        setScheduleDate(slot.scheduleDate);
                        setStartTime(slot.startTime);
                        setEndTime(slot.endTime);
                        setVenueName(slot.venueName ?? "");
                        setCoordinatorName(slot.coordinatorName ?? "");
                        setStatus(slot.status);
                      }}
                      className="rounded-lg p-1.5 text-[#4338CA] hover:bg-indigo-50 dark:text-[#818CF8] dark:hover:bg-indigo-950/60"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onMutate(
                          { action: "DELETE_SCHEDULE", scheduleId: slot.id },
                          "Schedule slot removed.",
                        )
                      }
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PARTICIPANTS TAB                                                            */
/* -------------------------------------------------------------------------- */

export function SchoolEventsParticipantsTab({
  snapshot,
  academicSnapshot,
  initialEventId,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  academicSnapshot: AcademicWorkspaceSnapshot;
  initialEventId?: string;
  canWrite: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
}) {
  const [eventFilter, setEventFilter] = useState(initialEventId || "ALL");
  const [search, setSearch] = useState("");
  const [eventId, setEventId] = useState(initialEventId || snapshot.events[0]?.id || "");
  const [participantName, setParticipantName] = useState("");
  const [role, setRole] = useState<SchoolEventParticipantRecord["role"]>("STUDENT");
  const [className, setClassName] = useState("Grade 8");
  const [houseOrTeam, setHouseOrTeam] = useState("Ruby House");
  const [attendanceStatus, setAttendanceStatus] =
    useState<SchoolEventParticipantRecord["attendanceStatus"]>("REGISTERED");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.participants.filter((p) => {
      if (eventFilter !== "ALL" && p.eventId !== eventFilter) return false;
      if (!q) return true;
      return (
        p.participantName.toLowerCase().includes(q) ||
        (p.houseOrTeam ?? "").toLowerCase().includes(q) ||
        (p.className ?? "").toLowerCase().includes(q)
      );
    });
  }, [snapshot.participants, eventFilter, search]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEvent = eventId || snapshot.events[0]?.id;
    if (!targetEvent || !participantName.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_PARTICIPANT",
        eventId: targetEvent,
        participantName: participantName.trim(),
        role,
        className: className.trim() || null,
        houseOrTeam: houseOrTeam.trim() || null,
        attendanceStatus,
        remarks: null,
      },
      "Participant registered for event.",
    );
    if (ok) setParticipantName("");
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <form
        onSubmit={handleRegister}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
      >
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <UserPlus className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
          Register Participant
        </h3>
        {snapshot.events.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Create a school event before registering participants.
          </p>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Event *
              </label>
              <select
                disabled={!canWrite || busy}
                value={eventId || snapshot.events[0]?.id}
                onChange={(e) => setEventId(e.target.value)}
                className={EVENTS_INPUT_CLS}
              >
                {snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Participant Name *
              </label>
              <input
                type="text"
                required
                disabled={!canWrite || busy}
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder="e.g., Aarav Sharma"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Role
                </label>
                <select
                  disabled={!canWrite || busy}
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as SchoolEventParticipantRecord["role"])
                  }
                  className={EVENTS_INPUT_CLS}
                >
                  <option value="STUDENT">Student</option>
                  <option value="TEACHER">Teacher</option>
                  <option value="PARENT">Parent</option>
                  <option value="STAFF">Staff</option>
                  <option value="GUEST">Guest</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Class / Dept
                </label>
                <input
                  type="text"
                  list="events-class-list"
                  disabled={!canWrite || busy}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
                <datalist id="events-class-list">
                  {academicSnapshot.classes.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  House / Team
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={houseOrTeam}
                  onChange={(e) => setHouseOrTeam(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Attendance
                </label>
                <select
                  disabled={!canWrite || busy}
                  value={attendanceStatus}
                  onChange={(e) =>
                    setAttendanceStatus(
                      e.target.value as SchoolEventParticipantRecord["attendanceStatus"],
                    )
                  }
                  className={EVENTS_INPUT_CLS}
                >
                  <option value="REGISTERED">Registered</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                </select>
              </div>
            </div>
            {canWrite && (
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
              >
                Add Participant
              </button>
            )}
          </div>
        )}
      </form>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <UserCheck className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
            Participant Roster ({visible.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, house..."
              className={`${EVENTS_INPUT_CLS} w-44`}
            />
            <select
              aria-label="Filter participants by event"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className={`${EVENTS_INPUT_CLS} w-auto`}
            >
              <option value="ALL">All Events</option>
              {snapshot.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2 pr-3">Participant</th>
                <th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3">Class / House</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No participants registered for this selection.
                  </td>
                </tr>
              ) : (
                visible.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {p.participantName}
                      </p>
                      <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {p.role}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                      {p.eventTitle || "Event"}
                    </td>
                    <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                      {[p.className, p.houseOrTeam].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      {canWrite ? (
                        <select
                          aria-label={`Attendance status for ${p.participantName}`}
                          value={p.attendanceStatus}
                          disabled={busy}
                          onChange={(e) =>
                            void onMutate(
                              {
                                action: "UPSERT_PARTICIPANT",
                                id: p.id,
                                eventId: p.eventId,
                                studentId: p.studentId,
                                participantName: p.participantName,
                                role: p.role,
                                className: p.className,
                                houseOrTeam: p.houseOrTeam,
                                attendanceStatus: e.target
                                  .value as SchoolEventParticipantRecord["attendanceStatus"],
                                remarks: p.remarks,
                              },
                              `Updated status for ${p.participantName}.`,
                            )
                          }
                          className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        >
                          <option value="REGISTERED">Registered</option>
                          <option value="CONFIRMED">Confirmed</option>
                          <option value="PRESENT">Present</option>
                          <option value="ABSENT">Absent</option>
                        </select>
                      ) : (
                        <span className="rounded-full bg-[#EFEAFF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                          {p.attendanceStatus}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {canWrite && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onMutate(
                              { action: "DELETE_PARTICIPANT", participantId: p.id },
                              "Participant removed.",
                            )
                          }
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
