import "server-only";
import { NotFoundError } from "@/lib/errors";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
  type TimetablePeriodConfigItem,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicTermRecord,
  AcademicWorkspaceSnapshot,
  SchoolRoomRecord,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  PDF_COLORS,
  SUBJECT_CELL_PALETTE,
  UnifiedPdfComposer,
  resolveSchoolBrand,
  safePdfFilename,
  sanitizePdfText,
  wrapTextToLines,
} from "../core";
import type { PdfGenerationResult, PdfSchoolBrand } from "../types";

const DAY_LABELS: Record<AcademicWeekdayKey, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

interface ResolvedScheduleRow {
  kind: "PERIOD" | "BREAK" | "LUNCH";
  periodNumber: number | null;
  label: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

function parseMinutes(hhmm: string, fallback = 480): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!m) return fallback;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return h * 60 + min;
}

function formatClock(totalMinutes: number, mode: "12H" | "24H"): string {
  const mins = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");
  if (mode === "24H") {
    return `${String(h24).padStart(2, "0")}:${mm}`;
  }
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

function formatSlotTimeLabel(start: string, end: string, mode: "12H" | "24H"): string {
  return `${formatClock(parseMinutes(start), mode)} - ${formatClock(parseMinutes(end, 525), mode)}`;
}

function buildScheduleRows(config: AcademicWorkingDaysConfig): ResolvedScheduleRow[] {
  const ext = { ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS, ...(config.extended ?? {}) };
  const periodItems = (ext.periodItems ?? []).filter((p: TimetablePeriodConfigItem) => p.enabled !== false);

  if (periodItems.length > 0) {
    let pCounter = 0;
    const rows: ResolvedScheduleRow[] = [];
    for (const item of periodItems) {
      if (item.type === "Break" || item.type === "Lunch") {
        if (item.type === "Break" && !ext.showBreaksInGrid) continue;
        if (item.type === "Lunch" && !ext.showLunchInGrid) continue;
        rows.push({
          kind: item.type === "Lunch" ? "LUNCH" : "BREAK",
          periodNumber: null,
          label: item.name,
          startTime: item.startTime,
          endTime: item.endTime,
          durationMinutes: item.durationMinutes,
        });
      } else {
        pCounter += 1;
        rows.push({
          kind: "PERIOD",
          periodNumber: pCounter,
          label: ext.periodLabelStyle === "NUMERIC" ? `Period ${pCounter}` : item.name || `P${pCounter}`,
          startTime: item.startTime,
          endTime: item.endTime,
          durationMinutes: item.durationMinutes,
        });
      }
    }
    if (rows.length > 0) return rows;
  }

  // Synthesize from schoolStartTime / periodsPerDay / breaks
  const count = Math.max(1, Math.min(12, config.periodsPerDay || 7));
  const dur = Math.max(15, config.periodDurationMinutes || 45);
  let cursor = parseMinutes(config.schoolStartTime || "08:00", 480);
  const rows: ResolvedScheduleRow[] = [];

  for (let p = 1; p <= count; p += 1) {
    const startStr = formatClock(cursor, "24H");
    cursor += dur;
    const endStr = formatClock(cursor, "24H");
    rows.push({
      kind: "PERIOD",
      periodNumber: p,
      label: ext.periodLabelStyle === "NUMERIC" ? `P${p}` : `Period ${p}`,
      startTime: startStr,
      endTime: endStr,
      durationMinutes: dur,
    });

    if (ext.includeBreak && ext.showBreaksInGrid && ext.breakAfterPeriod === p) {
      const bStart = formatClock(cursor, "24H");
      cursor += ext.breakDurationMinutes || 15;
      const bEnd = formatClock(cursor, "24H");
      rows.push({
        kind: "BREAK",
        periodNumber: null,
        label: "Short Break",
        startTime: bStart,
        endTime: bEnd,
        durationMinutes: ext.breakDurationMinutes || 15,
      });
    }

    if (ext.includeLunchBreak && ext.showLunchInGrid && ext.lunchAfterPeriod === p) {
      const lStart = formatClock(cursor, "24H");
      cursor += ext.lunchDurationMinutes || 30;
      const lEnd = formatClock(cursor, "24H");
      rows.push({
        kind: "LUNCH",
        periodNumber: null,
        label: "Lunch Break",
        startTime: lStart,
        endTime: lEnd,
        durationMinutes: ext.lunchDurationMinutes || 30,
      });
    }
  }
  return rows;
}

function resolveColorStyle(subjectKey: string, enabled: boolean) {
  if (!enabled || !subjectKey) {
    return {
      bg: PDF_COLORS.softAlt,
      border: PDF_COLORS.border,
      title: PDF_COLORS.ink,
    };
  }
  let hash = 0;
  for (let i = 0; i < subjectKey.length; i += 1) {
    hash = (hash * 31 + subjectKey.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_CELL_PALETTE[hash % SUBJECT_CELL_PALETTE.length]!;
}

interface GridCellContent {
  primary: string;
  secondary?: string;
  tertiary?: string;
  colorKey: string;
}

function drawTimetableMatrix(params: {
  composer: UnifiedPdfComposer;
  workingDays: AcademicWeekdayKey[];
  scheduleRows: ResolvedScheduleRow[];
  lookupCell: (day: AcademicWeekdayKey, periodNumber: number) => GridCellContent | null;
  timeFormat: "12H" | "24H";
  showPeriodTime: boolean;
  colorBySubject: boolean;
  rightContinuationMeta?: string;
}): void {
  const { composer, workingDays, scheduleRows, lookupCell } = params;
  const days: AcademicWeekdayKey[] =
    workingDays.length > 0 ? workingDays : ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

  const periodColW = Math.min(96, Math.max(76, Math.floor(composer.contentWidth * 0.13)));
  const dayColW = (composer.contentWidth - periodColW) / days.length;

  const drawGridHeader = () => {
    composer.ensureSpace(26, params.rightContinuationMeta);
    const headerH = 22;
    composer.page.drawRectangle({
      x: composer.marginX,
      y: composer.y - headerH,
      width: composer.contentWidth,
      height: headerH,
      color: PDF_COLORS.primary,
    });
    composer.page.drawText("Period / Time", {
      x: composer.marginX + 6,
      y: composer.y - 14.5,
      size: 8.5,
      font: composer.bold,
      color: PDF_COLORS.white,
    });

    days.forEach((day, idx) => {
      const cx = composer.marginX + periodColW + idx * dayColW;
      const label = DAY_LABELS[day] ?? day;
      const tw = composer.bold.widthOfTextAtSize(label, 8.5);
      composer.page.drawText(label, {
        x: cx + Math.max(4, (dayColW - tw) / 2),
        y: composer.y - 14.5,
        size: 8.5,
        font: composer.bold,
        color: PDF_COLORS.white,
      });
    });

    composer.y -= headerH;
  };

  drawGridHeader();

  for (const row of scheduleRows) {
    if (row.kind === "BREAK" || row.kind === "LUNCH") {
      const breakH = 20;
      if (composer.y - breakH < composer.bottomSafeY) {
        composer.addContinuationPage(params.rightContinuationMeta);
        drawGridHeader();
      }

      const isLunch = row.kind === "LUNCH";
      composer.page.drawRectangle({
        x: composer.marginX,
        y: composer.y - breakH,
        width: composer.contentWidth,
        height: breakH,
        color: isLunch ? PDF_COLORS.amberBg : PDF_COLORS.tealTint,
        borderColor: PDF_COLORS.border,
        borderWidth: 0.5,
      });

      const timeStr = params.showPeriodTime
        ? ` (${formatSlotTimeLabel(row.startTime, row.endTime, params.timeFormat)})`
        : "";
      const text = sanitizePdfText(`${row.label}${timeStr} - ${row.durationMinutes} mins`);
      const tw = composer.bold.widthOfTextAtSize(text, 8);
      composer.page.drawText(text, {
        x: composer.marginX + Math.max(8, (composer.contentWidth - tw) / 2),
        y: composer.y - 13,
        size: 8,
        font: composer.bold,
        color: isLunch ? PDF_COLORS.amberInk : PDF_COLORS.primaryDark,
      });
      composer.y -= breakH;
      continue;
    }

    const periodNum = row.periodNumber ?? 1;
    const cellContents = days.map((d) => lookupCell(d, periodNum));
    const hasThirdLine = cellContents.some((c) => Boolean(c?.tertiary));
    const rowH = hasThirdLine ? 42 : 34;

    if (composer.y - rowH < composer.bottomSafeY) {
      composer.addContinuationPage(params.rightContinuationMeta);
      drawGridHeader();
    }

    // Period header cell
    composer.page.drawRectangle({
      x: composer.marginX,
      y: composer.y - rowH,
      width: periodColW,
      height: rowH,
      color: PDF_COLORS.soft,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.5,
    });
    composer.page.drawText(sanitizePdfText(row.label), {
      x: composer.marginX + 6,
      y: composer.y - 13,
      size: 8.5,
      font: composer.bold,
      color: PDF_COLORS.ink,
    });
    if (params.showPeriodTime) {
      composer.page.drawText(
        sanitizePdfText(formatSlotTimeLabel(row.startTime, row.endTime, params.timeFormat)),
        {
          x: composer.marginX + 6,
          y: composer.y - 25,
          size: 7,
          font: composer.regular,
          color: PDF_COLORS.muted,
        },
      );
    }

    // Weekday cells
    days.forEach((d, idx) => {
      const cx = composer.marginX + periodColW + idx * dayColW;
      const cell = cellContents[idx];
      if (!cell) {
        composer.page.drawRectangle({
          x: cx,
          y: composer.y - rowH,
          width: dayColW,
          height: rowH,
          color: PDF_COLORS.white,
          borderColor: PDF_COLORS.border,
          borderWidth: 0.5,
        });
        const dashW = composer.regular.widthOfTextAtSize("-", 8.5);
        composer.page.drawText("-", {
          x: cx + (dayColW - dashW) / 2,
          y: composer.y - rowH / 2 - 2,
          size: 8.5,
          font: composer.regular,
          color: PDF_COLORS.light,
        });
        return;
      }

      const palette = resolveColorStyle(cell.colorKey, params.colorBySubject);
      composer.page.drawRectangle({
        x: cx,
        y: composer.y - rowH,
        width: dayColW,
        height: rowH,
        color: palette.bg,
        borderColor: palette.border,
        borderWidth: 0.6,
      });

      const maxCellW = Math.max(30, dayColW - 8);
      const primaryLines = wrapTextToLines(cell.primary, composer.bold, 7.8, maxCellW);
      composer.page.drawText(primaryLines[0] ?? "", {
        x: cx + 4.5,
        y: composer.y - 12,
        size: 7.8,
        font: composer.bold,
        color: palette.title,
      });

      if (cell.secondary) {
        const secLines = wrapTextToLines(cell.secondary, composer.regular, 7, maxCellW);
        composer.page.drawText(secLines[0] ?? "", {
          x: cx + 4.5,
          y: composer.y - 23,
          size: 7,
          font: composer.regular,
          color: PDF_COLORS.ink,
        });
      }

      if (cell.tertiary) {
        const terLines = wrapTextToLines(cell.tertiary, composer.regular, 6.8, maxCellW);
        composer.page.drawText(terLines[0] ?? "", {
          x: cx + 4.5,
          y: composer.y - 33.5,
          size: 6.8,
          font: composer.regular,
          color: PDF_COLORS.muted,
        });
      }
    });

    composer.y -= rowH;
  }

  composer.y -= 10;
}

function getEffectiveConfig(snapshot: AcademicWorkspaceSnapshot): AcademicWorkingDaysConfig {
  const base = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  return {
    ...DEFAULT_WORKING_DAYS_CONFIG,
    ...base,
    extended: {
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(base.extended ?? {}),
    },
  };
}

function resolveSectionTarget(
  snapshot: AcademicWorkspaceSnapshot,
  requestedClass?: string,
  requestedSection?: string,
): { className: string; sectionName: string; academicYear: string } {
  const year = snapshot.activeAcademicYear;
  const slots = snapshot.timetable?.slots ?? [];
  if (requestedClass) {
    const cls = snapshot.classes.find(
      (c) => c.name.toLowerCase() === requestedClass.trim().toLowerCase(),
    );
    const secName =
      requestedSection?.trim() ||
      cls?.sections[0]?.name ||
      slots.find((s) => s.className.toLowerCase() === requestedClass.trim().toLowerCase())?.sectionName ||
      "A";
    return {
      className: cls?.name ?? requestedClass.trim(),
      sectionName: secName,
      academicYear: year,
    };
  }

  if (slots.length > 0) {
    return {
      className: slots[0]!.className,
      sectionName: requestedSection?.trim() || slots[0]!.sectionName,
      academicYear: slots[0]!.academicYear || year,
    };
  }

  const firstClass = snapshot.classes[0];
  if (!firstClass) {
    throw new NotFoundError("No classes or timetable schedules available to export.");
  }
  return {
    className: firstClass.name,
    sectionName: requestedSection?.trim() || firstClass.sections[0]?.name || "A",
    academicYear: year,
  };
}

// ============================================================================
// 1. Class Routine PDF Builder
// ============================================================================
export async function buildClassTimetablePdf(params: {
  snapshot: AcademicWorkspaceSnapshot;
  schoolBrand?: PdfSchoolBrand;
  className?: string;
  sectionName?: string;
}): Promise<PdfGenerationResult> {
  const { snapshot } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: snapshot.schoolId,
      fallbackName: snapshot.schoolName,
      fallbackSlug: snapshot.schoolSlug,
    }));

  const target = resolveSectionTarget(snapshot, params.className, params.sectionName);
  const config = getEffectiveConfig(snapshot);
  const ext = config.extended ?? DEFAULT_TIMETABLE_EXTENDED_SETTINGS;
  const timetable = snapshot.timetable ?? {
    status: "DRAFT",
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [],
  };

  const sectionSlots = timetable.slots.filter(
    (s) =>
      s.className.toLowerCase() === target.className.toLowerCase() &&
      s.sectionName.toLowerCase() === target.sectionName.toLowerCase(),
  );

  const uniqueSubjects = new Set(sectionSlots.map((s) => s.subjectName)).size;
  const uniqueTeachers = new Set(sectionSlots.map((s) => s.teacherName).filter(Boolean)).size;
  const watermark =
    timetable.status === "DRAFT"
      ? "DRAFT ROUTINE"
      : ext.watermarkOnPrint
        ? school.name
        : null;

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `${ext.printHeaderText || "Class Routine"} - ${target.className} (Section ${target.sectionName})`,
    documentSubtitle: `Academic Year ${target.academicYear}  |  ${ext.defaultTerm || "Term 1"}`,
    documentBadge: timetable.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
    rightMetaLines: [
      `Academic Year: ${target.academicYear}`,
      `Version v${timetable.version}`,
    ],
    paperSize: ext.printPaperSize,
    orientation: ext.printOrientation,
    showLogo: ext.printIncludeLogo,
    showSchoolName: ext.printIncludeSchoolName,
    watermarkText: watermark,
  });

  composer.drawKpiStrip([
    { label: "Class & Section", value: `${target.className} - ${target.sectionName}` },
    { label: "Scheduled Periods", value: `${sectionSlots.length} / week`, tone: "emerald" },
    { label: "Subjects Covered", value: String(uniqueSubjects) },
    { label: "Assigned Faculty", value: String(uniqueTeachers) },
    { label: "Status", value: timetable.status, tone: timetable.status === "PUBLISHED" ? "emerald" : "amber" },
  ]);

  const slotMap = new Map<string, TimetableSlotRecord>();
  for (const s of sectionSlots) {
    slotMap.set(`${s.dayOfWeek}:${s.periodNumber}`, s);
  }

  const scheduleRows = buildScheduleRows(config);
  drawTimetableMatrix({
    composer,
    workingDays: config.workingWeekdays,
    scheduleRows,
    timeFormat: ext.timeFormat,
    showPeriodTime: ext.showPeriodTimeInGrid,
    colorBySubject: ext.colorBySubject,
    rightContinuationMeta: `${target.className} - ${target.sectionName} (${target.academicYear})`,
    lookupCell: (day, periodNumber) => {
      const slot = slotMap.get(`${day}:${periodNumber}`);
      if (!slot) return null;
      const subjLabel =
        ext.showSubjectCodeInPrint && slot.subjectCode
          ? `${slot.subjectName} (${slot.subjectCode})`
          : slot.subjectName;
      return {
        primary: subjLabel,
        secondary: ext.showTeacherInCell ? slot.teacherName || "TBA" : undefined,
        tertiary: ext.showRoomInCell && slot.roomNumber ? `Room: ${slot.roomNumber}` : undefined,
        colorKey: slot.subjectCode || slot.subjectName,
      };
    },
  });

  if (ext.printIncludeSignature) {
    composer.drawSignatureBlocks([
      { title: ext.printFooterLeftLabel || "Class Teacher Signature", subtitle: `${target.className} - ${target.sectionName}` },
      { title: "Academic Coordinator", subtitle: "Timetable Verification" },
      { title: ext.printFooterRightLabel || "Principal Signature", subtitle: school.name },
    ]);
  }

  const finalized = await composer.finalize(
    `${school.name}  |  Class Routine: ${target.className} - Sec ${target.sectionName}`,
    target.academicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`class-routine-${target.className}-${target.sectionName}-${target.academicYear}`),
    documentType: "CLASS_TIMETABLE",
    auditEntityType: "Timetable",
    auditEntityId: `${target.className}-${target.sectionName}`,
    auditDetails: { className: target.className, sectionName: target.sectionName, slotsCount: sectionSlots.length },
  };
}

// ============================================================================
// 2. Teacher Timetable PDF Builder
// ============================================================================
export async function buildTeacherTimetablePdf(params: {
  snapshot: AcademicWorkspaceSnapshot;
  schoolBrand?: PdfSchoolBrand;
  teacherName?: string;
}): Promise<PdfGenerationResult> {
  const { snapshot } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: snapshot.schoolId,
      fallbackName: snapshot.schoolName,
      fallbackSlug: snapshot.schoolSlug,
    }));

  const config = getEffectiveConfig(snapshot);
  const ext = config.extended ?? DEFAULT_TIMETABLE_EXTENDED_SETTINGS;
  const allSlots = snapshot.timetable?.slots ?? [];
  const availableTeachers = Array.from(
    new Set(allSlots.map((s) => (s.teacherName || "").trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  const chosenTeacher =
    params.teacherName?.trim() ||
    availableTeachers[0] ||
    snapshot.classes.flatMap((c) => c.subjects.map((m) => m.teacherName || "")).find(Boolean);

  if (!chosenTeacher) {
    throw new NotFoundError("No teacher timetable assignments found to export.");
  }

  const teacherSlots = allSlots.filter(
    (s) => (s.teacherName || "").trim().toLowerCase() === chosenTeacher.toLowerCase(),
  );

  const classesHandled = Array.from(new Set(teacherSlots.map((s) => `${s.className} - ${s.sectionName}`)));
  const subjectsHandled = Array.from(new Set(teacherSlots.map((s) => s.subjectName)));
  const maxWeeklyCap = ext.maxPeriodsTeacherPerWeek || 30;
  const utilizationPct = Math.round((teacherSlots.length / Math.max(1, maxWeeklyCap)) * 100);

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Faculty Teaching Timetable - ${chosenTeacher}`,
    documentSubtitle: `Academic Year ${snapshot.activeAcademicYear}  |  Weekly Workload & Room Matrix`,
    documentBadge: snapshot.timetable?.status ?? "DRAFT",
    rightMetaLines: [
      `Faculty: ${chosenTeacher}`,
      `Weekly Load: ${teacherSlots.length} / ${maxWeeklyCap} periods`,
    ],
    paperSize: ext.printPaperSize,
    orientation: ext.printOrientation,
    showLogo: ext.printIncludeLogo,
    showSchoolName: ext.printIncludeSchoolName,
    watermarkText: ext.watermarkOnPrint ? school.name : null,
  });

  composer.drawKpiStrip([
    { label: "Faculty Name", value: chosenTeacher },
    { label: "Periods / Week", value: `${teacherSlots.length} (${utilizationPct}% cap)`, tone: utilizationPct > 95 ? "amber" : "emerald" },
    { label: "Classes Handled", value: String(classesHandled.length) },
    { label: "Subjects Taught", value: subjectsHandled.join(", ").slice(0, 28) || "None" },
  ]);

  const slotMap = new Map<string, TimetableSlotRecord>();
  for (const s of teacherSlots) {
    slotMap.set(`${s.dayOfWeek}:${s.periodNumber}`, s);
  }

  drawTimetableMatrix({
    composer,
    workingDays: config.workingWeekdays,
    scheduleRows: buildScheduleRows(config),
    timeFormat: ext.timeFormat,
    showPeriodTime: ext.showPeriodTimeInGrid,
    colorBySubject: ext.colorBySubject,
    rightContinuationMeta: `Teacher Timetable: ${chosenTeacher}`,
    lookupCell: (day, periodNumber) => {
      const slot = slotMap.get(`${day}:${periodNumber}`);
      if (!slot) return null;
      return {
        primary: `${slot.className} - Sec ${slot.sectionName}`,
        secondary: slot.subjectName,
        tertiary: slot.roomNumber ? `Room: ${slot.roomNumber}` : undefined,
        colorKey: slot.subjectCode || slot.subjectName,
      };
    },
  });

  if (classesHandled.length > 0) {
    composer.drawSectionTitle("Subject & Class Allocation Breakdown");
    const byKey = new Map<string, { classSec: string; subject: string; room: string; count: number }>();
    for (const s of teacherSlots) {
      const key = `${s.className}|${s.sectionName}|${s.subjectName}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        byKey.set(key, {
          classSec: `${s.className} - ${s.sectionName}`,
          subject: s.subjectCode ? `${s.subjectName} (${s.subjectCode})` : s.subjectName,
          room: s.roomNumber || "Homeroom",
          count: 1,
        });
      }
    }
    const cw = composer.contentWidth;
    composer.drawDataTable({
      headers: ["Class & Section", "Subject", "Primary Room", "Weekly Periods"],
      colWidths: [cw * 0.28, cw * 0.36, cw * 0.2, cw * 0.16],
      rows: Array.from(byKey.values()).map((r) => [r.classSec, r.subject, r.room, String(r.count)]),
    });
  }

  if (ext.printIncludeSignature) {
    composer.drawSignatureBlocks([
      { title: "Faculty Signature", subtitle: chosenTeacher },
      { title: "Head of Department / Coordinator" },
      { title: "Principal Signature", subtitle: school.name },
    ]);
  }

  const finalized = await composer.finalize(
    `${school.name}  |  Teacher Timetable: ${chosenTeacher}`,
    snapshot.activeAcademicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`teacher-timetable-${chosenTeacher}-${snapshot.activeAcademicYear}`),
    documentType: "TEACHER_TIMETABLE",
    auditEntityType: "TeacherTimetable",
    auditEntityId: chosenTeacher,
    auditDetails: { teacherName: chosenTeacher, slotsCount: teacherSlots.length },
  };
}

// ============================================================================
// 3. Room / Resource Schedule PDF Builder
// ============================================================================
export async function buildRoomTimetablePdf(params: {
  snapshot: AcademicWorkspaceSnapshot;
  schoolBrand?: PdfSchoolBrand;
  roomNumber?: string;
}): Promise<PdfGenerationResult> {
  const { snapshot } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: snapshot.schoolId,
      fallbackName: snapshot.schoolName,
      fallbackSlug: snapshot.schoolSlug,
    }));

  const config = getEffectiveConfig(snapshot);
  const ext = config.extended ?? DEFAULT_TIMETABLE_EXTENDED_SETTINGS;
  const allSlots = snapshot.timetable?.slots ?? [];
  const rooms: SchoolRoomRecord[] = snapshot.rooms ?? [];

  const chosenRoom =
    params.roomNumber?.trim() ||
    rooms[0]?.name ||
    allSlots.map((s) => s.roomNumber || "").find(Boolean);

  if (!chosenRoom) {
    throw new NotFoundError("No rooms or resource allocations found to export.");
  }

  const roomMeta = rooms.find((r) => r.name.toLowerCase() === chosenRoom.toLowerCase());
  const roomSlots = allSlots.filter(
    (s) => (s.roomNumber || "").trim().toLowerCase() === chosenRoom.toLowerCase(),
  );
  const totalSlotsPossible = Math.max(1, config.workingWeekdays.length * (config.periodsPerDay || 7));
  const occPct = Math.round((roomSlots.length / totalSlotsPossible) * 100);

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Room & Resource Occupancy Timetable - ${chosenRoom}`,
    documentSubtitle: `${roomMeta ? `${roomMeta.type} | Capacity: ${roomMeta.capacity} | ${roomMeta.location}` : "Campus Resource"}`,
    documentBadge: roomMeta?.status?.toUpperCase() || "ACTIVE",
    rightMetaLines: [
      `Academic Year: ${snapshot.activeAcademicYear}`,
      `Occupancy: ${occPct}% (${roomSlots.length}/${totalSlotsPossible} slots)`,
    ],
    paperSize: ext.printPaperSize,
    orientation: ext.printOrientation,
    showLogo: ext.printIncludeLogo,
    showSchoolName: ext.printIncludeSchoolName,
    watermarkText: ext.watermarkOnPrint ? school.name : null,
  });

  composer.drawKpiStrip([
    { label: "Room / Resource", value: chosenRoom },
    { label: "Facility Type", value: roomMeta?.type ?? "Classroom" },
    { label: "Booked Slots / Week", value: `${roomSlots.length} of ${totalSlotsPossible}`, tone: "emerald" },
    { label: "Free Slots / Week", value: String(Math.max(0, totalSlotsPossible - roomSlots.length)) },
  ]);

  const slotMap = new Map<string, TimetableSlotRecord>();
  for (const s of roomSlots) {
    slotMap.set(`${s.dayOfWeek}:${s.periodNumber}`, s);
  }

  drawTimetableMatrix({
    composer,
    workingDays: config.workingWeekdays,
    scheduleRows: buildScheduleRows(config),
    timeFormat: ext.timeFormat,
    showPeriodTime: ext.showPeriodTimeInGrid,
    colorBySubject: ext.colorBySubject,
    rightContinuationMeta: `Room Schedule: ${chosenRoom}`,
    lookupCell: (day, periodNumber) => {
      const slot = slotMap.get(`${day}:${periodNumber}`);
      if (!slot) return null;
      return {
        primary: `${slot.className} - ${slot.sectionName}`,
        secondary: slot.subjectName,
        tertiary: slot.teacherName || "Unassigned",
        colorKey: slot.subjectCode || slot.subjectName,
      };
    },
  });

  const finalized = await composer.finalize(
    `${school.name}  |  Room Schedule: ${chosenRoom}`,
    snapshot.activeAcademicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`room-timetable-${chosenRoom}-${snapshot.activeAcademicYear}`),
    documentType: "ROOM_TIMETABLE",
    auditEntityType: "RoomTimetable",
    auditEntityId: chosenRoom,
    auditDetails: { roomNumber: chosenRoom, bookedSlots: roomSlots.length },
  };
}

// ============================================================================
// 4. Master Timetable Packet PDF Builder (All Active Class Sections)
// ============================================================================
export async function buildMasterTimetablePdf(params: {
  snapshot: AcademicWorkspaceSnapshot;
  schoolBrand?: PdfSchoolBrand;
}): Promise<PdfGenerationResult> {
  const { snapshot } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: snapshot.schoolId,
      fallbackName: snapshot.schoolName,
      fallbackSlug: snapshot.schoolSlug,
    }));

  const config = getEffectiveConfig(snapshot);
  const ext = config.extended ?? DEFAULT_TIMETABLE_EXTENDED_SETTINGS;
  const allSlots = snapshot.timetable?.slots ?? [];

  const sectionPairs: Array<{ className: string; sectionName: string }> = [];
  const seen = new Set<string>();
  const addPair = (cls: string, sec: string) => {
    const k = `${cls.toLowerCase()}|${sec.toLowerCase()}`;
    if (!seen.has(k)) {
      seen.add(k);
      sectionPairs.push({ className: cls, sectionName: sec });
    }
  };

  for (const cls of snapshot.classes) {
    if (cls.sections.length === 0) {
      addPair(cls.name, "A");
    } else {
      for (const sec of cls.sections) {
        addPair(cls.name, sec.name);
      }
    }
  }
  for (const s of allSlots) {
    addPair(s.className, s.sectionName);
  }

  if (sectionPairs.length === 0) {
    throw new NotFoundError("No classes or sections found to build Master Timetable.");
  }

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Master School Timetable Packet (${snapshot.activeAcademicYear})`,
    documentSubtitle: `${sectionPairs.length} Class Sections  |  ${allSlots.length} Assigned Periods`,
    documentBadge: snapshot.timetable?.status ?? "DRAFT",
    rightMetaLines: [
      `Academic Year: ${snapshot.activeAcademicYear}`,
      `Sections Covered: ${sectionPairs.length}`,
    ],
    paperSize: ext.printPaperSize,
    orientation: "LANDSCAPE",
    showLogo: ext.printIncludeLogo,
    showSchoolName: ext.printIncludeSchoolName,
    watermarkText: ext.watermarkOnPrint ? school.name : null,
  });

  composer.drawKpiStrip([
    { label: "Active Classes", value: String(snapshot.classes.length) },
    { label: "Sections Covered", value: String(sectionPairs.length), tone: "emerald" },
    { label: "Total Period Slots", value: String(allSlots.length) },
    { label: "Working Days", value: config.workingWeekdays.join(", ") },
  ]);

  composer.drawSectionTitle("Section Coverage Index");
  const cw = composer.contentWidth;
  composer.drawDataTable({
    headers: ["#", "Class", "Section", "Assigned Periods", "Unique Subjects", "Faculty Count"],
    colWidths: [cw * 0.07, cw * 0.25, cw * 0.14, cw * 0.18, cw * 0.18, cw * 0.18],
    rows: sectionPairs.map((pair, idx) => {
      const secSlots = allSlots.filter(
        (s) =>
          s.className.toLowerCase() === pair.className.toLowerCase() &&
          s.sectionName.toLowerCase() === pair.sectionName.toLowerCase(),
      );
      return [
        String(idx + 1),
        pair.className,
        pair.sectionName,
        String(secSlots.length),
        String(new Set(secSlots.map((s) => s.subjectName)).size),
        String(new Set(secSlots.map((s) => s.teacherName).filter(Boolean)).size),
      ];
    }),
  });

  const scheduleRows = buildScheduleRows(config);
  for (const pair of sectionPairs) {
    composer.addContinuationPage(`${pair.className} - Section ${pair.sectionName}`);
    composer.drawSectionTitle(
      `Weekly Routine: ${pair.className} - Section ${pair.sectionName}`,
      `Academic Year ${snapshot.activeAcademicYear}`,
    );

    const secSlots = allSlots.filter(
      (s) =>
        s.className.toLowerCase() === pair.className.toLowerCase() &&
        s.sectionName.toLowerCase() === pair.sectionName.toLowerCase(),
    );
    const slotMap = new Map<string, TimetableSlotRecord>();
    for (const s of secSlots) {
      slotMap.set(`${s.dayOfWeek}:${s.periodNumber}`, s);
    }

    drawTimetableMatrix({
      composer,
      workingDays: config.workingWeekdays,
      scheduleRows,
      timeFormat: ext.timeFormat,
      showPeriodTime: ext.showPeriodTimeInGrid,
      colorBySubject: ext.colorBySubject,
      rightContinuationMeta: `${pair.className} - Section ${pair.sectionName}`,
      lookupCell: (day, periodNumber) => {
        const slot = slotMap.get(`${day}:${periodNumber}`);
        if (!slot) return null;
        return {
          primary: slot.subjectName,
          secondary: slot.teacherName || "TBA",
          tertiary: slot.roomNumber ? `Room: ${slot.roomNumber}` : undefined,
          colorKey: slot.subjectCode || slot.subjectName,
        };
      },
    });
  }

  const finalized = await composer.finalize(
    `${school.name}  |  Master School Timetable (${sectionPairs.length} sections)`,
    snapshot.activeAcademicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`master-timetable-${school.slug}-${snapshot.activeAcademicYear}`),
    documentType: "MASTER_TIMETABLE",
    auditEntityType: "MasterTimetable",
    auditEntityId: snapshot.activeAcademicYear,
    auditDetails: { sectionsCount: sectionPairs.length, totalSlots: allSlots.length },
  };
}

// ============================================================================
// 5. Academic Calendar & Holidays PDF Builder
// ============================================================================
export async function buildAcademicCalendarPdf(params: {
  snapshot: AcademicWorkspaceSnapshot;
  schoolBrand?: PdfSchoolBrand;
}): Promise<PdfGenerationResult> {
  const { snapshot } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: snapshot.schoolId,
      fallbackName: snapshot.schoolName,
      fallbackSlug: snapshot.schoolSlug,
    }));

  const config = getEffectiveConfig(snapshot);
  const ext = config.extended ?? DEFAULT_TIMETABLE_EXTENDED_SETTINGS;
  const terms: AcademicTermRecord[] = snapshot.terms ?? [];
  const holidays = ext.additionalHolidays ?? [];
  const classes: AcademicClassNode[] = snapshot.classes ?? [];

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Academic Calendar & Working Schedule (${snapshot.activeAcademicYear})`,
    documentSubtitle: "Official Terms, School Timings, Working Days & Declared Holidays",
    documentBadge: snapshot.activeAcademicYear,
    rightMetaLines: [
      `Terms: ${terms.length}`,
      `Holidays: ${holidays.length}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
    showLogo: true,
    showSchoolName: true,
  });

  composer.drawKpiStrip([
    { label: "Academic Year", value: snapshot.activeAcademicYear },
    { label: "Working Weekdays", value: `${config.workingWeekdays.length} days / wk`, tone: "emerald" },
    { label: "School Hours", value: `${config.schoolStartTime} - ${ext.schoolEndTime}` },
    { label: "Declared Holidays", value: String(holidays.length) },
  ]);

  composer.drawSectionTitle("Academic Terms & Sessions");
  const cw = composer.contentWidth;
  composer.drawDataTable({
    headers: ["Term Name", "Code", "Start Date", "End Date", "Status"],
    colWidths: [cw * 0.28, cw * 0.16, cw * 0.2, cw * 0.2, cw * 0.16],
    emptyText: "No academic terms defined yet for this academic year.",
    rows: terms.map((t) => [
      t.name,
      t.code,
      t.startDate.slice(0, 10),
      t.endDate.slice(0, 10),
      t.isCurrent ? `${t.status} (Current)` : t.status,
    ]),
  });

  composer.drawSectionTitle("Daily Bell & Working Days Schedule");
  composer.drawKeyValueGrid(
    [
      { label: "Working Days", value: config.workingWeekdays.map((d) => DAY_LABELS[d]).join(", ") },
      { label: "Alternate Sat Off", value: config.alternateSaturdaysOff ? "Yes (2nd & 4th Sat Off)" : "No" },
      { label: "Periods / Day", value: `${config.periodsPerDay} periods (${config.periodDurationMinutes} min each)` },
      { label: "Half-Day Rule", value: ext.halfDayWeekday === "NONE" ? "None" : `${DAY_LABELS[ext.halfDayWeekday]} (Max ${ext.halfDayMaxPeriods} periods)` },
    ],
    2,
  );

  composer.drawSectionTitle("Declared Institutional Holidays");
  composer.drawDataTable({
    headers: ["Date", "Holiday / Occasion", "Category", "Applies To"],
    colWidths: [cw * 0.18, cw * 0.4, cw * 0.2, cw * 0.22],
    emptyText: "No additional holidays listed in timetable calendar settings.",
    rows: holidays.map((h) => [
      h.date,
      h.name,
      h.type,
      h.appliesTo || "All Classes",
    ]),
  });

  if (classes.length > 0) {
    composer.drawSectionTitle("Active Class & Section Directory");
    composer.drawDataTable({
      headers: ["Class", "Department", "Sections", "Subjects", "Enrolled Students"],
      colWidths: [cw * 0.22, cw * 0.22, cw * 0.24, cw * 0.16, cw * 0.16],
      rows: classes.map((c) => [
        c.name,
        c.department || "General",
        c.sections.map((s) => s.name).join(", ") || "-",
        String(c.subjects.length),
        String(c.studentCount),
      ]),
    });
  }

  const finalized = await composer.finalize(
    `${school.name}  |  Academic Calendar ${snapshot.activeAcademicYear}`,
    sanitizePdfText(snapshot.activeAcademicYear),
  );

  return {
    ...finalized,
    filename: safePdfFilename(`academic-calendar-${school.slug}-${snapshot.activeAcademicYear}`),
    documentType: "ACADEMIC_CALENDAR",
    auditEntityType: "AcademicCalendar",
    auditEntityId: snapshot.activeAcademicYear,
    auditDetails: { termsCount: terms.length, holidaysCount: holidays.length },
  };
}
