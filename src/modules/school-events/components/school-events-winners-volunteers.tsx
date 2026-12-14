"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Check,
  Download,
  Eye,
  EyeOff,
  HandHeart,
  Plus,
  Search,
  Trash2,
  Trophy,
} from "lucide-react";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";
import type {
  SchoolEventVolunteerRecord,
  SchoolEventWinnerRecord,
  SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";
import {
  exportVolunteersExcel,
  exportWinnersExcel,
} from "@/modules/school-events/export-excel";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] focus:border-[#6D28D9] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]";

const POSITION_BADGE: Record<SchoolEventWinnerRecord["position"], string> = {
  "1ST": "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300",
  "2ND": "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
  "3RD": "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700/70 dark:bg-orange-950/60 dark:text-orange-300",
  SPECIAL:
    "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-700/70 dark:bg-violet-950/60 dark:text-violet-300",
};

export function SchoolEventsWinnersPanel({
  snapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: SchoolEventMutationInput, okMsg: string) => Promise<boolean>;
}) {
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [competitionId, setCompetitionId] = useState("");
  const [winnerName, setWinnerName] = useState("");
  const [className, setClassName] = useState("");
  const [houseOrTeam, setHouseOrTeam] = useState("");
  const [position, setPosition] = useState<SchoolEventWinnerRecord["position"]>("1ST");
  const [awardTitle, setAwardTitle] = useState("");
  const [scorePoints, setScorePoints] = useState(10);
  const [isPublished, setIsPublished] = useState(true);

  const [filterEventId, setFilterEventId] = useState("ALL");
  const [search, setSearch] = useState("");

  const winners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (snapshot.winners ?? []).filter((w) => {
      if (filterEventId !== "ALL" && w.eventId !== filterEventId) return false;
      if (!q) return true;
      return `${w.winnerName} ${w.className ?? ""} ${w.houseOrTeam ?? ""} ${w.competitionName ?? ""} ${w.awardTitle ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [snapshot.winners, filterEventId, search]);

  const draftWinners = useMemo(
    () => winners.filter((w) => !w.isPublished),
    [winners],
  );

  const competitions = snapshot.competitions ?? [];

  const handleAddWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEventId = eventId || snapshot.events[0]?.id;
    if (!targetEventId || !winnerName.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_WINNER",
        eventId: targetEventId,
        competitionId: competitionId || null,
        winnerName: winnerName.trim(),
        className: className.trim() || null,
        houseOrTeam: houseOrTeam.trim() || null,
        position,
        awardTitle: awardTitle.trim() || null,
        scorePoints: Math.max(0, Number(scorePoints) || 0),
        isPublished,
      },
      `Recorded ${position} place winner "${winnerName.trim()}".`,
    );
    if (ok) {
      setWinnerName("");
      setClassName("");
      setHouseOrTeam("");
      setAwardTitle("");
    }
  };

  const handlePublishAll = async () => {
    for (const w of draftWinners) {
      await onMutate(
        {
          action: "UPSERT_WINNER",
          id: w.id,
          eventId: w.eventId,
          competitionId: w.competitionId,
          studentId: w.studentId,
          winnerName: w.winnerName,
          className: w.className,
          houseOrTeam: w.houseOrTeam,
          position: w.position,
          awardTitle: w.awardTitle,
          scorePoints: w.scorePoints,
          isPublished: true,
          remarks: w.remarks,
        },
        `Published ${draftWinners.length} winner(s) to Parents.`,
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Winner Management ({winners.length})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-44">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search winners..."
              className={`${INPUT_CLS} pl-8 py-1.5`}
            />
          </div>
          <select
            aria-label="Filter winners by event"
            value={filterEventId}
            onChange={(e) => setFilterEventId(e.target.value)}
            className={`${INPUT_CLS} !w-auto py-1.5`}
          >
            <option value="ALL">All Events</option>
            {snapshot.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          {canWrite && draftWinners.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePublishAll()}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Publish All ({draftWinners.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportWinnersExcel(snapshot, filterEventId)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Winners Excel</span>
          </button>
        </div>
      </div>

      {canWrite && (
        <form
          onSubmit={handleAddWinner}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
        >
          <div className="sm:col-span-3">
            <select
              aria-label="Winner event"
              value={eventId || snapshot.events[0]?.id || ""}
              onChange={(e) => setEventId(e.target.value)}
              className={INPUT_CLS}
            >
              {snapshot.events.length === 0 ? (
                <option value="">Create an event first</option>
              ) : (
                snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Winner contest"
              value={competitionId}
              onChange={(e) => setCompetitionId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">General / All Contests</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              required
              value={winnerName}
              onChange={(e) => setWinnerName(e.target.value)}
              placeholder="Winner Name"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Winner position"
              value={position}
              onChange={(e) =>
                setPosition(e.target.value as SchoolEventWinnerRecord["position"])
              }
              className={INPUT_CLS}
            >
              <option value="1ST">1st Place</option>
              <option value="2ND">2nd Place</option>
              <option value="3RD">3rd Place</option>
              <option value="SPECIAL">Special Award</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Class (e.g. V-A)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={houseOrTeam}
              onChange={(e) => setHouseOrTeam(e.target.value)}
              placeholder="House / Team"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={awardTitle}
              onChange={(e) => setAwardTitle(e.target.value)}
              placeholder="Award (e.g. Gold Medal)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="number"
              min={0}
              aria-label="Winner score points"
              value={scorePoints}
              onChange={(e) => setScorePoints(Number(e.target.value) || 0)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#6D28D9]"
              />
              <span>Publish</span>
            </label>
            <button
              type="submit"
              disabled={busy || snapshot.events.length === 0 || !winnerName.trim()}
              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {winners.length === 0 ? (
        <p className="py-6 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
          No winners recorded yet. Declare 1st / 2nd / 3rd place winners above.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {winners.map((w) => (
            <div
              key={w.id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                      POSITION_BADGE[w.position]
                    }`}
                  >
                    <Award className="h-3 w-3" />
                    {w.position}
                  </span>
                  <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {w.winnerName}
                  </span>
                  {w.className && (
                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                      {w.className}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {w.competitionName || w.eventTitle || "School Event"}
                  {w.houseOrTeam ? ` · ${w.houseOrTeam}` : ""}
                  {w.awardTitle ? ` · ${w.awardTitle}` : ""}
                  {w.scorePoints > 0 ? ` · ${w.scorePoints} pts` : ""}
                </p>
              </div>

              {canWrite && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={w.isPublished ? `Unpublish ${w.winnerName}` : `Publish ${w.winnerName}`}
                    onClick={() =>
                      void onMutate(
                        {
                          action: "UPSERT_WINNER",
                          id: w.id,
                          eventId: w.eventId,
                          competitionId: w.competitionId,
                          studentId: w.studentId,
                          winnerName: w.winnerName,
                          className: w.className,
                          houseOrTeam: w.houseOrTeam,
                          position: w.position,
                          awardTitle: w.awardTitle,
                          scorePoints: w.scorePoints,
                          isPublished: !w.isPublished,
                          remarks: w.remarks,
                        },
                        w.isPublished ? "Winner hidden from parents." : "Winner published to parents!",
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                      w.isPublished
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A]"
                    }`}
                  >
                    {w.isPublished ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    <span>{w.isPublished ? "Published" : "Draft"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete winner ${w.winnerName}`}
                    onClick={() =>
                      void onMutate(
                        { action: "DELETE_WINNER", winnerId: w.id },
                        `Removed winner "${w.winnerName}".`,
                      )
                    }
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SchoolEventsVolunteersPanel({
  snapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: SchoolEventMutationInput, okMsg: string) => Promise<boolean>;
}) {
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [volunteerName, setVolunteerName] = useState("");
  const [role, setRole] = useState<SchoolEventVolunteerRecord["role"]>("TEACHER");
  const [dutyTitle, setDutyTitle] = useState("");
  const [assignedVenue, setAssignedVenue] = useState("");
  const [shiftTime, setShiftTime] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  const [filterEventId, setFilterEventId] = useState("ALL");
  const [search, setSearch] = useState("");

  const volunteers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (snapshot.volunteers ?? []).filter((v) => {
      if (filterEventId !== "ALL" && v.eventId !== filterEventId) return false;
      if (!q) return true;
      return `${v.volunteerName} ${v.dutyTitle} ${v.assignedVenue ?? ""} ${v.role}`
        .toLowerCase()
        .includes(q);
    });
  }, [snapshot.volunteers, filterEventId, search]);

  const handleAddVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEventId = eventId || snapshot.events[0]?.id;
    if (!targetEventId || !volunteerName.trim() || !dutyTitle.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_VOLUNTEER",
        eventId: targetEventId,
        volunteerName: volunteerName.trim(),
        role,
        dutyTitle: dutyTitle.trim(),
        assignedVenue: assignedVenue.trim() || null,
        shiftTime: shiftTime.trim() || null,
        contactPhone: contactPhone.trim() || null,
        status: "ASSIGNED",
      },
      `Assigned volunteer "${volunteerName.trim()}" (${dutyTitle.trim()}).`,
    );
    if (ok) {
      setVolunteerName("");
      setDutyTitle("");
      setAssignedVenue("");
      setShiftTime("");
      setContactPhone("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <HandHeart className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Volunteer Management ({volunteers.length})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-44">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search volunteers..."
              className={`${INPUT_CLS} pl-8 py-1.5`}
            />
          </div>
          <select
            aria-label="Filter volunteers by event"
            value={filterEventId}
            onChange={(e) => setFilterEventId(e.target.value)}
            className={`${INPUT_CLS} !w-auto py-1.5`}
          >
            <option value="ALL">All Events</option>
            {snapshot.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => exportVolunteersExcel(snapshot, filterEventId)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Volunteers Excel</span>
          </button>
        </div>
      </div>

      {canWrite && (
        <form
          onSubmit={handleAddVolunteer}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
        >
          <div className="sm:col-span-3">
            <select
              aria-label="Volunteer event"
              value={eventId || snapshot.events[0]?.id || ""}
              onChange={(e) => setEventId(e.target.value)}
              className={INPUT_CLS}
            >
              {snapshot.events.length === 0 ? (
                <option value="">Create an event first</option>
              ) : (
                snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              required
              value={volunteerName}
              onChange={(e) => setVolunteerName(e.target.value)}
              placeholder="Volunteer Name"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Volunteer role"
              value={role}
              onChange={(e) => setRole(e.target.value as SchoolEventVolunteerRecord["role"])}
              className={INPUT_CLS}
            >
              <option value="TEACHER">Teacher</option>
              <option value="PARENT">Parent</option>
              <option value="STUDENT">Student</option>
              <option value="STAFF">Staff</option>
            </select>
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              required
              value={dutyTitle}
              onChange={(e) => setDutyTitle(e.target.value)}
              placeholder="Duty (e.g. Stage Lead)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              value={assignedVenue}
              onChange={(e) => setAssignedVenue(e.target.value)}
              placeholder="Assigned Venue (e.g. Main Gate)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={shiftTime}
              onChange={(e) => setShiftTime(e.target.value)}
              placeholder="Shift (09:00-12:00)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone (optional)"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={
                busy ||
                snapshot.events.length === 0 ||
                !volunteerName.trim() ||
                !dutyTitle.trim()
              }
              className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>
      )}

      {volunteers.length === 0 ? (
        <p className="py-6 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
          No volunteers assigned yet.
        </p>
      ) : (
        <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
          {volunteers.map((v) => (
            <div
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {v.volunteerName}
                  </span>
                  <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1E1B4B] dark:text-[#DDD6FE]">
                    {v.role}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {v.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {v.dutyTitle} · {v.eventTitle || "School Event"}
                  {v.assignedVenue ? ` · ${v.assignedVenue}` : ""}
                  {v.shiftTime ? ` · ${v.shiftTime}` : ""}
                  {v.contactPhone ? ` · ${v.contactPhone}` : ""}
                </p>
              </div>

              {canWrite && (
                <div className="flex items-center gap-1.5">
                  {v.status !== "COMPLETED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onMutate(
                          {
                            action: "UPSERT_VOLUNTEER",
                            id: v.id,
                            eventId: v.eventId,
                            volunteerName: v.volunteerName,
                            role: v.role,
                            dutyTitle: v.dutyTitle,
                            assignedVenue: v.assignedVenue,
                            shiftTime: v.shiftTime,
                            contactPhone: v.contactPhone,
                            status: v.status === "ASSIGNED" ? "CHECKED_IN" : "COMPLETED",
                            notes: v.notes,
                          },
                          `Updated ${v.volunteerName} status.`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      <span>{v.status === "ASSIGNED" ? "Check In" : "Complete"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete volunteer ${v.volunteerName}`}
                    onClick={() =>
                      void onMutate(
                        { action: "DELETE_VOLUNTEER", volunteerId: v.id },
                        `Removed volunteer "${v.volunteerName}".`,
                      )
                    }
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
