import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { mintSocketTicket } from "@/server/school/comms-ticket";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;

    const ticket = await mintSocketTicket({
      userId: auth.session.user.id,
      sessionId: auth.session.user.id,
      surface: "platform",
      schoolId: null,
      schoolSlug: null,
      role: auth.session.user.role,
      portal: "platform",
      displayName: auth.session.user.name || "Company Admin",
    });

    return NextResponse.json({
      success: true,
      ticket: ticket.token,
      expiresAt: ticket.expiresAt,
      ttlSeconds: ticket.ttlSeconds,
      realtimeUrl:
        process.env.NEXT_PUBLIC_REALTIME_URL ||
        process.env.REALTIME_SERVER_URL ||
        "http://localhost:4100",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
