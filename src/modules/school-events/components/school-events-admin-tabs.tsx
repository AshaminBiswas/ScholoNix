"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Save,
  Settings2,
  Trash2,
  Trophy,
  Wallet,
} from "lucide-react";
import {
  formatEventCurrencyFromPaise,
  majorAmountToPaise,
  type SchoolEventCompetitionRecord,
  type SchoolEventExpenseRecord,
  type SchoolEventSettingsRecord,
  type SchoolEventsWorkspaceSnapshot,
  type SchoolEventVenueRecord,
} from "@/modules/school-events/types";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolEventsMutator } from "./school-events-operations";
import { EVENTS_INPUT_CLS, EventsToggleSwitch } from "./school-events-primitives";

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(filename: string, headers: string[], rows: (string | number | null)[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* -------------------------------------------------------------------------- */
/* TEAMS & COMPETITIONS TAB                                                    */
/* -------------------------------------------------------------------------- */

export function SchoolEventsCompetitionsTab({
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
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [name, setName] = useState("");
  const [competitionType, setCompetitionType] =
    useState<SchoolEventCompetitionRecord["competitionType"]>("INTER_HOUSE");
  const [houseName, setHouseName] = useState("Ruby House");
  const [teamName, setTeamName] = useState("");
  const [categoryTier, setCategoryTier] = useState("Senior Wing");
  const [judgeName, setJudgeName] = useState("");
  const [winnerName, setWinnerName] = useState("");
  const [scorePoints, setScorePoints] = useState("10");
  const [status, setStatus] = useState<SchoolEventCompetitionRecord["status"]>("UPCOMING");

  const houseLeaderboard = useMemo(() => {
    const map = new Map<string, number>();
    for (const comp of snapshot.competitions) {
      const key = (comp.houseName || comp.teamName || "").trim();
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + (comp.scorePoints ?? 0));
    }
    return Array.from(map.entries())
      .map(([house, points]) => ({ house, points }))
      .sort((a, b) => b.points - a.points);
  }, [snapshot.competitions]);

  const resetForm = () => {
    setEditId("");
    setName("");
    setTeamName("");
    setJudgeName("");
    setWinnerName("");
    setScorePoints("10");
    setStatus("UPCOMING");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_COMPETITION",
        id: editId || undefined,
        eventId: eventId || null,
        name: name.trim(),
        competitionType,
        houseName: houseName.trim() || null,
        teamName: teamName.trim() || null,
        categoryTier: categoryTier.trim() || null,
        judgeName: judgeName.trim() || null,
        winnerName: winnerName.trim() || null,
        scorePoints: Math.max(0, Number(scorePoints) || 0),
        status,
      },
      editId ? "Competition entry updated." : "Competition created.",
    );
    if (ok) resetForm();
  };

  return (
    <div className="space-y-4">
      {houseLeaderboard.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Award className="h-4 w-4 text-amber-500" />
            House &amp; Team Points Leaderboard
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {houseLeaderboard.map((entry, idx) => (
              <div
                key={entry.house}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    Rank #{idx + 1}
                  </span>
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {entry.house}
                  </p>
                </div>
                <span className="rounded-xl bg-[#EFEAFF] px-3 py-1 text-sm font-black text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                  {entry.points} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
        >
          <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Trophy className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
            {editId ? "Edit Competition" : "Add Competition / Match"}
          </h3>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Competition Name *
              </label>
              <input
                type="text"
                required
                disabled={!canWrite || busy}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Inter-House Badminton Finals"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Linked Event
              </label>
              <select
                disabled={!canWrite || busy}
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className={EVENTS_INPUT_CLS}
              >
                <option value="">Standalone Competition</option>
                {snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Format
                </label>
                <select
                  disabled={!canWrite || busy}
                  value={competitionType}
                  onChange={(e) =>
                    setCompetitionType(
                      e.target.value as SchoolEventCompetitionRecord["competitionType"],
                    )
                  }
                  className={EVENTS_INPUT_CLS}
                >
                  <option value="INTER_HOUSE">Inter-House</option>
                  <option value="INTER_CLASS">Inter-Class</option>
                  <option value="TEAM">Team</option>
                  <option value="INDIVIDUAL">Individual</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Category Tier
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={categoryTier}
                  onChange={(e) => setCategoryTier(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  House Name
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  placeholder="Ruby / Sapphire"
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Team / Squad
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Team A"
                  className={EVENTS_INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Score Points
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  disabled={!canWrite || busy}
                  value={scorePoints}
                  onChange={(e) => setScorePoints(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Status
                </label>
                <select
                  disabled={!canWrite || busy}
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as SchoolEventCompetitionRecord["status"])
                  }
                  className={EVENTS_INPUT_CLS}
                >
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ONGOING">Ongoing</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Judge / Referee
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={judgeName}
                  onChange={(e) => setJudgeName(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Winner
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={winnerName}
                  onChange={(e) => setWinnerName(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
            </div>
            {canWrite && (
              <div className="flex gap-2">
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
                  {editId ? "Update Competition" : "Save Competition"}
                </button>
              </div>
            )}
          </div>
        </form>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
          <h3 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Competitions &amp; Fixtures ({snapshot.competitions.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Competition</th>
                  <th className="py-2 pr-3">House / Team</th>
                  <th className="py-2 pr-3">Judge / Winner</th>
                  <th className="py-2 pr-3">Points</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
                {snapshot.competitions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No competitions recorded yet.
                    </td>
                  </tr>
                ) : (
                  snapshot.competitions.map((comp) => (
                    <tr key={comp.id}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {comp.name}
                        </p>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {comp.competitionType}
                          {comp.categoryTier ? ` · ${comp.categoryTier}` : ""}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {[comp.houseName, comp.teamName].filter(Boolean).join(" / ") || "Open"}
                      </td>
                      <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        <div>{comp.judgeName ? `Judge: ${comp.judgeName}` : "—"}</div>
                        {comp.winnerName && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            Winner: {comp.winnerName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-[#5B35F5] dark:text-[#A78BFA]">
                        {comp.scorePoints}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded-full bg-[#EFEAFF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                          {comp.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {canWrite && (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditId(comp.id);
                                setEventId(comp.eventId ?? "");
                                setName(comp.name);
                                setCompetitionType(comp.competitionType);
                                setHouseName(comp.houseName ?? "");
                                setTeamName(comp.teamName ?? "");
                                setCategoryTier(comp.categoryTier ?? "");
                                setJudgeName(comp.judgeName ?? "");
                                setWinnerName(comp.winnerName ?? "");
                                setScorePoints(String(comp.scorePoints));
                                setStatus(comp.status);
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
                                  { action: "DELETE_COMPETITION", competitionId: comp.id },
                                  "Competition deleted.",
                                )
                              }
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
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
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* VENUE & RESOURCES TAB                                                       */
/* -------------------------------------------------------------------------- */

export function SchoolEventsVenuesTab({
  snapshot,
  academicSnapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  academicSnapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
}) {
  const [editId, setEditId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [name, setName] = useState("");
  const [venueType, setVenueType] =
    useState<SchoolEventVenueRecord["venueType"]>("Ground");
  const [capacity, setCapacity] = useState("250");
  const [location, setLocation] = useState("Main Campus");
  const [resourcesSummary, setResourcesSummary] = useState("");
  const [bookingDate, setBookingDate] = useState("");
  const [bookingSlot, setBookingSlot] = useState("09:00 – 13:00");
  const [status, setStatus] = useState<SchoolEventVenueRecord["status"]>("BOOKED");

  const rooms = academicSnapshot.rooms ?? [];

  const handleRoomPick = (selectedId: string) => {
    setRoomId(selectedId);
    const matched = rooms.find((r) => r.id === selectedId);
    if (matched) {
      setName(matched.name);
      setCapacity(String(matched.capacity));
      setLocation(matched.location);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_VENUE",
        id: editId || undefined,
        roomId: roomId || null,
        eventId: eventId || null,
        name: name.trim(),
        venueType,
        capacity: Math.max(1, Number(capacity) || 100),
        location: location.trim() || "Main Campus",
        resourcesSummary: resourcesSummary.trim() || null,
        bookingDate: bookingDate || null,
        bookingSlot: bookingSlot.trim() || null,
        status,
      },
      editId ? "Venue booking updated." : "Venue & resources saved.",
    );
    if (ok) {
      setEditId("");
      setName("");
      setResourcesSummary("");
      setBookingDate("");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
      >
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <MapPin className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
          {editId ? "Edit Venue Allocation" : "Allocate Venue & Resources"}
        </h3>
        <div className="space-y-3">
          {rooms.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Import From Campus Rooms
              </label>
              <select
                disabled={!canWrite || busy}
                value={roomId}
                onChange={(e) => handleRoomPick(e.target.value)}
                className={EVENTS_INPUT_CLS}
              >
                <option value="">Custom Venue</option>
                {rooms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.name} ({rm.type} · Cap {rm.capacity})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Venue Name *
            </label>
            <input
              type="text"
              required
              disabled={!canWrite || busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Central Auditorium"
              className={EVENTS_INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Venue Type
              </label>
              <select
                disabled={!canWrite || busy}
                value={venueType}
                onChange={(e) =>
                  setVenueType(e.target.value as SchoolEventVenueRecord["venueType"])
                }
                className={EVENTS_INPUT_CLS}
              >
                <option value="Ground">Ground</option>
                <option value="Auditorium">Auditorium</option>
                <option value="Hall">Hall</option>
                <option value="Lab">Lab</option>
                <option value="Classroom">Classroom</option>
                <option value="Outdoor">Outdoor</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Capacity
              </label>
              <input
                type="number"
                min={1}
                disabled={!canWrite || busy}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className={EVENTS_INPUT_CLS}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Assign to Event
            </label>
            <select
              disabled={!canWrite || busy}
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className={EVENTS_INPUT_CLS}
            >
              <option value="">Unassigned / Reserve Pool</option>
              {snapshot.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Booking Date
              </label>
              <input
                type="date"
                disabled={!canWrite || busy}
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Slot
              </label>
              <input
                type="text"
                disabled={!canWrite || busy}
                value={bookingSlot}
                onChange={(e) => setBookingSlot(e.target.value)}
                placeholder="09:00 – 13:00"
                className={EVENTS_INPUT_CLS}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              AV / Equipment Resources
            </label>
            <input
              type="text"
              disabled={!canWrite || busy}
              value={resourcesSummary}
              onChange={(e) => setResourcesSummary(e.target.value)}
              placeholder="PA System, 200 Chairs, Projector"
              className={EVENTS_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
              Booking Status
            </label>
            <select
              disabled={!canWrite || busy}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as SchoolEventVenueRecord["status"])
              }
              className={EVENTS_INPUT_CLS}
            >
              <option value="BOOKED">Booked</option>
              <option value="AVAILABLE">Available</option>
              <option value="MAINTENANCE">Maintenance</option>
            </select>
          </div>
          {canWrite && (
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
            >
              {editId ? "Update Booking" : "Save Venue Allocation"}
            </button>
          )}
        </div>
      </form>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
        <h3 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Allocated Venues &amp; Campus Logistics ({snapshot.venues.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {snapshot.venues.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-[#CBD5E1] py-10 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No venue allocations recorded yet.
            </div>
          ) : (
            snapshot.venues.map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {v.name}
                      </p>
                      <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {v.venueType} · Cap {v.capacity} · {v.location}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        v.status === "BOOKED"
                          ? "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]"
                          : v.status === "AVAILABLE"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                  {v.eventTitle && (
                    <p className="mt-2 text-xs font-bold text-[#5B35F5] dark:text-[#A78BFA]">
                      Event: {v.eventTitle}
                    </p>
                  )}
                  {v.bookingDate && (
                    <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                      Booked: {v.bookingDate} {v.bookingSlot ? `(${v.bookingSlot})` : ""}
                    </p>
                  )}
                  {v.resourcesSummary && (
                    <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Equipment: {v.resourcesSummary}
                    </p>
                  )}
                </div>
                {canWrite && (
                  <div className="mt-3 flex justify-end gap-1 border-t border-[#E2E8F0] pt-2 dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(v.id);
                        setRoomId(v.roomId ?? "");
                        setEventId(v.eventId ?? "");
                        setName(v.name);
                        setVenueType(v.venueType);
                        setCapacity(String(v.capacity));
                        setLocation(v.location);
                        setResourcesSummary(v.resourcesSummary ?? "");
                        setBookingDate(v.bookingDate ?? "");
                        setBookingSlot(v.bookingSlot ?? "");
                        setStatus(v.status);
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
                          { action: "DELETE_VENUE", venueId: v.id },
                          "Venue removed.",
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
/* EXPENSES & BUDGET TAB                                                       */
/* -------------------------------------------------------------------------- */

export function SchoolEventsBudgetTab({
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
  const [eventId, setEventId] = useState(snapshot.events[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("Stage & Decor");
  const [vendorName, setVendorName] = useState("");
  const [amountMajor, setAmountMajor] = useState("5000");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentStatus, setPaymentStatus] =
    useState<SchoolEventExpenseRecord["paymentStatus"]>("APPROVED");

  const currency = snapshot.settings.defaultCurrency;
  const remainingPaise = snapshot.kpis.totalBudgetPaise - snapshot.kpis.totalSpentPaise;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ok = await onMutate(
      {
        action: "UPSERT_EXPENSE",
        id: editId || undefined,
        eventId: eventId || null,
        title: title.trim(),
        expenseCategory: expenseCategory.trim() || "Logistics",
        vendorName: vendorName.trim() || null,
        amountPaise: majorAmountToPaise(amountMajor),
        expenseDate,
        paymentStatus,
        notes: null,
      },
      editId ? "Expense item updated." : "Expense recorded.",
    );
    if (ok) {
      setEditId("");
      setTitle("");
      setVendorName("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
            Allocated Event Budgets
          </p>
          <p className="mt-1 text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
            {formatEventCurrencyFromPaise(snapshot.kpis.totalBudgetPaise, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
            Recorded Expenses
          </p>
          <p className="mt-1 text-2xl font-black text-[#5B35F5] dark:text-[#A78BFA]">
            {formatEventCurrencyFromPaise(snapshot.kpis.totalSpentPaise, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
            Available Balance
          </p>
          <p
            className={`mt-1 text-2xl font-black ${
              remainingPaise < 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {remainingPaise < 0 ? "-" : ""}
            {formatEventCurrencyFromPaise(Math.abs(remainingPaise), currency)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4"
        >
          <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Wallet className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
            {editId ? "Edit Expense Entry" : "Record Event Expense"}
          </h3>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Event
              </label>
              <select
                disabled={!canWrite || busy}
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className={EVENTS_INPUT_CLS}
              >
                <option value="">General Events Fund</option>
                {snapshot.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Expense Item *
              </label>
              <input
                type="text"
                required
                disabled={!canWrite || busy}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sound System & Trophies"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Category
                </label>
                <input
                  type="text"
                  disabled={!canWrite || busy}
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Amount ({currency === "USD" ? "$" : "₹"}) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  disabled={!canWrite || busy}
                  value={amountMajor}
                  onChange={(e) => setAmountMajor(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Date
                </label>
                <input
                  type="date"
                  required
                  disabled={!canWrite || busy}
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className={EVENTS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Status
                </label>
                <select
                  disabled={!canWrite || busy}
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(
                      e.target.value as SchoolEventExpenseRecord["paymentStatus"],
                    )
                  }
                  className={EVENTS_INPUT_CLS}
                >
                  <option value="PLANNED">Planned</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PAID">Paid</option>
                  <option value="REIMBURSED">Reimbursed</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Vendor
              </label>
              <input
                type="text"
                disabled={!canWrite || busy}
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="Vendor / Supplier Name"
                className={EVENTS_INPUT_CLS}
              />
            </div>
            {canWrite && (
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
              >
                {editId ? "Update Expense" : "Save Expense"}
              </button>
            )}
          </div>
        </form>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
          <h3 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Expense Ledger ({snapshot.expenses.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Date / Vendor</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
                {snapshot.expenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No event expenses logged yet.
                    </td>
                  </tr>
                ) : (
                  snapshot.expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {exp.title}
                        </p>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {exp.expenseCategory}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {exp.eventTitle || "General Fund"}
                      </td>
                      <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        <div>{exp.expenseDate}</div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {exp.vendorName || "—"}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatEventCurrencyFromPaise(exp.amountPaise, currency)}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded-full bg-[#EFEAFF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                          {exp.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {canWrite && (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditId(exp.id);
                                setEventId(exp.eventId ?? "");
                                setTitle(exp.title);
                                setExpenseCategory(exp.expenseCategory);
                                setVendorName(exp.vendorName ?? "");
                                setAmountMajor((exp.amountPaise / 100).toFixed(2));
                                setExpenseDate(exp.expenseDate);
                                setPaymentStatus(exp.paymentStatus);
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
                                  { action: "DELETE_EXPENSE", expenseId: exp.id },
                                  "Expense removed.",
                                )
                              }
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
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
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* REPORTS & ANALYTICS TAB                                                     */
/* -------------------------------------------------------------------------- */

export function SchoolEventsReportsTab({
  snapshot,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
}) {
  const currency = snapshot.settings.defaultCurrency;

  const byCategory = useMemo(() => {
    const map = new Map<string, { count: number; pax: number; budgetPaise: number }>();
    for (const ev of snapshot.events) {
      const cur = map.get(ev.categoryName) ?? { count: 0, pax: 0, budgetPaise: 0 };
      cur.count += 1;
      cur.pax += Math.max(ev.registeredParticipantsCount ?? 0, ev.expectedParticipants ?? 0);
      cur.budgetPaise += ev.budgetPaise ?? 0;
      map.set(ev.categoryName, cur);
    }
    return Array.from(map.entries()).map(([category, stats]) => ({
      category,
      ...stats,
    }));
  }, [snapshot.events]);

  const exportEventsCsv = () => {
    triggerCsvDownload(
      `school-events-${snapshot.academicYear.replace(/[^a-z0-9]/gi, "-")}.csv`,
      ["Title", "Category", "Start Date", "End Date", "Venue", "Participants", "Budget", "Status"],
      snapshot.events.map((ev) => [
        ev.title,
        ev.categoryName,
        ev.startDate,
        ev.endDate,
        ev.venueName ?? "",
        Math.max(ev.registeredParticipantsCount ?? 0, ev.expectedParticipants ?? 0),
        formatEventCurrencyFromPaise(ev.budgetPaise, currency),
        ev.status,
      ]),
    );
  };

  const exportExpensesCsv = () => {
    triggerCsvDownload(
      `school-event-expenses-${snapshot.academicYear.replace(/[^a-z0-9]/gi, "-")}.csv`,
      ["Item", "Event", "Category", "Date", "Vendor", "Amount", "Status"],
      snapshot.expenses.map((ex) => [
        ex.title,
        ex.eventTitle ?? "General Fund",
        ex.expenseCategory,
        ex.expenseDate,
        ex.vendorName ?? "",
        formatEventCurrencyFromPaise(ex.amountPaise, currency),
        ex.paymentStatus,
      ]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B35F5] dark:bg-[#23194B] dark:text-[#A78BFA]">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              School Events Analytics &amp; Exports
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Download CSV summaries or print the unified Academic Calendar PDF report.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportEventsCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Export Events CSV
          </button>
          <button
            type="button"
            onClick={exportExpensesCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#A78BFA]" />
            Export Expenses CSV
          </button>
          <a
            href={`/api/school/academics/calendar/pdf?academicYear=${encodeURIComponent(snapshot.academicYear)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
          >
            Calendar &amp; Events PDF
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <h4 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Category Breakdown ({snapshot.academicYear})
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Events Count</th>
                <th className="py-2 pr-3">Total Participants</th>
                <th className="py-2 pr-3">Allocated Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]/60">
              {byCategory.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No category data yet.
                  </td>
                </tr>
              ) : (
                byCategory.map((row) => (
                  <tr key={row.category}>
                    <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.category}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      {row.count}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      {row.pax.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[#5B35F5] dark:text-[#A78BFA]">
                      {formatEventCurrencyFromPaise(row.budgetPaise, currency)}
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

/* -------------------------------------------------------------------------- */
/* SETTINGS TAB                                                                */
/* -------------------------------------------------------------------------- */

export function SchoolEventsSettingsTab({
  snapshot,
  canManageSettings,
  busy,
  onMutate,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: SchoolEventsMutator;
}) {
  const [settings, setSettings] = useState<SchoolEventSettingsRecord>(snapshot.settings);

  const toggle = (key: keyof Omit<SchoolEventSettingsRecord, "defaultCurrency">) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onMutate(
      {
        action: "SAVE_SETTINGS",
        ...settings,
      },
      "School events governance settings saved.",
    );
  };

  const ruleSwitches: Array<{
    key: keyof Omit<SchoolEventSettingsRecord, "defaultCurrency">;
    label: string;
    desc: string;
  }> = [
    {
      key: "autoSyncCalendar",
      label: "Auto-sync new events to Academic Calendar",
      desc: "Automatically mirror events marked for sync into the monthly calendar grid.",
    },
    {
      key: "allowClassWiseEvents",
      label: "Allow class-specific events",
      desc: "Enable targeting individual classes, sections, or wings.",
    },
    {
      key: "requireApproval",
      label: "Require admin approval before publishing",
      desc: "Hold newly submitted staff events as Planned until approved.",
    },
    {
      key: "lockCompletedEvents",
      label: "Lock completed events",
      desc: "Prevent edits to event details after completion.",
    },
    {
      key: "enableCompetitions",
      label: "Enable competitions & house leaderboard",
      desc: "Track inter-house points, fixtures, judges, and winners.",
    },
    {
      key: "enableBudgetTracking",
      label: "Enable event budget & expense ledger",
      desc: "Track minor-unit allocations and vendor expenses per event.",
    },
  ];

  const notificationSwitches: Array<{
    key: keyof Omit<SchoolEventSettingsRecord, "defaultCurrency">;
    label: string;
  }> = [
    { key: "notifyStudents", label: "Notify Students" },
    { key: "notifyParents", label: "Notify Parents" },
    { key: "notifyTeachers", label: "Notify Teachers" },
    { key: "notifyViaInApp", label: "Deliver In-App Alerts" },
    { key: "notifyViaEmail", label: "Send Email Circulars" },
    { key: "notifyViaSms", label: "Send SMS Reminders" },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Settings2 className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
            Event Governance &amp; Module Rules
          </h3>
          <div className="space-y-3">
            {ruleSwitches.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{item.desc}</p>
                </div>
                <EventsToggleSwitch
                  id={`cfg-${item.key}`}
                  label={item.label}
                  checked={settings[item.key]}
                  disabled={!canManageSettings || busy}
                  onChange={() => toggle(item.key)}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Notifications &amp; Currency
            </h3>
            <div className="mb-4">
              <label className="mb-1 block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                Default Event Budget Currency
              </label>
              <select
                disabled={!canManageSettings || busy}
                value={settings.defaultCurrency}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    defaultCurrency: e.target.value as "INR" | "USD",
                  }))
                }
                className={EVENTS_INPUT_CLS}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {notificationSwitches.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {item.label}
                  </span>
                  <EventsToggleSwitch
                    id={`cfg-${item.key}`}
                    label={item.label}
                    checked={settings[item.key]}
                    disabled={!canManageSettings || busy}
                    onChange={() => toggle(item.key)}
                  />
                </div>
              ))}
            </div>
          </div>

          {canManageSettings ? (
            <div className="flex justify-end rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#7A38E5] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Event Settings
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Settings changes require `academics:settings` admin privileges.
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
