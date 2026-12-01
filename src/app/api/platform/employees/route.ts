import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  createPlatformEmployeeSchema,
  updatePlatformEmployeeSchema,
} from "@/modules/platform/schemas";
import { platformEmployeesService } from "@/server/platform/platform-employees-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "employees");
    if (!auth.authorized) return auth.response;

    const employees = await platformEmployeesService.listEmployees();
    return NextResponse.json({ success: true, employees });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "employees:create", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = createPlatformEmployeeSchema.parse(body);

    const employee = await platformEmployeesService.createEmployee(auth.session.user.id, parsed);

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_EMPLOYEE_CREATED",
      entityType: "PlatformEmployee",
      entityId: employee.id,
      details: {
        employeeCode: employee.employeeCode,
        department: employee.department,
        designation: employee.designation,
        status: employee.status,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, employee }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "employees:update", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformEmployeeSchema.parse(body);

    const employee = await platformEmployeesService.updateEmployee(parsed);

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_EMPLOYEE_UPDATED",
      entityType: "PlatformEmployee",
      entityId: employee.id,
      details: {
        employeeCode: employee.employeeCode,
        department: employee.department,
        status: employee.status,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "employees:delete", {
      allowedRoles: ["SUPER_ADMIN"],
    });
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: "Missing employee id." } },
        { status: 400 },
      );
    }

    await platformEmployeesService.deleteEmployee(id);

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_EMPLOYEE_DELETED",
      entityType: "PlatformEmployee",
      entityId: id,
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
