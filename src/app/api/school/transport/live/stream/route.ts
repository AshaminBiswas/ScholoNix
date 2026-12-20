import { NextRequest } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { isServerlessRuntime } from "@/lib/runtime/cloudflare";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { liveBusGateway } from "@/server/school/live-bus-gateway";
import { liveBusService } from "@/server/school/live-bus-service";

export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 15_000;
const SERVERLESS_MAX_STREAM_MS = 25_000;

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher", "parent", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const tripId = url.searchParams.get("tripId")?.trim();
    const isFleetMode = !tripId;
    const roleUpper = resolved.ctx.role.toUpperCase();
    const canStreamFleet = [
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "PLATFORM_SUPER_ADMIN",
      "TEACHER",
      "STAFF",
    ].includes(roleUpper);

    if (isFleetMode && !canStreamFleet) {
      return new Response(
        JSON.stringify({
          error: { code: "VALIDATION_ERROR", message: "tripId query param is required." },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    // Verify tenant + route visibility before subscribing
    const workspace = await liveBusService.getWorkspace(resolved.ctx);
    const allowedTrip = tripId
      ? workspace.activeTrips.find((t) => t.id === tripId) ??
        workspace.recentTrips.find((t) => t.id === tripId)
      : null;

    if (!isFleetMode && !allowedTrip) {
      return new Response(
        JSON.stringify({
          error: { code: "NOT_FOUND", message: "Bus trip not found or not accessible." },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    }

    const encoder = new TextEncoder();
    const serverlessMode = isServerlessRuntime();
    let closed = false;
    let unsubscribe: (() => void) | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let maxLifetimeTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (controller?: ReadableStreamDefaultController<Uint8Array>) => {
      if (closed) return;
      closed = true;
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (maxLifetimeTimer) {
        clearTimeout(maxLifetimeTimer);
        maxLifetimeTimer = null;
      }
      if (controller) {
        try {
          controller.close();
        } catch {
          // Stream may already be closed
        }
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (payload: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            cleanup();
          }
        };

        // Hint EventSource clients to wait 3s before reconnecting
        controller.enqueue(encoder.encode("retry: 3000\n\n"));

        if (isFleetMode) {
          send({
            type: "FLEET_SNAPSHOT",
            activeTrips: workspace.activeTrips,
            livePositions: workspace.livePositions,
          });
          unsubscribe = liveBusGateway.subscribeSchoolUpdates(
            resolved.ctx.schoolId,
            (event) => send(event),
          );
        } else {
          const initialPos = workspace.livePositions[tripId!] ?? null;
          send({ type: "SNAPSHOT", trip: allowedTrip, position: initialPos });
          unsubscribe = liveBusGateway.subscribeTripUpdates(
            resolved.ctx.schoolId,
            tripId!,
            (event) => send(event),
          );
        }

        heartbeatTimer = setInterval(() => {
          send({ type: "PING", ts: new Date().toISOString() });
        }, HEARTBEAT_INTERVAL_MS);

        if (serverlessMode) {
          maxLifetimeTimer = setTimeout(() => {
            send({ type: "RECONNECT", ts: new Date().toISOString() });
            cleanup(controller);
          }, SERVERLESS_MAX_STREAM_MS);
        }

        req.signal.addEventListener(
          "abort",
          () => {
            cleanup(controller);
          },
          { once: true },
        );
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
