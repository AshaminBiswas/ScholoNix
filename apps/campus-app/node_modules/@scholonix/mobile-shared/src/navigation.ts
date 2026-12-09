import type {
  CampusTabId,
  DriverTabId,
  MobileEntitlementSnapshot,
  MobileTabItem,
} from "./types";

function isModuleEnabled(
  entitlements: MobileEntitlementSnapshot | null | undefined,
  requiredModule?: string,
): boolean {
  if (!requiredModule) return true;
  if (!entitlements) return false;
  return Boolean(entitlements.modules[requiredModule]);
}

/**
 * Resolves role-scoped tabs for the Campus App (Parent, Teacher, Student),
 * gating visibility against the compiled EntitlementSnapshot.
 */
export function getCampusTabsForRole(
  role: string,
  entitlements: MobileEntitlementSnapshot | null | undefined,
): Array<MobileTabItem<CampusTabId>> {
  const norm = role.trim().toUpperCase();

  let raw: Array<{ id: CampusTabId; labelKey: string; requiredModule?: string }>;
  if (
    norm === "TEACHER" ||
    norm === "STAFF" ||
    norm === "PRINCIPAL" ||
    norm === "ACCOUNTANT" ||
    norm === "SCHOOL_ADMIN"
  ) {
    raw = [
      { id: "home", labelKey: "tabs.home" },
      { id: "attendance", labelKey: "tabs.attendance", requiredModule: "attendance" },
      { id: "marks", labelKey: "tabs.marks", requiredModule: "examsResults" },
      { id: "timetable", labelKey: "tabs.timetable", requiredModule: "academics" },
      { id: "chat", labelKey: "tabs.chat", requiredModule: "communications" },
    ];
  } else if (norm === "STUDENT") {
    raw = [
      { id: "home", labelKey: "tabs.home" },
      { id: "timetable", labelKey: "tabs.timetable", requiredModule: "academics" },
      { id: "homework", labelKey: "tabs.homework", requiredModule: "academics" },
      { id: "results", labelKey: "tabs.results", requiredModule: "examsResults" },
      { id: "notices", labelKey: "tabs.notices", requiredModule: "communications" },
    ];
  } else {
    // Default: PARENT / GUARDIAN
    raw = [
      { id: "home", labelKey: "tabs.home" },
      { id: "attendance", labelKey: "tabs.attendance", requiredModule: "attendance" },
      { id: "fees", labelKey: "tabs.fees", requiredModule: "feeLedgers" },
      { id: "bus", labelKey: "tabs.bus" },
      { id: "notices", labelKey: "tabs.notices", requiredModule: "communications" },
    ];
  }

  return raw.map((item) => ({
    ...item,
    enabled: isModuleEnabled(entitlements, item.requiredModule),
  }));
}

/**
 * Resolves navigation tabs for the dedicated Driver App.
 */
export function getDriverTabs(): Array<MobileTabItem<DriverTabId>> {
  return [
    { id: "route", labelKey: "driver.route", enabled: true },
    { id: "passengers", labelKey: "driver.passengers", enabled: true },
    { id: "trip", labelKey: "driver.trip", enabled: true },
    { id: "sos", labelKey: "driver.sos", enabled: true },
  ];
}
