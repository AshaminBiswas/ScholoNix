import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCommsService } from "@/server/platform/platform-comms-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;
    const { roomId } = await context.params;
    const messages = await platformCommsService.listMessages(roomId);
    return NextResponse.json({ success: true, messages });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support:update");
    if (!auth.authorized) return auth.response;
    const { roomId } = await context.params;
    const parsed = z.object({ body: z.string().min(1).max(4000) }).parse(await req.json());
    const message = await platformCommsService.sendMessage(
      { id: auth.session.user.id, name: auth.session.user.name || "Company Admin" },
      roomId,
      parsed.body,
    );
    return NextResponse.json({ success: true, message }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
