import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { authorize } from "@/server/authorization/permissions";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import {
  getStudentPortalStatus,
  provisionExistingStudentPortal,
} from "@/server/school/student-portal-provisioning";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const provisionSchema = z.object({
  target: z.enum(["PARENT", "STUDENT", "BOTH"]).default("BOTH"),
  password: z.string().trim().min(8).max(128).optional().or(z.literal("")),
  guardianName: z.string().trim().max(120).optional(),
  guardianPhone: z.string().trim().max(32).optional(),
  guardianEmail: z.string().trim().email().max(160).optional().or(z.literal("")),
  studentPhone: z.string().trim().max(32).optional(),
  studentEmail: z.string().trim().email().max(160).optional().or(z.literal("")),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "students",
      rateLimitBucket: "read",
    });
    if ("response" in resolved) return resolved.response;

    authorize(
      {
        id: resolved.ctx.userId,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
      },
      "students:read",
    );

    const { studentId } = await context.params;
    const status = await getStudentPortalStatus(resolved.ctx.schoolId, studentId);
    return NextResponse.json({ success: true, status });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "students",
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    authorize(
      {
        id: resolved.ctx.userId,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
      },
      "students:write",
    );

    const { studentId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = provisionSchema.parse(body);

    const result = await provisionExistingStudentPortal(resolved.ctx.schoolId, studentId, {
      target: parsed.target,
      password: parsed.password || undefined,
      guardianName: parsed.guardianName || undefined,
      guardianPhone: parsed.guardianPhone || undefined,
      guardianEmail: parsed.guardianEmail || undefined,
      studentPhone: parsed.studentPhone || undefined,
      studentEmail: parsed.studentEmail || undefined,
    });

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "STUDENT_PORTAL_PROVISIONED",
      entityType: "Student",
      entityId: studentId,
      ipAddress: resolved.ctx.ipAddress,
      userAgent: resolved.ctx.userAgent,
      details: {
        target: parsed.target,
        createdParentAccount: result.createdParentAccount,
        createdStudentAccount: result.createdStudentAccount,
      },
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
