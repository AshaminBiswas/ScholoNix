/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import { resolveRegisteredClassRange } from "@/server/school/resolve-registered-class-range";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
  type CalendarAudienceRole,
  type EventSubType,
  type ExamCategoryType,
  type HolidayCategoryType,
  type TimetableClassWorkingDayRule,
  type TimetableCustomRuleItem,
  type TimetableExtendedSettings,
  type TimetableHolidayItem,
  type TimetablePeriodConfigItem,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicSubjectGroupRecord,
  AcademicTermRecord,
  SchoolRoomRecord,
  TimetablePublicationState,
  TimetableSlotRecord,
} from "@/modules/academics/types";

export interface CalendarEventMetadata {
  venue?: string | null;
  audienceRoles: CalendarAudienceRole[];
  holidayCategory?: HolidayCategoryType | null;
  examCategory?: ExamCategoryType | null;
  examTermName?: string | null;
  eventCategory?: string | null;
  eventSubType?: EventSubType | null;
}

export interface TenantAcademicStructureState {
  terms: AcademicTermRecord[];
  subjectGroups: AcademicSubjectGroupRecord[];
  rooms: SchoolRoomRecord[];
  workingDaysConfig: AcademicWorkingDaysConfig;
  timetable: TimetablePublicationState;
  calendarEventMeta: Record<string, CalendarEventMetadata>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACADEMIC_STRUCTURE_CACHE_KEY = "academics:structure:v1";

const globalForStructure = globalThis as unknown as {
  __scholonixAcademicStructureStore?: Record<string, TenantAcademicStructureState>;
};

function defaultState(): TenantAcademicStructureState {
  return {
    terms: [],
    subjectGroups: [],
    rooms: [],
    workingDaysConfig: {
      ...DEFAULT_WORKING_DAYS_CONFIG,
      extended: { ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS },
    },
    timetable: {
      status: "DRAFT",
      version: 1,
      publishedAt: null,
      publishedByName: null,
      slots: [],
    },
    calendarEventMeta: {},
  };
}

function normalizeExtended(
  rawExt: unknown,
): TimetableExtendedSettings {
  return {
    ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
    ...(rawExt && typeof rawExt === "object"
      ? (rawExt as Partial<TimetableExtendedSettings>)
      : {}),
  };
}

function normalizeState(
  raw: Partial<TenantAcademicStructureState> | null | undefined,
): TenantAcademicStructureState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    terms: Array.isArray(raw.terms) ? raw.terms : [],
    subjectGroups: Array.isArray(raw.subjectGroups) ? raw.subjectGroups : [],
    rooms: Array.isArray(raw.rooms) ? raw.rooms : [],
    workingDaysConfig:
      raw.workingDaysConfig && typeof raw.workingDaysConfig === "object"
        ? {
            workingWeekdays:
              Array.isArray(raw.workingDaysConfig.workingWeekdays) &&
              raw.workingDaysConfig.workingWeekdays.length > 0
                ? raw.workingDaysConfig.workingWeekdays
                : base.workingDaysConfig.workingWeekdays,
            alternateSaturdaysOff: Boolean(raw.workingDaysConfig.alternateSaturdaysOff),
            periodsPerDay:
              Number(raw.workingDaysConfig.periodsPerDay) || base.workingDaysConfig.periodsPerDay,
            periodDurationMinutes:
              Number(raw.workingDaysConfig.periodDurationMinutes) ||
              base.workingDaysConfig.periodDurationMinutes,
            schoolStartTime:
              raw.workingDaysConfig.schoolStartTime || base.workingDaysConfig.schoolStartTime,
            extended: normalizeExtended(raw.workingDaysConfig.extended),
          }
        : base.workingDaysConfig,
    timetable:
      raw.timetable && typeof raw.timetable === "object"
        ? {
            status: raw.timetable.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
            version: Number(raw.timetable.version) || 1,
            publishedAt: raw.timetable.publishedAt ?? null,
            publishedByName: raw.timetable.publishedByName ?? null,
            slots: Array.isArray(raw.timetable.slots) ? raw.timetable.slots : [],
          }
        : base.timetable,
    calendarEventMeta:
      raw.calendarEventMeta && typeof raw.calendarEventMeta === "object"
        ? raw.calendarEventMeta
        : {},
  };
}

function getMemoryStore(schoolId: string): TenantAcademicStructureState {
  if (!globalForStructure.__scholonixAcademicStructureStore) {
    globalForStructure.__scholonixAcademicStructureStore = {};
  }
  if (!globalForStructure.__scholonixAcademicStructureStore[schoolId]) {
    globalForStructure.__scholonixAcademicStructureStore[schoolId] = defaultState();
  }
  return globalForStructure.__scholonixAcademicStructureStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function runTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { readOnly?: boolean },
): Promise<T> {
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
  if (!options?.readOnly) {
    await tenantCache.del(schoolId, ACADEMIC_STRUCTURE_CACHE_KEY).catch(() => {});
  }
  return result;
}

async function loadDbState(
  tx: Prisma.TransactionClient,
  schoolId: string,
): Promise<TenantAcademicStructureState> {
  const [termRows, groupRows, roomRows, timetableRow, slotRows, settingRow, admissionSetting] =
    await Promise.all([
      tx.academicTerm.findMany({
        where: { schoolId },
        orderBy: { startDate: "asc" },
      }),
      tx.subjectGroup.findMany({
        where: { schoolId },
        include: { subjectLinks: true, classLinks: true },
        orderBy: { name: "asc" },
      }),
      tx.schoolRoom.findMany({
        where: { schoolId },
        orderBy: { name: "asc" },
      }),
      tx.timetable.findFirst({
        where: { schoolId },
        orderBy: { updatedAt: "desc" },
      }),
      tx.timetableSlot.findMany({
        where: { schoolId },
        orderBy: [
          { className: "asc" },
          { sectionName: "asc" },
          { dayOfWeek: "asc" },
          { periodNumber: "asc" },
        ],
      }),
      tx.timetableSetting.findFirst({
        where: { schoolId },
        orderBy: { updatedAt: "desc" },
        include: {
          periods: { orderBy: { sortOrder: "asc" } },
          classWorkingDays: { orderBy: { className: "asc" } },
          holidays: { orderBy: { holidayDate: "asc" } },
          customRules: { orderBy: { createdAt: "asc" } },
        },
      }),
      tx.admissionSetting.findUnique({
        where: { schoolId },
        select: { extendedConfig: true },
      }),
    ]);

  const extConfig =
    admissionSetting?.extendedConfig && typeof admissionSetting.extendedConfig === "object"
      ? (admissionSetting.extendedConfig as Record<string, unknown>)
      : {};
  const rawCalendarMeta =
    extConfig.calendarEventMeta && typeof extConfig.calendarEventMeta === "object"
      ? (extConfig.calendarEventMeta as Record<string, CalendarEventMetadata>)
      : {};

  return {
    terms: termRows.map((t) => ({
      id: t.id,
      schoolId: t.schoolId,
      academicYear: t.academicYear,
      name: t.name,
      code: t.code,
      startDate: t.startDate.toISOString().slice(0, 10),
      endDate: t.endDate.toISOString().slice(0, 10),
      status: t.status as AcademicTermRecord["status"],
      isCurrent: t.isCurrent,
    })),
    subjectGroups: groupRows.map((g) => ({
      id: g.id,
      schoolId: g.schoolId,
      academicYear: g.academicYear,
      name: g.name,
      code: g.code,
      category: g.category as AcademicSubjectGroupRecord["category"],
      subjectIds: g.subjectLinks.map((l) => l.subjectId),
      classNames: g.classLinks.map((c) => c.className),
      description: g.description ?? null,
      status: g.status as AcademicSubjectGroupRecord["status"],
    })),
    rooms: roomRows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      name: r.name,
      type: r.type as SchoolRoomRecord["type"],
      capacity: r.capacity,
      location: r.location,
      status: r.status as SchoolRoomRecord["status"],
    })),
    workingDaysConfig: settingRow
      ? (() => {
          const baseExt = normalizeExtended(settingRow.extendedSettings);
          const dbPeriods: TimetablePeriodConfigItem[] =
            settingRow.periods.length > 0
              ? settingRow.periods.map((p) => ({
                  id: p.clientItemId,
                  name: p.name,
                  startTime: p.startTime,
                  endTime: p.endTime,
                  durationMinutes: p.durationMinutes,
                  type: p.periodType as TimetablePeriodConfigItem["type"],
                  appliesTo: p.appliesTo ?? undefined,
                  enabled: p.isEnabled,
                }))
              : baseExt.periodItems ?? [];
          const dbClassDays: TimetableClassWorkingDayRule[] =
            settingRow.classWorkingDays.length > 0
              ? settingRow.classWorkingDays.map((c) => ({
                  id: c.clientRuleId,
                  className: c.className,
                  sectionLabel: c.sectionLabel,
                  workingDays: c.workingWeekdays as AcademicWeekdayKey[],
                }))
              : baseExt.classWorkingDays ?? [];
          const dbHolidays: TimetableHolidayItem[] =
            settingRow.holidays.length > 0
              ? settingRow.holidays.map((h) => ({
                  id: h.clientHolidayId,
                  name: h.name,
                  date: h.holidayDate,
                  type: h.holidayType as TimetableHolidayItem["type"],
                  appliesTo: h.appliesTo,
                }))
              : baseExt.additionalHolidays ?? [];
          const dbCustomRules: TimetableCustomRuleItem[] =
            settingRow.customRules.length > 0
              ? settingRow.customRules.map((r) => ({
                  id: r.clientRuleId,
                  name: r.name,
                  description: r.description,
                  enabled: r.isEnabled,
                }))
              : baseExt.customRules ?? [];
          return {
            workingWeekdays: (settingRow.workingWeekdays.length > 0
              ? settingRow.workingWeekdays
              : DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays) as AcademicWeekdayKey[],
            alternateSaturdaysOff: settingRow.alternateSaturdaysOff,
            periodsPerDay: settingRow.periodsPerDay,
            periodDurationMinutes: settingRow.periodDurationMinutes,
            schoolStartTime: settingRow.schoolStartTime,
            extended: {
              ...baseExt,
              periodItems: dbPeriods,
              classWorkingDays: dbClassDays,
              additionalHolidays: dbHolidays,
              customRules: dbCustomRules,
            },
          };
        })()
      : {
          ...DEFAULT_WORKING_DAYS_CONFIG,
          extended: { ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS },
        },
    timetable: {
      status: timetableRow?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      version: timetableRow?.version ?? 1,
      publishedAt: timetableRow?.publishedAt?.toISOString() ?? null,
      publishedByName: timetableRow?.publishedByName ?? null,
      slots: slotRows.map((s) => ({
        id: s.id,
        academicYear: s.academicYear,
        className: s.className,
        sectionName: s.sectionName,
        dayOfWeek: s.dayOfWeek as TimetableSlotRecord["dayOfWeek"],
        periodNumber: s.periodNumber,
        startTime: s.startTime,
        endTime: s.endTime,
        subjectName: s.subjectName,
        subjectCode: s.subjectCode,
        teacherName: s.teacherName ?? null,
        roomNumber: s.roomNumber ?? null,
      })),
    },
    calendarEventMeta: rawCalendarMeta,
  };
}

function updateMemoryState(
  schoolId: string,
  updater: (current: TenantAcademicStructureState) => TenantAcademicStructureState,
): TenantAcademicStructureState {
  const mem = getMemoryStore(schoolId);
  const next = updater(normalizeState(mem));
  globalForStructure.__scholonixAcademicStructureStore![schoolId] = next;
  return next;
}

export const academicStructureStore = {
  async getState(schoolId: string): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      const cached = await tenantCache.get<TenantAcademicStructureState>(
        schoolId,
        ACADEMIC_STRUCTURE_CACHE_KEY,
      );
      if (cached && cached.timetable && cached.workingDaysConfig) {
        return cached;
      }
      return singleFlightCache(`academic_structure:${schoolId}`, async () => {
        const state = await runTenantTx(schoolId, (tx) => loadDbState(tx, schoolId), {
          readOnly: true,
        });
        await tenantCache
          .set(schoolId, ACADEMIC_STRUCTURE_CACHE_KEY, state, withCacheTtlJitter(20))
          .catch(() => {});
        return state;
      });
    }
    return normalizeState(getMemoryStore(schoolId));
  },

  async upsertTerm(
    schoolId: string,
    input: Omit<AcademicTermRecord, "schoolId" | "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    if (input.endDate < input.startDate) {
      throw new ValidationError("Term end date cannot be earlier than start date.");
    }

    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const id = input.id && UUID_REGEX.test(input.id) ? input.id : randomUUID();
        const session = await tx.academicSession.findFirst({
          where: { schoolId, name: input.academicYear },
          select: { id: true },
        });
        if (input.isCurrent) {
          await tx.academicTerm.updateMany({
            where: { schoolId, academicYear: input.academicYear, NOT: { id } },
            data: { isCurrent: false },
          });
        }
        const existing = await tx.academicTerm.findFirst({
          where: { id, schoolId },
          select: { id: true },
        });
        if (existing) {
          await tx.academicTerm.update({
            where: { id },
            data: {
              sessionId: session?.id ?? null,
              academicYear: input.academicYear,
              name: input.name,
              code: input.code.toUpperCase(),
              startDate: new Date(`${input.startDate}T00:00:00.000Z`),
              endDate: new Date(`${input.endDate}T00:00:00.000Z`),
              status: input.status,
              isCurrent: input.isCurrent,
            },
          });
        } else {
          await tx.academicTerm.create({
            data: {
              id,
              schoolId,
              sessionId: session?.id ?? null,
              academicYear: input.academicYear,
              name: input.name,
              code: input.code.toUpperCase(),
              startDate: new Date(`${input.startDate}T00:00:00.000Z`),
              endDate: new Date(`${input.endDate}T00:00:00.000Z`),
              status: input.status,
              isCurrent: input.isCurrent,
            },
          });
        }
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const id = input.id?.trim() || randomUUID();
      const record: AcademicTermRecord = {
        id,
        schoolId,
        academicYear: input.academicYear,
        name: input.name,
        code: input.code.toUpperCase(),
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status,
        isCurrent: input.isCurrent,
      };
      const terms = state.terms.map((t) =>
        input.isCurrent && t.academicYear === input.academicYear && t.id !== id
          ? { ...t, isCurrent: false }
          : t,
      );
      const idx = terms.findIndex((t) => t.id === id);
      if (idx >= 0) terms[idx] = record;
      else terms.push(record);
      terms.sort((a, b) => a.startDate.localeCompare(b.startDate));
      return { ...state, terms };
    });
  },

  async deleteTerm(schoolId: string, termId: string): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.academicTerm.findFirst({
          where: { id: termId, schoolId },
          select: { id: true },
        });
        if (!existing) throw new NotFoundError("Academic Term");
        await tx.academicTerm.delete({ where: { id: existing.id } });
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const exists = state.terms.some((t) => t.id === termId);
      if (!exists) throw new NotFoundError("Academic Term");
      return { ...state, terms: state.terms.filter((t) => t.id !== termId) };
    });
  },

  async upsertSubjectGroup(
    schoolId: string,
    input: Omit<AcademicSubjectGroupRecord, "schoolId" | "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const id = input.id && UUID_REGEX.test(input.id) ? input.id : randomUUID();
        const existing = await tx.subjectGroup.findFirst({
          where: { id, schoolId },
          select: { id: true },
        });
        if (existing) {
          await tx.subjectGroup.update({
            where: { id },
            data: {
              academicYear: input.academicYear,
              name: input.name,
              code: input.code.toUpperCase(),
              category: input.category,
              description: input.description ?? null,
              status: input.status ?? "ACTIVE",
            },
          });
          await tx.subjectGroupSubject.deleteMany({ where: { schoolId, groupId: id } });
          await tx.subjectGroupClass.deleteMany({ where: { schoolId, groupId: id } });
        } else {
          await tx.subjectGroup.create({
            data: {
              id,
              schoolId,
              academicYear: input.academicYear,
              name: input.name,
              code: input.code.toUpperCase(),
              category: input.category,
              description: input.description ?? null,
              status: input.status ?? "ACTIVE",
            },
          });
        }

        // Strict tenant ownership check on linked subjects
        const validSubjects =
          input.subjectIds.length > 0
            ? await tx.academicSubject.findMany({
                where: {
                  schoolId,
                  id: { in: input.subjectIds.filter((s) => UUID_REGEX.test(s)) },
                },
                select: { id: true },
              })
            : [];

        if (validSubjects.length > 0) {
          await tx.subjectGroupSubject.createMany({
            data: validSubjects.map((s) => ({
              schoolId,
              groupId: id,
              subjectId: s.id,
            })),
            skipDuplicates: true,
          });
        }

        const uniqueClasses = Array.from(
          new Set(input.classNames.map((c) => c.trim()).filter(Boolean)),
        );
        if (uniqueClasses.length > 0) {
          const classRows = await tx.academicClass.findMany({
            where: { schoolId, name: { in: uniqueClasses } },
            select: { id: true, name: true },
          });
          const classIdByName = new Map(
            classRows.map((c) => [c.name.toLowerCase(), c.id]),
          );
          await tx.subjectGroupClass.createMany({
            data: uniqueClasses.map((className) => ({
              schoolId,
              groupId: id,
              classId: classIdByName.get(className.toLowerCase()) ?? null,
              className,
            })),
            skipDuplicates: true,
          });
        }

        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const id = input.id?.trim() || randomUUID();
      const record: AcademicSubjectGroupRecord = {
        id,
        schoolId,
        academicYear: input.academicYear,
        name: input.name,
        code: input.code.toUpperCase(),
        category: input.category,
        subjectIds: Array.from(new Set(input.subjectIds)),
        classNames: Array.from(new Set(input.classNames)),
        description: input.description ?? null,
        status: input.status ?? "ACTIVE",
      };
      const subjectGroups = [...state.subjectGroups];
      const idx = subjectGroups.findIndex((g) => g.id === id);
      if (idx >= 0) subjectGroups[idx] = record;
      else subjectGroups.push(record);
      return { ...state, subjectGroups };
    });
  },

  async deleteSubjectGroup(
    schoolId: string,
    groupId: string,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.subjectGroup.findFirst({
          where: { id: groupId, schoolId },
          select: { id: true },
        });
        if (!existing) throw new NotFoundError("Subject Group");
        await tx.subjectGroup.delete({ where: { id: existing.id } });
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const exists = state.subjectGroups.some((g) => g.id === groupId);
      if (!exists) throw new NotFoundError("Subject Group");
      return {
        ...state,
        subjectGroups: state.subjectGroups.filter((g) => g.id !== groupId),
      };
    });
  },

  async upsertRoomResource(
    schoolId: string,
    input: Omit<SchoolRoomRecord, "schoolId" | "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existingById =
          input.id && UUID_REGEX.test(input.id)
            ? await tx.schoolRoom.findFirst({
                where: { id: input.id, schoolId },
                select: { id: true },
              })
            : null;
        const existingByName = !existingById
          ? await tx.schoolRoom.findFirst({
              where: { schoolId, name: input.name },
              select: { id: true },
            })
          : null;
        const targetId = existingById?.id ?? existingByName?.id;

        if (targetId) {
          await tx.schoolRoom.update({
            where: { id: targetId },
            data: {
              name: input.name,
              type: input.type,
              capacity: input.capacity,
              location: input.location,
              status: input.status,
            },
          });
        } else {
          await tx.schoolRoom.create({
            data: {
              schoolId,
              name: input.name,
              type: input.type,
              capacity: input.capacity,
              location: input.location,
              status: input.status,
            },
          });
        }
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const id = input.id?.trim() || randomUUID();
      const record: SchoolRoomRecord = {
        id,
        schoolId,
        name: input.name,
        type: input.type,
        capacity: input.capacity,
        location: input.location,
        status: input.status,
      };
      const rooms = [...state.rooms];
      const idx = rooms.findIndex(
        (r) => r.id === id || r.name.toLowerCase() === input.name.toLowerCase(),
      );
      if (idx >= 0) rooms[idx] = { ...record, id: rooms[idx]!.id };
      else rooms.push(record);
      rooms.sort((a, b) => a.name.localeCompare(b.name));
      return { ...state, rooms };
    });
  },

  async deleteRoomResource(
    schoolId: string,
    roomId: string,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.schoolRoom.findFirst({
          where: { id: roomId, schoolId },
          select: { id: true },
        });
        if (!existing) throw new NotFoundError("Room Resource");
        await tx.schoolRoom.delete({ where: { id: existing.id } });
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const exists = state.rooms.some((r) => r.id === roomId);
      if (!exists) throw new NotFoundError("Room Resource");
      return { ...state, rooms: state.rooms.filter((r) => r.id !== roomId) };
    });
  },

  async saveWorkingDaysConfig(
    schoolId: string,
    config: AcademicWorkingDaysConfig,
  ): Promise<TenantAcademicStructureState> {
    const academicYear =
      config.extended?.academicYear || DEFAULT_TIMETABLE_EXTENDED_SETTINGS.academicYear;

    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.timetableSetting.findUnique({
          where: { schoolId_academicYear: { schoolId, academicYear } },
        });
        const mergedExtended: TimetableExtendedSettings = config.extended
          ? {
              ...normalizeExtended(existing?.extendedSettings),
              ...config.extended,
            }
          : normalizeExtended(existing?.extendedSettings);

        const savedSetting = await tx.timetableSetting.upsert({
          where: { schoolId_academicYear: { schoolId, academicYear } },
          create: {
            schoolId,
            academicYear,
            workingWeekdays: config.workingWeekdays,
            alternateSaturdaysOff: config.alternateSaturdaysOff,
            periodsPerDay: config.periodsPerDay,
            periodDurationMinutes: config.periodDurationMinutes,
            schoolStartTime: config.schoolStartTime,
            extendedSettings: mergedExtended as any,
          },
          update: {
            workingWeekdays: config.workingWeekdays,
            alternateSaturdaysOff: config.alternateSaturdaysOff,
            periodsPerDay: config.periodsPerDay,
            periodDurationMinutes: config.periodDurationMinutes,
            schoolStartTime: config.schoolStartTime,
            extendedSettings: mergedExtended as any,
          },
        });

        // Sync separate relational detail tables atomically inside the same tenant tx
        if (config.extended?.periodItems) {
          await tx.timetablePeriod.deleteMany({
            where: { schoolId, settingId: savedSetting.id },
          });
          if (config.extended.periodItems.length > 0) {
            await tx.timetablePeriod.createMany({
              data: config.extended.periodItems.map((p, idx) => ({
                schoolId,
                settingId: savedSetting.id,
                academicYear,
                clientItemId: p.id,
                name: p.name,
                startTime: p.startTime,
                endTime: p.endTime,
                durationMinutes: p.durationMinutes,
                periodType: p.type,
                appliesTo: p.appliesTo ?? null,
                sortOrder: idx,
                isEnabled: p.enabled,
              })),
            });
          }
        }

        if (config.extended?.classWorkingDays) {
          await tx.timetableClassWorkingDay.deleteMany({
            where: { schoolId, settingId: savedSetting.id },
          });
          if (config.extended.classWorkingDays.length > 0) {
            const tenantClasses = await tx.academicClass.findMany({
              where: { schoolId },
              select: { id: true, name: true },
            });
            const classMap = new Map(
              tenantClasses.map((c) => [c.name.trim().toLowerCase(), c.id]),
            );
            await tx.timetableClassWorkingDay.createMany({
              data: config.extended.classWorkingDays.map((c) => ({
                schoolId,
                settingId: savedSetting.id,
                classId: classMap.get(c.className.trim().toLowerCase()) ?? null,
                academicYear,
                clientRuleId: c.id,
                className: c.className,
                sectionLabel: c.sectionLabel,
                workingWeekdays: c.workingDays,
              })),
            });
          }
        }

        if (config.extended?.additionalHolidays) {
          await tx.timetableHoliday.deleteMany({
            where: { schoolId, settingId: savedSetting.id },
          });
          if (config.extended.additionalHolidays.length > 0) {
            await tx.timetableHoliday.createMany({
              data: config.extended.additionalHolidays.map((h) => ({
                schoolId,
                settingId: savedSetting.id,
                academicYear,
                clientHolidayId: h.id,
                name: h.name,
                holidayDate: h.date,
                holidayType: h.type,
                appliesTo: h.appliesTo,
              })),
            });
          }
        }

        if (config.extended?.customRules) {
          await tx.timetableCustomRule.deleteMany({
            where: { schoolId, settingId: savedSetting.id },
          });
          if (config.extended.customRules.length > 0) {
            await tx.timetableCustomRule.createMany({
              data: config.extended.customRules.map((r) => ({
                schoolId,
                settingId: savedSetting.id,
                academicYear,
                clientRuleId: r.id,
                name: r.name,
                description: r.description,
                isEnabled: r.enabled,
              })),
            });
          }
        }

        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => ({
      ...state,
      workingDaysConfig: {
        ...config,
        extended: config.extended
          ? {
              ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
              ...(state.workingDaysConfig.extended ?? {}),
              ...config.extended,
            }
          : state.workingDaysConfig.extended ?? {
              ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
            },
      },
    }));
  },

  async upsertTimetableSlot(
    schoolId: string,
    input: Omit<TimetableSlotRecord, "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    if (input.endTime <= input.startTime) {
      throw new ValidationError("Timetable period end time must be after start time.");
    }

    const cleanTeacher = input.teacherName?.trim() || null;
    const cleanRoom = input.roomNumber?.trim() || null;

    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const id = input.id && UUID_REGEX.test(input.id) ? input.id : randomUUID();

        // Tenant-scoped Hard Constraint 1: Class + Section slot uniqueness
        const classConflict = await tx.timetableSlot.findFirst({
          where: {
            schoolId,
            academicYear: input.academicYear,
            className: { equals: input.className, mode: "insensitive" },
            sectionName: { equals: input.sectionName, mode: "insensitive" },
            dayOfWeek: input.dayOfWeek,
            periodNumber: input.periodNumber,
            NOT: { id },
          },
        });
        if (classConflict) {
          throw new ConflictError(
            `Period ${input.periodNumber} on ${input.dayOfWeek} is already assigned to ${classConflict.subjectName} for ${classConflict.className}-${classConflict.sectionName}.`,
          );
        }

        // Hard Constraint 2: Teacher double-booking
        if (cleanTeacher) {
          const teacherConflict = await tx.timetableSlot.findFirst({
            where: {
              schoolId,
              academicYear: input.academicYear,
              dayOfWeek: input.dayOfWeek,
              periodNumber: input.periodNumber,
              teacherName: { equals: cleanTeacher, mode: "insensitive" },
              NOT: { id },
            },
          });
          if (teacherConflict) {
            throw new ConflictError(
              `Teacher "${cleanTeacher}" is already scheduled for ${teacherConflict.className}-${teacherConflict.sectionName} (${teacherConflict.subjectName}) on ${input.dayOfWeek} Period ${input.periodNumber}.`,
            );
          }
        }

        // Hard Constraint 3: Room double-booking
        if (cleanRoom) {
          const roomConflict = await tx.timetableSlot.findFirst({
            where: {
              schoolId,
              academicYear: input.academicYear,
              dayOfWeek: input.dayOfWeek,
              periodNumber: input.periodNumber,
              roomNumber: { equals: cleanRoom, mode: "insensitive" },
              NOT: { id },
            },
          });
          if (roomConflict) {
            throw new ConflictError(
              `Room "${cleanRoom}" is already occupied by ${roomConflict.className}-${roomConflict.sectionName} (${roomConflict.subjectName}) on ${input.dayOfWeek} Period ${input.periodNumber}.`,
            );
          }
        }

        // Resolve linked relational FKs strictly within same schoolId
        const ttName = `${input.className} (${input.sectionName})`;
        const timetable = await tx.timetable.upsert({
          where: {
            schoolId_academicYear_name: {
              schoolId,
              academicYear: input.academicYear,
              name: ttName,
            },
          },
          create: {
            schoolId,
            academicYear: input.academicYear,
            name: ttName,
            type: "CLASS",
            scopeLabel: ttName,
            status: "DRAFT",
          },
          update: {},
        });

        const [classRow, subjectRow, teacherRow, roomRow] = await Promise.all([
          tx.academicClass.findFirst({
            where: { schoolId, name: { equals: input.className, mode: "insensitive" } },
            include: { sections: true },
          }),
          tx.academicSubject.findFirst({
            where: {
              schoolId,
              OR: [
                { name: { equals: input.subjectName, mode: "insensitive" } },
                ...(input.subjectCode
                  ? [{ code: { equals: input.subjectCode, mode: "insensitive" as const } }]
                  : []),
              ],
            },
            select: { id: true },
          }),
          cleanTeacher
            ? tx.teacherProfile.findFirst({
                where: { schoolId, fullName: { equals: cleanTeacher, mode: "insensitive" } },
                select: { id: true },
              })
            : Promise.resolve(null),
          cleanRoom
            ? tx.schoolRoom.upsert({
                where: { schoolId_name: { schoolId, name: cleanRoom } },
                create: { schoolId, name: cleanRoom, type: "Classroom", capacity: 40 },
                update: {},
                select: { id: true },
              })
            : Promise.resolve(null),
        ]);

        const sectionRow = classRow?.sections.find(
          (sec) => sec.name.toLowerCase() === input.sectionName.toLowerCase(),
        );

        const existingSlot = await tx.timetableSlot.findFirst({
          where: { id, schoolId },
          select: { id: true },
        });

        if (existingSlot) {
          await tx.timetableSlot.update({
            where: { id },
            data: {
              timetableId: timetable.id,
              academicYear: input.academicYear,
              classId: classRow?.id ?? null,
              className: input.className,
              sectionId: sectionRow?.id ?? null,
              sectionName: input.sectionName,
              dayOfWeek: input.dayOfWeek,
              periodNumber: input.periodNumber,
              startTime: input.startTime,
              endTime: input.endTime,
              subjectId: subjectRow?.id ?? null,
              subjectName: input.subjectName,
              subjectCode: input.subjectCode,
              teacherId: teacherRow?.id ?? null,
              teacherName: cleanTeacher,
              roomId: roomRow?.id ?? null,
              roomNumber: cleanRoom,
            },
          });
        } else {
          await tx.timetableSlot.create({
            data: {
              id,
              schoolId,
              timetableId: timetable.id,
              academicYear: input.academicYear,
              classId: classRow?.id ?? null,
              className: input.className,
              sectionId: sectionRow?.id ?? null,
              sectionName: input.sectionName,
              dayOfWeek: input.dayOfWeek,
              periodNumber: input.periodNumber,
              startTime: input.startTime,
              endTime: input.endTime,
              subjectId: subjectRow?.id ?? null,
              subjectName: input.subjectName,
              subjectCode: input.subjectCode,
              teacherId: teacherRow?.id ?? null,
              teacherName: cleanTeacher,
              roomId: roomRow?.id ?? null,
              roomNumber: cleanRoom,
            },
          });
        }

        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const id = input.id?.trim() || randomUUID();
      const slots = [...state.timetable.slots];

      const classConflict = slots.find(
        (s) =>
          s.id !== id &&
          s.academicYear === input.academicYear &&
          s.className.toLowerCase() === input.className.toLowerCase() &&
          s.sectionName.toLowerCase() === input.sectionName.toLowerCase() &&
          s.dayOfWeek === input.dayOfWeek &&
          s.periodNumber === input.periodNumber,
      );
      if (classConflict) {
        throw new ConflictError(
          `Period ${input.periodNumber} on ${input.dayOfWeek} is already assigned to ${classConflict.subjectName} for ${classConflict.className}-${classConflict.sectionName}.`,
        );
      }

      if (cleanTeacher) {
        const teacherConflict = slots.find(
          (s) =>
            s.id !== id &&
            s.academicYear === input.academicYear &&
            s.dayOfWeek === input.dayOfWeek &&
            s.periodNumber === input.periodNumber &&
            s.teacherName &&
            s.teacherName.trim().toLowerCase() === cleanTeacher.toLowerCase(),
        );
        if (teacherConflict) {
          throw new ConflictError(
            `Teacher "${cleanTeacher}" is already scheduled for ${teacherConflict.className}-${teacherConflict.sectionName} (${teacherConflict.subjectName}) on ${input.dayOfWeek} Period ${input.periodNumber}.`,
          );
        }
      }

      if (cleanRoom) {
        const roomConflict = slots.find(
          (s) =>
            s.id !== id &&
            s.academicYear === input.academicYear &&
            s.dayOfWeek === input.dayOfWeek &&
            s.periodNumber === input.periodNumber &&
            s.roomNumber &&
            s.roomNumber.trim().toLowerCase() === cleanRoom.toLowerCase(),
        );
        if (roomConflict) {
          throw new ConflictError(
            `Room "${cleanRoom}" is already occupied by ${roomConflict.className}-${roomConflict.sectionName} (${roomConflict.subjectName}) on ${input.dayOfWeek} Period ${input.periodNumber}.`,
          );
        }
      }

      const record: TimetableSlotRecord = {
        id,
        academicYear: input.academicYear,
        className: input.className,
        sectionName: input.sectionName,
        dayOfWeek: input.dayOfWeek,
        periodNumber: input.periodNumber,
        startTime: input.startTime,
        endTime: input.endTime,
        subjectName: input.subjectName,
        subjectCode: input.subjectCode,
        teacherName: cleanTeacher,
        roomNumber: cleanRoom,
      };

      const idx = slots.findIndex((s) => s.id === id);
      if (idx >= 0) slots[idx] = record;
      else slots.push(record);
      slots.sort(
        (a, b) =>
          a.className.localeCompare(b.className) ||
          a.sectionName.localeCompare(b.sectionName) ||
          a.dayOfWeek.localeCompare(b.dayOfWeek) ||
          a.periodNumber - b.periodNumber,
      );

      // Keep Room registry synchronized
      const rooms = [...state.rooms];
      if (
        cleanRoom &&
        !rooms.some((r) => r.name.toLowerCase() === cleanRoom.toLowerCase())
      ) {
        rooms.push({
          id: randomUUID(),
          schoolId,
          name: cleanRoom,
          type: "Classroom",
          capacity: 40,
          location: "Main Academic Block",
          status: "Active",
        });
      }

      return {
        ...state,
        rooms,
        timetable: { ...state.timetable, slots },
      };
    });
  },

  async deleteTimetableSlot(
    schoolId: string,
    slotId: string,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.timetableSlot.findFirst({
          where: { id: slotId, schoolId },
          select: { id: true },
        });
        if (!existing) throw new NotFoundError("Timetable Slot");
        await tx.timetableSlot.delete({ where: { id: existing.id } });
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => {
      const exists = state.timetable.slots.some((s) => s.id === slotId);
      if (!exists) throw new NotFoundError("Timetable Slot");
      return {
        ...state,
        timetable: {
          ...state.timetable,
          slots: state.timetable.slots.filter((s) => s.id !== slotId),
        },
      };
    });
  },

  async clearTimetableSlots(
    schoolId: string,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        await tx.timetableSlot.deleteMany({ where: { schoolId } });
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => ({
      ...state,
      timetable: {
        ...state.timetable,
        status: "DRAFT",
        slots: [],
      },
    }));
  },

  async setTimetablePublication(
    schoolId: string,
    status: "DRAFT" | "PUBLISHED",
    actorName: string,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const existing = await tx.timetable.findMany({ where: { schoolId } });
        if (existing.length === 0) {
          await tx.timetable.create({
            data: {
              schoolId,
              academicYear: DEFAULT_TIMETABLE_EXTENDED_SETTINGS.academicYear,
              name: "Master Timetable",
              type: "CLASS",
              status,
              version: status === "PUBLISHED" ? 2 : 1,
              publishedAt: status === "PUBLISHED" ? new Date() : null,
              publishedByName: status === "PUBLISHED" ? actorName : null,
            },
          });
        } else {
          for (const row of existing) {
            await tx.timetable.update({
              where: { id: row.id },
              data: {
                status,
                version: status === "PUBLISHED" ? row.version + 1 : row.version,
                publishedAt: status === "PUBLISHED" ? new Date() : row.publishedAt,
                publishedByName:
                  status === "PUBLISHED" ? actorName : row.publishedByName,
              },
            });
          }
        }
        return loadDbState(tx, schoolId);
      });
    }

    return updateMemoryState(schoolId, (state) => ({
      ...state,
      timetable: {
        ...state.timetable,
        status,
        version:
          status === "PUBLISHED" ? state.timetable.version + 1 : state.timetable.version,
        publishedAt:
          status === "PUBLISHED" ? new Date().toISOString() : state.timetable.publishedAt,
        publishedByName:
          status === "PUBLISHED" ? actorName : state.timetable.publishedByName,
      },
    }));
  },

  async setCalendarEventMetadata(
    schoolId: string,
    eventId: string,
    meta: CalendarEventMetadata,
  ): Promise<void> {
    if (await canUseDb()) {
      await runTenantTx(schoolId, async (tx) => {
        const existing = await tx.admissionSetting.findUnique({
          where: { schoolId },
          select: { id: true, extendedConfig: true },
        });
        const existingExt =
          existing?.extendedConfig && typeof existing.extendedConfig === "object"
            ? { ...(existing.extendedConfig as Record<string, unknown>) }
            : {};
        const prevMeta =
          existingExt.calendarEventMeta &&
          typeof existingExt.calendarEventMeta === "object"
            ? (existingExt.calendarEventMeta as Record<string, CalendarEventMetadata>)
            : {};
        existingExt.calendarEventMeta = { ...prevMeta, [eventId]: meta };
        if (existing) {
          await tx.admissionSetting.update({
            where: { schoolId },
            data: { extendedConfig: existingExt as any },
          });
        } else {
          const range = await resolveRegisteredClassRange(tx as any, schoolId);
          await tx.admissionSetting.create({
            data: {
              schoolId,
              currentAcademicYear: DEFAULT_TIMETABLE_EXTENDED_SETTINGS.academicYear,
              enabledGrades: range.grades,
              extendedConfig: existingExt as any,
            },
          });
        }
      });
      return;
    }

    updateMemoryState(schoolId, (state) => ({
      ...state,
      calendarEventMeta: { ...state.calendarEventMeta, [eventId]: meta },
    }));
  },

  async deleteCalendarEventMetadata(
    schoolId: string,
    eventId: string,
  ): Promise<void> {
    if (await canUseDb()) {
      await runTenantTx(schoolId, async (tx) => {
        const existing = await tx.admissionSetting.findUnique({
          where: { schoolId },
          select: { id: true, extendedConfig: true },
        });
        if (!existing?.extendedConfig || typeof existing.extendedConfig !== "object") {
          return;
        }
        const existingExt = { ...(existing.extendedConfig as Record<string, unknown>) };
        const prevMeta =
          existingExt.calendarEventMeta &&
          typeof existingExt.calendarEventMeta === "object"
            ? { ...(existingExt.calendarEventMeta as Record<string, CalendarEventMetadata>) }
            : {};
        if (!(eventId in prevMeta)) return;
        delete prevMeta[eventId];
        existingExt.calendarEventMeta = prevMeta;
        await tx.admissionSetting.update({
          where: { schoolId },
          data: { extendedConfig: existingExt as any },
        });
      });
      return;
    }

    updateMemoryState(schoolId, (state) => {
      const next = { ...state.calendarEventMeta };
      delete next[eventId];
      return { ...state, calendarEventMeta: next };
    });
  },

  async getCalendarEventMetadataMap(
    schoolId: string,
  ): Promise<Record<string, CalendarEventMetadata>> {
    const state = await this.getState(schoolId);
    return state.calendarEventMeta;
  },

  syncSessionRenameInMemory(
    schoolId: string,
    oldName: string,
    newName: string,
  ): void {
    if (!oldName || !newName || oldName === newName) return;
    const mem = getMemoryStore(schoolId);
    mem.terms = mem.terms.map((t) =>
      t.academicYear === oldName ? { ...t, academicYear: newName } : t,
    );
    mem.subjectGroups = mem.subjectGroups.map((g) =>
      g.academicYear === oldName ? { ...g, academicYear: newName } : g,
    );
    if (mem.workingDaysConfig.extended?.academicYear === oldName) {
      mem.workingDaysConfig = {
        ...mem.workingDaysConfig,
        extended: {
          ...mem.workingDaysConfig.extended,
          academicYear: newName,
        },
      };
    }
    mem.timetable = {
      ...mem.timetable,
      slots: mem.timetable.slots.map((s) =>
        s.academicYear === oldName ? { ...s, academicYear: newName } : s,
      ),
    };
  },
};
