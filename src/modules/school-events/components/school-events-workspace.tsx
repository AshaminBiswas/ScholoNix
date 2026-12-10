"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  Layers,
  LayoutGrid,
  ListChecks,
  MapPin,
  PlusCircle,
  Settings,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";
import type {
  SchoolEventRecord,
  SchoolEventsSubTab,
  SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";
import { DEFAULT_SCHOOL_EVENT_SETTINGS } from "@/modules/school-events/types";
import { EventDetailModal } from "./school-events-primitives";
import { SchoolEventsOverviewTab } from "./school-events-overview";
import {
  SchoolEventsAllTab,
  SchoolEventsCategoriesTab,
  SchoolEventsCreateTab,
  SchoolEventsParticipantsTab,
  SchoolEventsScheduleTab,
} from "./school-events-operations";
import {
  SchoolEventsBudgetTab,
  SchoolEventsCompetitionsTab,
  SchoolEventsReportsTab,
  SchoolEventsSettingsTab,
  SchoolEventsVenuesTab,
} from "./school-events-admin-tabs";

const SCHOOL_EVENT_TABS: Array<{
  id: SchoolEventsSubTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "all", label: "All Events", Icon: ListChecks },
  { id: "create", label: "Create Event", Icon: PlusCircle },
  { id: "categories", label: "Categories", Icon: Layers },
  { id: "schedule", label: "Event Schedule", Icon: CalendarClock },
  { id: "participants", label: "Participants", Icon: Users },
  { id: "competitions", label: "Teams & Competitions", Icon: Trophy },
  { id: "venues", label: "Venue & Resources", Icon: MapPin },
  { id: "budget", label: "Expenses & Budget", Icon: Wallet },
  { id: "reports", label: "Reports", Icon: BarChart3 },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function SchoolEventsWorkspace({
  academicSnapshot,
  calendarEvents,
  canWrite,
  canManageSettings,
  onSyncCalendarEvents,
}: {
  academicSnapshot: AcademicWorkspaceSnapshot;
  calendarEvents: SchoolCalendarEventRecord[];
  canWrite: boolean;
  canManageSettings: boolean;
  onSyncCalendarEvents: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<SchoolEventsSubTab>("overview");
  const [snapshot, setSnapshot] = useState<SchoolEventsWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [editingEvent, setEditingEvent] = useState<SchoolEventRecord | null>(null);
  const [viewingEvent, setViewingEvent] = useState<SchoolEventRecord | null>(null);
  const [participantEventId, setParticipantEventId] = useState<string>("");

  const academicYear = academicSnapshot.activeAcademicYear;

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/school/events?academicYear=${encodeURIComponent(academicYear)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok || !data?.snapshot) {
        throw new Error(data?.error || "Failed to load School Events workspace.");
      }
      setSnapshot(data.snapshot as SchoolEventsWorkspaceSnapshot);
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to load School Events workspace.",
      });
    } finally {
      setLoading(false);
    }
  }, [academicYear]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const mutate = useCallback(
    async (payload: SchoolEventMutationInput, successMessage: string): Promise<boolean> => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch("/api/school/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data?.snapshot) {
          throw new Error(data?.error || "Failed to save event change.");
        }
        setSnapshot(data.snapshot as SchoolEventsWorkspaceSnapshot);
        setNotice({ kind: "ok", text: successMessage });
        if (
          payload.action === "UPSERT_EVENT" ||
          payload.action === "DELETE_EVENT"
        ) {
          await onSyncCalendarEvents();
        }
        return true;
      } catch (err) {
        setNotice({
          kind: "err",
          text: err instanceof Error ? err.message : "Operation failed.",
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onSyncCalendarEvents],
  );

  const handleDeleteEvent = async (eventId: string) => {
    await mutate({ action: "DELETE_EVENT", eventId }, "School event removed.");
  };

  const handleEditEvent = (ev: SchoolEventRecord) => {
    setEditingEvent(ev);
    setViewingEvent(null);
    setActiveTab("create");
  };

  const resolvedSnapshot: SchoolEventsWorkspaceSnapshot = snapshot ?? {
    schoolId: academicSnapshot.schoolId,
    academicYear,
    categories: [],
    events: [],
    schedules: [],
    participants: [],
    competitions: [],
    venues: [],
    expenses: [],
    settings: DEFAULT_SCHOOL_EVENT_SETTINGS,
    kpis: {
      totalEvents: 0,
      upcomingEvents: 0,
      completedEvents: 0,
      totalParticipants: 0,
      competitionsCount: 0,
      totalBudgetPaise: 0,
      totalSpentPaise: 0,
    },
  };

  return (
    <div className="space-y-4">
      {/* 11-Tab Ribbon */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div
          role="tablist"
          aria-label="School Events sections"
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {SCHOOL_EVENT_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id !== "create") setEditingEvent(null);
                  setActiveTab(tab.id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "border-b-2 border-[#5B35F5] bg-[#EFEAFF] text-[#5B21B6] dark:border-[#7A38E5] dark:bg-[#23194B] dark:text-[#DDD6FE]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
                }`}
              >
                <TabIcon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.kind === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-bold underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading && !snapshot ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A]"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A]" />
        </div>
      ) : (
        <>
          {activeTab === "overview" && (
            <SchoolEventsOverviewTab
              snapshot={resolvedSnapshot}
              calendarEvents={calendarEvents}
              canWrite={canWrite}
              onNavigateTab={(t) => {
                if (t === "create") setEditingEvent(null);
                setActiveTab(t);
              }}
              onViewEvent={setViewingEvent}
              onEditEvent={handleEditEvent}
              onDeleteEvent={handleDeleteEvent}
            />
          )}

          {activeTab === "all" && (
            <SchoolEventsAllTab
              snapshot={resolvedSnapshot}
              canWrite={canWrite}
              busy={busy}
              onCreateNew={() => {
                setEditingEvent(null);
                setActiveTab("create");
              }}
              onViewEvent={setViewingEvent}
              onEditEvent={handleEditEvent}
              onDeleteEvent={(ev) => void handleDeleteEvent(ev.id)}
              onManageParticipants={(eventId) => {
                setParticipantEventId(eventId);
                setActiveTab("participants");
              }}
            />
          )}

          {activeTab === "create" && (
            <SchoolEventsCreateTab
              key={editingEvent?.id ?? "new-event"}
              snapshot={resolvedSnapshot}
              academicSnapshot={academicSnapshot}
              editingEvent={editingEvent}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
              onDoneEditing={() => {
                setEditingEvent(null);
                setActiveTab("all");
              }}
            />
          )}

          {activeTab === "categories" && (
            <SchoolEventsCategoriesTab
              snapshot={resolvedSnapshot}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "schedule" && (
            <SchoolEventsScheduleTab
              snapshot={resolvedSnapshot}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "participants" && (
            <SchoolEventsParticipantsTab
              key={participantEventId || "all-pax"}
              snapshot={resolvedSnapshot}
              academicSnapshot={academicSnapshot}
              initialEventId={participantEventId}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "competitions" && (
            <SchoolEventsCompetitionsTab
              snapshot={resolvedSnapshot}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "venues" && (
            <SchoolEventsVenuesTab
              snapshot={resolvedSnapshot}
              academicSnapshot={academicSnapshot}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "budget" && (
            <SchoolEventsBudgetTab
              snapshot={resolvedSnapshot}
              canWrite={canWrite}
              busy={busy}
              onMutate={mutate}
            />
          )}

          {activeTab === "reports" && <SchoolEventsReportsTab snapshot={resolvedSnapshot} />}

          {activeTab === "settings" && (
            <SchoolEventsSettingsTab
              snapshot={resolvedSnapshot}
              canManageSettings={canManageSettings}
              busy={busy}
              onMutate={mutate}
            />
          )}
        </>
      )}

      {!loading && resolvedSnapshot.events.length === 0 && activeTab === "overview" && (
        <div className="flex items-center justify-between rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-4 py-4 dark:border-[#334155] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
            <FolderKanban className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
            No school events created yet for {academicYear}. Use Create Event or Quick Actions to add your first flagship event.
          </div>
        </div>
      )}

      <EventDetailModal
        event={viewingEvent}
        currency={resolvedSnapshot.settings.defaultCurrency}
        onClose={() => setViewingEvent(null)}
        onEdit={canWrite ? handleEditEvent : undefined}
      />
    </div>
  );
}
