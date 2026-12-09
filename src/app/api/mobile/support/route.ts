import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { getRecentInMemoryAuditEntries, logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const supportActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_TICKET"),
    category: z.string().trim().min(2).max(80),
    subject: z.string().trim().min(3, "Subject is required").max(160),
    description: z.string().trim().min(5, "Description is required").max(1000),
    priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  }),
  z.object({
    action: z.literal("REPLY_TICKET"),
    ticketCode: z.string().trim().min(2).max(40),
    message: z.string().trim().min(1).max(600),
  }),
]);

export interface MobileSupportTicketItem {
  id: string;
  ticketCode: string;
  category: string;
  subject: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  messages: Array<{
    id: string;
    senderName: string;
    body: string;
    createdAt: string;
  }>;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const rows =
      process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()
        ? await db.auditLog
            .findMany({
              where: {
                schoolId: resolved.ctx.schoolId,
                actorId: resolved.ctx.userId,
                action: {
                  in: ["MOBILE_SUPPORT_TICKET_CREATED", "MOBILE_SUPPORT_TICKET_REPLY"],
                },
              },
              orderBy: { createdAt: "asc" },
              take: 100,
              select: {
                id: true,
                action: true,
                entityId: true,
                metadata: true,
                createdAt: true,
              },
            })
            .then((list) =>
              list.map((r) => ({
                id: r.id,
                action: r.action,
                entityId: r.entityId,
                metadata: (r.metadata ?? {}) as Record<string, unknown>,
                createdAt: r.createdAt.toISOString(),
              })),
            )
            .catch(() => [])
        : getRecentInMemoryAuditEntries()
            .filter(
              (e) =>
                e.schoolId === resolved.ctx.schoolId &&
                e.actorId === resolved.ctx.userId &&
                (e.action === "MOBILE_SUPPORT_TICKET_CREATED" ||
                  e.action === "MOBILE_SUPPORT_TICKET_REPLY"),
            )
            .map((e) => ({
              id: e.id,
              action: e.action,
              entityId: e.entityId,
              metadata: (e.metadata ?? {}) as Record<string, unknown>,
              createdAt: e.createdAt,
            }))
            .reverse();

    const ticketMap = new Map<string, MobileSupportTicketItem>();

    for (const row of rows) {
      if (row.action === "MOBILE_SUPPORT_TICKET_CREATED") {
        const code = String(row.entityId || row.id);
        const m = row.metadata;
        ticketMap.set(code, {
          id: row.id,
          ticketCode: code,
          category: String(m.category || "General"),
          subject: String(m.subject || "Support Request"),
          description: String(m.description || ""),
          priority: (String(m.priority || "MEDIUM") as "LOW" | "MEDIUM" | "HIGH"),
          status: (String(m.status || "OPEN") as "OPEN" | "IN_PROGRESS" | "RESOLVED"),
          createdAt: row.createdAt,
          messages: [
            {
              id: `${row.id}-init`,
              senderName: resolved.ctx.userName,
              body: String(m.description || ""),
              createdAt: row.createdAt,
            },
          ],
        });
      } else if (row.action === "MOBILE_SUPPORT_TICKET_REPLY") {
        const target = ticketMap.get(String(row.entityId || ""));
        if (target) {
          target.messages.push({
            id: row.id,
            senderName: String(row.metadata.senderName || resolved.ctx.userName),
            body: String(row.metadata.message || ""),
            createdAt: row.createdAt,
          });
        }
      }
    }

    const tickets = Array.from(ticketMap.values()).reverse();
    return NextResponse.json({ success: true, tickets });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = supportActionSchema.parse(body);
    const nowIso = new Date().toISOString();

    if (parsed.action === "CREATE_TICKET") {
      const ticketCode = `REQ-${Math.floor(10000 + Math.random() * 90000)}`;
      await logAuditEvent({
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "MOBILE_SUPPORT_TICKET_CREATED",
        entityType: "SupportTicket",
        entityId: ticketCode,
        details: {
          category: parsed.category,
          subject: parsed.subject,
          description: parsed.description,
          priority: parsed.priority,
          status: "OPEN",
        },
      });

      const ticket: MobileSupportTicketItem = {
        id: ticketCode,
        ticketCode,
        category: parsed.category,
        subject: parsed.subject,
        description: parsed.description,
        priority: parsed.priority,
        status: "OPEN",
        createdAt: nowIso,
        messages: [
          {
            id: `${ticketCode}-init`,
            senderName: resolved.ctx.userName,
            body: parsed.description,
            createdAt: nowIso,
          },
        ],
      };

      return NextResponse.json({ success: true, ticket }, { status: 201 });
    }

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "MOBILE_SUPPORT_TICKET_REPLY",
      entityType: "SupportTicket",
      entityId: parsed.ticketCode,
      details: {
        senderName: resolved.ctx.userName,
        message: parsed.message,
      },
    });

    return NextResponse.json({
      success: true,
      reply: {
        id: `rep-${Date.now()}`,
        senderName: resolved.ctx.userName,
        body: parsed.message,
        createdAt: nowIso,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
