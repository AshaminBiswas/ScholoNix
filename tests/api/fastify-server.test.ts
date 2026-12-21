import { randomBytes } from "node:crypto";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyApp } from "../../apps/api/src/app";
import { nextRouteFileToFastifyPath } from "../../apps/api/src/routes/legacy-next-adapter";
import { authRepository } from "@/server/auth/auth-repository";
import { sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

describe("ScholoNix Fastify API Server", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildFastifyApp({
      logger: false,
      mountLegacyNextRoutes: true,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("maps Next.js dynamic route file paths to Fastify route patterns", () => {
    const apiRoot = path.resolve(process.cwd(), "src/app/api");
    expect(
      nextRouteFileToFastifyPath(
        apiRoot,
        path.join(apiRoot, "school", "exams", "[examId]", "publish", "route.ts"),
      ),
    ).toBe("/api/school/exams/:examId/publish");
    expect(
      nextRouteFileToFastifyPath(
        apiRoot,
        path.join(apiRoot, "mobile", "fees", "orders", "[orderId]", "confirm-utr", "route.ts"),
      ),
    ).toBe("/api/mobile/fees/orders/:orderId/confirm-utr");
    expect(
      nextRouteFileToFastifyPath(
        apiRoot,
        path.join(apiRoot, "docs", "[...slug]", "route.ts"),
      ),
    ).toBe("/api/docs/*");
  });

  it("serves native /api/health with request-id and surface headers", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/health",
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.headers["x-scholonix-surface"]).toBeTruthy();
    const body = res.json<{ status: string; service: string }>();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("scholonix-fastify-api");
  });

  it("enforces strict CORS allowlist on preflight requests", async () => {
    const allowed = await app.inject({
      method: "OPTIONS",
      url: "/api/school/exam-submissions",
      headers: {
        origin: "http://localhost:8081",
        "access-control-request-method": "GET",
      },
    });
    expect(allowed.statusCode).toBe(204);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:8081");

    const blocked = await app.inject({
      method: "OPTIONS",
      url: "/api/school/exam-evaluation",
      headers: {
        origin: "https://evil.example.com",
        "access-control-request-method": "GET",
      },
    });
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("enforces authentication on native Fastify endpoints", async () => {
    const [meRes, subRes, evalRes] = await Promise.all([
      app.inject({ method: "GET", url: "/api/mobile/auth/me" }),
      app.inject({ method: "GET", url: "/api/school/exam-submissions" }),
      app.inject({ method: "GET", url: "/api/school/exam-evaluation" }),
    ]);

    expect(meRes.statusCode).toBe(401);
    expect(subRes.statusCode).toBe(401);
    expect(evalRes.statusCode).toBe(401);
  });

  it("adapts legacy Next.js route handlers and returns 405 for unsupported methods", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mobile/auth",
    });

    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toContain("POST");
  });

  it("authenticates native and adapted routes end-to-end via Fastify inject", async () => {
    const unique = `fastify-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral randomized test credential
    const password = ["Fast", randomBytes(8).toString("hex"), "9!"].join("");
    const passwordHash = await hashPassword(password);

    const { school, user } = await authRepository.createUserWithSchool({
      school: {
        name: `Fastify Verify School ${unique}`,
        slug: `fv-school-${unique.toLowerCase()}`,
        code: `FV-${randomBytes(2).toString("hex").toUpperCase()}`,
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Delhi",
        state: "Delhi",
        pinCode: "110001",
        country: "India",
        plan: "ENTERPRISE",
        planCode: "enterprise",
      },
      user: {
        name: "Fastify Admin",
        email: `fastify-admin-${unique.toLowerCase()}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const adminSess = await sessionService.createSession({ ...user, school });

    const authHeaders = {
      authorization: `Bearer ${adminSess.token}`,
    };

    const [meRes, subRes, evalRes, teachersRes] = await Promise.all([
      app.inject({ method: "GET", url: "/api/mobile/auth/me", headers: authHeaders }),
      app.inject({ method: "GET", url: "/api/school/exam-submissions", headers: authHeaders }),
      app.inject({ method: "GET", url: "/api/school/exam-evaluation", headers: authHeaders }),
      app.inject({ method: "GET", url: "/api/school/teachers", headers: authHeaders }),
    ]);

    expect(meRes.statusCode).toBe(200);
    expect(meRes.json<{ school: { slug: string } }>().school.slug).toBe(school.slug);

    expect(subRes.statusCode).toBe(200);
    expect(subRes.json<{ success: boolean }>().success).toBe(true);

    expect(evalRes.statusCode).toBe(200);
    expect(evalRes.json<{ success: boolean }>().success).toBe(true);

    expect(teachersRes.statusCode).toBe(200);
    expect(teachersRes.json<{ success: boolean }>().success).toBe(true);
  });
});
