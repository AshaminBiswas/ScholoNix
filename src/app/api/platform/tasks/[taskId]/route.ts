import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { taskActionSchema } from "@/modules/platform/tasks-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformTasksService } from "@/server/platform/platform-tasks-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "TASKS_MANAGE", {
      allowedRoles: allowedRolesFor("TASKS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-tasks:write:${auth.session.user.id}`, 45, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const { taskId } = await context.params;
    const parsed = taskActionSchema.parse(await req.json());
    const updated = await platformTasksService.transitionTask(taskId, parsed, {
      id: auth.session.user.id,
      name: auth.session.user.name || "Company Admin",
      role: auth.session.user.platformRole,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "TASKS_MANAGE", {
      allowedRoles: allowedRolesFor("TASKS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const { taskId } = await context.params;
    const updated = await platformTasksService.transitionTask(
      taskId,
      { action: "TRASH", reviewNote: "" },
      {
        id: auth.session.user.id,
        name: auth.session.user.name || "Company Admin",
        role: auth.session.user.platformRole,
      },
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
