import Fastify, { type FastifyInstance } from "fastify";
import { registerCorsAndSurfacePlugin } from "./plugins/cors-and-surface";
import { registerHealthRoutes } from "./routes/health";
import { registerMobileAuthMeRoutes } from "./routes/mobile-auth-me";
import { registerExamSubmissionRoutes } from "./routes/exam-submissions";
import { registerExamEvaluationRoutes } from "./routes/exam-evaluation";
import { registerAdaptedNextRoutes } from "./routes/legacy-next-adapter";

export const NATIVE_FASTIFY_ROUTES: ReadonlySet<string> = new Set([
  "/",
  "/api/health",
  "/api/health/readiness",
  "/api/mobile/auth/me",
  "/api/school/exam-submissions",
  "/api/school/exam-submissions/export",
  "/api/school/exam-evaluation",
  "/api/school/exam-evaluation/export",
]);

export interface BuildFastifyAppOptions {
  logger?: boolean;
  mountLegacyNextRoutes?: boolean;
}

export async function buildFastifyApp(
  options: BuildFastifyAppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? process.env.NODE_ENV !== "test",
    trustProxy: true,
    bodyLimit: 25 * 1024 * 1024,
  });

  await registerCorsAndSurfacePlugin(app);
  await registerHealthRoutes(app);
  await registerMobileAuthMeRoutes(app);
  await registerExamSubmissionRoutes(app);
  await registerExamEvaluationRoutes(app);

  if (options.mountLegacyNextRoutes !== false) {
    const { mountedCount } = await registerAdaptedNextRoutes(app, {
      skipPaths: NATIVE_FASTIFY_ROUTES,
    });
    app.log.info(
      { nativeRoutes: NATIVE_FASTIFY_ROUTES.size, adaptedRouteFiles: mountedCount },
      "Fastify API routes registered",
    );
  }

  return app;
}
