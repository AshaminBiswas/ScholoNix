import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import { AuthorizationError } from "@/lib/errors";

export type AuthorizedCampusRole = "STUDENT" | "PARENT" | "TEACHER";

function normalizePrimaryCampusRole(role: string): AuthorizedCampusRole | null {
  const upper = role.toUpperCase();
  if (upper === "STUDENT") return "STUDENT";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  if (upper === "TEACHER") return "TEACHER";
  if (upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL" || upper === "PLATFORM_SUPER_ADMIN") {
    return "TEACHER";
  }
  return null;
}

/**
 * Resolves all server-authorized campus mobile roles for a user within their school.
 * Checks primary user.role plus active Student, Guardian, and Teacher links.
 */
export async function resolveAuthorizedCampusRoles(params: {
  userId: string;
  schoolId: string;
  primaryRole: string;
}): Promise<AuthorizedCampusRole[]> {
  const roles = new Set<AuthorizedCampusRole>();
  const primary = normalizePrimaryCampusRole(params.primaryRole);
  if (primary) roles.add(primary);

  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return Array.from(roles);
  }

  const cacheKey = `mobile_roles:v1:${params.userId}`;
  const cached = await tenantCache.get<AuthorizedCampusRole[]>(params.schoolId, cacheKey);
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  return singleFlightCache(`mobile_roles:${params.schoolId}:${params.userId}`, async () => {
    try {
      const [student, guardian, teacher] = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${params.schoolId}, true)`;
        return Promise.all([
          tx.student.findFirst({
            where: { schoolId: params.schoolId, userId: params.userId, status: "ACTIVE" },
            select: { id: true },
          }),
          tx.guardian.findFirst({
            where: { schoolId: params.schoolId, userId: params.userId, status: "ACTIVE" },
            select: { id: true },
          }),
          tx.teacherProfile.findFirst({
            where: { schoolId: params.schoolId, userId: params.userId, status: "ACTIVE" },
            select: { id: true },
          }),
        ]);
      });

      if (student) roles.add("STUDENT");
      if (guardian) roles.add("PARENT");
      if (teacher) roles.add("TEACHER");
    } catch {
      // Fallback to primary role if secondary tables are unavailable in dev
    }

    const resolved = Array.from(roles);
    await tenantCache
      .set(params.schoolId, cacheKey, resolved, withCacheTtlJitter(30))
      .catch(() => {});
    return resolved;
  });
}

export async function assertAuthorizedCampusRoleSwitch(params: {
  userId: string;
  schoolId: string;
  primaryRole: string;
  requestedRole: AuthorizedCampusRole;
}): Promise<AuthorizedCampusRole[]> {
  const authorizedRoles = await resolveAuthorizedCampusRoles(params);
  if (!authorizedRoles.includes(params.requestedRole)) {
    throw new AuthorizationError(
      `Your account is not authorized to access the ${params.requestedRole.toLowerCase()} portal.`,
    );
  }
  return authorizedRoles;
}
