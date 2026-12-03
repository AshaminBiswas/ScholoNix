import type { AcademicWeekdayKey } from "./calendar-utils";
import { DEFAULT_WORKING_DAYS_CONFIG, TIMETABLE_DAYS } from "./calendar-utils";
import type {
  AcademicClassNode,
  AcademicSubjectRecord,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "./types";

export type TimetableEntryType = "Class" | "Teacher" | "Room";
export type TimetableEntryStatus = "Published" | "Draft" | "In Review";

export interface TimetableConflictItem {
  id: string;
  kind: "CLASS_SECTION_DUPLICATE" | "TEACHER_OVERLAP" | "ROOM_OVERLAP" | "INVALID_TIME_RANGE";
  dayOfWeek: AcademicWeekdayKey;
  periodNumber: number;
  summary: string;
  slotIds: string[];
}

export interface TimetableDirectoryRow {
  id: string;
  type: TimetableEntryType;
  name: string;
  applicableFor: string;
  className: string | null;
  sectionName: string | null;
  teacherName: string | null;
  roomNumber: string | null;
  periodsPerDay: number;
  workingDaysLabel: string;
  effectiveFrom: string;
  status: TimetableEntryStatus;
  slotCount: number;
  conflictCount: number;
}

export interface PlannedSlotDraft {
  className: string;
  sectionName: string;
  dayOfWeek: AcademicWeekdayKey;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  subjectCode: string;
  teacherName: string | null;
  roomNumber: string | null;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 8 * 60 + 30;
  return h * 60 + m;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function computePeriodTimes(
  schoolStartTime: string,
  periodDurationMinutes: number,
  periodNumber: number,
): { startTime: string; endTime: string } {
  const duration = Math.max(15, Math.min(180, periodDurationMinutes || 45));
  const idx = Math.max(0, periodNumber - 1);
  const baseMin = parseTimeToMinutes(schoolStartTime);
  const startMin = baseMin + idx * duration;
  const endMin = startMin + duration;
  return {
    startTime: formatMinutesToTime(startMin),
    endTime: formatMinutesToTime(endMin),
  };
}

export function formatWorkingDaysRange(weekdays: AcademicWeekdayKey[]): string {
  const ordered = TIMETABLE_DAYS.filter((d) => weekdays.includes(d));
  if (ordered.length === 0) return "Mon – Sat";
  const label = (d: AcademicWeekdayKey) => d.charAt(0) + d.slice(1).toLowerCase();
  if (ordered.length === 1) return label(ordered[0]!);
  return `${label(ordered[0]!)} – ${label(ordered[ordered.length - 1]!)}`;
}

export function detectTimetableConflicts(
  slots: TimetableSlotRecord[],
): TimetableConflictItem[] {
  const conflicts: TimetableConflictItem[] = [];
  const byClassCell = new Map<string, TimetableSlotRecord[]>();
  const byTeacherCell = new Map<string, TimetableSlotRecord[]>();
  const byRoomCell = new Map<string, TimetableSlotRecord[]>();

  for (const slot of slots) {
    if (slot.endTime <= slot.startTime) {
      conflicts.push({
        id: `time-${slot.id}`,
        kind: "INVALID_TIME_RANGE",
        dayOfWeek: slot.dayOfWeek,
        periodNumber: slot.periodNumber,
        summary: `${slot.className}-${slot.sectionName} (${slot.dayOfWeek} P${slot.periodNumber}): End time ${slot.endTime} must be after ${slot.startTime}.`,
        slotIds: [slot.id],
      });
    }

    const classKey = `${slot.academicYear}|${slot.className.toLowerCase()}|${slot.sectionName.toLowerCase()}|${slot.dayOfWeek}|${slot.periodNumber}`;
    byClassCell.set(classKey, [...(byClassCell.get(classKey) ?? []), slot]);

    if (slot.teacherName?.trim()) {
      const tKey = `${slot.academicYear}|${slot.teacherName.trim().toLowerCase()}|${slot.dayOfWeek}|${slot.periodNumber}`;
      byTeacherCell.set(tKey, [...(byTeacherCell.get(tKey) ?? []), slot]);
    }

    if (slot.roomNumber?.trim()) {
      const rKey = `${slot.academicYear}|${slot.roomNumber.trim().toLowerCase()}|${slot.dayOfWeek}|${slot.periodNumber}`;
      byRoomCell.set(rKey, [...(byRoomCell.get(rKey) ?? []), slot]);
    }
  }

  for (const [, group] of byClassCell.entries()) {
    if (group.length > 1) {
      const first = group[0]!;
      conflicts.push({
        id: `cls-${first.className}-${first.sectionName}-${first.dayOfWeek}-${first.periodNumber}`,
        kind: "CLASS_SECTION_DUPLICATE",
        dayOfWeek: first.dayOfWeek,
        periodNumber: first.periodNumber,
        summary: `${first.className}-${first.sectionName} has ${group.length} overlapping entries on ${first.dayOfWeek} Period ${first.periodNumber}.`,
        slotIds: group.map((g) => g.id),
      });
    }
  }

  for (const [, group] of byTeacherCell.entries()) {
    if (group.length > 1) {
      const first = group[0]!;
      conflicts.push({
        id: `tch-${first.teacherName}-${first.dayOfWeek}-${first.periodNumber}`,
        kind: "TEACHER_OVERLAP",
        dayOfWeek: first.dayOfWeek,
        periodNumber: first.periodNumber,
        summary: `Teacher ${first.teacherName} double-booked on ${first.dayOfWeek} Period ${first.periodNumber} (${group.map((g) => `${g.className}-${g.sectionName}`).join(" & ")}).`,
        slotIds: group.map((g) => g.id),
      });
    }
  }

  for (const [, group] of byRoomCell.entries()) {
    if (group.length > 1) {
      const first = group[0]!;
      conflicts.push({
        id: `rm-${first.roomNumber}-${first.dayOfWeek}-${first.periodNumber}`,
        kind: "ROOM_OVERLAP",
        dayOfWeek: first.dayOfWeek,
        periodNumber: first.periodNumber,
        summary: `Room ${first.roomNumber} assigned to multiple classes on ${first.dayOfWeek} Period ${first.periodNumber} (${group.map((g) => `${g.className}-${g.sectionName}`).join(" & ")}).`,
        slotIds: group.map((g) => g.id),
      });
    }
  }

  return conflicts;
}

function formatEffectiveDate(isoOrNull: string | null | undefined): string {
  if (!isoOrNull) return "Current Term";
  const parsed = new Date(isoOrNull);
  if (Number.isNaN(parsed.getTime())) return isoOrNull;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function buildTimetableDirectoryRows(
  snapshot: AcademicWorkspaceSnapshot,
  conflicts: TimetableConflictItem[],
): TimetableDirectoryRow[] {
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const workingDaysLabel = formatWorkingDaysRange(workingCfg.workingWeekdays);
  const periodsPerDay = workingCfg.periodsPerDay || 7;
  const isPublished = snapshot.timetable?.status === "PUBLISHED";
  const slots = snapshot.timetable?.slots ?? [];

  const activeSession =
    snapshot.sessions.find((s) => s.isCurrent) ?? snapshot.sessions[0] ?? null;
  const activeTerm =
    snapshot.terms?.find((t) => t.isCurrent) ?? snapshot.terms?.[0] ?? null;
  const effectiveFrom = formatEffectiveDate(
    snapshot.timetable?.publishedAt ?? activeTerm?.startDate ?? activeSession?.startDate,
  );

  const conflictSlotIds = new Set<string>();
  for (const item of conflicts) {
    for (const sid of item.slotIds) conflictSlotIds.add(sid);
  }

  const rows: TimetableDirectoryRow[] = [];
  const sortedClasses: AcademicClassNode[] = [...snapshot.classes].sort(
    (a, b) => a.displayOrder - b.displayOrder,
  );

  // 1. Class Timetables (one row per Class in snapshot)
  for (const cls of sortedClasses) {
    const classSlots = slots.filter(
      (s) => s.className.toLowerCase() === cls.name.toLowerCase(),
    );
    const sectionNames =
      cls.sections.length > 0 ? cls.sections.map((sec) => sec.name) : ["A"];
    const conflictCount = classSlots.filter((s) => conflictSlotIds.has(s.id)).length;
    const status: TimetableEntryStatus =
      classSlots.length === 0
        ? "Draft"
        : isPublished && conflictCount === 0
          ? "Published"
          : conflictCount > 0
            ? "In Review"
            : "Draft";

    rows.push({
      id: `tt-class-${cls.id}`,
      type: "Class",
      name: `${cls.name} Timetable`,
      applicableFor: `${cls.name} (${sectionNames.join(", ")})`,
      className: cls.name,
      sectionName: sectionNames[0] ?? "A",
      teacherName: null,
      roomNumber: null,
      periodsPerDay,
      workingDaysLabel,
      effectiveFrom,
      status,
      slotCount: classSlots.length,
      conflictCount,
    });
  }

  // 2. Teacher Timetables (derived from scheduled slots & assigned faculty)
  const teacherNamesSet = new Set<string>();
  for (const slot of slots) {
    if (slot.teacherName?.trim()) teacherNamesSet.add(slot.teacherName.trim());
  }
  for (const cls of sortedClasses) {
    for (const sec of cls.sections) {
      if (sec.classTeacherName?.trim()) teacherNamesSet.add(sec.classTeacherName.trim());
    }
    for (const sub of cls.subjects) {
      if (sub.teacherName?.trim()) teacherNamesSet.add(sub.teacherName.trim());
    }
  }

  for (const teacher of Array.from(teacherNamesSet).sort()) {
    const teacherSlots = slots.filter(
      (s) => s.teacherName?.trim().toLowerCase() === teacher.toLowerCase(),
    );
    const conflictCount = teacherSlots.filter((s) => conflictSlotIds.has(s.id)).length;
    const classesTaught = Array.from(
      new Set(teacherSlots.map((s) => `${s.className}-${s.sectionName}`)),
    );
    const status: TimetableEntryStatus =
      teacherSlots.length === 0
        ? "Draft"
        : isPublished && conflictCount === 0
          ? "Published"
          : conflictCount > 0
            ? "In Review"
            : "Draft";

    rows.push({
      id: `tt-teacher-${teacher.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Teacher",
      name: `Teacher (${teacher})`,
      applicableFor:
        classesTaught.length > 0 ? `${teacher} (${classesTaught.slice(0, 2).join(", ")})` : teacher,
      className: teacherSlots[0]?.className ?? null,
      sectionName: teacherSlots[0]?.sectionName ?? null,
      teacherName: teacher,
      roomNumber: null,
      periodsPerDay,
      workingDaysLabel,
      effectiveFrom,
      status,
      slotCount: teacherSlots.length,
      conflictCount,
    });
  }

  // 3. Room / Resource Timetables (derived from section rooms & slot rooms)
  const roomNamesSet = new Set<string>();
  for (const slot of slots) {
    if (slot.roomNumber?.trim()) roomNamesSet.add(slot.roomNumber.trim());
  }
  for (const cls of sortedClasses) {
    for (const sec of cls.sections) {
      if (sec.roomNumber?.trim()) roomNamesSet.add(sec.roomNumber.trim());
    }
  }

  for (const room of Array.from(roomNamesSet).sort()) {
    const roomSlots = slots.filter(
      (s) => s.roomNumber?.trim().toLowerCase() === room.toLowerCase(),
    );
    const conflictCount = roomSlots.filter((s) => conflictSlotIds.has(s.id)).length;
    const status: TimetableEntryStatus =
      roomSlots.length === 0
        ? "Draft"
        : isPublished && conflictCount === 0
          ? "Published"
          : conflictCount > 0
            ? "In Review"
            : "Draft";

    rows.push({
      id: `tt-room-${room.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Room",
      name: `Room – ${room}`,
      applicableFor: room,
      className: roomSlots[0]?.className ?? null,
      sectionName: roomSlots[0]?.sectionName ?? null,
      teacherName: null,
      roomNumber: room,
      periodsPerDay,
      workingDaysLabel,
      effectiveFrom,
      status,
      slotCount: roomSlots.length,
      conflictCount,
    });
  }

  return rows;
}

/**
 * Generates non-overlapping timetable slot drafts across target class sections,
 * avoiding class-section, teacher, and room collisions with existing slots.
 */
export function planAutoGenerateTimetableSlots(
  snapshot: AcademicWorkspaceSnapshot,
  options?: { className?: string; sectionName?: string; maxPeriodsToFill?: number },
): PlannedSlotDraft[] {
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const activeDays = TIMETABLE_DAYS.filter((d) => workingCfg.workingWeekdays.includes(d));
  const days = activeDays.length > 0 ? activeDays : TIMETABLE_DAYS;
  const periodsCount = Math.min(workingCfg.periodsPerDay || 7, 8);
  const existingSlots = snapshot.timetable?.slots ?? [];

  const occupiedClassCell = new Set<string>();
  const occupiedTeacherCell = new Set<string>();
  const occupiedRoomCell = new Set<string>();

  for (const s of existingSlots) {
    occupiedClassCell.add(
      `${s.className.toLowerCase()}|${s.sectionName.toLowerCase()}|${s.dayOfWeek}|${s.periodNumber}`,
    );
    if (s.teacherName?.trim()) {
      occupiedTeacherCell.add(
        `${s.teacherName.trim().toLowerCase()}|${s.dayOfWeek}|${s.periodNumber}`,
      );
    }
    if (s.roomNumber?.trim()) {
      occupiedRoomCell.add(
        `${s.roomNumber.trim().toLowerCase()}|${s.dayOfWeek}|${s.periodNumber}`,
      );
    }
  }

  const fallbackSubjects: Array<{
    subjectName: string;
    subjectCode: string;
    teacherName: string | null;
  }> = snapshot.subjects
    .filter((s) => s.status === "ACTIVE")
    .map((s: AcademicSubjectRecord) => ({
      subjectName: s.name,
      subjectCode: s.code,
      teacherName: null,
    }));

  const targetClasses = [...snapshot.classes]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .filter(
      (c) =>
        !options?.className || c.name.toLowerCase() === options.className.toLowerCase(),
    );

  const drafts: PlannedSlotDraft[] = [];
  const cap = options?.maxPeriodsToFill ?? 24;

  for (const cls of targetClasses) {
    const sections =
      cls.sections.length > 0
        ? cls.sections.filter(
            (s) =>
              !options?.sectionName ||
              s.name.toLowerCase() === options.sectionName.toLowerCase(),
          )
        : [{ name: options?.sectionName || "A", roomNumber: null, classTeacherName: null }];

    const subjectPool =
      cls.subjects.length > 0
        ? cls.subjects.map((m) => ({
            subjectName: m.subjectName,
            subjectCode: m.subjectCode,
            teacherName: m.teacherName,
          }))
        : fallbackSubjects;

    if (subjectPool.length === 0) continue;

    for (const sec of sections) {
      let subjectCursor = 0;
      for (const day of days) {
        for (let period = 1; period <= periodsCount; period += 1) {
          if (drafts.length >= cap) return drafts;
          const cellKey = `${cls.name.toLowerCase()}|${sec.name.toLowerCase()}|${day}|${period}`;
          if (occupiedClassCell.has(cellKey)) continue;

          const roomCandidate = sec.roomNumber?.trim() || `${cls.code || cls.name}-${sec.name}`;
          const roomKey = `${roomCandidate.toLowerCase()}|${day}|${period}`;
          if (occupiedRoomCell.has(roomKey)) continue;

          let chosen = subjectPool[subjectCursor % subjectPool.length]!;
          let teacherCandidate = chosen.teacherName?.trim() || sec.classTeacherName?.trim() || null;

          if (
            teacherCandidate &&
            occupiedTeacherCell.has(`${teacherCandidate.toLowerCase()}|${day}|${period}`)
          ) {
            const alt = subjectPool.find(
              (item) =>
                item.teacherName?.trim() &&
                !occupiedTeacherCell.has(
                  `${item.teacherName.trim().toLowerCase()}|${day}|${period}`,
                ),
            );
            if (alt) {
              chosen = alt;
              teacherCandidate = alt.teacherName?.trim() || null;
            } else {
              teacherCandidate = null;
            }
          }

          const { startTime, endTime } = computePeriodTimes(
            workingCfg.schoolStartTime,
            workingCfg.periodDurationMinutes,
            period,
          );

          occupiedClassCell.add(cellKey);
          if (teacherCandidate) {
            occupiedTeacherCell.add(`${teacherCandidate.toLowerCase()}|${day}|${period}`);
          }
          occupiedRoomCell.add(roomKey);

          drafts.push({
            className: cls.name,
            sectionName: sec.name,
            dayOfWeek: day,
            periodNumber: period,
            startTime,
            endTime,
            subjectName: chosen.subjectName,
            subjectCode: chosen.subjectCode,
            teacherName: teacherCandidate,
            roomNumber: roomCandidate,
          });
          subjectCursor += 1;
        }
      }
    }
  }

  return drafts;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTimetableCsvContent(slots: TimetableSlotRecord[]): string {
  const headers = [
    "Academic Year",
    "Class",
    "Section",
    "Day",
    "Period",
    "Start Time",
    "End Time",
    "Subject Code",
    "Subject Name",
    "Teacher",
    "Room",
  ];
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...slots.map((s) =>
      [
        s.academicYear,
        s.className,
        s.sectionName,
        s.dayOfWeek,
        s.periodNumber,
        s.startTime,
        s.endTime,
        s.subjectCode,
        s.subjectName,
        s.teacherName ?? "",
        s.roomNumber ?? "",
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];
  return lines.join("\n");
}
