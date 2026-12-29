import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { toInlineCommsMediaUrl } from "@scholonix/comms-contracts";
import { POST as COMMS_UPLOAD } from "@/app/api/school/comms/uploads/route";
import { GET as HUB_ASSET } from "@/app/api/school/communication-hub/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

function makeReq(
  url: string,
  options: {
    method?: string;
    cookie?: string;
    range?: string;
    formData?: FormData;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.range) headers.set("range", options.range);
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.formData,
  });
}

async function seedTenantAdmin(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test password
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Range Audio School ${unique}`,
      slug: `rng-${unique.toLowerCase()}`,
      code: `RA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${tag}`,
      email: `rng-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const session = await sessionService.createSession({
    ...user,
    school,
  });
  const cookie = `${getSessionCookieName()}=${session.token}`;
  return { school, user, cookie };
}

describe("Comms Voice Note Asset Range Streaming & Tenant Isolation", () => {
  it("streams uploaded voice notes with Accept-Ranges, 206 Partial Content, 416 handling, and tenant isolation", async () => {
    const tA = await seedTenantAdmin("A");
    const tB = await seedTenantAdmin("B");

    const ftypHeader = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
      0x4d, 0x34, 0x41, 0x20, 0x00, 0x00, 0x00, 0x00,
    ]);
    const payloadTail = Buffer.from(Array.from({ length: 48 }, (_, i) => (i + 1) & 0xff));
    const voiceBuffer = Buffer.concat([ftypHeader, payloadTail]);

    const form = new FormData();
    form.append(
      "file",
      new File([voiceBuffer], "voice-note-test.m4a", { type: "audio/mp4" }),
    );

    const uploadRes = await COMMS_UPLOAD(
      makeReq("http://localhost:3000/api/school/comms/uploads", {
        method: "POST",
        cookie: tA.cookie,
        formData: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      messageType: string;
      attachment: { storageKey: string; downloadUrl: string };
    };
    expect(uploadJson.messageType).toBe("AUDIO");
    expect(uploadJson.attachment.storageKey).toContain("/communication/message/");
    expect(uploadJson.attachment.downloadUrl).toContain("download=1");

    const inlineUrl = `http://localhost:3000${toInlineCommsMediaUrl(uploadJson.attachment.downloadUrl)}`;
    expect(inlineUrl).not.toContain("download=1");

    // 1. Unauthenticated request blocked -> 401
    const unauthRes = await HUB_ASSET(makeReq(inlineUrl));
    expect(unauthRes.status).toBe(401);

    // 2. Cross-tenant actor blocked -> 403
    const crossRes = await HUB_ASSET(makeReq(inlineUrl, { cookie: tB.cookie }));
    expect(crossRes.status).toBe(403);

    // 3. Full inline response returns 200 + Accept-Ranges + Content-Length + inline disposition
    const fullRes = await HUB_ASSET(makeReq(inlineUrl, { cookie: tA.cookie }));
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get("accept-ranges")).toBe("bytes");
    expect(fullRes.headers.get("content-length")).toBe(String(voiceBuffer.length));
    expect(fullRes.headers.get("content-disposition")).toContain("inline;");
    const fullBody = Buffer.from(await fullRes.arrayBuffer());
    expect(fullBody.equals(voiceBuffer)).toBe(true);

    // 4. Safari / iOS AVPlayer initial probe Range: bytes=0-15 -> 206 Partial Content
    const probeRes = await HUB_ASSET(
      makeReq(inlineUrl, { cookie: tA.cookie, range: "bytes=0-15" }),
    );
    expect(probeRes.status).toBe(206);
    expect(probeRes.headers.get("accept-ranges")).toBe("bytes");
    expect(probeRes.headers.get("content-range")).toBe(`bytes 0-15/${voiceBuffer.length}`);
    expect(probeRes.headers.get("content-length")).toBe("16");
    const probeBody = Buffer.from(await probeRes.arrayBuffer());
    expect(probeBody.equals(voiceBuffer.subarray(0, 16))).toBe(true);

    // 5. Tail open-ended Range: bytes=48- -> 206 Partial Content
    const tailRes = await HUB_ASSET(
      makeReq(inlineUrl, { cookie: tA.cookie, range: "bytes=48-" }),
    );
    expect(tailRes.status).toBe(206);
    expect(tailRes.headers.get("content-range")).toBe(
      `bytes 48-${voiceBuffer.length - 1}/${voiceBuffer.length}`,
    );
    expect(tailRes.headers.get("content-length")).toBe("16");
    const tailBody = Buffer.from(await tailRes.arrayBuffer());
    expect(tailBody.equals(voiceBuffer.subarray(48))).toBe(true);

    // 6. Out-of-bounds Range -> 416 Range Not Satisfiable
    const oobRes = await HUB_ASSET(
      makeReq(inlineUrl, { cookie: tA.cookie, range: "bytes=999-1200" }),
    );
    expect(oobRes.status).toBe(416);
    expect(oobRes.headers.get("content-range")).toBe(`bytes */${voiceBuffer.length}`);
  });
});
