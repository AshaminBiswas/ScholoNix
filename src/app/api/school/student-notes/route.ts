import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { studentNotesActionSchema, studentNotesQuerySchema } from "@/modules/student-notes/schemas";
import { sessionService } from "@/server/auth/session-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { studentNotesService } from "@/server/school/student-notes-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const parsedQuery = studentNotesQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await studentNotesService.getWorkspace(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsedQuery,
    );
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const isMarkRead = body.action === "MARK_NOTE_READ";
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: isMarkRead ? "exams:read" : "exams:write",
      allowedPortals: isMarkRead ? ["student", "parent"] : ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const parsed = studentNotesActionSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const result = await studentNotesService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = (await req.json()) as Record<string, unknown>;
    const parsed = studentNotesActionSchema.parse(
      body.action ? body : { ...body, action: "SAVE_NOTE" },
    );
    const session = await sessionService.getSessionFromRequest(req);
    const result = await studentNotesService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const noteId =
      url.searchParams.get("noteId") || (typeof body.noteId === "string" ? body.noteId : "");

    const parsed = studentNotesActionSchema.parse({ action: "DELETE_NOTE", noteId });
    const session = await sessionService.getSessionFromRequest(req);
    const result = await studentNotesService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
