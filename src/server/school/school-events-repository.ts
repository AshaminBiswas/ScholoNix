/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { attendanceRepository } from "./attendance-repository";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  DEFAULT_SCHOOL_EVENT_SETTINGS,
  type SchoolEventAudienceRole,
  type SchoolEventCategoryColor,
  type SchoolEventCategoryRecord,
  type SchoolEventCompetitionRecord,
  type SchoolEventExpenseRecord,
  type SchoolEventParticipantRecord,
  type SchoolEventRecord,
  type SchoolEventScheduleRecord,
  type SchoolEventSettingsRecord,
  type SchoolEventStatusCode,
  type SchoolEventTypeCode,
  type SchoolEventVenueRecord,
  type SchoolEventVolunteerRecord,
  type SchoolEventWinnerRecord,
  type SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MemorySchoolEventsState {
  categories: SchoolEventCategoryRecord[];
  events: SchoolEventRecord[];
  schedules: SchoolEventScheduleRecord[];
  participants: SchoolEventParticipantRecord[];
  competitions: SchoolEventCompetitionRecord[];
  winners: SchoolEventWinnerRecord[];
  volunteers: SchoolEventVolunteerRecord[];
  venues: SchoolEventVenueRecord[];
  expenses: SchoolEventExpenseRecord[];
  settings: SchoolEventSettingsRecord;
}

const globalForEvents = globalThis as unknown as {
  __scholonixSchoolEventsStore?: Record<string, MemorySchoolEventsState>;
  __scholonixSchoolEventsCaps?: { hasTables: boolean; checkedAt: number };
};

function defaultMemoryState(): MemorySchoolEventsState {
  return {
    categories: [],
    events: [],
    schedules: [],
    participants: [],
    competitions: [],
    winners: [],
    volunteers: [],
    venues: [],
    expenses: [],
    settings: { ...DEFAULT_SCHOOL_EVENT_SETTINGS },
  };
}

function getMemoryStore(schoolId: string): MemorySchoolEventsState {
  if (!globalForEvents.__scholonixSchoolEventsStore) {
    globalForEvents.__scholonixSchoolEventsStore = {};
  }
  if (!globalForEvents.__scholonixSchoolEventsStore[schoolId]) {
    globalForEvents.__scholonixSchoolEventsStore[schoolId] = defaultMemoryState();
  }
  return globalForEvents.__scholonixSchoolEventsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  const okPrisma = await authRepository.canUsePrismaForPlatform();
  if (!okPrisma) return false;
  const cached = globalForEvents.__scholonixSchoolEventsCaps;
  if (cached && Date.now() - cached.checkedAt < 30_000) {
    return cached.hasTables;
  }
  try {
    const res = await db.$queryRaw<Array<{ exists: boolean }>>`
      SELECT to_regclass('public.school_events') IS NOT NULL AS "exists"
    `;
    const hasTables = Boolean(res[0]?.exists);
    globalForEvents.__scholonixSchoolEventsCaps = { hasTables, checkedAt: Date.now() };
    return hasTables;
  } catch {
    return false;
  }
}

async function runTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  asPlatformAdmin = false,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      if (asPlatformAdmin) {
        await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
      }
      return fn(tx);
    },
    { maxWait: 10_000, timeout: 25_000 },
  );
}

function toIsoDate(val: Date | string | null | undefined): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function mapEventTypeToCalendarType(eventType: SchoolEventTypeCode): "ACTIVITY" | "ACADEMIC" {
  if (eventType === "ACTIVITY" || eventType === "COMPETITION") return "ACTIVITY";
  return "ACADEMIC";
}

function buildSnapshotFromParts(params: {
  schoolId: string;
  academicYear: string;
  categories: SchoolEventCategoryRecord[];
  events: SchoolEventRecord[];
  schedules: SchoolEventScheduleRecord[];
  participants: SchoolEventParticipantRecord[];
  competitions: SchoolEventCompetitionRecord[];
  winners?: SchoolEventWinnerRecord[];
  volunteers?: SchoolEventVolunteerRecord[];
  venues: SchoolEventVenueRecord[];
  expenses: SchoolEventExpenseRecord[];
  settings: SchoolEventSettingsRecord;
}): SchoolEventsWorkspaceSnapshot {
  const eventTitleMap = new Map(params.events.map((e) => [e.id, e.title]));
  const participantCountByEvent = new Map<string, number>();
  for (const p of params.participants) {
    participantCountByEvent.set(
      p.eventId,
      (participantCountByEvent.get(p.eventId) ?? 0) + 1,
    );
  }
  const spentByEvent = new Map<string, number>();
  let totalSpentPaise = 0;
  for (const exp of params.expenses) {
    totalSpentPaise += exp.amountPaise;
    if (exp.eventId) {
      spentByEvent.set(exp.eventId, (spentByEvent.get(exp.eventId) ?? 0) + exp.amountPaise);
    }
  }

  const countByCatName = new Map<string, number>();
  let upcomingCount = 0;
  let completedCount = 0;
  let competitionEventsCount = 0;
  let expectedOrRegisteredTotal = 0;
  let totalBudgetPaise = 0;

  const enrichedEvents: SchoolEventRecord[] = params.events.map((ev) => {
    const regCount = participantCountByEvent.get(ev.id) ?? 0;
    const spent = spentByEvent.get(ev.id) ?? 0;
    countByCatName.set(
      ev.categoryName.toLowerCase(),
      (countByCatName.get(ev.categoryName.toLowerCase()) ?? 0) + 1,
    );
    if (ev.status === "COMPLETED") completedCount += 1;
    else if (ev.status !== "CANCELLED") upcomingCount += 1;
    if (ev.eventType === "COMPETITION") competitionEventsCount += 1;
    expectedOrRegisteredTotal += Math.max(regCount, ev.expectedParticipants || 0);
    totalBudgetPaise += ev.budgetPaise || 0;

    return {
      ...ev,
      registeredParticipantsCount: regCount,
      spentPaise: spent,
    };
  });

  const enrichedCategories = params.categories.map((cat) => ({
    ...cat,
    eventsCount: countByCatName.get(cat.name.toLowerCase()) ?? 0,
  }));

  const enrichedSchedules = params.schedules.map((s) => ({
    ...s,
    eventTitle: eventTitleMap.get(s.eventId) ?? s.eventTitle ?? "School Event",
  }));

  const enrichedParticipants = params.participants.map((p) => ({
    ...p,
    eventTitle: eventTitleMap.get(p.eventId) ?? p.eventTitle ?? "School Event",
  }));

  const enrichedCompetitions = params.competitions.map((c) => ({
    ...c,
    eventTitle: c.eventId ? (eventTitleMap.get(c.eventId) ?? c.eventTitle ?? null) : null,
  }));

  const compTitleMap = new Map(enrichedCompetitions.map((c) => [c.id, c.name]));

  const enrichedWinners: SchoolEventWinnerRecord[] = (params.winners ?? []).map((w) => ({
    ...w,
    eventTitle: eventTitleMap.get(w.eventId) ?? w.eventTitle ?? "School Event",
    competitionName: w.competitionId
      ? (compTitleMap.get(w.competitionId) ?? w.competitionName ?? null)
      : null,
  }));

  const enrichedVolunteers: SchoolEventVolunteerRecord[] = (params.volunteers ?? []).map((v) => ({
    ...v,
    eventTitle: eventTitleMap.get(v.eventId) ?? v.eventTitle ?? "School Event",
  }));

  const enrichedVenues = params.venues.map((v) => ({
    ...v,
    eventTitle: v.eventId ? (eventTitleMap.get(v.eventId) ?? v.eventTitle ?? null) : null,
  }));

  const enrichedExpenses = params.expenses.map((ex) => ({
    ...ex,
    eventTitle: ex.eventId ? (eventTitleMap.get(ex.eventId) ?? ex.eventTitle ?? null) : null,
  }));

  return {
    schoolId: params.schoolId,
    academicYear: params.academicYear,
    categories: enrichedCategories,
    events: enrichedEvents,
    schedules: enrichedSchedules,
    participants: enrichedParticipants,
    competitions: enrichedCompetitions,
    winners: enrichedWinners,
    volunteers: enrichedVolunteers,
    venues: enrichedVenues,
    expenses: enrichedExpenses,
    settings: params.settings,
    kpis: {
      totalEvents: enrichedEvents.length,
      upcomingEvents: upcomingCount,
      completedEvents: completedCount,
      totalParticipants: expectedOrRegisteredTotal,
      competitionsCount: Math.max(enrichedCompetitions.length, competitionEventsCount),
      totalBudgetPaise,
      totalSpentPaise,
    },
  };
}

async function loadDbSnapshot(
  tx: Prisma.TransactionClient,
  schoolId: string,
  academicYear: string,
): Promise<SchoolEventsWorkspaceSnapshot> {
  const [
    catRows,
    eventRows,
    schedRows,
    partRows,
    compRows,
    winnerRows,
    volunteerRows,
    venueRows,
    expRows,
    settingRow,
  ] = await Promise.all([
      (tx as any).schoolEventCategory.findMany({
        where: { schoolId },
        orderBy: { name: "asc" },
      }),
      (tx as any).schoolEvent.findMany({
        where: { schoolId },
        orderBy: [{ startDate: "asc" }, { createdAt: "desc" }],
      }),
      (tx as any).schoolEventSchedule.findMany({
        where: { schoolId },
        orderBy: [{ scheduleDate: "asc" }, { startTime: "asc" }],
      }),
      (tx as any).schoolEventParticipant.findMany({
        where: { schoolId },
        orderBy: { createdAt: "desc" },
      }),
      (tx as any).schoolEventCompetition.findMany({
        where: { schoolId },
        orderBy: [{ scorePoints: "desc" }, { createdAt: "desc" }],
      }),
      (tx as any).schoolEventWinner
        ?.findMany({
          where: { schoolId },
          orderBy: [{ createdAt: "desc" }],
        })
        .catch(() => []) ?? Promise.resolve([]),
      (tx as any).schoolEventVolunteer
        ?.findMany({
          where: { schoolId },
          orderBy: [{ createdAt: "desc" }],
        })
        .catch(() => []) ?? Promise.resolve([]),
      (tx as any).schoolEventVenue.findMany({
        where: { schoolId },
        orderBy: { name: "asc" },
      }),
      (tx as any).schoolEventExpense.findMany({
        where: { schoolId },
        orderBy: { expenseDate: "desc" },
      }),
      (tx as any).schoolEventSetting.findUnique({
        where: { schoolId },
      }),
    ]);

  const categories: SchoolEventCategoryRecord[] = (catRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    name: r.name,
    description: r.description ?? "",
    color: (r.color ?? "violet") as SchoolEventCategoryColor,
    icon: r.icon ?? "Calendar",
    status: r.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  }));

  const events: SchoolEventRecord[] = (eventRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    categoryId: r.categoryId ?? null,
    calendarEventId: r.calendarEventId ?? null,
    roomId: r.roomId ?? null,
    academicYear: r.academicYear,
    title: r.title,
    categoryName: r.categoryName,
    eventType: (r.eventType ?? "SCHOOL_EVENT") as SchoolEventTypeCode,
    startDate: toIsoDate(r.startDate),
    endDate: toIsoDate(r.endDate),
    startTime: r.startTime ?? null,
    endTime: r.endTime ?? null,
    isAllDay: Boolean(r.isAllDay),
    venueName: r.venueName ?? null,
    classScope: r.classScope ?? null,
    audienceRoles: (r.audienceRoles?.length ? r.audienceRoles : ["ALL"]) as SchoolEventAudienceRole[],
    organizerName: r.organizerName ?? null,
    maxCapacity: r.maxCapacity ?? null,
    expectedParticipants: Number(r.expectedParticipants) || 0,
    budgetPaise: Number(r.budgetPaise) || 0,
    bannerTheme: r.bannerTheme ?? "violet",
    isFeatured: Boolean(r.isFeatured),
    syncToCalendar: Boolean(r.syncToCalendar),
    status: (r.status ?? "UPCOMING") as SchoolEventStatusCode,
    description: r.description ?? null,
  }));

  const schedules: SchoolEventScheduleRecord[] = (schedRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId,
    sessionTitle: r.sessionTitle,
    scheduleDate: toIsoDate(r.scheduleDate),
    startTime: r.startTime,
    endTime: r.endTime,
    venueName: r.venueName ?? null,
    coordinatorName: r.coordinatorName ?? null,
    status: r.status,
    notes: r.notes ?? null,
  }));

  const participants: SchoolEventParticipantRecord[] = (partRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId,
    studentId: r.studentId ?? null,
    participantName: r.participantName,
    role: r.role,
    className: r.className ?? null,
    houseOrTeam: r.houseOrTeam ?? null,
    attendanceStatus: r.attendanceStatus,
    remarks: r.remarks ?? null,
  }));

  const competitions: SchoolEventCompetitionRecord[] = (compRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId ?? null,
    name: r.name,
    competitionType: r.competitionType,
    teamName: r.teamName ?? null,
    houseName: r.houseName ?? null,
    categoryTier: r.categoryTier ?? null,
    judgeName: r.judgeName ?? null,
    winnerName: r.winnerName ?? null,
    scorePoints: Number(r.scorePoints) || 0,
    status: r.status,
  }));

  const venues: SchoolEventVenueRecord[] = (venueRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    roomId: r.roomId ?? null,
    eventId: r.eventId ?? null,
    name: r.name,
    venueType: r.venueType,
    capacity: Number(r.capacity) || 100,
    location: r.location ?? "Main Campus",
    resourcesSummary: r.resourcesSummary ?? null,
    bookingDate: r.bookingDate ? toIsoDate(r.bookingDate) : null,
    bookingSlot: r.bookingSlot ?? null,
    status: r.status,
  }));

  const expenses: SchoolEventExpenseRecord[] = (expRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId ?? null,
    title: r.title,
    expenseCategory: r.expenseCategory,
    vendorName: r.vendorName ?? null,
    amountPaise: Number(r.amountPaise) || 0,
    expenseDate: toIsoDate(r.expenseDate),
    paymentStatus: r.paymentStatus,
    notes: r.notes ?? null,
  }));

  const settings: SchoolEventSettingsRecord = settingRow
    ? {
        autoSyncCalendar: Boolean(settingRow.autoSyncCalendar),
        allowClassWiseEvents: Boolean(settingRow.allowClassWiseEvents),
        requireApproval: Boolean(settingRow.requireApproval),
        lockCompletedEvents: Boolean(settingRow.lockCompletedEvents),
        enableCompetitions: Boolean(settingRow.enableCompetitions),
        enableBudgetTracking: Boolean(settingRow.enableBudgetTracking),
        defaultCurrency: settingRow.defaultCurrency === "USD" ? "USD" : "INR",
        notifyStudents: Boolean(settingRow.notifyStudents),
        notifyParents: Boolean(settingRow.notifyParents),
        notifyTeachers: Boolean(settingRow.notifyTeachers),
        notifyViaEmail: Boolean(settingRow.notifyViaEmail),
        notifyViaInApp: Boolean(settingRow.notifyViaInApp),
        notifyViaSms: Boolean(settingRow.notifyViaSms),
      }
    : { ...DEFAULT_SCHOOL_EVENT_SETTINGS };

  const winners: SchoolEventWinnerRecord[] = (winnerRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId,
    competitionId: r.competitionId ?? null,
    studentId: r.studentId ?? null,
    winnerName: r.winnerName,
    className: r.className ?? null,
    houseOrTeam: r.houseOrTeam ?? null,
    position: (r.position as SchoolEventWinnerRecord["position"]) ?? "1ST",
    awardTitle: r.awardTitle ?? null,
    scorePoints: Number(r.scorePoints) || 0,
    isPublished: Boolean(r.isPublished),
    remarks: r.remarks ?? null,
  }));

  const volunteers: SchoolEventVolunteerRecord[] = (volunteerRows as any[]).map((r) => ({
    id: r.id,
    schoolId: r.schoolId,
    eventId: r.eventId,
    volunteerName: r.volunteerName,
    role: (r.role as SchoolEventVolunteerRecord["role"]) ?? "TEACHER",
    dutyTitle: r.dutyTitle,
    assignedVenue: r.assignedVenue ?? null,
    shiftTime: r.shiftTime ?? null,
    contactPhone: r.contactPhone ?? null,
    status: (r.status as SchoolEventVolunteerRecord["status"]) ?? "ASSIGNED",
    notes: r.notes ?? null,
  }));

  return buildSnapshotFromParts({
    schoolId,
    academicYear,
    categories,
    events,
    schedules,
    participants,
    competitions,
    winners,
    volunteers,
    venues,
    expenses,
    settings,
  });
}

export const schoolEventsRepository = {
  async getSnapshot(
    schoolId: string,
    academicYear = "2026 – 2027",
    options?: { asPlatformAdmin?: boolean },
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    if (await canUseDb()) {
      return runTenantTx(
        schoolId,
        (tx) => loadDbSnapshot(tx, schoolId, academicYear),
        options?.asPlatformAdmin,
      );
    }
    const mem = getMemoryStore(schoolId);
    return buildSnapshotFromParts({
      schoolId,
      academicYear,
      ...mem,
    });
  },

  async mutate(
    schoolId: string,
    actorUserId: string,
    input: SchoolEventMutationInput,
    options?: { academicYear?: string; asPlatformAdmin?: boolean },
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    const academicYear = options?.academicYear || "2026 – 2027";

    if (await canUseDb()) {
      return runTenantTx(
        schoolId,
        async (tx) => {
          switch (input.action) {
            case "UPSERT_CATEGORY": {
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const dup = await (tx as any).schoolEventCategory.findFirst({
                where: {
                  schoolId,
                  name: input.name,
                  ...(targetId ? { id: { not: targetId } } : {}),
                },
                select: { id: true },
              });
              if (dup) throw new ConflictError(`Event category "${input.name}" already exists.`);

              if (targetId) {
                const existing = await (tx as any).schoolEventCategory.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Event category");
                await (tx as any).schoolEventCategory.update({
                  where: { id: existing.id },
                  data: {
                    name: input.name,
                    description: input.description,
                    color: input.color,
                    icon: input.icon,
                    status: input.status,
                  },
                });
              } else {
                await (tx as any).schoolEventCategory.create({
                  data: {
                    schoolId,
                    name: input.name,
                    description: input.description,
                    color: input.color,
                    icon: input.icon,
                    status: input.status,
                  },
                });
              }
              break;
            }

            case "DELETE_CATEGORY": {
              const existing = await (tx as any).schoolEventCategory.findFirst({
                where: { id: input.categoryId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Event category");
              await (tx as any).schoolEventCategory.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_EVENT": {
              if (input.endDate < input.startDate) {
                throw new ValidationError("Event end date must be on or after start date.");
              }
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const existing = targetId
                ? await (tx as any).schoolEvent.findFirst({
                    where: { id: targetId, schoolId },
                  })
                : null;
              if (targetId && !existing) throw new NotFoundError("School event");

              const matchedCategory = input.categoryId && UUID_REGEX.test(input.categoryId)
                ? await (tx as any).schoolEventCategory.findFirst({
                    where: { id: input.categoryId, schoolId },
                    select: { id: true, name: true },
                  })
                : await (tx as any).schoolEventCategory.findFirst({
                    where: { schoolId, name: input.categoryName },
                    select: { id: true, name: true },
                  });

              let calendarEventId: string | null = existing?.calendarEventId ?? null;
              if (input.syncToCalendar) {
                const calData = {
                  schoolId,
                  title: input.title,
                  eventType: mapEventTypeToCalendarType(input.eventType),
                  startDate: new Date(`${input.startDate}T00:00:00Z`),
                  endDate: new Date(`${input.endDate}T00:00:00Z`),
                  isAllDay: input.isAllDay,
                  startTime: input.isAllDay ? null : (input.startTime ?? null),
                  endTime: input.isAllDay ? null : (input.endTime ?? null),
                  description: input.description ?? null,
                  classScope: input.classScope ?? null,
                };
                if (calendarEventId) {
                  await tx.schoolCalendarEvent.updateMany({
                    where: { id: calendarEventId, schoolId },
                    data: calData,
                  });
                } else {
                  const createdCal = await tx.schoolCalendarEvent.create({
                    data: {
                      ...calData,
                      syncStatus: "ICS_READY",
                      createdById: actorUserId,
                    },
                  });
                  calendarEventId = createdCal.id;
                }
              } else if (calendarEventId) {
                await tx.schoolCalendarEvent.deleteMany({
                  where: { id: calendarEventId, schoolId },
                });
                calendarEventId = null;
              }

              const eventData = {
                categoryId: matchedCategory?.id ?? null,
                calendarEventId,
                roomId:
                  input.roomId && UUID_REGEX.test(input.roomId) ? input.roomId : null,
                academicYear: input.academicYear || academicYear,
                title: input.title,
                categoryName: matchedCategory?.name ?? input.categoryName,
                eventType: input.eventType,
                startDate: new Date(`${input.startDate}T00:00:00Z`),
                endDate: new Date(`${input.endDate}T00:00:00Z`),
                startTime: input.isAllDay ? null : (input.startTime ?? null),
                endTime: input.isAllDay ? null : (input.endTime ?? null),
                isAllDay: input.isAllDay,
                venueName: input.venueName ?? null,
                classScope: input.classScope ?? null,
                audienceRoles: input.audienceRoles,
                organizerName: input.organizerName ?? null,
                maxCapacity: input.maxCapacity ?? null,
                expectedParticipants: input.expectedParticipants,
                budgetPaise: input.budgetPaise,
                bannerTheme: input.bannerTheme,
                isFeatured: input.isFeatured,
                syncToCalendar: input.syncToCalendar,
                status: input.status,
                description: input.description ?? null,
              };

              if (existing) {
                await (tx as any).schoolEvent.update({
                  where: { id: existing.id },
                  data: eventData,
                });
              } else {
                await (tx as any).schoolEvent.create({
                  data: {
                    ...eventData,
                    schoolId,
                    createdById: actorUserId,
                  },
                });
              }
              break;
            }

            case "DELETE_EVENT": {
              const existing = await (tx as any).schoolEvent.findFirst({
                where: { id: input.eventId, schoolId },
                select: { id: true, calendarEventId: true },
              });
              if (!existing) throw new NotFoundError("School event");
              if (existing.calendarEventId) {
                await tx.schoolCalendarEvent.deleteMany({
                  where: { id: existing.calendarEventId, schoolId },
                });
              }
              await (tx as any).schoolEvent.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_SCHEDULE": {
              const ev = await (tx as any).schoolEvent.findFirst({
                where: { id: input.eventId, schoolId },
                select: { id: true },
              });
              if (!ev) throw new NotFoundError("School event");
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const data = {
                eventId: ev.id,
                sessionTitle: input.sessionTitle,
                scheduleDate: new Date(`${input.scheduleDate}T00:00:00Z`),
                startTime: input.startTime,
                endTime: input.endTime,
                venueName: input.venueName ?? null,
                coordinatorName: input.coordinatorName ?? null,
                status: input.status,
                notes: input.notes ?? null,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventSchedule.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Event schedule");
                await (tx as any).schoolEventSchedule.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventSchedule.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_SCHEDULE": {
              const existing = await (tx as any).schoolEventSchedule.findFirst({
                where: { id: input.scheduleId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Event schedule");
              await (tx as any).schoolEventSchedule.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_PARTICIPANT": {
              const ev = await (tx as any).schoolEvent.findFirst({
                where: { id: input.eventId, schoolId },
                select: { id: true },
              });
              if (!ev) throw new NotFoundError("School event");
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const validStudentId =
                input.studentId && UUID_REGEX.test(input.studentId)
                  ? (
                      await tx.student.findFirst({
                        where: { id: input.studentId, schoolId },
                        select: { id: true },
                      })
                    )?.id ?? null
                  : null;
              const data = {
                eventId: ev.id,
                studentId: validStudentId,
                participantName: input.participantName,
                role: input.role,
                className: input.className ?? null,
                houseOrTeam: input.houseOrTeam ?? null,
                attendanceStatus: input.attendanceStatus,
                remarks: input.remarks ?? null,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventParticipant.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Event participant");
                await (tx as any).schoolEventParticipant.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventParticipant.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_PARTICIPANT": {
              const existing = await (tx as any).schoolEventParticipant.findFirst({
                where: { id: input.participantId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Event participant");
              await (tx as any).schoolEventParticipant.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_COMPETITION": {
              const linkedEventId =
                input.eventId && UUID_REGEX.test(input.eventId)
                  ? (
                      await (tx as any).schoolEvent.findFirst({
                        where: { id: input.eventId, schoolId },
                        select: { id: true },
                      })
                    )?.id ?? null
                  : null;
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const data = {
                eventId: linkedEventId,
                name: input.name,
                competitionType: input.competitionType,
                teamName: input.teamName ?? null,
                houseName: input.houseName ?? null,
                categoryTier: input.categoryTier ?? null,
                judgeName: input.judgeName ?? null,
                winnerName: input.winnerName ?? null,
                scorePoints: input.scorePoints,
                status: input.status,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventCompetition.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Competition entry");
                await (tx as any).schoolEventCompetition.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventCompetition.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_COMPETITION": {
              const existing = await (tx as any).schoolEventCompetition.findFirst({
                where: { id: input.competitionId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Competition entry");
              await (tx as any).schoolEventCompetition.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_WINNER": {
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const data = {
                eventId: input.eventId,
                competitionId: input.competitionId ?? null,
                studentId: input.studentId ?? null,
                winnerName: input.winnerName,
                className: input.className ?? null,
                houseOrTeam: input.houseOrTeam ?? null,
                position: input.position,
                awardTitle: input.awardTitle ?? null,
                scorePoints: input.scorePoints,
                isPublished: input.isPublished,
                remarks: input.remarks ?? null,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventWinner.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Winner entry");
                await (tx as any).schoolEventWinner.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventWinner.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_WINNER": {
              const existing = await (tx as any).schoolEventWinner.findFirst({
                where: { id: input.winnerId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Winner entry");
              await (tx as any).schoolEventWinner.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_VOLUNTEER": {
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const data = {
                eventId: input.eventId,
                volunteerName: input.volunteerName,
                role: input.role,
                dutyTitle: input.dutyTitle,
                assignedVenue: input.assignedVenue ?? null,
                shiftTime: input.shiftTime ?? null,
                contactPhone: input.contactPhone ?? null,
                status: input.status,
                notes: input.notes ?? null,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventVolunteer.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Volunteer entry");
                await (tx as any).schoolEventVolunteer.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventVolunteer.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_VOLUNTEER": {
              const existing = await (tx as any).schoolEventVolunteer.findFirst({
                where: { id: input.volunteerId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Volunteer entry");
              await (tx as any).schoolEventVolunteer.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_VENUE": {
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              if (input.bookingDate && input.bookingSlot && input.status === "BOOKED") {
                const conflict = await (tx as any).schoolEventVenue.findFirst({
                  where: {
                    schoolId,
                    name: input.name,
                    bookingDate: new Date(`${input.bookingDate}T00:00:00Z`),
                    bookingSlot: input.bookingSlot,
                    status: "BOOKED",
                    ...(targetId ? { id: { not: targetId } } : {}),
                  },
                  select: { id: true },
                });
                if (conflict) {
                  throw new ConflictError(
                    `Venue "${input.name}" is already booked for ${input.bookingDate} (${input.bookingSlot}).`,
                  );
                }
              }
              const data = {
                roomId:
                  input.roomId && UUID_REGEX.test(input.roomId) ? input.roomId : null,
                eventId:
                  input.eventId && UUID_REGEX.test(input.eventId) ? input.eventId : null,
                name: input.name,
                venueType: input.venueType,
                capacity: input.capacity,
                location: input.location,
                resourcesSummary: input.resourcesSummary ?? null,
                bookingDate: input.bookingDate
                  ? new Date(`${input.bookingDate}T00:00:00Z`)
                  : null,
                bookingSlot: input.bookingSlot ?? null,
                status: input.status,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventVenue.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Event venue");
                await (tx as any).schoolEventVenue.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventVenue.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_VENUE": {
              const existing = await (tx as any).schoolEventVenue.findFirst({
                where: { id: input.venueId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Event venue");
              await (tx as any).schoolEventVenue.delete({ where: { id: existing.id } });
              break;
            }

            case "UPSERT_EXPENSE": {
              const targetId = input.id && UUID_REGEX.test(input.id) ? input.id : undefined;
              const data = {
                eventId:
                  input.eventId && UUID_REGEX.test(input.eventId) ? input.eventId : null,
                title: input.title,
                expenseCategory: input.expenseCategory,
                vendorName: input.vendorName ?? null,
                amountPaise: input.amountPaise,
                expenseDate: new Date(`${input.expenseDate}T00:00:00Z`),
                paymentStatus: input.paymentStatus,
                notes: input.notes ?? null,
              };
              if (targetId) {
                const existing = await (tx as any).schoolEventExpense.findFirst({
                  where: { id: targetId, schoolId },
                  select: { id: true },
                });
                if (!existing) throw new NotFoundError("Event expense");
                await (tx as any).schoolEventExpense.update({
                  where: { id: existing.id },
                  data,
                });
              } else {
                await (tx as any).schoolEventExpense.create({
                  data: { ...data, schoolId },
                });
              }
              break;
            }

            case "DELETE_EXPENSE": {
              const existing = await (tx as any).schoolEventExpense.findFirst({
                where: { id: input.expenseId, schoolId },
                select: { id: true },
              });
              if (!existing) throw new NotFoundError("Event expense");
              await (tx as any).schoolEventExpense.delete({ where: { id: existing.id } });
              break;
            }

            case "SAVE_SETTINGS": {
              const { action: _ignored, ...cfg } = input;
              void _ignored;
              await (tx as any).schoolEventSetting.upsert({
                where: { schoolId },
                create: { schoolId, ...cfg },
                update: cfg,
              });
              break;
            }
          }

          return loadDbSnapshot(tx, schoolId, academicYear);
        },
        options?.asPlatformAdmin,
      );
    }

    // In-memory store path (NODE_ENV === "test" or no live Postgres tables yet)
    const mem = getMemoryStore(schoolId);

    switch (input.action) {
      case "UPSERT_CATEGORY": {
        const targetId = input.id?.trim() || randomUUID();
        if (
          mem.categories.some(
            (c) =>
              c.name.toLowerCase() === input.name.toLowerCase() && c.id !== targetId,
          )
        ) {
          throw new ConflictError(`Event category "${input.name}" already exists.`);
        }
        const record: SchoolEventCategoryRecord = {
          id: targetId,
          schoolId,
          name: input.name,
          description: input.description,
          color: input.color,
          icon: input.icon,
          status: input.status,
        };
        const idx = mem.categories.findIndex((c) => c.id === targetId);
        if (idx >= 0) mem.categories[idx] = record;
        else mem.categories.push(record);
        break;
      }

      case "DELETE_CATEGORY": {
        const idx = mem.categories.findIndex((c) => c.id === input.categoryId);
        if (idx < 0) throw new NotFoundError("Event category");
        mem.categories.splice(idx, 1);
        break;
      }

      case "UPSERT_EVENT": {
        if (input.endDate < input.startDate) {
          throw new ValidationError("Event end date must be on or after start date.");
        }
        const targetId = input.id?.trim() || randomUUID();
        const existingIdx = mem.events.findIndex((e) => e.id === targetId);
        const existing = existingIdx >= 0 ? mem.events[existingIdx]! : null;
        if (input.id && !existing) {
          throw new NotFoundError("School event");
        }
        const cat =
          mem.categories.find((c) => c.id === input.categoryId) ??
          mem.categories.find(
            (c) => c.name.toLowerCase() === input.categoryName.toLowerCase(),
          ) ??
          null;
        let calendarEventId: string | null = existing?.calendarEventId ?? null;
        if (input.syncToCalendar) {
          const calInput = {
            title: input.title,
            eventType: mapEventTypeToCalendarType(input.eventType),
            startDate: input.startDate,
            endDate: input.endDate,
            isAllDay: input.isAllDay,
            startTime: input.isAllDay ? null : (input.startTime ?? null),
            endTime: input.isAllDay ? null : (input.endTime ?? null),
            venue: input.venueName ?? null,
            description: input.description ?? null,
            classScope: input.classScope ?? null,
            audienceRoles: input.audienceRoles,
          };
          if (calendarEventId) {
            try {
              await attendanceRepository.updateCalendarEvent({
                schoolId,
                schoolName: "School",
                input: { id: calendarEventId, ...calInput },
                asPlatformAdmin: options?.asPlatformAdmin,
              });
            } catch {
              const createdCal = await attendanceRepository.createCalendarEvent({
                schoolId,
                schoolName: "School",
                actorUserId,
                input: calInput,
                asPlatformAdmin: options?.asPlatformAdmin,
              });
              calendarEventId = createdCal.id;
            }
          } else {
            const createdCal = await attendanceRepository.createCalendarEvent({
              schoolId,
              schoolName: "School",
              actorUserId,
              input: calInput,
              asPlatformAdmin: options?.asPlatformAdmin,
            });
            calendarEventId = createdCal.id;
          }
        } else if (calendarEventId) {
          await attendanceRepository
            .deleteCalendarEvent(schoolId, calendarEventId, {
              asPlatformAdmin: options?.asPlatformAdmin,
            })
            .catch(() => {});
          calendarEventId = null;
        }

        const record: SchoolEventRecord = {
          id: targetId,
          schoolId,
          categoryId: cat?.id ?? null,
          calendarEventId,
          roomId: input.roomId ?? null,
          academicYear: input.academicYear || academicYear,
          title: input.title,
          categoryName: cat?.name ?? input.categoryName,
          eventType: input.eventType,
          startDate: input.startDate,
          endDate: input.endDate,
          startTime: input.isAllDay ? null : (input.startTime ?? null),
          endTime: input.isAllDay ? null : (input.endTime ?? null),
          isAllDay: input.isAllDay,
          venueName: input.venueName ?? null,
          classScope: input.classScope ?? null,
          audienceRoles: input.audienceRoles,
          organizerName: input.organizerName ?? null,
          maxCapacity: input.maxCapacity ?? null,
          expectedParticipants: input.expectedParticipants,
          budgetPaise: input.budgetPaise,
          bannerTheme: input.bannerTheme,
          isFeatured: input.isFeatured,
          syncToCalendar: input.syncToCalendar,
          status: input.status,
          description: input.description ?? null,
        };
        if (existingIdx >= 0) mem.events[existingIdx] = record;
        else mem.events.unshift(record);
        break;
      }

      case "DELETE_EVENT": {
        const idx = mem.events.findIndex((e) => e.id === input.eventId);
        if (idx < 0) throw new NotFoundError("School event");
        const removed = mem.events[idx]!;
        mem.events.splice(idx, 1);
        mem.schedules = mem.schedules.filter((s) => s.eventId !== input.eventId);
        mem.participants = mem.participants.filter((p) => p.eventId !== input.eventId);
        if (removed.calendarEventId) {
          await attendanceRepository
            .deleteCalendarEvent(schoolId, removed.calendarEventId, {
              asPlatformAdmin: options?.asPlatformAdmin,
            })
            .catch(() => {});
        }
        break;
      }

      case "UPSERT_SCHEDULE": {
        if (!mem.events.some((e) => e.id === input.eventId)) {
          throw new NotFoundError("School event");
        }
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventScheduleRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId,
          sessionTitle: input.sessionTitle,
          scheduleDate: input.scheduleDate,
          startTime: input.startTime,
          endTime: input.endTime,
          venueName: input.venueName ?? null,
          coordinatorName: input.coordinatorName ?? null,
          status: input.status,
          notes: input.notes ?? null,
        };
        const idx = mem.schedules.findIndex((s) => s.id === targetId);
        if (idx >= 0) mem.schedules[idx] = record;
        else mem.schedules.push(record);
        break;
      }

      case "DELETE_SCHEDULE": {
        const idx = mem.schedules.findIndex((s) => s.id === input.scheduleId);
        if (idx < 0) throw new NotFoundError("Event schedule");
        mem.schedules.splice(idx, 1);
        break;
      }

      case "UPSERT_PARTICIPANT": {
        if (!mem.events.some((e) => e.id === input.eventId)) {
          throw new NotFoundError("School event");
        }
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventParticipantRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId,
          studentId: input.studentId ?? null,
          participantName: input.participantName,
          role: input.role,
          className: input.className ?? null,
          houseOrTeam: input.houseOrTeam ?? null,
          attendanceStatus: input.attendanceStatus,
          remarks: input.remarks ?? null,
        };
        const idx = mem.participants.findIndex((p) => p.id === targetId);
        if (idx >= 0) mem.participants[idx] = record;
        else mem.participants.unshift(record);
        break;
      }

      case "DELETE_PARTICIPANT": {
        const idx = mem.participants.findIndex((p) => p.id === input.participantId);
        if (idx < 0) throw new NotFoundError("Event participant");
        mem.participants.splice(idx, 1);
        break;
      }

      case "UPSERT_COMPETITION": {
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventCompetitionRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId ?? null,
          name: input.name,
          competitionType: input.competitionType,
          teamName: input.teamName ?? null,
          houseName: input.houseName ?? null,
          categoryTier: input.categoryTier ?? null,
          judgeName: input.judgeName ?? null,
          winnerName: input.winnerName ?? null,
          scorePoints: input.scorePoints,
          status: input.status,
        };
        const idx = mem.competitions.findIndex((c) => c.id === targetId);
        if (idx >= 0) mem.competitions[idx] = record;
        else mem.competitions.push(record);
        break;
      }

      case "DELETE_COMPETITION": {
        const idx = mem.competitions.findIndex((c) => c.id === input.competitionId);
        if (idx < 0) throw new NotFoundError("Competition entry");
        mem.competitions.splice(idx, 1);
        break;
      }

      case "UPSERT_WINNER": {
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventWinnerRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId,
          competitionId: input.competitionId ?? null,
          studentId: input.studentId ?? null,
          winnerName: input.winnerName,
          className: input.className ?? null,
          houseOrTeam: input.houseOrTeam ?? null,
          position: input.position,
          awardTitle: input.awardTitle ?? null,
          scorePoints: input.scorePoints,
          isPublished: input.isPublished,
          remarks: input.remarks ?? null,
        };
        const idx = mem.winners.findIndex((w) => w.id === targetId);
        if (idx >= 0) mem.winners[idx] = record;
        else mem.winners.push(record);
        break;
      }

      case "DELETE_WINNER": {
        const idx = mem.winners.findIndex((w) => w.id === input.winnerId);
        if (idx < 0) throw new NotFoundError("Winner entry");
        mem.winners.splice(idx, 1);
        break;
      }

      case "UPSERT_VOLUNTEER": {
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventVolunteerRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId,
          volunteerName: input.volunteerName,
          role: input.role,
          dutyTitle: input.dutyTitle,
          assignedVenue: input.assignedVenue ?? null,
          shiftTime: input.shiftTime ?? null,
          contactPhone: input.contactPhone ?? null,
          status: input.status,
          notes: input.notes ?? null,
        };
        const idx = mem.volunteers.findIndex((v) => v.id === targetId);
        if (idx >= 0) mem.volunteers[idx] = record;
        else mem.volunteers.push(record);
        break;
      }

      case "DELETE_VOLUNTEER": {
        const idx = mem.volunteers.findIndex((v) => v.id === input.volunteerId);
        if (idx < 0) throw new NotFoundError("Volunteer entry");
        mem.volunteers.splice(idx, 1);
        break;
      }

      case "UPSERT_VENUE": {
        const targetId = input.id?.trim() || randomUUID();
        if (
          input.bookingDate &&
          input.bookingSlot &&
          input.status === "BOOKED" &&
          mem.venues.some(
            (v) =>
              v.id !== targetId &&
              v.name.toLowerCase() === input.name.toLowerCase() &&
              v.bookingDate === input.bookingDate &&
              v.bookingSlot === input.bookingSlot &&
              v.status === "BOOKED",
          )
        ) {
          throw new ConflictError(
            `Venue "${input.name}" is already booked for ${input.bookingDate} (${input.bookingSlot}).`,
          );
        }
        const record: SchoolEventVenueRecord = {
          id: targetId,
          schoolId,
          roomId: input.roomId ?? null,
          eventId: input.eventId ?? null,
          name: input.name,
          venueType: input.venueType,
          capacity: input.capacity,
          location: input.location,
          resourcesSummary: input.resourcesSummary ?? null,
          bookingDate: input.bookingDate ?? null,
          bookingSlot: input.bookingSlot ?? null,
          status: input.status,
        };
        const idx = mem.venues.findIndex((v) => v.id === targetId);
        if (idx >= 0) mem.venues[idx] = record;
        else mem.venues.push(record);
        break;
      }

      case "DELETE_VENUE": {
        const idx = mem.venues.findIndex((v) => v.id === input.venueId);
        if (idx < 0) throw new NotFoundError("Event venue");
        mem.venues.splice(idx, 1);
        break;
      }

      case "UPSERT_EXPENSE": {
        const targetId = input.id?.trim() || randomUUID();
        const record: SchoolEventExpenseRecord = {
          id: targetId,
          schoolId,
          eventId: input.eventId ?? null,
          title: input.title,
          expenseCategory: input.expenseCategory,
          vendorName: input.vendorName ?? null,
          amountPaise: input.amountPaise,
          expenseDate: input.expenseDate,
          paymentStatus: input.paymentStatus,
          notes: input.notes ?? null,
        };
        const idx = mem.expenses.findIndex((ex) => ex.id === targetId);
        if (idx >= 0) mem.expenses[idx] = record;
        else mem.expenses.unshift(record);
        break;
      }

      case "DELETE_EXPENSE": {
        const idx = mem.expenses.findIndex((ex) => ex.id === input.expenseId);
        if (idx < 0) throw new NotFoundError("Event expense");
        mem.expenses.splice(idx, 1);
        break;
      }

      case "SAVE_SETTINGS": {
        const { action: _ignored, ...cfg } = input;
        void _ignored;
        mem.settings = { ...cfg };
        break;
      }
    }

    return buildSnapshotFromParts({
      schoolId,
      academicYear,
      ...mem,
    });
  },
};
