import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalService } from "@/server/school/portal-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { sessionService } from "@/server/auth/session-service";

import { STUDENT_MARK_STATUSES } from "@/modules/attendance/schemas";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const portalActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_HELPDESK_REQUEST"),
    studentId: z.string().trim().optional().nullable(),
    category: z.enum(["ATTENDANCE", "EXAMS", "FEES", "TIMETABLE", "TRANSPORT", "GENERAL"]),
    subject: z.string().trim().min(3, "Subject must be at least 3 characters.").max(120),
    message: z.string().trim().min(5, "Message must be at least 5 characters.").max(1000),
  }),
  z.object({
    action: z.literal("MARK_NOTIFICATION_READ"),
    notificationId: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_HELPDESK_STATUS"),
    requestId: z.string().trim().min(1),
    status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]),
    replyNote: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("MARK_CLASS_ATTENDANCE"),
    attendanceDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().max(120).optional(),
    correctionReason: z.string().trim().max(400).optional().nullable(),
    entries: z
      .array(
        z.object({
          studentId: z.string().uuid(),
          status: z.enum(STUDENT_MARK_STATUSES),
          remarks: z.string().trim().max(255).optional().nullable(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    action: z.literal("SAVE_EXAM_MARKS"),
    examId: z.string().trim().min(1),
    paperId: z.string().trim().min(1),
    reason: z.string().trim().max(240).optional().nullable(),
    entries: z
      .array(
        z.object({
          studentId: z.string().trim().min(1),
          marksObtained: z.number().finite().min(0).nullable(),
          isAbsent: z.boolean().default(false),
          remarks: z.string().trim().max(240).optional().nullable(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    action: z.literal("SUBMIT_LEAVE_REQUEST"),
    teacherId: z.string().trim().optional().nullable(),
    leaveType: z.enum(["CASUAL", "SICK", "EARNED", "DUTY", "UNPAID"]),
    fromDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    toDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    reason: z.string().trim().min(5, "Please explain the leave reason (min 5 chars).").max(500),
  }),
  z.object({
    action: z.literal("REVIEW_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
    status: z.enum(["APPROVED", "REJECTED"]),
    reviewerNote: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("SUBMIT_STUDENT_LEAVE_REQUEST"),
    studentId: z.string().trim().optional().nullable(),
    leaveType: z.string().trim().min(2).max(60),
    startDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    endDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    reason: z.string().trim().min(5, "Please explain the leave reason (min 5 chars).").max(250),
    attachmentName: z.string().trim().max(180).optional().nullable(),
    attachmentMimeType: z.string().trim().max(120).optional().nullable(),
    attachmentSizeBytes: z.number().int().min(0).max(5 * 1024 * 1024).optional().nullable(),
    attachmentDataUrl: z.string().max(2_500_000).optional().nullable(),
  }),
  z.object({
    action: z.literal("CANCEL_STUDENT_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("REVIEW_STUDENT_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
    status: z.enum(["APPROVED", "REJECTED"]),
    reviewerNote: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("ASSIGN_CLASS_HOMEWORK"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subject: z.string().trim().min(1).max(100),
    title: z.string().trim().min(2).max(240),
    dueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
  z.object({
    action: z.literal("ADD_STUDENT_REMARK"),
    studentId: z.string().uuid(),
    kind: z.enum(["REMARK", "TASK", "ACHIEVEMENT"]).default("REMARK"),
    title: z.string().trim().max(120).optional().nullable(),
    body: z.string().trim().min(3).max(800),
  }),
]);

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();

    if (normalized === "entitlements") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
      });
      if ("response" in resolved) return resolved.response;
      const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(
        resolved.ctx.schoolId,
      );
      return NextResponse.json({ success: true, entitlements });
    }

    if (normalized === "student") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalStudent",
        allowedPortals: ["student", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getStudentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "parent") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalParent",
        allowedPortals: ["parent", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getParentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "teacher") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const teacherId = url.searchParams.get("teacherId");

      const data = await portalService.getTeacherPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        teacherId,
      );
      return NextResponse.json({ success: true, data });
    }

    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Unknown portal '${portal}'.` } },
      { status: 404 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();
    if (normalized !== "student" && normalized !== "parent" && normalized !== "teacher") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Actions not supported for portal '${portal}'.` } },
        { status: 404 },
      );
    }

    const body = await req.json();
    const parsed = portalActionSchema.parse(body);

    const requiredModule =
      normalized === "student"
        ? "portalStudent"
        : normalized === "parent"
          ? "portalParent"
          : "portalTeacher";

    const isAdminOnlyAction =
      parsed.action === "UPDATE_HELPDESK_STATUS" || parsed.action === "REVIEW_LEAVE_REQUEST";
    const isReviewerAction = parsed.action === "REVIEW_STUDENT_LEAVE_REQUEST";

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: isReviewerAction ? undefined : requiredModule,
      allowedPortals: isAdminOnlyAction
        ? ["admin"]
        : isReviewerAction
          ? ["admin", "teacher"]
          : [normalized, "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user?.email ?? null,
      phone: session?.user?.phone ?? null,
    };

    if (parsed.action === "CREATE_HELPDESK_REQUEST") {
      const ticket = await portalService.createHelpdeskRequest(actor, {
        studentId: parsed.studentId,
        category: parsed.category,
        subject: parsed.subject,
        message: parsed.message,
      });
      return NextResponse.json({ success: true, ticket }, { status: 201 });
    }

    if (parsed.action === "UPDATE_HELPDESK_STATUS") {
      const ticket = await portalService.updateHelpdeskStatus(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        replyNote: parsed.replyNote,
      });
      return NextResponse.json({ success: true, ticket });
    }

    if (parsed.action === "MARK_CLASS_ATTENDANCE") {
      const result = await portalService.markTeacherClassAttendance(actor, {
        attendanceDate: parsed.attendanceDate,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        correctionReason: parsed.correctionReason,
        entries: parsed.entries,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "SAVE_EXAM_MARKS") {
      const result = await portalService.saveTeacherExamMarks(actor, {
        examId: parsed.examId,
        paperId: parsed.paperId,
        reason: parsed.reason,
        entries: parsed.entries,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "SUBMIT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.submitTeacherLeaveRequest(actor, {
        teacherId: parsed.teacherId,
        leaveType: parsed.leaveType,
        fromDate: parsed.fromDate,
        toDate: parsed.toDate,
        reason: parsed.reason,
      });
      return NextResponse.json({ success: true, leaveRequest }, { status: 201 });
    }

    if (parsed.action === "REVIEW_LEAVE_REQUEST") {
      const leaveRequest = await portalService.reviewTeacherLeaveRequest(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        reviewerNote: parsed.reviewerNote,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "SUBMIT_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.submitStudentLeaveRequest(actor, {
        studentId: parsed.studentId,
        leaveType: parsed.leaveType,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        reason: parsed.reason,
        attachmentName: parsed.attachmentName,
        attachmentMimeType: parsed.attachmentMimeType,
        attachmentSizeBytes: parsed.attachmentSizeBytes,
        attachmentDataUrl: parsed.attachmentDataUrl,
      });
      return NextResponse.json({ success: true, leaveRequest }, { status: 201 });
    }

    if (parsed.action === "CANCEL_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.cancelStudentLeaveRequest(actor, {
        requestId: parsed.requestId,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "REVIEW_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.reviewStudentLeaveRequest(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        reviewerNote: parsed.reviewerNote,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "ASSIGN_CLASS_HOMEWORK") {
      const homework = await portalService.assignTeacherClassHomework(actor, {
        className: parsed.className,
        sectionName: parsed.sectionName,
        subject: parsed.subject,
        title: parsed.title,
        dueDate: parsed.dueDate,
        remarks: parsed.remarks,
      });
      return NextResponse.json({ success: true, homework }, { status: 201 });
    }

    if (parsed.action === "ADD_STUDENT_REMARK") {
      const remark = await portalService.addTeacherStudentRemark(actor, {
        studentId: parsed.studentId,
        kind: parsed.kind,
        title: parsed.title,
        body: parsed.body,
      });
      return NextResponse.json({ success: true, remark }, { status: 201 });
    }

    await portalService.markNotificationsRead(actor, parsed.notificationId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
