export type AppThemeMode = "light" | "dark" | "system";
export type AppLocaleCode = "en" | "hi" | "bn" | "ar";
export type AppTextSize = "small" | "medium" | "large";
export type AppTwoFactorMethod = "SMS OTP" | "Email OTP" | "Authenticator App";

export interface AppSettingsNotificationsDTO {
  push: boolean;
  attendance: boolean;
  schedule: boolean;
  assignments: boolean;
  exams: boolean;
  students: boolean;
  announcements: boolean;
  messages: boolean;
  leave: boolean;
}

export interface AppSettingsDeviceDTO {
  id: string;
  name: string;
  platform: string;
  lastActiveLabel: string;
  location: string;
  current: boolean;
}

export interface AppSettingsRatingDTO {
  rating: number;
  feedback: string;
  submittedAt: string;
}

export interface AppSettingsWorkspaceDTO {
  userId: string;
  role: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxAvatarBytes: number;
  };
  avatarUrl: string | null;
  preferences: {
    theme: AppThemeMode;
    language: AppLocaleCode;
    textSize: AppTextSize;
    autoDownload: boolean;
    cacheSizeMb: number;
  };
  notifications: AppSettingsNotificationsDTO;
  security: {
    twoFactorEnabled: boolean;
    twoFactorMethod: AppTwoFactorMethod;
    emailVerified: boolean;
    phoneVerified: boolean;
    devices: AppSettingsDeviceDTO[];
  };
  about: {
    appVersion: string;
    buildNumber: string;
    lastRating: AppSettingsRatingDTO | null;
  };
}
