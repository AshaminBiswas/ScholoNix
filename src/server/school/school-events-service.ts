import "server-only";
import { authorize } from "@/server/authorization/permissions";
import { AuthorizationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import type { SchoolEventsWorkspaceSnapshot } from "@/modules/school-events/types";
import type { SchoolEventMutationInput } from "@/modules/school-events/schemas";
import { schoolEventsRepository } from "./school-events-repository";

export interface SchoolEventsActorContext {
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

export const schoolEventsService = {
  async getWorkspace(
    actor: SchoolEventsActorContext,
    academicYear?: string,
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "academics:read",
    );

    const snapshot = await schoolEventsRepository.getSnapshot(
      actor.schoolId,
      academicYear,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        eventsCount: snapshot.events.length,
        categoriesCount: snapshot.categories.length,
      },
      "School Events workspace loaded",
    );

    return snapshot;
  },

  async mutate(
    actor: SchoolEventsActorContext,
    input: SchoolEventMutationInput,
    academicYear?: string,
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    const requiredPerm =
      input.action === "SAVE_SETTINGS" ? "academics:settings" : "academics:write";

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      requiredPerm,
    );

    const snapshot = await schoolEventsRepository.mutate(
      actor.schoolId,
      actor.userId,
      input,
      {
        academicYear,
        asPlatformAdmin: isPlatformRole(actor.role),
      },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: `SCHOOL_EVENT_${input.action}`,
      entityType: "school_events",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { action: input.action },
    });

    return snapshot;
  },

  async getMobileWorkspace(
    actor: SchoolEventsActorContext,
    portal: "teacher" | "parent" | "admin",
    academicYear?: string,
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    const snapshot = await schoolEventsRepository.getSnapshot(
      actor.schoolId,
      academicYear,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );

    if (portal === "parent") {
      return {
        ...snapshot,
        winners: snapshot.winners.filter((w) => w.isPublished),
        volunteers: [],
        expenses: [],
        venues: [],
      };
    }

    return snapshot;
  },

  async mutateFromMobile(
    actor: SchoolEventsActorContext,
    portal: "teacher" | "parent" | "admin",
    input: SchoolEventMutationInput,
    academicYear?: string,
  ): Promise<SchoolEventsWorkspaceSnapshot> {
    if (portal === "parent") {
      throw new AuthorizationError("Parents have read-only access to events and winners.");
    }

    const allowedMobileActions = new Set<SchoolEventMutationInput["action"]>([
      "UPSERT_PARTICIPANT",
      "DELETE_PARTICIPANT",
      "UPSERT_COMPETITION",
      "DELETE_COMPETITION",
      "UPSERT_WINNER",
      "DELETE_WINNER",
      "UPSERT_VOLUNTEER",
      "DELETE_VOLUNTEER",
      "UPSERT_SCHEDULE",
      "DELETE_SCHEDULE",
    ]);

    if (!allowedMobileActions.has(input.action)) {
      throw new AuthorizationError(`Action ${input.action} is not permitted from mobile.`);
    }

    const snapshot = await schoolEventsRepository.mutate(
      actor.schoolId,
      actor.userId,
      input,
      {
        academicYear,
        asPlatformAdmin: isPlatformRole(actor.role),
      },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: `MOBILE_SCHOOL_EVENT_${input.action}`,
      entityType: "school_events",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { action: input.action, portal },
    });

    return snapshot;
  },
};
