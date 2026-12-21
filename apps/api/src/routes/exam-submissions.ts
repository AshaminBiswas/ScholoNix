import type { FastifyInstance } from "fastify";
import { AuthorizationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { examSubmissionsService } from "@/server/school/exam-submissions-service";
import {
  examSubmissionExportFormatSchema,
  examSubmissionMutationSchema,
  examSubmissionSourceSchema,
  examSubmissionsQuerySchema,
} from "@/modules/exam-submissions/schemas";
import { sendWebResponse, toNextRequest } from "../lib/request-bridge";

export async function registerExamSubmissionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/school/exam-submissions", async (request, reply) => {
    try {
      const req = toNextRequest(request);
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) {
        await sendWebResponse(reply, resolved.response);
        return;
      }

      const query = (request.query ?? {}) as Record<string, string | undefined>;
      const parsedQuery = examSubmissionsQuerySchema.parse({
        examId: query.examId,
        examSource: query.examSource,
        search: query.search,
        status: query.status ?? "all",
        sectionName: query.sectionName,
        dateFilter: query.dateFilter,
        page: query.page ?? "1",
        pageSize: query.pageSize ?? "10",
      });

      const session = await sessionService.getSessionFromRequest(req);
      const data = await examSubmissionsService.getWorkspace(
        {
          ...resolved.ctx,
          email: session?.user.email ?? null,
          phone: session?.user.phone ?? null,
        },
        parsedQuery,
      );

      return reply.code(200).send({ success: true, data });
    } catch (error) {
      await sendWebResponse(reply, toErrorResponse(error));
    }
  });

  app.post("/api/school/exam-submissions", async (request, reply) => {
    try {
      const req = toNextRequest(request);
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "write",
        allowedPortals: ["teacher", "admin", "student"],
      });
      if ("response" in resolved) {
        await sendWebResponse(reply, resolved.response);
        return;
      }

      const parsed = examSubmissionMutationSchema.parse(request.body);
      const session = await sessionService.getSessionFromRequest(req);
      const actor = {
        ...resolved.ctx,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
      };

      const upperRole = actor.role.toUpperCase();
      const isTeacherOrAdmin =
        upperRole === "TEACHER" ||
        upperRole === "SCHOOL_ADMIN" ||
        upperRole === "PRINCIPAL" ||
        upperRole === "ADMIN";

      if (parsed.action === "SUBMIT_STUDENT_EXAM") {
        const result = await examSubmissionsService.submitStudentExamResponse(actor, parsed);
        return reply.code(201).send({ success: true, ...result });
      }

      if (!isTeacherOrAdmin) {
        throw new AuthorizationError(
          "Forbidden: Only Teachers or School Administrators can manage submissions.",
        );
      }

      if (parsed.action === "SEND_REMINDER") {
        const result = await examSubmissionsService.sendReminder(actor, parsed);
        return reply.code(200).send({ success: true, ...result });
      }

      if (parsed.action === "BULK_SEND_REMINDERS") {
        const result = await examSubmissionsService.bulkSendReminders(actor, parsed);
        return reply.code(200).send({ success: true, ...result });
      }

      const result = await examSubmissionsService.updateSubmissionStatus(actor, parsed);
      return reply.code(200).send({ success: true, ...result });
    } catch (error) {
      await sendWebResponse(reply, toErrorResponse(error));
    }
  });

  app.get("/api/school/exam-submissions/export", async (request, reply) => {
    try {
      const req = toNextRequest(request);
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "heavy",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) {
        await sendWebResponse(reply, resolved.response);
        return;
      }

      const query = (request.query ?? {}) as Record<string, string | undefined>;
      const format = examSubmissionExportFormatSchema.parse(query.format ?? "excel");
      const examSource = query.examSource
        ? examSubmissionSourceSchema.parse(query.examSource)
        : undefined;
      const examId = query.examId?.trim() || undefined;
      const mode = query.mode?.trim() ?? "download";

      const session = await sessionService.getSessionFromRequest(req);
      const exported = await examSubmissionsService.buildExport(
        {
          ...resolved.ctx,
          email: session?.user.email ?? null,
          phone: session?.user.phone ?? null,
        },
        { examId, examSource, format },
      );

      if (mode === "json") {
        return reply.code(200).send({ success: true, ...exported });
      }

      reply
        .code(200)
        .header("Content-Type", exported.mimeType)
        .header("Content-Disposition", `attachment; filename="${exported.filename}"`)
        .header("Cache-Control", "no-store");
      return reply.send(Buffer.isBuffer(exported.content) ? exported.content : Buffer.from(exported.content));
    } catch (error) {
      await sendWebResponse(reply, toErrorResponse(error));
    }
  });
}
