import { NextRequest } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { isServerlessRuntime } from "@/lib/runtime/cloudflare";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { chatRealtimeGateway } from "@/server/school/chat-realtime-gateway";
import { chatVideoService } from "@/server/school/chat-video-service";

export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 15_000;
const FALLBACK_POLL_INTERVAL_MS = 10_000;
const SERVERLESS_MAX_STREAM_MS = 25_000;

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { searchParams } = new URL(req.url);
    const roomId = searchParams.get("roomId")?.trim();
    let after = searchParams.get("after")?.trim() || new Date().toISOString();
    if (!roomId) {
      return new Response(JSON.stringify({ error: "roomId is required" }), { status: 400 });
    }

    const actor = {
      ...resolved.ctx,
      userEmail: resolved.ctx.userEmail ?? null,
      userPhone: resolved.ctx.userPhone ?? null,
    };

    // Verify room access once before opening the stream
    await chatVideoService.listRoomMessages(actor, roomId, { limit: 1 });

    const encoder = new TextEncoder();
    const useCrossInstancePush = chatRealtimeGateway.isCrossInstanceEnabled();
    const serverlessMode = isServerlessRuntime();
    let closed = false;
    let unsubscribe: (() => void) | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let maxLifetimeTimer: ReturnType<typeof setTimeout> | null = null;
    const seenIds = new Set<string>();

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
      if (fallbackPollTimer) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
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
        const send = (event: string, data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          } catch {
            cleanup();
          }
        };

        // Hint EventSource clients to wait 3s before reconnecting
        controller.enqueue(encoder.encode("retry: 3000\n\n"));
        send("connected", {
          roomId,
          mode: useCrossInstancePush ? "redis-pubsub" : serverlessMode ? "hybrid-fallback" : "in-memory-push",
          ts: new Date().toISOString(),
        });

        // Push-based delivery: zero DB polling on Redis Pub/Sub or single-node deployments
        unsubscribe = chatRealtimeGateway.subscribeRoomMessages(
          actor.schoolId,
          roomId,
          (message) => {
            if (seenIds.has(message.id)) return;
            seenIds.add(message.id);
            if (seenIds.size > 200) {
              const oldest = seenIds.values().next().value;
              if (oldest) seenIds.delete(oldest);
            }
            if (message.createdAt) {
              after = message.createdAt;
            }
            send("messages", { messages: [message] });
          },
        );

        // Lightweight keep-alive ping (zero database queries)
        heartbeatTimer = setInterval(() => {
          send("ping", { ts: new Date().toISOString() });
        }, HEARTBEAT_INTERVAL_MS);

        // Only enable a coarse 10s DB cursor fallback on serverless without TCP Redis Pub/Sub
        // (5x fewer queries than the legacy 2s poll while preserving cross-instance delivery).
        if (!useCrossInstancePush && serverlessMode) {
          fallbackPollTimer = setInterval(async () => {
            if (closed) return;
            try {
              const fresh = await chatVideoService.listRoomMessages(actor, roomId, {
                after,
                limit: 30,
              });
              const unseen = fresh.filter((m) => !seenIds.has(m.id));
              if (unseen.length > 0) {
                for (const m of unseen) {
                  seenIds.add(m.id);
                }
                const lastMsg = unseen[unseen.length - 1];
                if (lastMsg?.createdAt) after = lastMsg.createdAt;
                send("messages", { messages: unseen });
              }
            } catch {
              // Keep stream resilient until graceful close/reconnect
            }
          }, FALLBACK_POLL_INTERVAL_MS);
        }

        // Close cleanly before Vercel/serverless maxDuration (30s) hard-kills the function
        if (serverlessMode) {
          maxLifetimeTimer = setTimeout(() => {
            send("reconnect", { after, ts: new Date().toISOString() });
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
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
