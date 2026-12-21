import type { FastifyInstance } from "fastify";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { examEvaluationService } from "@/server/school/exam-evaluation-service";
import {
  evaluationExportFormatSchema,
  evaluationMutationSchema,
  evaluationQuerySchema,
} from "@/modules/exam-evaluation/schemas";
import { examSubmissionSourceSchema } from "@/modules/exam-submissions/schemas";
import { sendWebResponse, toNextRequest } from "../lib/request-bridge";

export async function registerExamEvaluationRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/school/exam-evaluation", async (request, reply) => {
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
      const parsedQuery = evaluationQuerySchema.parse({
        examId: query.examId,
        examSource: query.examSource,
        search: query.search,
        status: query.status ?? "all",
        result: query.result ?? "all",
        className: query.className,
        sectionName: query.sectionName,
        sortBy: query.sortBy ?? "roll",
        page: query.page ?? "1",
        pageSize: query.pageSize ?? "10",
      });

      const session = await sessionService.getSessionFromRequest(req);
      const data = await examEvaluationService.getWorkspace(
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

  app.post("/api/school/exam-evaluation", async (request, reply) => {
    try {
      const req = toNextRequest(request);
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "write",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) {
        await sendWebResponse(reply, resolved.response);
        return;
      }

      const parsed = evaluationMutationSchema.parse(request.body);
      const session = await sessionService.getSessionFromRequest(req);
      const actor = {
        ...resolved.ctx,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
      };

      if (parsed.action === "SAVE_EVALUATION_DRAFT") {
        const res = await examEvaluationService.saveEvaluation(actor, {
          ...parsed,
          isDraft: true,
        });
        return reply.code(200).send({ success: true, ...res });
      }

      if (parsed.action === "SUBMIT_EVALUATION") {
        const res = await examEvaluationService.saveEvaluation(actor, {
          ...parsed,
          isDraft: false,
        });
        return reply.code(200).send({ success: true, ...res });
      }

      if (parsed.action === "BULK_MARK_REVIEWED") {
        const res = await examEvaluationService.bulkMarkReviewed(actor, parsed);
        return reply.code(200).send({ success: true, ...res });
      }

      const res = await examEvaluationService.publishResults(actor, parsed);
      return reply.code(200).send({ success: true, ...res });
    } catch (error) {
      await sendWebResponse(reply, toErrorResponse(error));
    }
  });

  app.get("/api/school/exam-evaluation/export", async (request, reply) => {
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
      const format = evaluationExportFormatSchema.parse(query.format ?? "excel");
      const examSource = query.examSource
        ? examSubmissionSourceSchema.parse(query.examSource)
        : undefined;
      const examId = query.examId?.trim() || undefined;
      const mode = query.mode?.trim() ?? "download";

      const session = await sessionService.getSessionFromRequest(req);
      const exported = await examEvaluationService.buildExport(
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
