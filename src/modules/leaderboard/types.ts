export type LeaderboardVisibilityMode =
  | "SCHOOL_AND_CLASS"
  | "CLASS_ONLY"
  | "TOP_10_ONLY"
  | "ADMIN_ONLY";

export type LeaderboardPeriodType = "WEEKLY" | "MONTHLY" | "TERM" | "ANNUAL";

export type ApprovedAvatarPreset =
  | "STAR"
  | "OWL"
  | "ROCKET"
  | "TROPHY"
  | "ATOM"
  | "LEAF"
  | "PALETTE"
  | "MEDAL";

export type AchievementBadgeCode =
  | "ACADEMIC_STAR"
  | "PERFECT_ATTENDANCE"
  | "MOST_IMPROVED"
  | "STEAM_INNOVATOR"
  | "SPORTS_CHAMPION"
  | "LEADERSHIP"
  | "KINDNESS_CITIZEN"
  | "ARTS_CREATIVE";

export interface LeaderboardSettingsRecord {
  enabled: boolean;
  visibilityMode: LeaderboardVisibilityMode;
  allowParentVisibility: boolean;
  periodType: LeaderboardPeriodType;
  activePeriodLabel: string;
  periodStartDate: string; // YYYY-MM-DD
  periodEndDate: string | null; // YYYY-MM-DD
  maxDisplayCount: number;
  updatedAt: string;
}

export interface StudentPublicRecognitionProfile {
  studentId: string;
  publishedDisplayName: string | null;
  displayApproved: boolean;
  avatarPreset: ApprovedAvatarPreset;
  approvedAvatarUrl: string | null;
  avatarApproved: boolean;
  updatedByName: string;
  updatedAt: string;
}

export interface StudentAchievementEntryRecord {
  id: string;
  schoolId: string;
  studentId: string;
  className: string;
  sectionName: string;
  title: string;
  badgeCode: AchievementBadgeCode;
  badgeTitle: string;
  points: number;
  reason: string | null;
  awardDate: string; // YYYY-MM-DD
  awardedByUserId: string;
  awardedByName: string;
  awardedByRole: string;
  status: "ACTIVE" | "REVOKED";
  createdAt: string;
}

export interface LeaderboardRankedEntry {
  studentId: string;
  rank: number;
  displayName: string;
  avatarPreset: ApprovedAvatarPreset;
  approvedAvatarUrl: string | null;
  className: string;
  sectionName: string;
  totalPoints: number;
  badgeCount: number;
  badges: Array<{ code: AchievementBadgeCode; title: string; points: number; awardDate: string }>;
  isCurrentViewer?: boolean;
}

export interface LeaderboardAchievementViewItem {
  id: string;
  studentId: string;
  displayName: string;
  className: string;
  sectionName: string;
  title: string;
  badgeCode: AchievementBadgeCode;
  badgeTitle: string;
  points: number;
  reason: string | null;
  awardDate: string;
  awardedByUserId: string;
  awardedByName: string;
  status: "ACTIVE" | "REVOKED";
}

export interface LeaderboardRosterStudentOption {
  studentId: string;
  studentName: string;
  safeDisplayName: string;
  className: string;
  sectionName: string;
  publishedDisplayName: string | null;
  displayApproved: boolean;
  avatarPreset: ApprovedAvatarPreset;
  avatarApproved: boolean;
}

export interface LeaderboardWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canAwardRecognition: boolean;
  canConfigureSettings: boolean;
  canModerateProfiles: boolean;
  viewerUserId: string;
  viewerClassName: string | null;
  isHiddenByPolicy: boolean;
  hiddenReason: string | null;
  settings: LeaderboardSettingsRecord;
  availableClasses: Array<{ name: string; sections: string[] }>;
  schoolLeaderboard: LeaderboardRankedEntry[];
  classLeaderboard: LeaderboardRankedEntry[];
  selectedClassName: string | null;
  myStanding: {
    studentId: string | null;
    displayName: string | null;
    schoolRank: number | null;
    classRank: number | null;
    totalPoints: number;
    badges: Array<{ code: AchievementBadgeCode; title: string; awardDate: string }>;
  } | null;
  recentAchievements: LeaderboardAchievementViewItem[];
  rosterOptions?: LeaderboardRosterStudentOption[];
}
