import { NextRequest } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { chatVideoService } from "@/server/school/chat-video-service";

export const dynamic = "force-dynamic";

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
    const roomId = searchParams.get("roomId");
    let after = searchParams.get("after") || new Date().toISOString();
    if (!roomId) {
      return new Response(JSON.stringify({ error: "roomId is required" }), { status: 400 });
    }

    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      userEmail: session?.user?.email ?? null,
      userPhone: session?.user?.phone ?? null,
    };

    // Verify room access before opening stream
    await chatVideoService.listRoomMessages(actor, roomId, { limit: 1 });

    const encoder = new TextEncoder();
    let closed = false;

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        send("connected", { roomId, ts: new Date().toISOString() });

        const interval = setInterval(async () => {
          if (closed) return;
          try {
            const fresh = await chatVideoService.listRoomMessages(actor, roomId, {
              after,
              limit: 30,
            });
            if (fresh.length > 0) {
              const lastMsg = fresh[fresh.length - 1];
              if (lastMsg) after = lastMsg.createdAt;
              send("messages", { messages: fresh });
            } else {
              send("ping", { ts: new Date().toISOString() });
            }
          } catch {
            // Keep stream resilient; client reconnects automatically
          }
        }, 2000);

        req.signal.addEventListener("abort", () => {
          closed = true;
          clearInterval(interval);
          try {
            controller.close();
          } catch {
            // ignore already closed
          }
        });
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
