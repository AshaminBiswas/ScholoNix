import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { portalService } from "@/server/school/portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import type { StudentLeaveApplicationItem } from "@/modules/school/portals";

export const dynamic = "force-dynamic";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const createLeaveSchema = z.object({
  studentId: z.string().trim().min(1).optional().nullable(),
  leaveType: z.string().trim().min(2).max(60).default("Personal Leave"),
  fromDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
  toDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
  reason: z.string().trim().min(5, "Please explain the leave reason (min 5 chars).").max(250),
  attachmentName: z.string().trim().max(180).optional().nullable(),
  attachmentMimeType: z.string().trim().max(120).optional().nullable(),
  attachmentSizeBytes: z.number().int().min(0).max(5 * 1024 * 1024).optional().nullable(),
  attachmentDataUrl: z.string().max(2_500_000).optional().nullable(),
});

const patchLeaveSchema = z.object({
  action: z.enum(["CANCEL", "APPROVE", "REJECT"]),
  requestId: z.string().trim().min(1),
  reviewerNote: z.string().trim().max(400).optional().nullable(),
});

export interface MobileLeaveRequestItem {
  id: string;
  applicationCode?: string;
  studentId?: string;
  studentName?: string;
  leaveType?: string;
  fromDate: string;
  toDate: string;
  daysCount?: number;
  reason: string;
  attachmentName?: string | null;
  status: string;
  reviewerName?: string | null;
  reviewerNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

function toMobileItem(record: StudentLeaveApplicationItem): MobileLeaveRequestItem {
  return {
    id: record.id,
    applicationCode: record.applicationCode,
    studentId: record.studentId,
    studentName: record.studentName,
    leaveType: record.leaveType,
    fromDate: record.startDate,
    toDate: record.endDate,
    daysCount: record.daysCount,
    reason: record.reason,
    attachmentName: record.attachmentName,
    status: record.status,
    reviewerName: record.reviewerName,
    reviewerNote: record.reviewerNote,
    reviewedAt: record.reviewedAt,
    createdAt: record.createdAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "parent", "admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || null;

    const records = await portalService.listAuthorizedStudentLeaveRequests(
      {
        ...resolved.ctx,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
      },
      studentId,
    );

    const items = records.map(toMobileItem);
    return NextResponse.json({ success: true, items, requests: items, applications: records });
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
    const session = await sessionService.getSessionFromRequest(req);

    const created = await portalService.submitStudentLeaveRequest(
      {
        ...resolved.ctx,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
      },
      {
        studentId: parsed.studentId,
        leaveType: parsed.leaveType,
        startDate: parsed.fromDate,
        endDate: parsed.toDate,
        reason: parsed.reason,
        attachmentName: parsed.attachmentName,
        attachmentMimeType: parsed.attachmentMimeType,
        attachmentSizeBytes: parsed.attachmentSizeBytes,
        attachmentDataUrl: parsed.attachmentDataUrl,
      },
    );

    const item = toMobileItem(created);
    return NextResponse.json({ success: true, item, request: item, application: created }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = patchLeaveSchema.parse(body);
    const isReview = parsed.action === "APPROVE" || parsed.action === "REJECT";

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: isReview ? ["admin", "teacher"] : ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user?.email ?? null,
      phone: session?.user?.phone ?? null,
    };

    const updated =
      parsed.action === "CANCEL"
        ? await portalService.cancelStudentLeaveRequest(actor, {
            requestId: parsed.requestId,
          })
        : await portalService.reviewStudentLeaveRequest(actor, {
            requestId: parsed.requestId,
            status: parsed.action === "APPROVE" ? "APPROVED" : "REJECTED",
            reviewerNote: parsed.reviewerNote,
          });

    const item = toMobileItem(updated);
    return NextResponse.json({ success: true, item, request: item, application: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
