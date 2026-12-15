import { useMemo } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import {
  resolveValidMediaUrl,
  type ParentPortalPayload,
  type StudentPortalPayload,
  type TeacherPortalPayload,
} from "@scholonix/mobile-shared";
import { readCacheJsonSync, writeCacheJson } from "./storage";
import { useCampusSessionStore } from "../stores/session-store";

export type CampusPortalResult =
  | { role: "PARENT"; payload: ParentPortalPayload }
  | { role: "STUDENT"; payload: StudentPortalPayload }
  | { role: "TEACHER"; payload: TeacherPortalPayload };

function sanitizeCachedPortalResult(
  cached: CampusPortalResult | null,
): CampusPortalResult | null {
  if (!cached) return null;
  if (cached.role === "PARENT" && cached.payload.selectedChild?.photoUrl) {
    const valid = resolveValidMediaUrl(cached.payload.selectedChild.photoUrl);
    if (!valid) {
      return {
        ...cached,
        payload: {
          ...cached.payload,
          selectedChild: {
            ...cached.payload.selectedChild,
            photoUrl: null,
          },
        },
      };
    }
  }
  if (cached.role === "STUDENT" && cached.payload.student?.photoUrl) {
    const valid = resolveValidMediaUrl(cached.payload.student.photoUrl);
    if (!valid) {
      return {
        ...cached,
        payload: {
          ...cached.payload,
          student: {
            ...cached.payload.student,
            photoUrl: null,
          },
        },
      };
    }
  }
  return cached;
}

export function getCampusPortalCacheKey(params: {
  userId?: string | null;
  activeRole: string | null;
  selectedChildId?: string | null;
}): string {
  return `scholonix_campus_portal_${params.userId || "anon"}_${params.activeRole || "none"}_${params.selectedChildId || "default"}`;
}

export function useCampusPortalQuery() {
  const userId = useCampusSessionStore((s) => s.user?.id ?? null);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const diskCacheKey = useMemo(
    () => getCampusPortalCacheKey({ userId, activeRole, selectedChildId }),
    [activeRole, selectedChildId, userId],
  );

  const cachedSnapshot = useMemo(
    () =>
      activeRole
        ? sanitizeCachedPortalResult(readCacheJsonSync<CampusPortalResult>(diskCacheKey))
        : null,
    [activeRole, diskCacheKey],
  );

  return useQuery<CampusPortalResult>({
    queryKey: ["campus-portal", userId, activeRole, selectedChildId],
    enabled: Boolean(activeRole),
    initialData: cachedSnapshot ?? undefined,
    initialDataUpdatedAt: cachedSnapshot ? 0 : undefined,
    queryFn: async () => {
      const client = getClient();
      let result: CampusPortalResult;
      if (activeRole === "PARENT") {
        result = {
          role: "PARENT",
          payload: await client.getParentPortal(selectedChildId ?? undefined),
        };
      } else if (activeRole === "TEACHER") {
        result = {
          role: "TEACHER",
          payload: await client.getTeacherPortal(),
        };
      } else {
        result = {
          role: "STUDENT",
          payload: await client.getStudentPortal(),
        };
      }
      await writeCacheJson(diskCacheKey, result);
      return result;
    },
  });
}

export function invalidateCampusPortalQueries(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ["campus-portal"] });
}
