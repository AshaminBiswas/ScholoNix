import { NextRequest } from "next/server";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { liveBusGateway } from "@/server/school/live-bus-gateway";
import { liveBusService } from "@/server/school/live-bus-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const resolved = await resolveApiTenantActor(req, {
    requiredModule: "transportLiveGps",
    allowedPortals: ["admin", "teacher", "parent", "student"],
  });
  if ("response" in resolved) return resolved.response;

  const url = new URL(req.url);
  const tripId = url.searchParams.get("tripId")?.trim();
  if (!tripId) {
    return new Response(
      JSON.stringify({ error: { code: "VALIDATION_ERROR", message: "tripId query param is required." } }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  // Verify tenant + route visibility before subscribing
  const workspace = await liveBusService.getWorkspace(resolved.ctx);
  const allowedTrip =
    workspace.activeTrips.find((t) => t.id === tripId) ??
    workspace.recentTrips.find((t) => t.id === tripId);

  if (!allowedTrip) {
    return new Response(
      JSON.stringify({ error: { code: "NOT_FOUND", message: "Bus trip not found or not accessible." } }),
      { status: 404, headers: { "Content-Type": "application/json" } },
    );
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const initialPos = workspace.livePositions[tripId] ?? null;
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ type: "SNAPSHOT", trip: allowedTrip, position: initialPos })}\n\n`,
        ),
      );

      unsubscribe = liveBusGateway.subscribeTripUpdates(
        resolved.ctx.schoolId,
        tripId,
        (event) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            // Stream closed
          }
        },
      );
    },
    cancel() {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
