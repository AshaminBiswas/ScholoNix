import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";
import {
  GET as IP_BLOCKS_GET,
  POST as IP_BLOCKS_POST,
  DELETE as IP_BLOCKS_DELETE,
} from "@/app/api/platform/security/ip-blocks/route";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import {
  blockIp,
  checkAccountThrottle,
  clearAccountAuthFailures,
  getTrustedClientIp,
  isIpBlocked,
  listActiveBlockedIps,
  recordAccountAuthFailure,
  recordSuspiciousIpEvent,
  resetTrafficGuardMemoryForTests,
  unblockIp,
} from "@/server/security/traffic-guard";

function makePlatformSession(role: "SUPER_ADMIN" | "OPERATIONS" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-sec-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Security",
      lastLoginAt: now.toISOString(),
      createdByAdminId: null,
      mustChangePassword: false,
      passwordChangedAt: now.toISOString(),
      emailVerifiedAt: now.toISOString(),
      phoneVerifiedAt: now.toISOString(),
      twoFactorEnabled: true,
      createdAt: now.toISOString(),
    },
  };
}

describe("50k Scale Traffic Guard: Account Throttling, Suspicious IP Blocking & Edge Shield", () => {
  beforeEach(() => {
    resetTrafficGuardMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.TRUSTED_IP_ALLOWLIST;
  });

  it("extracts trusted IP preferring cf-connecting-ip and rejecting spoofed garbage", () => {
    const req1 = new Request("https://www.scholonix.com/api/test", {
      headers: {
        "cf-connecting-ip": "203.0.113.45",
        "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      },
    });
    expect(getTrustedClientIp(req1)).toBe("203.0.113.45");

    const req2 = new Request("https://www.scholonix.com/api/test", {
      headers: {
        "cf-connecting-ip": "not-an-ip!!;DROP TABLE",
        "x-forwarded-for": "198.51.100.99",
      },
    });
    expect(getTrustedClientIp(req2)).toBe("198.51.100.99");
  });

  it("enforces escalating account-based throttling and clears on success", async () => {
    const email = "teacher.demo@scholonix.example";
    for (let i = 0; i < 4; i += 1) {
      const fail = await recordAccountAuthFailure(email);
      expect(fail.locked).toBe(false);
    }
    expect((await checkAccountThrottle(email)).allowed).toBe(true);

    const fifth = await recordAccountAuthFailure(email);
    expect(fifth.locked).toBe(true);
    expect(fifth.retryAfterSeconds).toBe(60);

    const check = await checkAccountThrottle(email);
    expect(check.allowed).toBe(false);
    expect(check.failureCount).toBe(5);

    await clearAccountAuthFailures(email);
    expect((await checkAccountThrottle(email)).allowed).toBe(true);
  });

  it("auto-blocks suspicious IPs on probes, auth brute-force, and rate-limit floods while honoring allowlist", async () => {
    // Allowlisted IP is never auto-blocked
    process.env.TRUSTED_IP_ALLOWLIST = "198.51.100.7";
    expect((await recordSuspiciousIpEvent("198.51.100.7", "SCANNER_PROBE")).blocked).toBe(false);
    expect((await isIpBlocked("198.51.100.7")).blocked).toBe(false);

    // Scanner probe -> instant block
    const probe = await recordSuspiciousIpEvent("203.0.113.10", "SCANNER_PROBE");
    expect(probe.blocked).toBe(true);
    expect((await isIpBlocked("203.0.113.10")).blocked).toBe(true);

    // Auth brute-force threshold -> auto-block after 25 failures
    for (let i = 0; i < 24; i += 1) {
      const r = await recordSuspiciousIpEvent("203.0.113.20", "AUTH_FAILURE");
      expect(r.blocked).toBe(false);
    }
    const brute = await recordSuspiciousIpEvent("203.0.113.20", "AUTH_FAILURE");
    expect(brute.blocked).toBe(true);
    expect((await isIpBlocked("203.0.113.20")).blocked).toBe(true);

    // Rate-limit flood -> auto-block after 40 violations
    for (let i = 0; i < 39; i += 1) {
      expect((await recordSuspiciousIpEvent("203.0.113.30", "RATE_LIMIT_ABUSE")).blocked).toBe(false);
    }
    expect((await recordSuspiciousIpEvent("203.0.113.30", "RATE_LIMIT_ABUSE")).blocked).toBe(true);

    // Unblock restores access immediately
    await unblockIp("203.0.113.10");
    expect((await isIpBlocked("203.0.113.10")).blocked).toBe(false);
    expect(listActiveBlockedIps().length).toBeGreaterThanOrEqual(2);
  });

  it("blocks scanner and traversal paths at Edge middleware with 403", async () => {
    for (const badPath of ["/.env", "/.git/config", "/wp-login.php", "/phpmyadmin", "/api/foo/..%2fetc/passwd"]) {
      const res = await middleware(new NextRequest(`https://www.scholonix.com${badPath}`));
      expect(res.status).toBe(403);
    }
  });

  it("protects Company Admin /api/platform/security/ip-blocks with RBAC", async () => {
    expect((await IP_BLOCKS_GET(new NextRequest("http://localhost/api/platform/security/ip-blocks"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makePlatformSession("SUPPORT_AGENT") as never,
    );
    expect(
      (
        await IP_BLOCKS_POST(
          new NextRequest("http://localhost/api/platform/security/ip-blocks", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ ip: "203.0.113.88", reason: "Abusive bot traffic" }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makePlatformSession("SUPER_ADMIN") as never,
    );
    const created = await IP_BLOCKS_POST(
      new NextRequest("http://localhost/api/platform/security/ip-blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ip: "203.0.113.88", reason: "Manual block", ttlSeconds: 600 }),
      }),
    );
    expect(created.status).toBe(201);
    const listed = await IP_BLOCKS_GET(new NextRequest("http://localhost/api/platform/security/ip-blocks"));
    expect(listed.status).toBe(200);
    const listJson = (await listed.json()) as { data: Array<{ ipMasked: string }> };
    expect(listJson.data.some((d) => d.ipMasked === "203.0.113.xxx")).toBe(true);

    const del = await IP_BLOCKS_DELETE(
      new NextRequest("http://localhost/api/platform/security/ip-blocks", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ipOrHash: "203.0.113.88" }),
      }),
    );
    expect(del.status).toBe(200);
    expect((await isIpBlocked("203.0.113.88")).blocked).toBe(false);

    // Silence unused import lint check by exercising blockIp direct helper
    const direct = await blockIp("203.0.113.90", {
      reason: "Test",
      kind: "MANUAL_BLOCK",
      ttlSeconds: 120,
      manual: true,
    });
    expect(direct.ipMasked).toBe("203.0.113.xxx");
  });
});
