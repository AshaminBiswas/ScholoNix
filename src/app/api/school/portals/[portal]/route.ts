import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalService } from "@/server/school/portal-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { sessionService } from "@/server/auth/session-service";

const portalActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_HELPDESK_REQUEST"),
    studentId: z.string().trim().optional().nullable(),
    category: z.enum(["ATTENDANCE", "EXAMS", "FEES", "TIMETABLE", "TRANSPORT", "GENERAL"]),
    subject: z.string().trim().min(3, "Subject must be at least 3 characters.").max(120),
    message: z.string().trim().min(5, "Message must be at least 5 characters.").max(1000),
  }),
  z.object({
    action: z.literal("MARK_NOTIFICATION_READ"),
    notificationId: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_HELPDESK_STATUS"),
    requestId: z.string().trim().min(1),
    status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]),
    replyNote: z.string().trim().max(500).optional().nullable(),
  }),
]);

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();

    if (normalized === "entitlements") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
      });
      if ("response" in resolved) return resolved.response;
      const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(
        resolved.ctx.schoolId,
      );
      return NextResponse.json({ success: true, entitlements });
    }

    if (normalized === "student") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalStudent",
        allowedPortals: ["student", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getStudentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "parent") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalParent",
        allowedPortals: ["parent", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getParentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "teacher") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const teacherId = url.searchParams.get("teacherId");

      const data = await portalService.getTeacherPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        teacherId,
      );
      return NextResponse.json({ success: true, data });
    }

    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Unknown portal '${portal}'.` } },
      { status: 404 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();
    if (normalized !== "student" && normalized !== "parent") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Actions not supported for portal '${portal}'.` } },
        { status: 404 },
      );
    }

    const body = await req.json();
    const parsed = portalActionSchema.parse(body);

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: normalized === "student" ? "portalStudent" : "portalParent",
      allowedPortals:
        parsed.action === "UPDATE_HELPDESK_STATUS"
          ? ["admin"]
          : [normalized, "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user?.email ?? null,
      phone: session?.user?.phone ?? null,
    };

    if (parsed.action === "CREATE_HELPDESK_REQUEST") {
      const ticket = await portalService.createHelpdeskRequest(actor, {
        studentId: parsed.studentId,
        category: parsed.category,
        subject: parsed.subject,
        message: parsed.message,
      });
      return NextResponse.json({ success: true, ticket }, { status: 201 });
    }

    if (parsed.action === "UPDATE_HELPDESK_STATUS") {
      const ticket = await portalService.updateHelpdeskStatus(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        replyNote: parsed.replyNote,
      });
      return NextResponse.json({ success: true, ticket });
    }

    await portalService.markNotificationsRead(actor, parsed.notificationId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
