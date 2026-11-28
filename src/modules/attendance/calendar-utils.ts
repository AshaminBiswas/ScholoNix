import type {
  AttendanceAnalytics,
  AttendanceSessionRecord,
  AttendanceWorkspaceSnapshot,
  SchoolCalendarEventRecord,
} from "./types";

export function canonicalDateInTimezone(timeZone: string = "Asia/Kolkata"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC ISO date
  }
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Builds a 100% free Google Calendar quick-add template URL (no OAuth or billing required).
 */
export function buildGoogleCalendarTemplateUrl(
  event: {
    title: string;
    startDate: string;
    endDate: string;
    isAllDay?: boolean;
    startTime?: string | null;
    endTime?: string | null;
    description?: string | null;
    classScope?: string | null;
  },
  schoolName: string,
): string {
  const params = new URLSearchParams();
  params.set("action", "TEMPLATE");
  params.set("text", `${event.title} — ${schoolName}`);

  if (event.isAllDay || !event.startTime || !event.endTime) {
    // Google Calendar all-day end date is exclusive
    const startCompact = toCompactDate(event.startDate);
    const endExclusive = toCompactDate(addDaysIso(event.endDate, 1));
    params.set("dates", `${startCompact}/${endExclusive}`);
  } else {
    const startT = `${event.startTime.replace(":", "")}00`;
    const endT = `${event.endTime.replace(":", "")}00`;
    params.set("dates", `${toCompactDate(event.startDate)}T${startT}/${toCompactDate(event.endDate)}T${endT}`);
  }

  const detailsParts = [
    event.classScope ? `Scope: ${event.classScope}` : "",
    event.description || "",
  ].filter(Boolean);
  if (detailsParts.length > 0) {
    params.set("details", detailsParts.join("\n"));
  }
  params.set("location", schoolName);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates an RFC 5545 iCalendar (.ics) feed subscribable for free inside Google Calendar ("From URL").
 */
export function generateIcsFeed(params: {
  schoolName: string;
  schoolSlug: string;
  timezone: string;
  events: SchoolCalendarEventRecord[];
  sessions?: AttendanceSessionRecord[];
}): string {
  const { schoolName, schoolSlug, timezone, events, sessions = [] } = params;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//ScholoNix//${escapeIcsText(schoolSlug)} Attendance Calendar//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`${schoolName} — Attendance & Academic Calendar`)}`,
    `X-WR-TIMEZONE:${escapeIcsText(timezone)}`,
  ];

  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  for (const ev of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:evt-${ev.id}@scholonix.com`);
    lines.push(`DTSTAMP:${dtStamp}`);
    if (ev.isAllDay || !ev.startTime || !ev.endTime) {
      lines.push(`DTSTART;VALUE=DATE:${toCompactDate(ev.startDate)}`);
      lines.push(`DTEND;VALUE=DATE:${toCompactDate(addDaysIso(ev.endDate, 1))}`);
    } else {
      lines.push(`DTSTART:${toCompactDate(ev.startDate)}T${ev.startTime.replace(":", "")}00`);
      lines.push(`DTEND:${toCompactDate(ev.endDate)}T${ev.endTime.replace(":", "")}00`);
    }
    lines.push(`SUMMARY:${escapeIcsText(`[${ev.eventType}] ${ev.title}`)}`);
    if (ev.description || ev.classScope) {
      const desc = [ev.classScope ? `Scope: ${ev.classScope}` : "", ev.description ?? ""]
        .filter(Boolean)
        .join(" | ");
      lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    }
    lines.push("END:VEVENT");
  }

  for (const sess of sessions.slice(0, 60)) {
    const label =
      sess.mode === "DAILY_START"
        ? `Day-Start Attendance: ${sess.className}-${sess.sectionName}`
        : `Class Attendance (${sess.subjectName} · ${sess.periodLabel}): ${sess.className}-${sess.sectionName}`;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:sess-${sess.id}@scholonix.com`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${toCompactDate(sess.attendanceDate)}`);
    lines.push(`DTEND;VALUE=DATE:${toCompactDate(addDaysIso(sess.attendanceDate, 1))}`);
    lines.push(`SUMMARY:${escapeIcsText(label)}`);
    lines.push(
      `DESCRIPTION:${escapeIcsText(
        `Present: ${sess.presentCount}/${sess.totalStudents}, Absent: ${sess.absentCount}, Late: ${sess.lateCount}, Marked by: ${sess.markedByName}`,
      )}`,
    );
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function computeAttendanceAnalytics(
  snapshot: AttendanceWorkspaceSnapshot,
): AttendanceAnalytics {
  const { sessionsOnDate, calendarEvents, corrections, selectedDate } = snapshot;

  const dailyStartSessionsCount = sessionsOnDate.filter((s) => s.mode === "DAILY_START").length;
  const subjectSessionsCount = sessionsOnDate.filter((s) => s.mode === "EVERY_CLASS").length;

  let studentsMarkedOnDate = 0;
  let presentTotal = 0;
  let absentCount = 0;

  for (const s of sessionsOnDate) {
    studentsMarkedOnDate += s.totalStudents;
    presentTotal += s.presentCount + s.lateCount;
    absentCount += s.absentCount;
  }

  const presentRatePct =
    studentsMarkedOnDate > 0 ? Math.round((presentTotal / studentsMarkedOnDate) * 100) : 0;

  const holidayOnDate = calendarEvents.find(
    (ev) =>
      ev.eventType === "HOLIDAY" &&
      ev.startDate <= selectedDate &&
      ev.endDate >= selectedDate,
  );

  const upcomingHolidaysCount = calendarEvents.filter(
    (ev) => ev.eventType === "HOLIDAY" && ev.endDate >= selectedDate,
  ).length;

  return {
    totalSessionsOnDate: sessionsOnDate.length,
    dailyStartSessionsCount,
    subjectSessionsCount,
    studentsMarkedOnDate,
    presentRatePct,
    absentCount,
    correctionsCount: corrections.length,
    upcomingHolidaysCount,
    isSelectedDateHoliday: Boolean(holidayOnDate),
    selectedDateHolidayTitle: holidayOnDate?.title ?? null,
  };
}
