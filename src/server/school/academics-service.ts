import "server-only";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { AcademicMutationInput } from "@/modules/academics/schemas";
import { academicsRepository } from "./academics-repository";
import { academicStructureStore } from "./academic-structure-store";
import { DEFAULT_TIMETABLE_EXTENDED_SETTINGS } from "@/modules/academics/calendar-utils";

export interface AcademicActorContext {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isPlatformRole(role: string): boolean {
  return (
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "OPERATIONS" ||
    role === "BILLING_MANAGER" ||
    role === "SUPPORT_AGENT"
  );
}

const STRUCTURE_ACTIONS = new Set<AcademicMutationInput["action"]>([
  "UPSERT_TERM",
  "DELETE_TERM",
  "UPSERT_SUBJECT_GROUP",
  "DELETE_SUBJECT_GROUP",
  "UPSERT_ROOM_RESOURCE",
  "DELETE_ROOM_RESOURCE",
  "SAVE_WORKING_DAYS",
  "UPSERT_TIMETABLE_SLOT",
  "DELETE_TIMETABLE_SLOT",
  "CLEAR_TIMETABLE",
  "PUBLISH_TIMETABLE",
]);

export const academicsService = {
  async getWorkspace(
    actor: AcademicActorContext,
    academicYear?: string,
  ): Promise<AcademicWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "academics:read",
    );
    const [snap, structure] = await Promise.all([
      academicsRepository.getSnapshot(actor.schoolId, {
        academicYear,
        asPlatformAdmin: isPlatformRole(actor.role),
      }),
      academicStructureStore.getState(actor.schoolId),
    ]);

    const enriched: AcademicWorkspaceSnapshot = {
      ...snap,
      terms: structure.terms,
      subjectGroups: structure.subjectGroups,
      rooms: structure.rooms,
      workingDaysConfig: structure.workingDaysConfig,
      timetable: structure.timetable,
    };

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        classes: snap.classes.length,
        academicYear: snap.activeAcademicYear,
      },
      "Academic workspace snapshot loaded",
    );
    return enriched;
  },

  async mutate(
    actor: AcademicActorContext,
    input: AcademicMutationInput,
  ): Promise<AcademicWorkspaceSnapshot> {
    const requiredPerm =
      input.action === "CREATE_SESSION" ||
      input.action === "SET_CURRENT_SESSION" ||
      input.action === "UPDATE_SESSION" ||
      input.action === "UPSERT_TERM" ||
      input.action === "DELETE_TERM" ||
      input.action === "SAVE_WORKING_DAYS" ||
      input.action === "PUBLISH_TIMETABLE"
        ? "academics:settings"
        : "academics:write";

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      requiredPerm,
    );

    if (STRUCTURE_ACTIONS.has(input.action)) {
      switch (input.action) {
        case "UPSERT_TERM":
          await academicStructureStore.upsertTerm(actor.schoolId, {
            id: input.id,
            academicYear: input.academicYear,
            name: input.name,
            code: input.code,
            startDate: input.startDate,
            endDate: input.endDate,
            status: input.status,
            isCurrent: input.isCurrent,
          });
          break;
        case "DELETE_TERM":
          await academicStructureStore.deleteTerm(actor.schoolId, input.termId);
          break;
        case "UPSERT_SUBJECT_GROUP":
          await academicStructureStore.upsertSubjectGroup(actor.schoolId, {
            id: input.id,
            academicYear: input.academicYear,
            name: input.name,
            code: input.code,
            category: input.category,
            subjectIds: input.subjectIds,
            classNames: input.classNames,
            description: input.description ?? null,
            status: input.status ?? "ACTIVE",
          });
          break;
        case "DELETE_SUBJECT_GROUP":
          await academicStructureStore.deleteSubjectGroup(actor.schoolId, input.groupId);
          break;
        case "UPSERT_ROOM_RESOURCE":
          await academicStructureStore.upsertRoomResource(actor.schoolId, {
            id: input.id,
            name: input.name,
            type: input.type,
            capacity: input.capacity,
            location: input.location,
            status: input.status,
          });
          break;
        case "DELETE_ROOM_RESOURCE":
          await academicStructureStore.deleteRoomResource(actor.schoolId, input.roomId);
          break;
        case "SAVE_WORKING_DAYS":
          await academicStructureStore.saveWorkingDaysConfig(actor.schoolId, {
            workingWeekdays: input.workingWeekdays,
            alternateSaturdaysOff: input.alternateSaturdaysOff,
            periodsPerDay: input.periodsPerDay,
            periodDurationMinutes: input.periodDurationMinutes,
            schoolStartTime: input.schoolStartTime,
            ...(input.extended
              ? {
                  extended: {
                    ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
                    ...input.extended,
                  },
                }
              : {}),
          });
          break;
        case "UPSERT_TIMETABLE_SLOT":
          await academicStructureStore.upsertTimetableSlot(actor.schoolId, {
            id: input.id,
            academicYear: input.academicYear,
            className: input.className,
            sectionName: input.sectionName,
            dayOfWeek: input.dayOfWeek,
            periodNumber: input.periodNumber,
            startTime: input.startTime,
            endTime: input.endTime,
            subjectName: input.subjectName,
            subjectCode: input.subjectCode,
            teacherName: input.teacherName ?? null,
            roomNumber: input.roomNumber ?? null,
          });
          break;
        case "DELETE_TIMETABLE_SLOT":
          await academicStructureStore.deleteTimetableSlot(actor.schoolId, input.slotId);
          break;
        case "CLEAR_TIMETABLE":
          await academicStructureStore.clearTimetableSlots(actor.schoolId);
          break;
        case "PUBLISH_TIMETABLE":
          await academicStructureStore.setTimetablePublication(
            actor.schoolId,
            input.status,
            actor.userName,
          );
          break;
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: `ACADEMIC_${input.action}`,
        entityType: "academics",
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { action: input.action },
      });

      return this.getWorkspace(actor);
    }

    const prevSession =
      input.action === "UPDATE_SESSION"
        ? (await academicsRepository.getSnapshot(actor.schoolId, {
            asPlatformAdmin: isPlatformRole(actor.role),
          })).sessions.find((s) => s.id === input.sessionId)
        : undefined;
    const oldSessionName =
      input.action === "UPDATE_SESSION"
        ? prevSession?.name ?? input.previousName?.trim()
        : undefined;

    const baseSnap = await academicsRepository.mutate(
      actor.schoolId,
      input as Parameters<typeof academicsRepository.mutate>[1],
      {
        asPlatformAdmin: isPlatformRole(actor.role),
      },
    );
    if (input.action === "UPDATE_SESSION" && oldSessionName && oldSessionName !== input.name) {
      academicStructureStore.syncSessionRenameInMemory(
        actor.schoolId,
        oldSessionName,
        input.name,
      );
    }
    let structure = await academicStructureStore.getState(actor.schoolId);
    if (input.action === "DELETE_SUBJECT") {
      const affected = structure.subjectGroups.filter((g) =>
        g.subjectIds.includes(input.subjectId),
      );
      for (const grp of affected) {
        structure = await academicStructureStore.upsertSubjectGroup(actor.schoolId, {
          id: grp.id,
          academicYear: grp.academicYear,
          name: grp.name,
          code: grp.code,
          category: grp.category,
          subjectIds: grp.subjectIds.filter((sid) => sid !== input.subjectId),
          classNames: grp.classNames,
          description: grp.description,
          status: grp.status ?? "ACTIVE",
        });
      }
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: `ACADEMIC_${input.action}`,
      entityType: "academics",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { action: input.action },
    });

    return {
      ...baseSnap,
      terms: structure.terms,
      subjectGroups: structure.subjectGroups,
      rooms: structure.rooms,
      workingDaysConfig: structure.workingDaysConfig,
      timetable: structure.timetable,
    };
  },
};
