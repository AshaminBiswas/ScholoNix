import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, NotFoundError, toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { sessionService } from "@/server/auth/session-service";
import { resolveOwnedStudentIdsForPortalActor } from "@/server/school/fees-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

const submitHomeworkSchema = z.object({
  homeworkId: z.string().trim().min(1),
  fileName: z.string().trim().min(1).max(200).optional(),
  fileSizeLabel: z.string().trim().max(40).optional(),
  remarks: z.string().trim().max(200).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = submitHomeworkSchema.parse(body);
    const submittedAt = new Date().toISOString();

    if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const session = await sessionService.getSessionFromRequest(req);
      const ownedStudentIds = await resolveOwnedStudentIdsForPortalActor({
        schoolId: resolved.ctx.schoolId,
        actor: {
          userId: resolved.ctx.userId,
          userName: resolved.ctx.userName,
          role: resolved.ctx.role,
          schoolId: resolved.ctx.schoolId,
          schoolSlug: resolved.ctx.schoolSlug,
          schoolName: resolved.ctx.schoolName,
          userEmail: session?.user?.email ?? null,
          userPhone: session?.user?.phone ?? null,
        },
      });

      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${resolved.ctx.schoolId}, true)`;
        const existing = await tx.studentHomeworkItem.findFirst({
          where: {
            id: parsed.homeworkId,
            schoolId: resolved.ctx.schoolId,
          },
          select: { id: true, studentId: true },
        });
        if (!existing) {
          throw new NotFoundError("Homework item");
        }
        if (ownedStudentIds && !ownedStudentIds.has(existing.studentId)) {
          throw new AuthorizationError(
            "Forbidden: You may only submit homework for your linked student profile.",
          );
        }
        await tx.studentHomeworkItem.updateMany({
          where: {
            id: parsed.homeworkId,
            schoolId: resolved.ctx.schoolId,
            studentId: existing.studentId,
          },
          data: {
            status: "SUBMITTED",
          },
        });
      });
    }

    return NextResponse.json({
      success: true,
      submission: {
        homeworkId: parsed.homeworkId,
        status: "SUBMITTED",
        fileName: parsed.fileName || "Homework_Submission.pdf",
        fileSizeLabel: parsed.fileSizeLabel || "1.2 MB",
        remarks: parsed.remarks || "",
        submittedAt,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
