export type CalendarAudienceRole =
  | "ALL"
  | "ADMIN_STAFF"
  | "TEACHERS"
  | "STUDENTS"
  | "PARENTS";

export const CALENDAR_AUDIENCE_ROLES: readonly CalendarAudienceRole[] = [
  "ALL",
  "ADMIN_STAFF",
  "TEACHERS",
  "STUDENTS",
  "PARENTS",
] as const;

export type AcademicWeekdayKey =
  | "MON"
  | "TUE"
  | "WED"
  | "THU"
  | "FRI"
  | "SAT"
  | "SUN";

export const TIMETABLE_DAYS: readonly AcademicWeekdayKey[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
] as const;

export interface AcademicWorkingDaysConfig {
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  periodDurationMinutes: number;
  schoolStartTime: string;
}

export const DEFAULT_WORKING_DAYS_CONFIG: AcademicWorkingDaysConfig = {
  workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
  alternateSaturdaysOff: false,
  periodsPerDay: 7,
  periodDurationMinutes: 45,
  schoolStartTime: "08:30",
};

const JS_DAY_TO_WEEKDAY: readonly AcademicWeekdayKey[] = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

/**
 * Computes total calendar days, working days, weekend offs, and holidays
 * across an inclusive YYYY-MM-DD range for a tenant's Working Days config.
 */
export function calculateWorkingDaysSummary(params: {
  startDateIso: string;
  endDateIso: string;
  config: AcademicWorkingDaysConfig;
  holidayEvents: Array<{ startDate: string; endDate: string; eventType: string }>;
}): {
  totalDays: number;
  workingDays: number;
  holidayDays: number;
  weekendOffDays: number;
} {
  const startMs = Date.parse(`${params.startDateIso.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${params.endDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return { totalDays: 0, workingDays: 0, holidayDays: 0, weekendOffDays: 0 };
  }

  const workingSet = new Set<AcademicWeekdayKey>(params.config.workingWeekdays);
  const holidayDates = new Set<string>();
  for (const ev of params.holidayEvents) {
    if (ev.eventType !== "HOLIDAY") continue;
    const evStart = Date.parse(`${ev.startDate.slice(0, 10)}T00:00:00Z`);
    const evEnd = Date.parse(`${ev.endDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(evStart) || Number.isNaN(evEnd)) continue;
    for (let t = evStart; t <= evEnd; t += 86_400_000) {
      holidayDates.add(new Date(t).toISOString().slice(0, 10));
    }
  }

  let totalDays = 0;
  let workingDays = 0;
  let holidayDays = 0;
  let weekendOffDays = 0;

  for (let t = startMs; t <= endMs; t += 86_400_000) {
    totalDays += 1;
    const d = new Date(t);
    const iso = d.toISOString().slice(0, 10);
    const weekday = JS_DAY_TO_WEEKDAY[d.getUTCDay()]!;
    const dayOfMonth = d.getUTCDate();
    const nthOccurrence = Math.ceil(dayOfMonth / 7);
    const isAltSatOff =
      params.config.alternateSaturdaysOff &&
      weekday === "SAT" &&
      (nthOccurrence === 2 || nthOccurrence === 4);

    if (!workingSet.has(weekday) || isAltSatOff) {
      weekendOffDays += 1;
    } else if (holidayDates.has(iso)) {
      holidayDays += 1;
    } else {
      workingDays += 1;
    }
  }

  return { totalDays, workingDays, holidayDays, weekendOffDays };
}

/**
 * Server + Client safe role/audience + classScope visibility rule for school calendar events.
 */
export function isCalendarEventVisibleToRole(params: {
  audienceRoles?: CalendarAudienceRole[] | null;
  classScope?: string | null;
  viewerRole: string;
  viewerClassNames?: string[];
}): boolean {
  const role = params.viewerRole.toUpperCase();
  const isLeadershipOrAdmin =
    role === "SCHOOL_ADMIN" ||
    role === "PRINCIPAL" ||
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN";

  if (isLeadershipOrAdmin) {
    return true;
  }

  const allowedAudiences =
    params.audienceRoles && params.audienceRoles.length > 0
      ? params.audienceRoles
      : (["ALL"] as CalendarAudienceRole[]);

  if (!allowedAudiences.includes("ALL")) {
    if (role === "TEACHER") {
      if (!allowedAudiences.includes("TEACHERS") && !allowedAudiences.includes("ADMIN_STAFF")) {
        return false;
      }
    } else if (role === "STUDENT") {
      if (!allowedAudiences.includes("STUDENTS")) {
        return false;
      }
    } else if (role === "PARENT" || role === "GUARDIAN") {
      if (!allowedAudiences.includes("PARENTS")) {
        return false;
      }
    } else {
      // Other permitted school staff (ACCOUNTANT, STAFF, HR, etc.)
      if (!allowedAudiences.includes("ADMIN_STAFF")) {
        return false;
      }
    }
  }

  const scope = params.classScope?.trim();
  if (
    scope &&
    scope.toLowerCase() !== "all" &&
    scope.toLowerCase() !== "all classes" &&
    (role === "STUDENT" || role === "PARENT" || role === "GUARDIAN")
  ) {
    const classes = (params.viewerClassNames ?? []).map((c) => c.trim().toLowerCase());
    if (classes.length === 0) return false;
    const scopeLower = scope.toLowerCase();
    return classes.some(
      (c) => scopeLower === c || scopeLower.split(",").map((p) => p.trim()).includes(c),
    );
  }

  return true;
}
