"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Download,
  ListChecks,
  Plus,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import {
  exportEventsSummaryExcel,
  exportParticipantsExcel,
  exportVolunteersExcel,
  exportWinnersExcel,
} from "@/modules/school-events/export-excel";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";
import type {
  SchoolEventRecord,
  SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";
import { DEFAULT_SCHOOL_EVENT_SETTINGS } from "@/modules/school-events/types";
import { EventDetailModal } from "./school-events-primitives";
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
import {
  SchoolEventsVolunteersPanel,
  SchoolEventsWinnersPanel,
} from "./school-events-winners-volunteers";

type CleanEventsTab =
  | "events"
  | "create"
  | "schedule"
  | "participants"
  | "budget"
  | "settings";

const CLEAN_EVENT_TABS: Array<{
  id: Exclude<CleanEventsTab, "create">;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "events", label: "Events", Icon: ListChecks },
  { id: "schedule", label: "Schedule & Venues", Icon: CalendarClock },
  { id: "participants", label: "Participants & Contests", Icon: Users },
  { id: "budget", label: "Budget & Reports", Icon: Wallet },
  { id: "settings", label: "Categories & Settings", Icon: Settings },
];

export function SchoolEventsWorkspace({
  academicSnapshot,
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
  const [activeTab, setActiveTab] = useState<CleanEventsTab>("events");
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
    winners: [],
    volunteers: [],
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
    <section
      aria-label="School Events"
      className="relative overflow-hidden rounded-[22px] border border-[#DCE3F5] bg-[#F8FAFF]/90 backdrop-blur-md shadow-[0_8px_28px_-10px_rgba(79,70,229,0.12)] dark:border-[#1E293B] dark:bg-[#0D1326]/95"
    >
      {/* Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7]" />

      {/* Clean Unified Header + 5 Wrapping Tabs */}
      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  School Events
                </h1>
                <span className="rounded-full border border-[#DDD6FE] bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6] dark:border-[#4C2C96] dark:bg-[#1E1B4B] dark:text-[#DDD6FE]">
                  {resolvedSnapshot.events.length} Events
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  {resolvedSnapshot.kpis.upcomingEvents} Upcoming
                </span>
              </div>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Organize events, schedules, participants, competitions, and budgets for {academicYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportEventsSummaryExcel(resolvedSnapshot)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-2.5 py-2 text-[11px] font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Events .xls</span>
            </button>
            <button
              type="button"
              onClick={() => exportParticipantsExcel(resolvedSnapshot)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-2.5 py-2 text-[11px] font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Participants .xls</span>
            </button>
            <button
              type="button"
              onClick={() => exportVolunteersExcel(resolvedSnapshot)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-2.5 py-2 text-[11px] font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>Volunteers .xls</span>
            </button>
            <button
              type="button"
              onClick={() => exportWinnersExcel(resolvedSnapshot)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-2.5 py-2 text-[11px] font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Winners .xls</span>
            </button>

            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === "create") {
                    setEditingEvent(null);
                    setActiveTab("events");
                  } else {
                    setEditingEvent(null);
                    setActiveTab("create");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{activeTab === "create" ? "Back to Events" : "Create Event"}</span>
              </button>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="School Events sections"
          className="flex flex-wrap items-center gap-1.5 border-t border-[#DCE3F5]/80 pt-3 dark:border-[#1E293B]"
        >
          {CLEAN_EVENT_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setEditingEvent(null);
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                    : "border border-[#DCE3F5] bg-[#FCFDFE] text-[#475569] hover:border-[#6D28D9] hover:text-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                }`}
              >
                <TabIcon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[#DCE3F5] bg-[#FCFDFE] p-4 sm:p-5 space-y-4 dark:border-[#1E293B] dark:bg-[#0D1326]">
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
          <div className="h-48 animate-pulse rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A]" />
        </div>
      ) : (
        <>
          {activeTab === "events" && (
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
                setActiveTab("events");
              }}
            />
          )}

          {activeTab === "schedule" && (
            <div className="space-y-6">
              <SchoolEventsScheduleTab
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsVenuesTab
                snapshot={resolvedSnapshot}
                academicSnapshot={academicSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
            </div>
          )}

          {activeTab === "participants" && (
            <div className="space-y-6">
              <SchoolEventsParticipantsTab
                key={participantEventId || "all-pax"}
                snapshot={resolvedSnapshot}
                academicSnapshot={academicSnapshot}
                initialEventId={participantEventId}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsCompetitionsTab
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsWinnersPanel
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsVolunteersPanel
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
            </div>
          )}

          {activeTab === "budget" && (
            <div className="space-y-6">
              <SchoolEventsBudgetTab
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsReportsTab snapshot={resolvedSnapshot} />
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-6">
              <SchoolEventsCategoriesTab
                snapshot={resolvedSnapshot}
                canWrite={canWrite}
                busy={busy}
                onMutate={mutate}
              />
              <SchoolEventsSettingsTab
                snapshot={resolvedSnapshot}
                canManageSettings={canManageSettings}
                busy={busy}
                onMutate={mutate}
              />
            </div>
          )}
        </>
      )}
      </div>

      <EventDetailModal
        event={viewingEvent}
        currency={resolvedSnapshot.settings.defaultCurrency}
        onClose={() => setViewingEvent(null)}
        onEdit={canWrite ? handleEditEvent : undefined}
      />
    </section>
  );
}
