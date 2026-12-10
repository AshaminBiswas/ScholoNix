import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import {
  executeAccountManagementAction,
  getStudentAccountManagementSummary,
} from "@/server/school/student-account-management";

export const dynamic = "force-dynamic";

const accountActionSchema = z.object({
  action: z.enum([
    "CREATE_STUDENT_ACCOUNT",
    "CREATE_PARENT_ACCOUNT",
    "ACTIVATE_ACCOUNT",
    "DEACTIVATE_ACCOUNT",
    "RESEND_ACTIVATION",
    "RESET_PASSWORD",
    "FORCE_PASSWORD_RESET",
    "REVOKE_SESSIONS",
    "LINK_CHILD",
    "UNLINK_CHILD",
  ]),
  targetRole: z.enum(["STUDENT", "PARENT"]),
  targetStudentId: z.string().uuid().optional(),
  relationship: z.string().trim().min(1).max(40).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const { studentId } = await context.params;
    const data = await getStudentAccountManagementSummary(
      {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
        ipAddress: resolved.ctx.ipAddress,
        userAgent: resolved.ctx.userAgent,
      },
      studentId,
    );

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const { studentId } = await context.params;
    const body = await req.json();
    const parsed = accountActionSchema.parse(body);

    const result = await executeAccountManagementAction(
      {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
        ipAddress: resolved.ctx.ipAddress,
        userAgent: resolved.ctx.userAgent,
      },
      studentId,
      parsed,
    );

    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
