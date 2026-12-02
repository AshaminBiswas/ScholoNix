import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { settingsService } from "@/server/school/settings-service";

export const dynamic = "force-dynamic";

function csvCell(raw: string | null | undefined): string {
  const safe = String(raw ?? "").replace(/\r?\n/g, " ").trim();
  const neutralized = /^[=+\-@\t\r]/.test(safe) ? `'${safe}` : safe;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "audit:view",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const action = url.searchParams.get("action")?.trim() || undefined;
    const entityType = url.searchParams.get("entityType")?.trim() || undefined;
    const format = url.searchParams.get("format")?.trim().toLowerCase();

    const events = await settingsService.queryAuditTrail(resolved.ctx, {
      action,
      entityType,
      limit: 50,
    });

    if (format === "csv") {
      const header = ["Timestamp", "Action", "Entity Type", "Entity ID", "Actor ID", "IP Address"].join(",");
      const rows = events.map((ev) =>
        [
          csvCell(ev.createdAt),
          csvCell(ev.action),
          csvCell(ev.entityType),
          csvCell(ev.entityId),
          csvCell(ev.actorId ?? "system"),
          csvCell(ev.ipAddress ?? ""),
        ].join(","),
      );
      return new NextResponse([header, ...rows].join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${resolved.ctx.schoolSlug}-audit-trail.csv"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }

    return NextResponse.json({ success: true, events });
  } catch (error) {
    return toErrorResponse(error);
  }
}
