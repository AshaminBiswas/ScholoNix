import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { resolveRealtimeKitConfig } from "@scholonix/comms-contracts";
import { POST as COMMS_UPLOAD } from "@/app/api/school/comms/uploads/route";
import { POST as SIGNED_URL } from "@/app/api/school/comms/attachments/signed-url/route";
import { GET as HUB_ASSET } from "@/app/api/school/communication-hub/asset/route";
import { getR2StorageConfig } from "@/server/storage/r2-adapter";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedTenantAdmin(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test password
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Signed Asset School ${unique}`,
      slug: `sas-${unique.toLowerCase()}`,
      code: `SA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Teacher ${tag}`,
      email: `sas-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const session = await sessionService.createSession({ ...user, school });
  const cookie = `${getSessionCookieName()}=${session.token}`;
  return { school, user, cookie };
}

describe("Comms config sanitization & signed attachment download URLs", () => {
  const origEp = process.env.OBJECT_STORAGE_ENDPOINT;
  const origRg = process.env.OBJECT_STORAGE_REGION;
  const origBk = process.env.OBJECT_STORAGE_BUCKET;
  const origAk = process.env.OBJECT_STORAGE_ACCESS_KEY;
  const origSk = process.env.OBJECT_STORAGE_SECRET_KEY;

  afterEach(() => {
    if (origEp !== undefined) process.env.OBJECT_STORAGE_ENDPOINT = origEp;
    else delete process.env.OBJECT_STORAGE_ENDPOINT;
    if (origRg !== undefined) process.env.OBJECT_STORAGE_REGION = origRg;
    else delete process.env.OBJECT_STORAGE_REGION;
    if (origBk !== undefined) process.env.OBJECT_STORAGE_BUCKET = origBk;
    else delete process.env.OBJECT_STORAGE_BUCKET;
    if (origAk !== undefined) process.env.OBJECT_STORAGE_ACCESS_KEY = origAk;
    else delete process.env.OBJECT_STORAGE_ACCESS_KEY;
    if (origSk !== undefined) process.env.OBJECT_STORAGE_SECRET_KEY = origSk;
    else delete process.env.OBJECT_STORAGE_SECRET_KEY;
  });

  it("strips stray quotes, spaces, and Bearer prefix in resolveRealtimeKitConfig", () => {
    const cfg = resolveRealtimeKitConfig({
      CF_ACCOUNT_ID: ' "acc123456" ',
      CF_REALTIME_APP_ID: '"app-uuid-1234"',
      CF_API_TOKEN: '"Bearer tok_abc_123"',
      CF_REALTIME_PRESET_HOST: '"group_call_host"',
      CF_REALTIME_PRESET_PARTICIPANT: '"group_call_participant"',
    });
    expect(cfg).toEqual({
      accountId: "acc123456",
      appId: "app-uuid-1234",
      apiToken: "tok_abc_123",
      hostPreset: "group_call_host",
      participantPreset: "group_call_participant",
    });
  });

  it("normalizes R2 endpoint bucket suffix and invalid region display labels", () => {
    process.env.OBJECT_STORAGE_ENDPOINT =
      '"https://abc123.us.r2.cloudflarestorage.com/scholonix-video-audio"';
    process.env.OBJECT_STORAGE_REGION = '"United States (US)"';
    process.env.OBJECT_STORAGE_BUCKET = '"scholonix-video-audio"';
    process.env.OBJECT_STORAGE_ACCESS_KEY = '"ak_test"';
    process.env.OBJECT_STORAGE_SECRET_KEY = '"sk_test"';

    expect(getR2StorageConfig()).toEqual({
      endpoint: "https://abc123.us.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "scholonix-video-audio",
      accessKeyId: "ak_test",
      secretAccessKey: "sk_test",
    });
  });

  it("mints tenant-scoped short-lived download tickets for native apps without leaking cross-tenant files", async () => {
    const tA = await seedTenantAdmin("A");
    const tB = await seedTenantAdmin("B");

    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    const form = new FormData();
    form.append("file", new File([pdfBytes], "homework.pdf", { type: "application/pdf" }));

    const uploadRes = await COMMS_UPLOAD(
      new NextRequest("http://localhost:3000/api/school/comms/uploads", {
        method: "POST",
        headers: { cookie: tA.cookie },
        body: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const { attachment } = (await uploadRes.json()) as {
      attachment: { storageKey: string; storageProvider: string };
    };

    // Unauthenticated mint rejected -> 401
    const unauthMint = await SIGNED_URL(
      new NextRequest("http://localhost:3000/api/school/comms/attachments/signed-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: attachment.storageKey, provider: attachment.storageProvider }),
      }),
    );
    expect(unauthMint.status).toBe(401);

    // Cross-tenant mint rejected -> 403
    const crossMint = await SIGNED_URL(
      new NextRequest("http://localhost:3000/api/school/comms/attachments/signed-url", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tB.cookie },
        body: JSON.stringify({ key: attachment.storageKey, provider: attachment.storageProvider }),
      }),
    );
    expect(crossMint.status).toBe(403);

    // Same-tenant mint succeeds -> 200
    const mintRes = await SIGNED_URL(
      new NextRequest("http://localhost:3000/api/school/comms/attachments/signed-url", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tA.cookie },
        body: JSON.stringify({
          key: attachment.storageKey,
          provider: attachment.storageProvider,
          download: true,
        }),
      }),
    );
    expect(mintRes.status).toBe(200);
    const { url: signedPath } = (await mintRes.json()) as { url: string };

    // Download via signed URL works WITHOUT cookie or Authorization header (native Linking.openURL)
    const dlRes = await HUB_ASSET(new NextRequest(`http://localhost:3000${signedPath}`));
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-disposition")).toContain("attachment;");
    expect(Buffer.from(await dlRes.arrayBuffer()).equals(pdfBytes)).toBe(true);

    // Tampering download flag invalidates ticket -> 403
    const tamperedUrl = new URL(`http://localhost:3000${signedPath}`);
    tamperedUrl.searchParams.delete("download");
    const tamperedRes = await HUB_ASSET(new NextRequest(tamperedUrl.toString()));
    expect(tamperedRes.status).toBe(403);
  });
});
