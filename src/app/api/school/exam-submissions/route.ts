import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, AuthorizationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { examSubmissionsService } from "@/server/school/exam-submissions-service";
import {
  examSubmissionMutationSchema,
  examSubmissionsQuerySchema,
} from "@/modules/exam-submissions/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "portalTeacher",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const parsedQuery = examSubmissionsQuerySchema.parse({
      examId: url.searchParams.get("examId") ?? undefined,
      examSource: url.searchParams.get("examSource") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? "all",
      sectionName: url.searchParams.get("sectionName") ?? undefined,
      dateFilter: url.searchParams.get("dateFilter") ?? undefined,
      page: url.searchParams.get("page") ?? "1",
      pageSize: url.searchParams.get("pageSize") ?? "10",
    });

    const session = await sessionService.getSessionFromRequest(req);
    const data = await examSubmissionsService.getWorkspace(
      {
        ...resolved.ctx,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
      },
      parsedQuery,
    );

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "admin", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = examSubmissionMutationSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user.email ?? null,
      phone: session?.user.phone ?? null,
    };

    const upperRole = actor.role.toUpperCase();
    const isTeacherOrAdmin =
      upperRole === "TEACHER" ||
      upperRole === "SCHOOL_ADMIN" ||
      upperRole === "PRINCIPAL" ||
      upperRole === "ADMIN";

    if (parsed.action === "SUBMIT_STUDENT_EXAM") {
      const result = await examSubmissionsService.submitStudentExamResponse(actor, parsed);
      return NextResponse.json({ success: true, ...result }, { status: 201 });
    }

    if (!isTeacherOrAdmin) {
      throw new AuthorizationError(
        "Forbidden: Only Teachers or School Administrators can manage submissions.",
      );
    }

    if (parsed.action === "SEND_REMINDER") {
      const result = await examSubmissionsService.sendReminder(actor, parsed);
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "BULK_SEND_REMINDERS") {
      const result = await examSubmissionsService.bulkSendReminders(actor, parsed);
      return NextResponse.json({ success: true, ...result });
    }

    const result = await examSubmissionsService.updateSubmissionStatus(actor, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
