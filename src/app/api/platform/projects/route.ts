import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { createProjectSchema } from "@/modules/platform/tasks-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformTasksService } from "@/server/platform/platform-tasks-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "TASKS_VIEW", {
      allowedRoles: allowedRolesFor("TASKS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-projects:read:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const data = await platformTasksService.listProjects();
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "TASKS_APPROVE", {
      allowedRoles: allowedRolesFor("TASKS_APPROVE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-projects:write:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const parsed = createProjectSchema.parse(await req.json());
    const created = await platformTasksService.createProject(parsed, {
      id: auth.session.user.id,
      name: auth.session.user.name || "Company Admin",
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
