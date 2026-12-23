import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCommsService } from "@/server/platform/platform-comms-service";

export const dynamic = "force-dynamic";

const createPlatformRoomSchema = z.object({
  roomType: z.enum(["SUPPORT", "BRANCH_INTERNAL", "OPS_GROUP"]),
  title: z.string().min(2).max(160),
  schoolId: z.string().uuid().optional().nullable(),
  supportTicketId: z.string().uuid().optional().nullable(),
  branchCode: z.string().max(60).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;
    const sp = req.nextUrl.searchParams;
    const rooms = await platformCommsService.listRooms({
      roomType: sp.get("roomType") || undefined,
      schoolId: sp.get("schoolId") || undefined,
    });
    return NextResponse.json({ success: true, rooms });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support:update");
    if (!auth.authorized) return auth.response;
    const parsed = createPlatformRoomSchema.parse(await req.json());
    const room = await platformCommsService.createRoom(
      {
        id: auth.session.user.id,
        name: auth.session.user.name || "Company Admin",
        role: auth.session.user.role,
        ipAddress: auth.ipAddress,
      },
      parsed,
    );
    return NextResponse.json({ success: true, room }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
