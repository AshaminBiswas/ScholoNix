import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { portalService } from "@/server/school/portal-service";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "portalStudent",
      allowedPortals: ["student", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const session = await sessionService.getSessionFromRequest(req);

    if (
      resolved.ctx.role === "STUDENT" &&
      process.env.NODE_ENV !== "test" &&
      hasConfiguredDatabaseUrl()
    ) {
      const cleanPhone = session?.user.phone?.trim() || "";
      const cleanEmail = session?.user.email?.trim().toLowerCase() || "";
      const studentRow = await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${resolved.ctx.schoolId}, true)`;
          return tx.student.findFirst({
            where: {
              schoolId: resolved.ctx.schoolId,
              OR: [
                { userId: resolved.ctx.userId },
                ...(cleanPhone ? [{ phone: cleanPhone }] : []),
                ...(cleanEmail ? [{ email: cleanEmail }] : []),
              ],
            },
            select: { dateOfBirth: true, currentGrade: true },
          });
        })
        .catch(() => null);

      if (
        studentRow &&
        isStudentPortalRestricted({
          dateOfBirth: studentRow.dateOfBirth,
          grade: studentRow.currentGrade,
        })
      ) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "MINOR_PORTAL_RESTRICTED",
              message: MINOR_PORTAL_RESTRICTION_MESSAGE,
            },
          },
          { status: 403 },
        );
      }
    }

    const data = await portalService.getStudentPortalData(
      {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
      },
      studentId,
    );

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
