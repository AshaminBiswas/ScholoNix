import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceExtensionService } from "@/server/school/attendance-extension-service";
import {
  createCorrectionRequestSchema,
  reviewCorrectionRequestSchema,
} from "@/modules/attendance/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const requests = await attendanceExtensionService.listCorrectionRequests(resolved.ctx);
    return NextResponse.json({ success: true, requests });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createCorrectionRequestSchema.parse(body);
    const requestRecord = await attendanceExtensionService.submitCorrectionRequest(
      resolved.ctx,
      parsed,
    );
    return NextResponse.json({ success: true, request: requestRecord }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:settings",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = reviewCorrectionRequestSchema.parse(body);
    const requestRecord = await attendanceExtensionService.reviewCorrectionRequest(
      resolved.ctx,
      parsed,
    );
    return NextResponse.json({ success: true, request: requestRecord });
  } catch (error) {
    return toErrorResponse(error);
  }
}
