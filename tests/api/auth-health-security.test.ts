import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import { GET as readinessGet } from "@/app/api/health/readiness/route";
import { POST as reminderPost } from "@/app/api/school/admissions/reminders/route";
import {
  DELETE as reminderDelete,
  PATCH as reminderPatch,
} from "@/app/api/school/admissions/reminders/[reminderId]/route";
import { GET as staffExportGet } from "@/app/api/school/staff/export/route";
import { AuthorizationError, ServiceUnavailableError, ValidationError } from "@/lib/errors";
import { middleware } from "@/middleware";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import * as dbHealth from "@/server/database/health";
import * as redisHealth from "@/server/integrations/redis/health";
import {
  admissionsDocumentStorage,
  assertTenantDocumentStorageKey,
} from "@/server/school/admissions-document-storage";
import { hashPassword } from "@/server/security/crypto";
import { createLocalStorageAdapter } from "@/server/storage/local-adapter";
import { createMemoryStorageAdapter } from "@/server/storage/memory-adapter";
import { createR2StorageAdapter } from "@/server/storage/r2-adapter";
import { resolveStorageProviderName } from "@/server/storage/storage-registry";

async function seedSchoolActor(
  tag: string,
  role: "PRINCIPAL" | "SCHOOL_ADMIN" | "TEACHER" | "STAFF" = "PRINCIPAL",
) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Sec!${randomBytes(8).toString("hex")}9`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Security School ${tag} ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `SEC-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Actor ${tag}`,
      email: `actor.${unique}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  const cookieHeader = `${getSessionCookieName()}=${session.token}`;
  return { school, user, session, cookieHeader };
}

describe("Auth Session, Health Readiness, Middleware, Rate Limit & Storage Security", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces session lookup and full token revocation on POST /api/auth/logout", async () => {
    const unauthRes = await sessionGet(new NextRequest("http://localhost/api/auth/session"));
    expect(unauthRes.status).toBe(401);
    expect(await unauthRes.json()).toEqual({ authenticated: false, user: null });

    const invalidRes = await sessionGet(
      new NextRequest("http://localhost/api/auth/session", {
        headers: { cookie: `${getSessionCookieName()}=invalid.token.value` },
      }),
    );
    expect(invalidRes.status).toBe(401);

    const actor = await seedSchoolActor("sess");
    const validRes = await sessionGet(
      new NextRequest("http://localhost/api/auth/session", {
        headers: { cookie: actor.cookieHeader },
      }),
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.authenticated).toBe(true);
    expect(validJson.user.id).toBe(actor.user.id);
    expect(validJson.school.id).toBe(actor.school.id);
    expect(validJson.school.slug).toBe(actor.school.slug);

    const logoutRes = await logoutPost(
      new NextRequest("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { cookie: actor.cookieHeader },
      }),
    );
    expect(logoutRes.status).toBe(200);
    const logoutJson = await logoutRes.json();
    expect(logoutJson.success).toBe(true);
    const setCookie = logoutRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(getSessionCookieName());

    // Reusing revoked session token must fail with 401
    const afterLogoutRes = await sessionGet(
      new NextRequest("http://localhost/api/auth/session", {
        headers: { cookie: actor.cookieHeader },
      }),
    );
    expect(afterLogoutRes.status).toBe(401);
  });

  it("reports readiness 200 only when both database and redis are healthy, and 503 when either fails", async () => {
    vi.spyOn(dbHealth, "checkDatabaseHealth").mockResolvedValueOnce({
      status: "healthy",
      latencyMs: 3,
    });
    vi.spyOn(redisHealth, "checkRedisHealth").mockResolvedValueOnce({
      status: "healthy",
      latencyMs: 2,
      provider: "ioredis",
    });

    const readyRes = await readinessGet();
    expect(readyRes.status).toBe(200);
    const readyJson = await readyRes.json();
    expect(readyJson.status).toBe("ready");
    expect(readyJson.checks.database.status).toBe("healthy");
    expect(readyJson.checks.redis.status).toBe("healthy");

    vi.spyOn(dbHealth, "checkDatabaseHealth").mockResolvedValueOnce({
      status: "unhealthy",
      latencyMs: 12,
      error: "Connection refused",
    });
    vi.spyOn(redisHealth, "checkRedisHealth").mockResolvedValueOnce({
      status: "healthy",
      latencyMs: 2,
      provider: "ioredis",
    });

    const degradedDbRes = await readinessGet();
    expect(degradedDbRes.status).toBe(503);
    const degradedDbJson = await degradedDbRes.json();
    expect(degradedDbJson.status).toBe("degraded");

    vi.spyOn(dbHealth, "checkDatabaseHealth").mockResolvedValueOnce({
      status: "healthy",
      latencyMs: 4,
    });
    vi.spyOn(redisHealth, "checkRedisHealth").mockResolvedValueOnce({
      status: "unhealthy",
      latencyMs: 5,
      provider: "unconfigured",
      error: "No Redis backend configured",
    });

    const degradedRedisRes = await readinessGet();
    expect(degradedRedisRes.status).toBe(503);
    expect((await degradedRedisRes.json()).status).toBe("degraded");
  });

  it("injects or preserves x-request-id in Next.js middleware without failing without Supabase env", async () => {
    const resGenerated = await middleware(new NextRequest("http://localhost/pricing"));
    expect(resGenerated.status).toBe(200);
    const generatedId = resGenerated.headers.get("x-request-id");
    expect(generatedId).toBeTruthy();
    expect(generatedId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const customReqId = "req-trace-synthetic-9988";
    const resPreserved = await middleware(
      new NextRequest("http://localhost/api/school/staff", {
        headers: { "x-request-id": customReqId },
      }),
    );
    expect(resPreserved.headers.get("x-request-id")).toBe(customReqId);
  });

  it("enforces per-user heavy-bucket rate limiting (429 + Retry-After) without impacting other tenants", async () => {
    const throttledActor = await seedSchoolActor("rl-a", "PRINCIPAL");
    const unaffectedActor = await seedSchoolActor("rl-b", "PRINCIPAL");

    for (let i = 1; i <= 40; i += 1) {
      const res = await staffExportGet(
        new NextRequest(
          `http://localhost/api/school/staff/export?schoolSlug=${throttledActor.school.slug}`,
          { headers: { cookie: throttledActor.cookieHeader } },
        ),
      );
      expect(res.status).toBe(200);
    }

    const blockedRes = await staffExportGet(
      new NextRequest(
        `http://localhost/api/school/staff/export?schoolSlug=${throttledActor.school.slug}`,
        { headers: { cookie: throttledActor.cookieHeader } },
      ),
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("Retry-After")).toBeTruthy();
    expect(blockedRes.headers.get("X-RateLimit-Limit")).toBe("40");
    expect(blockedRes.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(blockedRes.headers.get("X-RateLimit-Reset")).toBeTruthy();

    // Independent tenant/user must remain completely unaffected
    const otherRes = await staffExportGet(
      new NextRequest(
        `http://localhost/api/school/staff/export?schoolSlug=${unaffectedActor.school.slug}`,
        { headers: { cookie: unaffectedActor.cookieHeader } },
      ),
    );
    expect(otherRes.status).toBe(200);
  });

  it("enforces storage adapter isolation, path-traversal guards, magic-byte validation, and size caps", async () => {
    expect(resolveStorageProviderName()).toBe("memory");

    const memory = createMemoryStorageAdapter();
    expect(memory.isConfigured()).toBe(true);
    await memory.putObject({
      storageKey: "school-1/admissions/test.txt",
      buffer: Buffer.from("hello-test"),
      mimeType: "text/plain",
      fileName: "test.txt",
    });
    const retrieved = await memory.getObject("school-1/admissions/test.txt");
    expect(retrieved?.buffer.toString("utf8")).toBe("hello-test");
    await memory.deleteObject("school-1/admissions/test.txt");
    expect(await memory.getObject("school-1/admissions/test.txt")).toBeNull();

    const local = createLocalStorageAdapter();
    await expect(local.getObject("../../etc/passwd")).rejects.toThrow("Invalid local storage key.");

    const r2 = createR2StorageAdapter();
    await expect(
      r2.putObject({
        storageKey: "k",
        buffer: Buffer.from("x"),
        mimeType: "application/pdf",
        fileName: "a.pdf",
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    expect(() =>
      assertTenantDocumentStorageKey("school-A", "school-A/admissions/doc-1.pdf"),
    ).not.toThrow();
    expect(() =>
      assertTenantDocumentStorageKey("school-A", "school-B/admissions/doc-1.pdf"),
    ).toThrow(AuthorizationError);
    expect(() =>
      assertTenantDocumentStorageKey("school-A", "school-A/admissions/../../secret.pdf"),
    ).toThrow(AuthorizationError);

    // Oversized photo > 2MB rejected
    await expect(
      admissionsDocumentStorage.validateAndSaveDocument({
        schoolId: "school-A",
        docType: "student_photo",
        fileName: "big.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.alloc(2 * 1024 * 1024 + 10, 0xff),
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Spoofed MIME claiming PDF with PNG header rejected
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    await expect(
      admissionsDocumentStorage.validateAndSaveDocument({
        schoolId: "school-A",
        docType: "birth_certificate",
        fileName: "fake.pdf",
        mimeType: "application/pdf",
        buffer: pngBytes,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Valid PNG accepted and stored cleanly under tenant prefix
    const saved = await admissionsDocumentStorage.validateAndSaveDocument({
      schoolId: "school-A",
      docType: "student_photo",
      fileName: "photo.png",
      mimeType: "image/png",
      buffer: pngBytes,
    });
    expect(saved.storageKey.startsWith("school-A/admissions/")).toBe(true);
    const readBack = await admissionsDocumentStorage.readDocument("school-A", saved.storageKey);
    expect(readBack.buffer.equals(pngBytes)).toBe(true);
  });

  it("does not fall back to local disk storage in production when provider is auto", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STORAGE_PROVIDER", "auto");
    vi.stubEnv("IMAGEKIT_URL_ENDPOINT", "");
    vi.stubEnv("IMAGEKIT_PRIVATE_KEY", "");
    vi.stubEnv("OBJECT_STORAGE_ENDPOINT", "");
    vi.stubEnv("OBJECT_STORAGE_ACCESS_KEY", "");
    vi.stubEnv("OBJECT_STORAGE_SECRET_KEY", "");
    vi.stubEnv("OBJECT_STORAGE_BUCKET", "");
    try {
      expect(() => resolveStorageProviderName()).toThrow(ServiceUnavailableError);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("supports admissions reminders lifecycle while blocking cross-tenant toggle or deletion", async () => {
    const tenantA = await seedSchoolActor("rem-a", "PRINCIPAL");
    const tenantB = await seedSchoolActor("rem-b", "PRINCIPAL");

    const createRes = await reminderPost(
      new NextRequest(
        `http://localhost/api/school/admissions/reminders?schoolSlug=${tenantA.school.slug}`,
        {
          method: "POST",
          headers: { cookie: tenantA.cookieHeader, "content-type": "application/json" },
          body: JSON.stringify({
            title: "Verify Transfer Certificates for Batch 1",
            dueDate: "2026-12-10",
            priority: "WARNING",
          }),
        },
      ),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const reminderId = createdJson.reminder.id as string;
    expect(reminderId).toBeTruthy();

    // Tenant B cannot toggle or delete Tenant A's reminder
    const crossPatchRes = await reminderPatch(
      new NextRequest(
        `http://localhost/api/school/admissions/reminders/${reminderId}?schoolSlug=${tenantB.school.slug}`,
        {
          method: "PATCH",
          headers: { cookie: tenantB.cookieHeader, "content-type": "application/json" },
          body: JSON.stringify({ isCompleted: true }),
        },
      ),
      { params: Promise.resolve({ reminderId }) },
    );
    expect([403, 404]).toContain(crossPatchRes.status);

    const crossDeleteRes = await reminderDelete(
      new NextRequest(
        `http://localhost/api/school/admissions/reminders/${reminderId}?schoolSlug=${tenantB.school.slug}`,
        {
          method: "DELETE",
          headers: { cookie: tenantB.cookieHeader },
        },
      ),
      { params: Promise.resolve({ reminderId }) },
    );
    expect([403, 404]).toContain(crossDeleteRes.status);

    // Tenant A can complete & delete its own reminder
    const ownPatchRes = await reminderPatch(
      new NextRequest(
        `http://localhost/api/school/admissions/reminders/${reminderId}?schoolSlug=${tenantA.school.slug}`,
        {
          method: "PATCH",
          headers: { cookie: tenantA.cookieHeader, "content-type": "application/json" },
          body: JSON.stringify({ isCompleted: true }),
        },
      ),
      { params: Promise.resolve({ reminderId }) },
    );
    expect(ownPatchRes.status).toBe(200);
    expect((await ownPatchRes.json()).reminder.isCompleted).toBe(true);

    const ownDeleteRes = await reminderDelete(
      new NextRequest(
        `http://localhost/api/school/admissions/reminders/${reminderId}?schoolSlug=${tenantA.school.slug}`,
        {
          method: "DELETE",
          headers: { cookie: tenantA.cookieHeader },
        },
      ),
      { params: Promise.resolve({ reminderId }) },
    );
    expect(ownDeleteRes.status).toBe(200);
    expect((await ownDeleteRes.json()).success).toBe(true);
  });
});
