import { randomBytes } from "crypto";
import { describe, expect, it } from "vitest";
import { resolveHostSurface } from "@/lib/routing/host-surface";
import {
  clearCustomDomainEdgeCache,
  isPotentialCustomDomain,
  resolveCustomDomainSlugEdge,
} from "@/lib/routing/custom-domain-lookup";
import {
  registerCustomDomainMapping,
  removeCustomDomainMapping,
} from "@/server/tenant/custom-domain-registry";
import { generateR2PresignedUrl } from "@/server/storage/r2-adapter";
import { sendWhatsAppNotification } from "@/server/notifications/whatsapp-service";
import {
  getRegionShardDatabaseUrl,
  getRegionShardStatus,
  resolveRegionForCountry,
} from "@/server/database/region-router";

describe("Full Global Wiring (Custom Domain, R2 SigV4, WhatsApp, Multi-Region Sharding)", () => {
  it("resolves customDomain CNAME via Redis/Edge cache and isolates admin surface", async () => {
    clearCustomDomainEdgeCache();
    expect(isPotentialCustomDomain("portal.oakridge.edu.in", "scholonix.com")).toBe(true);
    expect(isPotentialCustomDomain("oakridge.scholonix.com", "scholonix.com")).toBe(false);

    await registerCustomDomainMapping("portal.oakridge.edu.in", "oakridge-public");
    const slug = await resolveCustomDomainSlugEdge("portal.oakridge.edu.in");
    expect(slug).toBe("oakridge-public");

    const loginRoute = resolveHostSurface({
      rawHost: "portal.oakridge.edu.in",
      pathname: "/",
      rootDomain: "scholonix.com",
      customDomainSlug: slug,
    });
    expect(loginRoute.surface).toBe("school");
    expect(loginRoute.schoolSlug).toBe("oakridge-public");
    expect(loginRoute.rewritePath).toBe("/oakridge-public/login");

    const adminBlocked = resolveHostSurface({
      rawHost: "portal.oakridge.edu.in",
      pathname: "/admin",
      rootDomain: "scholonix.com",
      customDomainSlug: slug,
    });
    expect(adminBlocked.blockReason).toBeTruthy();

    await removeCustomDomainMapping("portal.oakridge.edu.in");

    const appSurface = resolveHostSurface({
      rawHost: "app.scholonix.com",
      pathname: "/login",
      rootDomain: "scholonix.com",
      appUrl: "https://app.scholonix.com",
      adminUrl: "https://admin.scholonix.com",
      apiUrl: "https://api.scholonix.com",
    });
    expect(appSurface.surface).toBe("school");
    expect(appSurface.schoolSlug).toBeNull();

    const adminSurface = resolveHostSurface({
      rawHost: "admin.scholonix.com",
      pathname: "/",
      rootDomain: "scholonix.com",
      adminUrl: "https://admin.scholonix.com",
    });
    expect(adminSurface.surface).toBe("admin");
    expect(adminSurface.rewritePath).toBe("/admin");

    const apiSurface = resolveHostSurface({
      rawHost: "api.scholonix.com",
      pathname: "/api/health",
      rootDomain: "scholonix.com",
      apiUrl: "https://api.scholonix.com",
    });
    expect(apiSurface.blockReason).toBeNull();
  });

  it("generates private Cloudflare R2 AWS SigV4 presigned URLs with attachment disposition", () => {
    // gitleaks:allow — ephemeral randomized test key pair for SigV4 unit verification
    const accessKeyId = `AKIA${randomBytes(6).toString("hex").toUpperCase()}`;
    const secretAccessKey = randomBytes(16).toString("hex");

    const signedUrl = generateR2PresignedUrl({
      config: {
        endpoint: "https://account123.r2.cloudflarestorage.com",
        bucket: "scholonix-private-docs",
        accessKeyId,
        secretAccessKey,
        region: "auto",
      },
      storageKey: "schools/tenant-1/tc/student-42.pdf",
      options: {
        expiresInSeconds: 300,
        disposition: "attachment",
        downloadFilename: "transfer-certificate.pdf",
      },
      now: new Date("2026-12-05T10:00:00.000Z"),
    });

    const parsed = new URL(signedUrl);
    expect(parsed.origin).toBe("https://account123.r2.cloudflarestorage.com");
    expect(parsed.pathname).toBe("/scholonix-private-docs/schools/tenant-1/tc/student-42.pdf");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(parsed.searchParams.get("X-Amz-Credential")).toContain(`${accessKeyId}/20261205/auto/s3/aws4_request`);
    expect(parsed.searchParams.get("response-content-disposition")).toBe(
      'attachment; filename="transfer-certificate.pdf"',
    );
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
  });

  it("sends WhatsApp notifications cleanly and rejects invalid recipient numbers", async () => {
    await expect(
      sendWhatsAppNotification({
        schoolId: "00000000-0000-0000-0000-000000000001",
        toPhone: "123",
        bodyText: "Invalid test",
      }),
    ).rejects.toThrow(/Invalid WhatsApp recipient/);

    const result = await sendWhatsAppNotification({
      schoolId: "00000000-0000-0000-0000-000000000001",
      toPhone: "+919876543210",
      templateName: "fee_reminder_v1",
      bodyText: "Fee invoice INV-2026-01 is due.",
      templateParams: ["INV-2026-01", "INR 4,500"],
    });
    expect(result.success).toBe(true);
    expect(result.provider).toBe("simulated");
  });

  it("routes countries and regional shards across IN, US, EU, and ME", () => {
    expect(resolveRegionForCountry("India")).toBe("IN");
    expect(resolveRegionForCountry("United Arab Emirates")).toBe("ME");
    expect(resolveRegionForCountry("Germany")).toBe("EU");
    expect(resolveRegionForCountry("Canada")).toBe("US");

    process.env.DATABASE_URL_EU = "postgresql://eu-user:pass@eu.db.example:5432/scholonix_eu";
    process.env.DATABASE_READ_URL_EU = "postgresql://eu-read:pass@eu-read.db.example:5432/scholonix_eu";

    expect(getRegionShardDatabaseUrl("EU", "write")).toBe(process.env.DATABASE_URL_EU);
    expect(getRegionShardDatabaseUrl("EU", "read")).toBe(process.env.DATABASE_READ_URL_EU);

    const status = getRegionShardStatus();
    const euStatus = status.find((s) => s.region === "EU");
    expect(euStatus?.hasDedicatedWrite).toBe(true);
    expect(euStatus?.hasDedicatedRead).toBe(true);
  });
});
