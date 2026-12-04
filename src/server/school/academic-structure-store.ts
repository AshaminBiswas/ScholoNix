/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWorkingDaysConfig,
  type CalendarAudienceRole,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicSubjectGroupRecord,
  AcademicTermRecord,
  TimetablePublicationState,
  TimetableSlotRecord,
} from "@/modules/academics/types";

export interface CalendarEventMetadata {
  venue?: string | null;
  audienceRoles: CalendarAudienceRole[];
}

export interface TenantAcademicStructureState {
  terms: AcademicTermRecord[];
  subjectGroups: AcademicSubjectGroupRecord[];
  workingDaysConfig: AcademicWorkingDaysConfig;
  timetable: TimetablePublicationState;
  calendarEventMeta: Record<string, CalendarEventMetadata>;
}

const globalForStructure = globalThis as unknown as {
  __scholonixAcademicStructureStore?: Record<string, TenantAcademicStructureState>;
};

function defaultState(): TenantAcademicStructureState {
  return {
    terms: [],
    subjectGroups: [],
    workingDaysConfig: { ...DEFAULT_WORKING_DAYS_CONFIG },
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

function normalizeState(
  raw: Partial<TenantAcademicStructureState> | null | undefined,
): TenantAcademicStructureState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    terms: Array.isArray(raw.terms) ? raw.terms : [],
    subjectGroups: Array.isArray(raw.subjectGroups) ? raw.subjectGroups : [],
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
            extended: {
              ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
              ...(raw.workingDaysConfig.extended &&
              typeof raw.workingDaysConfig.extended === "object"
                ? raw.workingDaysConfig.extended
                : {}),
            },
          }
        : {
            ...base.workingDaysConfig,
            extended: { ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS },
          },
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

export const academicStructureStore = {
  async getState(schoolId: string): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      try {
        const res = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const setting = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { extendedConfig: true },
          });
          const ext =
            setting?.extendedConfig && typeof setting.extendedConfig === "object"
              ? (setting.extendedConfig as Record<string, unknown>)
              : null;
          return ext?.academicStructureV1 as Partial<TenantAcademicStructureState> | undefined;
        });
        return normalizeState(res);
      } catch {
        return getMemoryStore(schoolId);
      }
    }
    return getMemoryStore(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantAcademicStructureState) => TenantAcademicStructureState,
  ): Promise<TenantAcademicStructureState> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.academicStructureV1 as Partial<TenantAcademicStructureState> | undefined,
          );
          const next = updater(current);
          existingExt.academicStructureV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        });
      } catch {
        // Fallback to ephemeral store only when DB setting table is unavailable
      }
    }

    const mem = getMemoryStore(schoolId);
    const next = updater(normalizeState(mem));
    globalForStructure.__scholonixAcademicStructureStore![schoolId] = next;
    return next;
  },

  async upsertTerm(
    schoolId: string,
    input: Omit<AcademicTermRecord, "schoolId" | "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    if (input.endDate < input.startDate) {
      throw new ValidationError("Term end date cannot be earlier than start date.");
    }
    return this.saveState(schoolId, (state) => {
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
      if (idx >= 0) {
        terms[idx] = record;
      } else {
        terms.push(record);
      }
      terms.sort((a, b) => a.startDate.localeCompare(b.startDate));
      return { ...state, terms };
    });
  },

  async deleteTerm(schoolId: string, termId: string): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => {
      const exists = state.terms.some((t) => t.id === termId);
      if (!exists) throw new NotFoundError("Academic Term");
      return {
        ...state,
        terms: state.terms.filter((t) => t.id !== termId),
      };
    });
  },

  async upsertSubjectGroup(
    schoolId: string,
    input: Omit<AcademicSubjectGroupRecord, "schoolId" | "id"> & { id?: string },
  ): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => {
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
      if (idx >= 0) {
        subjectGroups[idx] = record;
      } else {
        subjectGroups.push(record);
      }
      return { ...state, subjectGroups };
    });
  },

  async deleteSubjectGroup(
    schoolId: string,
    groupId: string,
  ): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => {
      const exists = state.subjectGroups.some((g) => g.id === groupId);
      if (!exists) throw new NotFoundError("Subject Group");
      return {
        ...state,
        subjectGroups: state.subjectGroups.filter((g) => g.id !== groupId),
      };
    });
  },

  async saveWorkingDaysConfig(
    schoolId: string,
    config: AcademicWorkingDaysConfig,
  ): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => ({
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
    return this.saveState(schoolId, (state) => {
      const id = input.id?.trim() || randomUUID();
      const slots = [...state.timetable.slots];

      // Hard Constraint 1: No duplicate slot for same class + section + day + period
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

      // Hard Constraint 2: No teacher double-booking across classes in same day + period
      const cleanTeacher = input.teacherName?.trim();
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

      // Hard Constraint 3: No room double-booking across classes/sections in same day + period
      const cleanRoom = input.roomNumber?.trim();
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
        teacherName: cleanTeacher || null,
        roomNumber: cleanRoom || null,
      };

      const idx = slots.findIndex((s) => s.id === id);
      if (idx >= 0) {
        slots[idx] = record;
      } else {
        slots.push(record);
      }

      slots.sort(
        (a, b) =>
          a.className.localeCompare(b.className) ||
          a.sectionName.localeCompare(b.sectionName) ||
          a.dayOfWeek.localeCompare(b.dayOfWeek) ||
          a.periodNumber - b.periodNumber,
      );

      return {
        ...state,
        timetable: {
          ...state.timetable,
          slots,
        },
      };
    });
  },

  async deleteTimetableSlot(
    schoolId: string,
    slotId: string,
  ): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => {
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

  async setTimetablePublication(
    schoolId: string,
    status: "DRAFT" | "PUBLISHED",
    actorName: string,
  ): Promise<TenantAcademicStructureState> {
    return this.saveState(schoolId, (state) => ({
      ...state,
      timetable: {
        ...state.timetable,
        status,
        version:
          status === "PUBLISHED" ? state.timetable.version + 1 : state.timetable.version,
        publishedAt: status === "PUBLISHED" ? new Date().toISOString() : state.timetable.publishedAt,
        publishedByName: status === "PUBLISHED" ? actorName : state.timetable.publishedByName,
      },
    }));
  },

  async setCalendarEventMetadata(
    schoolId: string,
    eventId: string,
    meta: CalendarEventMetadata,
  ): Promise<void> {
    await this.saveState(schoolId, (state) => ({
      ...state,
      calendarEventMeta: {
        ...state.calendarEventMeta,
        [eventId]: meta,
      },
    }));
  },

  async deleteCalendarEventMetadata(schoolId: string, eventId: string): Promise<void> {
    await this.saveState(schoolId, (state) => {
      if (!state.calendarEventMeta[eventId]) return state;
      const copy = { ...state.calendarEventMeta };
      delete copy[eventId];
      return {
        ...state,
        calendarEventMeta: copy,
      };
    });
  },
};
