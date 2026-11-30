import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import {
  teacherLinkStudentParentSchema,
  teacherUnlinkSchema,
} from "@/modules/teachers/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const links = await teacherService.getTeacherLinks(resolved.ctx, teacherId);
    return NextResponse.json({ success: true, ...links });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const body = await req.json();
    const parsed = teacherLinkStudentParentSchema.parse(body);
    const links = await teacherService.linkTeacherToStudentAndParent(
      resolved.ctx,
      teacherId,
      parsed,
    );
    return NextResponse.json({ success: true, ...links }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const body = await req.json();
    const parsed = teacherUnlinkSchema.parse(body);
    const links = await teacherService.unlinkTeacherLink(resolved.ctx, teacherId, parsed);
    return NextResponse.json({ success: true, ...links });
  } catch (error) {
    return toErrorResponse(error);
  }
}
