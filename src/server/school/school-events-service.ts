import "server-only";
import { authorize } from "@/server/authorization/permissions";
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
};
