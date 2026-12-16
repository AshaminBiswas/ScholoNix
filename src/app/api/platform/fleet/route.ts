import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { sessionService } from "@/server/auth/session-service";
import { liveBusService } from "@/server/school/live-bus-service";
import { transportStore } from "@/server/school/transport-store";

export const dynamic = "force-dynamic";

/**
 * Authorized Company Admin (PLATFORM_SUPER_ADMIN) platform-level fleet telemetry overview.
 * Aggregates school transport counts & active GPS health without leaking student/parent PII.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session?.user) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Platform session required." } },
        { status: 401 },
      );
    }
    if (session.user.role !== "PLATFORM_SUPER_ADMIN") {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Only authorized company admins can access platform fleet telemetry." } },
        { status: 403 },
      );
    }

    const schools = await authRepository.getAllSchools().catch(() => []);
    const nowMs = Date.now();
    const schoolSummaries = await Promise.all(
      schools.map(async (school) => {
        const [tState, liveSnap] = await Promise.all([
          transportStore.getState(school.id).catch(() => null),
          liveBusService
            .getWorkspace({
              userId: session.user.id,
              userName: session.user.name,
              role: "PLATFORM_SUPER_ADMIN",
              schoolId: school.id,
              schoolSlug: school.slug,
              schoolName: school.name,
            })
            .catch(() => null),
        ]);

        const vehicles = tState?.vehicles ?? [];
        const activeTrips = liveSnap?.activeTrips ?? [];
        const completedTrips = (liveSnap?.recentTrips ?? []).filter((t) => t.status === "COMPLETED").length;
        const staleOrOffline = activeTrips.filter(
          (t) => !t.lastPingAt || nowMs - new Date(t.lastPingAt).getTime() > 90_000,
        ).length;
        const sosCount = activeTrips.filter((t) => t.status === "SOS_ALERT").length;

        return {
          schoolId: school.id,
          schoolName: school.name,
          schoolSlug: school.slug,
          totalVehicles: vehicles.length,
          activeVehicles: vehicles.filter((v) => v.status === "ACTIVE").length,
          totalRoutes: tState?.routes.length ?? 0,
          runningTrips: activeTrips.length,
          completedTrips,
          staleTrips: staleOrOffline,
          sosCount,
        };
      }),
    );

    const activeSchools = schoolSummaries.filter(
      (s) => s.totalVehicles > 0 || s.runningTrips > 0 || s.completedTrips > 0,
    );

    const totals = activeSchools.reduce(
      (acc, s) => ({
        schoolsTracked: acc.schoolsTracked + 1,
        totalVehicles: acc.totalVehicles + s.totalVehicles,
        activeVehicles: acc.activeVehicles + s.activeVehicles,
        totalRoutes: acc.totalRoutes + s.totalRoutes,
        runningTrips: acc.runningTrips + s.runningTrips,
        completedTrips: acc.completedTrips + s.completedTrips,
        staleTrips: acc.staleTrips + s.staleTrips,
        sosCount: acc.sosCount + s.sosCount,
      }),
      {
        schoolsTracked: 0,
        totalVehicles: 0,
        activeVehicles: 0,
        totalRoutes: 0,
        runningTrips: 0,
        completedTrips: 0,
        staleTrips: 0,
        sosCount: 0,
      },
    );

    return NextResponse.json({
      success: true,
      retentionDays: Number.parseInt(process.env.GPS_RETENTION_DAYS || "30", 10) || 30,
      totals,
      schools: activeSchools,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
