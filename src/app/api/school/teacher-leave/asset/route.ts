import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, ValidationError, toErrorResponse } from "@/lib/errors";
import { isSchoolLeadership } from "@/server/school/portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { teacherLeaveStorage } from "@/server/school/teacher-leave-storage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    const isDownload = url.searchParams.get("download") === "1";
    if (!key) {
      throw new ValidationError("Missing leave attachment key.");
    }

    // Extra ownership guard: non-leadership teachers can only open attachments on their own requests.
    const isLeadership = isSchoolLeadership(resolved.ctx.role);
    if (!isLeadership) {
      const ownRequests = await portalCoreStore.listTeacherLeaveRequests({
        schoolId: resolved.ctx.schoolId,
        isLeadership: true,
      });
      const matching = ownRequests.find((r) =>
        (r.attachments ?? []).some((a) => a.storageKey === key),
      );
      if (matching && matching.requesterUserId !== resolved.ctx.userId) {
        throw new AuthorizationError(
          "Forbidden: You can only view attachments belonging to your own leave applications.",
        );
      }
    }

    const file = await teacherLeaveStorage.readAttachment({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      provider,
    });

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType || "application/octet-stream",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${file.fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
