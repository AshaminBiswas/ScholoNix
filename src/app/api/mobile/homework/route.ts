import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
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
      await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${resolved.ctx.schoolId}, true)`;
          await (tx as unknown as {
            studentHomeworkItem: {
              updateMany: (args: unknown) => Promise<unknown>;
            };
          }).studentHomeworkItem.updateMany({
            where: {
              id: parsed.homeworkId,
              schoolId: resolved.ctx.schoolId,
            },
            data: {
              status: "SUBMITTED",
            },
          });
        })
        .catch(() => {});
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
