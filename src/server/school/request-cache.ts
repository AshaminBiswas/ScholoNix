import "server-only";
import { cache } from "react";
import { authRepository, type SchoolRecord } from "@/server/auth/auth-repository";
import { sessionService, type SessionContext } from "@/server/auth/session-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";

export const getCachedSessionFromToken = cache(
  async (token: string): Promise<SessionContext | null> => {
    return sessionService.verifyToken(token);
  },
);

export const getCachedSchoolBySlug = cache(
  async (normalizedSlug: string): Promise<SchoolRecord | null> => {
    return authRepository.findSchoolBySlug(normalizedSlug);
  },
);

export const getCachedSchoolById = cache(
  async (schoolId: string): Promise<SchoolRecord | null> => {
    return authRepository.findSchoolById(schoolId);
  },
);

const getEntitlementRequestCache = cache(
  () => new Map<string, Promise<EffectiveTenantEntitlements>>(),
);

export function getCachedEntitlementsForSchool(
  school: SchoolRecord,
): Promise<EffectiveTenantEntitlements> {
  const requestMap = getEntitlementRequestCache();
  const cached = requestMap.get(school.id);
  if (cached) {
    return cached;
  }

  const pending = entitlementService
    .getEffectiveEntitlementsForSchool(school)
    .catch((err: unknown) => {
      requestMap.delete(school.id);
      throw err;
    });

  requestMap.set(school.id, pending);
  return pending;
}
