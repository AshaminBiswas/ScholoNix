"use client";

import React, { useState } from "react";
import {
  Atom,
  Award,
  Crown,
  Leaf,
  Lock,
  Medal,
  Palette,
  Rocket,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import {
  ACHIEVEMENT_BADGE_CATALOG,
  AVATAR_PRESET_LABELS,
} from "@/modules/leaderboard/leaderboard-utils";
import type {
  AchievementBadgeCode,
  ApprovedAvatarPreset,
  LeaderboardPeriodType,
  LeaderboardRankedEntry,
  LeaderboardVisibilityMode,
  LeaderboardWorkspaceSnapshot,
} from "@/modules/leaderboard/types";

const CARD =
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";
const SUBTLE =
  "rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] p-3.5 dark:border-[#272B4D] dark:bg-[#10132C]";
const INPUT =
  "w-full rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF] dark:placeholder:text-[#7E87B5]";

type LeaderboardTab = "school" | "class" | "award" | "profiles" | "settings";

function ApprovedAvatarBadge({
  preset,
  displayName,
}: {
  preset: ApprovedAvatarPreset;
  displayName: string;
}) {
  const iconClass = "h-4 w-4";
  const Icon =
    preset === "TROPHY"
      ? Trophy
      : preset === "ROCKET"
        ? Rocket
        : preset === "ATOM"
          ? Atom
          : preset === "LEAF"
            ? Leaf
            : preset === "PALETTE"
              ? Palette
              : preset === "MEDAL"
                ? Medal
                : preset === "OWL"
                  ? Sparkles
                  : Star;

  return (
    <span
      title={`${displayName} · ${AVATAR_PRESET_LABELS[preset]}`}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]"
    >
      <Icon className={iconClass} aria-hidden="true" />
    </span>
  );
}

function RankedTable({
  rows,
  emptyText,
}: {
  rows: LeaderboardRankedEntry[];
  emptyText: string;
}) {
  if (rows.length === 0) {
    return (
      <div className={`${CARD} text-center py-10`}>
        <Trophy className="mx-auto h-9 w-9 text-[#663CF6] dark:text-[#A78BFA]" />
        <p className="mt-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
          {emptyText}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {rows.map((entry) => (
        <div
          key={entry.studentId}
          className={`${CARD} flex flex-wrap items-center justify-between gap-4 py-3.5 ${
            entry.isCurrentViewer
              ? "border-[#663CF6] ring-2 ring-[#663CF6]/20 dark:border-[#8B5CF6]"
              : ""
          }`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold ${
                entry.rank === 1
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  : entry.rank === 2
                    ? "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                    : entry.rank === 3
                      ? "bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300"
                      : "bg-[#F1F3FC] text-[#4D5072] dark:bg-[#1D2246] dark:text-[#B4BDD9]"
              }`}
            >
              #{entry.rank}
            </span>
            <ApprovedAvatarBadge preset={entry.avatarPreset} displayName={entry.displayName} />
            <div>
              <p className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                {entry.displayName}
                {entry.isCurrentViewer && (
                  <span className="ml-2 rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                    You
                  </span>
                )}
              </p>
              <p className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                {entry.className} - {entry.sectionName} · {entry.badgeCount} badge(s)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {entry.badges.slice(0, 3).map((b, idx) => (
              <span
                key={`${entry.studentId}-${b.code}-${idx}`}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  ACHIEVEMENT_BADGE_CATALOG[b.code]?.colorClass ??
                  "bg-[#EDE7FF] text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                }`}
              >
                {b.title}
              </span>
            ))}
            <span className="rounded-xl bg-[#663CF6] px-3 py-1 text-xs font-extrabold text-white">
              {entry.totalPoints} pts
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function LeaderboardWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: LeaderboardWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<LeaderboardWorkspaceSnapshot>(initialWorkspace);
  const defaultTab: LeaderboardTab =
    initialWorkspace.settings.visibilityMode === "CLASS_ONLY" &&
    !initialWorkspace.canAwardRecognition
      ? "class"
      : "school";
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(defaultTab);
  const [selectedClass, setSelectedClass] = useState<string>(
    initialWorkspace.selectedClassName ?? initialWorkspace.availableClasses[0]?.name ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Award recognition form state
  const [awardStudentId, setAwardStudentId] = useState<string>(
    initialWorkspace.rosterOptions?.[0]?.studentId ?? "",
  );
  const [awardTitle, setAwardTitle] = useState<string>("");
  const [badgeCode, setBadgeCode] = useState<AchievementBadgeCode>("ACADEMIC_STAR");
  const [points, setPoints] = useState<string>("25");
  const [reason, setReason] = useState<string>("");

  // Public display profile moderation state
  const [profStudentId, setProfStudentId] = useState<string>(
    initialWorkspace.rosterOptions?.[0]?.studentId ?? "",
  );
  const [publishedDisplayName, setPublishedDisplayName] = useState<string>(
    initialWorkspace.rosterOptions?.[0]?.publishedDisplayName ?? "",
  );
  const [avatarPreset, setAvatarPreset] = useState<ApprovedAvatarPreset>(
    initialWorkspace.rosterOptions?.[0]?.avatarPreset ?? "STAR",
  );
  const [displayApproved, setDisplayApproved] = useState<boolean>(true);
  const [avatarApproved, setAvatarApproved] = useState<boolean>(true);

  // Settings form state
  const [enabled, setEnabled] = useState<boolean>(initialWorkspace.settings.enabled);
  const [visibilityMode, setVisibilityMode] = useState<LeaderboardVisibilityMode>(
    initialWorkspace.settings.visibilityMode,
  );
  const [allowParentVisibility, setAllowParentVisibility] = useState<boolean>(
    initialWorkspace.settings.allowParentVisibility,
  );
  const [periodType, setPeriodType] = useState<LeaderboardPeriodType>(
    initialWorkspace.settings.periodType,
  );
  const [activePeriodLabel, setActivePeriodLabel] = useState<string>(
    initialWorkspace.settings.activePeriodLabel,
  );
  const [periodStartDate, setPeriodStartDate] = useState<string>(
    initialWorkspace.settings.periodStartDate,
  );
  const [periodEndDate, setPeriodEndDate] = useState<string>(
    initialWorkspace.settings.periodEndDate ?? "",
  );
  const [maxDisplayCount, setMaxDisplayCount] = useState<string>(
    String(initialWorkspace.settings.maxDisplayCount),
  );

  async function refreshWorkspace(clsOverride?: string) {
    const targetCls = clsOverride ?? selectedClass;
    const qs = targetCls ? `?className=${encodeURIComponent(targetCls)}` : "";
    const res = await fetch(`/api/school/leaderboard${qs}`, { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      setWorkspace(json.workspace as LeaderboardWorkspaceSnapshot);
    }
  }

  async function submitAction(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to update leaderboard.",
        });
        return false;
      }
      await refreshWorkspace();
      setFeedback({ ok: true, text: successText });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error while saving leaderboard update." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (workspace.isHiddenByPolicy) {
    return (
      <div className={`${CARD} text-center py-12`}>
        <Lock className="mx-auto h-10 w-10 text-[#663CF6] dark:text-[#A78BFA]" />
        <h1 className="mt-3 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
          Leaderboard Visibility Restricted
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#4D5072] dark:text-[#9EA4C8]">
          {workspace.hiddenReason}
        </p>
      </div>
    );
  }

  const showSchoolTab =
    workspace.canAwardRecognition || workspace.settings.visibilityMode !== "CLASS_ONLY";

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Leaderboard &amp; Student Recognition – Basic
            </h1>
            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            Period: {workspace.settings.activePeriodLabel} ({workspace.settings.periodType}) ·
            Published display names &amp; approved avatars only
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Privacy Protected Board
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Active Period
          </span>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {workspace.settings.activePeriodLabel}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Since {workspace.settings.periodStartDate}
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            {workspace.myStanding ? "Your School Rank" : "School Top Leader"}
          </span>
          <p className="mt-2 text-lg font-extrabold text-[#663CF6] dark:text-[#C4B5FD]">
            {workspace.myStanding
              ? workspace.myStanding.schoolRank
                ? `#${workspace.myStanding.schoolRank}`
                : "Class View"
              : workspace.schoolLeaderboard[0]?.displayName ?? "No awards yet"}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.myStanding
              ? `${workspace.myStanding.totalPoints} total points`
              : `${workspace.schoolLeaderboard[0]?.totalPoints ?? 0} pts`}
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            {workspace.myStanding ? "Your Class Rank" : "Class Top Leader"}
          </span>
          <p className="mt-2 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.myStanding
              ? workspace.myStanding.classRank
                ? `#${workspace.myStanding.classRank}`
                : "—"
              : workspace.classLeaderboard[0]?.displayName ?? "No awards yet"}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.selectedClassName ?? "All Classes"}
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Recognition Entries
          </span>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {workspace.recentAchievements.filter((a) => a.status === "ACTIVE").length}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Mode: {workspace.settings.visibilityMode}
          </p>
        </div>
      </div>

      {/* Micro-Navigation Tabs */}
      <nav
        aria-label="Leaderboard Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E5E8F5] bg-white/90 p-2 dark:border-[#272B4D] dark:bg-[#141731]/90"
      >
        {[
          { id: "school" as const, label: "School Leaderboard", icon: Crown, show: showSchoolTab },
          { id: "class" as const, label: "Class Leaderboard", icon: Users, show: true },
          { id: "award" as const, label: "Award Badges & Points", icon: Award, show: workspace.canAwardRecognition },
          { id: "profiles" as const, label: "Display & Avatars", icon: UserCheck, show: workspace.canModerateProfiles },
          { id: "settings" as const, label: "Visibility & Period", icon: Settings, show: workspace.canConfigureSettings },
        ]
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selected
                    ? "bg-[#663CF6] text-white shadow-xs"
                    : "text-[#4D5072] hover:bg-[#F3F5FC] hover:text-[#08093B] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: School-Wide Leaderboard */}
      {activeTab === "school" && showSchoolTab && (
        <RankedTable
          rows={workspace.schoolLeaderboard}
          emptyText="No recognition points awarded yet for this school period."
        />
      )}

      {/* TAB 2: Class-Wise Leaderboard */}
      {activeTab === "class" && (
        <div className="space-y-4">
          {workspace.availableClasses.length > 0 && (
            <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
              <label
                htmlFor="leaderboard-class-select"
                className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]"
              >
                Class Leaderboard:
              </label>
              <select
                id="leaderboard-class-select"
                className={`${INPUT} max-w-xs`}
                value={selectedClass}
                disabled={
                  !workspace.canAwardRecognition &&
                  workspace.settings.visibilityMode === "CLASS_ONLY"
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedClass(val);
                  void refreshWorkspace(val);
                }}
              >
                {workspace.availableClasses.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <RankedTable
            rows={workspace.classLeaderboard}
            emptyText={`No recognition points recorded for ${selectedClass || "this class"} yet.`}
          />
        </div>
      )}

      {/* TAB 3: Teacher / Admin Award & Manage */}
      {activeTab === "award" && workspace.canAwardRecognition && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className={CARD} aria-label="Award Recognition Entry">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Award Points &amp; Achievement Badge
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await submitAction(
                  {
                    action: "AWARD_RECOGNITION",
                    studentId: awardStudentId,
                    title: awardTitle,
                    badgeCode,
                    points: Number(points),
                    reason: reason.trim() || null,
                  },
                  "Achievement badge and points awarded.",
                );
                if (ok) {
                  setAwardTitle("");
                  setReason("");
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="award-student"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Student
                </label>
                <select
                  id="award-student"
                  className={INPUT}
                  value={awardStudentId}
                  onChange={(e) => setAwardStudentId(e.target.value)}
                >
                  {(workspace.rosterOptions ?? []).map((stu) => (
                    <option key={stu.studentId} value={stu.studentId}>
                      {stu.studentName} ({stu.className} - {stu.sectionName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="award-title"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Achievement Title
                </label>
                <input
                  id="award-title"
                  className={INPUT}
                  placeholder="e.g. Science Olympiad Gold Medal"
                  value={awardTitle}
                  onChange={(e) => setAwardTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="award-badge"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Badge Type
                  </label>
                  <select
                    id="award-badge"
                    className={INPUT}
                    value={badgeCode}
                    onChange={(e) => setBadgeCode(e.target.value as AchievementBadgeCode)}
                  >
                    {Object.entries(ACHIEVEMENT_BADGE_CATALOG).map(([code, meta]) => (
                      <option key={code} value={code}>
                        {meta.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="award-points"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Points (1–500)
                  </label>
                  <input
                    id="award-points"
                    type="number"
                    min={1}
                    max={500}
                    className={INPUT}
                    value={points}
                    onChange={(e) => setPoints(e.target.value)}
                    required
                  />
                </div>
              </div>
              <input
                className={INPUT}
                placeholder="Optional note / recognition reason..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <button
                type="submit"
                disabled={busy || !awardStudentId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                Award Points
              </button>
            </form>
          </section>

          <section className={CARD} aria-label="Recent Recognition History">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Recent Recognition Log ({workspace.recentAchievements.length})
            </h2>
            <div className="mt-4 space-y-2 max-h-96 overflow-y-auto pr-1">
              {workspace.recentAchievements.map((item) => (
                <div
                  key={item.id}
                  className={`${SUBTLE} flex items-center justify-between gap-2 text-xs`}
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {item.displayName} · +{item.points} pts ({item.badgeTitle})
                    </p>
                    <p className="text-[11px] text-[#5E638B] dark:text-[#98A0CA]">
                      {item.title} · {item.awardDate} by {item.awardedByName}
                    </p>
                  </div>
                  {item.status === "ACTIVE" ? (
                    (workspace.canConfigureSettings ||
                      item.awardedByUserId === workspace.viewerUserId) && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Revoke ${item.title}`}
                        onClick={() =>
                          submitAction(
                            { action: "REVOKE_RECOGNITION", entryId: item.id },
                            "Recognition entry revoked.",
                          )
                        }
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      REVOKED
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Published Display Names & Approved Avatars */}
      {activeTab === "profiles" && workspace.canModerateProfiles && (
        <section className={CARD} aria-label="Published Display Name and Avatar Moderation">
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Manage Published Display Name &amp; Approved Avatar
          </h2>
          <p className="mt-1 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
            Control public display labels and avatar badges without exposing full student records on leaderboards.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitAction(
                {
                  action: "UPDATE_PUBLIC_PROFILE",
                  studentId: profStudentId,
                  publishedDisplayName: publishedDisplayName.trim() || null,
                  displayApproved,
                  avatarPreset,
                  approvedAvatarUrl: null,
                  avatarApproved,
                },
                "Student public leaderboard profile updated.",
              );
            }}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="profile-student"
                className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
              >
                Select Student
              </label>
              <select
                id="profile-student"
                className={INPUT}
                value={profStudentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setProfStudentId(id);
                  const found = workspace.rosterOptions?.find((r) => r.studentId === id);
                  setPublishedDisplayName(found?.publishedDisplayName ?? "");
                  setAvatarPreset(found?.avatarPreset ?? "STAR");
                  setDisplayApproved(found?.displayApproved ?? true);
                  setAvatarApproved(found?.avatarApproved ?? true);
                }}
              >
                {(workspace.rosterOptions ?? []).map((stu) => (
                  <option key={stu.studentId} value={stu.studentId}>
                    {stu.studentName} ({stu.className})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="profile-display-name"
                className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
              >
                Published Display Name (leave blank for safe First + Initial)
              </label>
              <input
                id="profile-display-name"
                className={INPUT}
                placeholder="e.g. Aarav S. or Team Captain Aarav"
                value={publishedDisplayName}
                onChange={(e) => setPublishedDisplayName(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="profile-avatar-preset"
                className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
              >
                Approved Avatar Preset
              </label>
              <select
                id="profile-avatar-preset"
                className={INPUT}
                value={avatarPreset}
                onChange={(e) => setAvatarPreset(e.target.value as ApprovedAvatarPreset)}
              >
                {Object.entries(AVATAR_PRESET_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={displayApproved}
                  onChange={(e) => setDisplayApproved(e.target.checked)}
                />
                Approve display name
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={avatarApproved}
                  onChange={(e) => setAvatarApproved(e.target.checked)}
                />
                Approve avatar badge
              </label>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={busy || !profStudentId}
                className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                Save Public Display Profile
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 5: School Visibility & Period Config (Admin / Principal) */}
      {activeTab === "settings" && workspace.canConfigureSettings && (
        <section className={CARD} aria-label="Leaderboard Visibility and Period Settings">
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            School Visibility &amp; Leaderboard Period Configuration
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitAction(
                {
                  action: "UPDATE_SETTINGS",
                  enabled,
                  visibilityMode,
                  allowParentVisibility,
                  periodType,
                  activePeriodLabel,
                  periodStartDate,
                  periodEndDate: periodEndDate.trim() || null,
                  maxDisplayCount: Number(maxDisplayCount),
                },
                "Leaderboard visibility & period configuration saved.",
              );
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="settings-visibility"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Student Visibility Mode
                </label>
                <select
                  id="settings-visibility"
                  className={INPUT}
                  value={visibilityMode}
                  onChange={(e) => setVisibilityMode(e.target.value as LeaderboardVisibilityMode)}
                >
                  <option value="SCHOOL_AND_CLASS">School-Wide &amp; Class-Wise</option>
                  <option value="CLASS_ONLY">Own Class Only</option>
                  <option value="TOP_10_ONLY">Top 10 Highlight Only</option>
                  <option value="ADMIN_ONLY">Faculty &amp; Admin Only (Hidden from Students)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="settings-period-type"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Leaderboard Period Cycle
                </label>
                <select
                  id="settings-period-type"
                  className={INPUT}
                  value={periodType}
                  onChange={(e) => setPeriodType(e.target.value as LeaderboardPeriodType)}
                >
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                  <option value="TERM">Term</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="settings-period-label"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Period Display Label
                </label>
                <input
                  id="settings-period-label"
                  className={INPUT}
                  value={activePeriodLabel}
                  onChange={(e) => setActivePeriodLabel(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="settings-start-date"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Period Start Date
                </label>
                <input
                  id="settings-start-date"
                  type="date"
                  className={INPUT}
                  value={periodStartDate}
                  onChange={(e) => setPeriodStartDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="settings-end-date"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Period End Date (Optional)
                </label>
                <input
                  id="settings-end-date"
                  type="date"
                  className={INPUT}
                  value={periodEndDate}
                  onChange={(e) => setPeriodEndDate(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="settings-max-count"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Max Displayed Ranks
                </label>
                <input
                  id="settings-max-count"
                  type="number"
                  min={5}
                  max={100}
                  className={INPUT}
                  value={maxDisplayCount}
                  onChange={(e) => setMaxDisplayCount(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                Enable Student Recognition &amp; Leaderboard
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowParentVisibility}
                  onChange={(e) => setAllowParentVisibility(e.target.checked)}
                />
                Allow Parent Portal visibility
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                Save Visibility &amp; Period Settings
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
