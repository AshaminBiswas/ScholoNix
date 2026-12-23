import { NextRequest, NextResponse } from "next/server";
import { commsConversationCreateSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;

    const sp = req.nextUrl.searchParams;
    const result = await commsService.listConversations(resolved.ctx, {
      includeArchived: sp.get("includeArchived") === "1",
      filter: sp.get("filter") || "all",
      search: sp.get("search") || undefined,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = commsConversationCreateSchema.parse(body);
    const created = await commsService.createConversation(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...created }, { status: created.created ? 201 : 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
