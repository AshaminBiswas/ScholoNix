import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";

export const dynamic = "force-dynamic";

export interface CommsContactItem {
  userId: string;
  name: string;
  role: string;
  subtitle: string;
}

/**
 * Fast, lean tenant-scoped contact directory for starting 1-on-1 DMs.
 * Queries indexed active school users directly (~20ms) instead of loading 5 full module snapshots.
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;

    const { ctx } = resolved;
    const contacts: CommsContactItem[] = [];

    if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const [settings, schoolUsers] = await Promise.all([
        commsRepository.getSettings(ctx.schoolId),
        db.user
          .findMany({
            where: {
              schoolId: ctx.schoolId,
              status: "ACTIVE",
              id: { not: ctx.userId },
            },
            select: { id: true, name: true, role: true },
            orderBy: { name: "asc" },
            take: 200,
          })
          .catch(() => []),
      ]);

      for (const u of schoolUsers) {
        const upperRole = String(u.role || "").toUpperCase();
        if (ctx.commsRole === "PARENT") {
          if (
            upperRole === "TEACHER" ||
            upperRole === "SCHOOL_ADMIN" ||
            upperRole === "PRINCIPAL" ||
            upperRole === "VICE_PRINCIPAL"
          ) {
            contacts.push({
              userId: u.id,
              name: u.name || "School Staff",
              role: upperRole === "SCHOOL_ADMIN" ? "ADMIN" : upperRole,
              subtitle: upperRole === "TEACHER" ? "Teacher" : "School Admin",
            });
          }
        } else if (ctx.commsRole === "STUDENT") {
          const allowPeer = settings.studentDmEnabled && upperRole === "STUDENT";
          if (
            allowPeer ||
            upperRole === "TEACHER" ||
            upperRole === "SCHOOL_ADMIN" ||
            upperRole === "PRINCIPAL" ||
            upperRole === "VICE_PRINCIPAL"
          ) {
            contacts.push({
              userId: u.id,
              name: u.name || "Member",
              role: upperRole === "SCHOOL_ADMIN" ? "ADMIN" : upperRole,
              subtitle:
                upperRole === "TEACHER"
                  ? "Teacher"
                  : upperRole === "STUDENT"
                    ? "Classmate"
                    : "School Admin",
            });
          }
        } else if (ctx.commsRole === "TEACHER") {
          if (
            upperRole === "PARENT" ||
            upperRole === "GUARDIAN" ||
            upperRole === "STUDENT" ||
            upperRole === "TEACHER" ||
            upperRole === "SCHOOL_ADMIN" ||
            upperRole === "PRINCIPAL" ||
            upperRole === "VICE_PRINCIPAL" ||
            upperRole === "STAFF"
          ) {
            contacts.push({
              userId: u.id,
              name: u.name || "Member",
              role:
                upperRole === "GUARDIAN"
                  ? "PARENT"
                  : upperRole === "SCHOOL_ADMIN"
                    ? "ADMIN"
                    : upperRole,
              subtitle: upperRole === "GUARDIAN" ? "Parent" : upperRole,
            });
          }
        } else if (ctx.commsRole === "DRIVER") {
          if (upperRole === "SCHOOL_ADMIN" || upperRole === "PRINCIPAL" || upperRole === "STAFF") {
            contacts.push({
              userId: u.id,
              name: u.name || "Transport Desk",
              role: upperRole === "SCHOOL_ADMIN" ? "ADMIN" : upperRole,
              subtitle: "Transport Admin",
            });
          }
        } else {
          contacts.push({
            userId: u.id,
            name: u.name || "User",
            role: upperRole === "SCHOOL_ADMIN" ? "ADMIN" : upperRole,
            subtitle: upperRole,
          });
        }
      }
    }

    const q = (req.nextUrl.searchParams.get("search") || "").trim().toLowerCase();
    const filtered = q
      ? contacts.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.role.toLowerCase().includes(q) ||
            c.subtitle.toLowerCase().includes(q),
        )
      : contacts;

    return NextResponse.json({ success: true, contacts: filtered });
  } catch (error) {
    return toErrorResponse(error);
  }
}
