import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { getRecentInMemoryAuditEntries, logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const createLeaveSchema = z.object({
  studentId: z.string().trim().min(1).optional(),
  fromDate: z.string().trim().min(4).max(20),
  toDate: z.string().trim().min(4).max(20),
  reason: z.string().trim().min(3, "Reason is required").max(300),
});

export interface MobileLeaveRequestItem {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: string;
  createdAt: string;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    let items: MobileLeaveRequestItem[] = [];
    if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const rows = await db.auditLog
        .findMany({
          where: {
            schoolId: resolved.ctx.schoolId,
            actorId: resolved.ctx.userId,
            action: "STUDENT_LEAVE_REQUESTED",
          },
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            metadata: true,
            createdAt: true,
          },
        })
        .catch(() => []);
      items = rows.map((r) => {
        const d = (r.metadata ?? {}) as Record<string, unknown>;
        return {
          id: r.id,
          fromDate: String(d.fromDate || ""),
          toDate: String(d.toDate || ""),
          reason: String(d.reason || ""),
          status: String(d.status || "PENDING"),
          createdAt: r.createdAt.toISOString(),
        };
      });
    } else {
      items = getRecentInMemoryAuditEntries()
        .filter(
          (e) =>
            e.schoolId === resolved.ctx.schoolId &&
            e.actorId === resolved.ctx.userId &&
            e.action === "STUDENT_LEAVE_REQUESTED",
        )
        .map((e) => {
          const d = (e.metadata ?? {}) as Record<string, unknown>;
          return {
            id: e.id,
            fromDate: String(d.fromDate || ""),
            toDate: String(d.toDate || ""),
            reason: String(d.reason || ""),
            status: String(d.status || "PENDING"),
            createdAt: e.createdAt,
          };
        });
    }

    return NextResponse.json({ success: true, items });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createLeaveSchema.parse(body);

    const item: MobileLeaveRequestItem = {
      id: `leave-${Date.now()}`,
      fromDate: parsed.fromDate,
      toDate: parsed.toDate,
      reason: parsed.reason,
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "STUDENT_LEAVE_REQUESTED",
      entityType: "StudentLeave",
      entityId: parsed.studentId || resolved.ctx.userId,
      details: {
        fromDate: item.fromDate,
        toDate: item.toDate,
        reason: item.reason,
        status: item.status,
      },
    });

    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
