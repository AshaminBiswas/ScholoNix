import type {
  AchievementBadgeCode,
  ApprovedAvatarPreset,
  LeaderboardRankedEntry,
  LeaderboardSettingsRecord,
  StudentAchievementEntryRecord,
  StudentPublicRecognitionProfile,
} from "./types";

export const ACHIEVEMENT_BADGE_CATALOG: Record<
  AchievementBadgeCode,
  { title: string; colorClass: string }
> = {
  ACADEMIC_STAR: {
    title: "Academic Star",
    colorClass: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  PERFECT_ATTENDANCE: {
    title: "Perfect Attendance",
    colorClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  MOST_IMPROVED: {
    title: "Most Improved",
    colorClass: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  STEAM_INNOVATOR: {
    title: "STEM Innovator",
    colorClass: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  },
  SPORTS_CHAMPION: {
    title: "Sports Champion",
    colorClass: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  LEADERSHIP: {
    title: "Student Leadership",
    colorClass: "bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
  },
  KINDNESS_CITIZEN: {
    title: "Model Citizen",
    colorClass: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
  },
  ARTS_CREATIVE: {
    title: "Arts & Culture",
    colorClass: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
};

export const AVATAR_PRESET_LABELS: Record<ApprovedAvatarPreset, string> = {
  STAR: "Rising Star",
  OWL: "Scholar Owl",
  ROCKET: "Explorer Rocket",
  TROPHY: "Champion Cup",
  ATOM: "Science Atom",
  LEAF: "Eco Leaf",
  PALETTE: "Creative Studio",
  MEDAL: "Merit Medal",
};

/**
 * Produces a privacy-safe student display label when no explicit published display name is approved.
 * Converts "Aarav Sharma" -> "Aarav S." so admission numbers/full PII are never leaked on boards.
 */
export function toDefaultSafeDisplayName(rawFullName: string): string {
  const parts = rawFullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Student";
  if (parts.length === 1) return parts[0]!.slice(0, 32);
  const first = parts[0]!;
  const lastInitial = parts[parts.length - 1]!.charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}

export function resolveApprovedDisplayProfile(
  rawFullName: string,
  profile?: StudentPublicRecognitionProfile | null,
): {
  displayName: string;
  avatarPreset: ApprovedAvatarPreset;
  approvedAvatarUrl: string | null;
} {
  const displayName =
    profile?.displayApproved && profile.publishedDisplayName?.trim()
      ? profile.publishedDisplayName.trim()
      : toDefaultSafeDisplayName(rawFullName);

  const avatarPreset: ApprovedAvatarPreset = profile?.avatarPreset ?? "STAR";
  const approvedAvatarUrl =
    profile?.avatarApproved && profile.approvedAvatarUrl?.trim()
      ? profile.approvedAvatarUrl.trim()
      : null;

  return { displayName, avatarPreset, approvedAvatarUrl };
}

export function isAwardInsidePeriod(
  awardDate: string,
  settings: Pick<LeaderboardSettingsRecord, "periodStartDate" | "periodEndDate">,
): boolean {
  if (settings.periodStartDate && awardDate < settings.periodStartDate) return false;
  if (settings.periodEndDate && awardDate > settings.periodEndDate) return false;
  return true;
}

export function computeRankedLeaderboard(params: {
  students: Array<{ id: string; studentName: string; currentGrade: string; currentSection: string }>;
  profilesByStudentId: Record<string, StudentPublicRecognitionProfile>;
  entries: StudentAchievementEntryRecord[];
  settings: LeaderboardSettingsRecord;
  classFilter?: string | null;
  viewerStudentId?: string | null;
}): LeaderboardRankedEntry[] {
  const classLower = params.classFilter?.trim().toLowerCase() || null;
  const studentMap = new Map(params.students.map((s) => [s.id, s]));

  const aggMap = new Map<
    string,
    {
      totalPoints: number;
      badges: Array<{ code: AchievementBadgeCode; title: string; points: number; awardDate: string }>;
    }
  >();

  for (const entry of params.entries) {
    if (entry.status !== "ACTIVE") continue;
    if (!isAwardInsidePeriod(entry.awardDate, params.settings)) continue;
    const stu = studentMap.get(entry.studentId);
    if (!stu) continue;
    if (classLower && stu.currentGrade.trim().toLowerCase() !== classLower) continue;

    const bucket = aggMap.get(stu.id) ?? { totalPoints: 0, badges: [] };
    bucket.totalPoints += entry.points;
    bucket.badges.push({
      code: entry.badgeCode,
      title: entry.badgeTitle,
      points: entry.points,
      awardDate: entry.awardDate,
    });
    aggMap.set(stu.id, bucket);
  }

  const rows: Omit<LeaderboardRankedEntry, "rank">[] = [];
  for (const [studentId, agg] of aggMap.entries()) {
    const stu = studentMap.get(studentId)!;
    const resolved = resolveApprovedDisplayProfile(
      stu.studentName,
      params.profilesByStudentId[studentId],
    );
    rows.push({
      studentId,
      displayName: resolved.displayName,
      avatarPreset: resolved.avatarPreset,
      approvedAvatarUrl: resolved.approvedAvatarUrl,
      className: stu.currentGrade,
      sectionName: stu.currentSection || "A",
      totalPoints: agg.totalPoints,
      badgeCount: agg.badges.length,
      badges: agg.badges.slice(0, 5),
      isCurrentViewer: Boolean(params.viewerStudentId && params.viewerStudentId === studentId),
    });
  }

  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.badgeCount !== a.badgeCount) return b.badgeCount - a.badgeCount;
    return a.displayName.localeCompare(b.displayName);
  });

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}
