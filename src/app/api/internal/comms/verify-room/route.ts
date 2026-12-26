import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { verifyCommsInternalSignature } from "@/server/school/comms-internal-auth";

export const dynamic = "force-dynamic";

const verifyRoomSchema = z.object({
  surface: z.enum(["school", "platform"]),
  schoolId: z.string().nullable(),
  userId: z.string().min(1),
  normalizedRole: z.string().min(1),
  roomId: z.string().min(1),
});

async function withTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

const DENY_PAYLOAD = {
  allowed: false,
  isLocked: true,
  canModerate: false,
  roomTitle: "",
  roomType: "DM",
  subtype: null,
  broadcastOnly: false,
  tripId: null,
  memberUserIds: [] as string[],
};

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (
    !verifyCommsInternalSignature(
      rawBody,
      req.headers.get("x-comms-ts"),
      req.headers.get("x-comms-sig"),
    )
  ) {
    return NextResponse.json({ error: "Invalid internal signature." }, { status: 401 });
  }

  let bodyJson: unknown = null;
  try {
    bodyJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(DENY_PAYLOAD, { status: 400 });
  }

  const parsed = verifyRoomSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(DENY_PAYLOAD, { status: 400 });
  }

  const { surface, schoolId, userId, normalizedRole, roomId } = parsed.data;
  if (!hasConfiguredDatabaseUrl()) {
    return NextResponse.json({
      allowed: true,
      isLocked: false,
      canModerate: normalizedRole === "ADMIN" || normalizedRole === "PRINCIPAL",
      roomTitle: "Conversation",
      roomType: "DM",
      subtype: null,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: [userId],
    });
  }

  if (surface === "platform") {
    const isGlobalAdmin =
      normalizedRole === "PLATFORM_SUPER_ADMIN" ||
      normalizedRole === "COMPANY_ADMIN" ||
      normalizedRole === "SUPPORT_AGENT";
    const room = await db.platformCommsRoom
      .findUnique({
        where: { id: roomId },
        include: { members: { select: { adminId: true }, take: 200 } },
      })
      .catch(() => null);
    if (!room || (!isGlobalAdmin && !room.members.some((m) => m.adminId === userId))) {
      return NextResponse.json(DENY_PAYLOAD);
    }
    return NextResponse.json({
      allowed: true,
      isLocked: Boolean(room.isLocked),
      canModerate: isGlobalAdmin,
      roomTitle: room.title,
      roomType: "GROUP",
      subtype: room.roomType,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: room.members.map((m) => m.adminId),
    });
  }

  if (!schoolId) {
    return NextResponse.json(DENY_PAYLOAD);
  }

  const result = await withTenantTx(schoolId, async (tx) => {
    const room = await tx.chatRoom.findFirst({
      where: { id: roomId, schoolId },
      include: {
        members: {
          select: { userId: true, memberRoleInRoom: true },
          take: 200,
        },
      },
    });
    if (!room) return null;
    const mem = room.members.find((m) => m.userId === userId) ?? null;
    const isAdmin =
      normalizedRole === "ADMIN" ||
      normalizedRole === "PRINCIPAL" ||
      normalizedRole === "PLATFORM_SUPER_ADMIN";
    if (!mem && !isAdmin) return null;

    let tripLocked = false;
    if (room.roomSubtype === "TRIP_CHAT" && room.tripId) {
      const trip = await tx.busTrip.findFirst({
        where: { id: room.tripId, schoolId },
        select: { status: true },
      });
      if (!trip || !["IN_PROGRESS", "PAUSED", "SOS_ALERT"].includes(String(trip.status))) {
        tripLocked = true;
      }
    }

    return {
      allowed: true,
      isLocked: Boolean(room.isLocked) || tripLocked,
      canModerate:
        isAdmin ||
        mem?.memberRoleInRoom === "OWNER" ||
        mem?.memberRoleInRoom === "MODERATOR",
      roomTitle: room.title,
      roomType: room.type,
      subtype: room.roomSubtype ?? null,
      broadcastOnly: Boolean(room.broadcastOnly),
      tripId: room.tripId ?? null,
      memberUserIds: room.members.map((m) => m.userId),
    };
  }).catch(() => null);

  return NextResponse.json(result ?? DENY_PAYLOAD);
}
