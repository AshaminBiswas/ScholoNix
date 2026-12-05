export type MobileAppSurface = "campus" | "driver";

export type CampusRole = "PARENT" | "GUARDIAN" | "TEACHER" | "STUDENT";

export type DriverRole = "DRIVER" | "STAFF" | "SCHOOL_ADMIN";

export type MobileLocale = "en" | "hi" | "ar";

export interface MobileEntitlementSnapshot {
  planTier: string;
  planCode: string;
  planName: string;
  modules: Record<string, boolean>;
  limits: Record<string, number>;
}

export interface MobileSubscriptionLifecycle {
  state: "TRIALING" | "ACTIVE" | "GRACE_PERIOD" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
  isOperationalAllowed: boolean;
  isExportAllowed: boolean;
  trialEndsAt: string | null;
}

export interface MobileSessionPayload {
  token: string;
  expiresAt: string;
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
    schoolId: string;
  };
  school: {
    id: string;
    name: string;
    slug: string;
    country: string;
  };
  entitlements: MobileEntitlementSnapshot;
  lifecycle: MobileSubscriptionLifecycle;
}

export type CampusTabId =
  | "home"
  | "attendance"
  | "fees"
  | "bus"
  | "notices"
  | "marks"
  | "timetable"
  | "homework"
  | "results"
  | "chat";

export type DriverTabId = "route" | "passengers" | "trip" | "sos";

export interface MobileTabItem<T extends string = string> {
  id: T;
  labelKey: string;
  requiredModule?: string;
  enabled: boolean;
}
