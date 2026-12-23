import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as SET_GET,
  POST as SET_POST,
} from "@/app/api/school/app-settings/route";
import { POST as SET_UPLOAD } from "@/app/api/school/app-settings/upload/route";
import { GET as SET_ASSET } from "@/app/api/school/app-settings/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

function makeReq(
  url: string,
  options: { method?: string; cookie?: string; body?: unknown; formData?: FormData } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.formData
      ? options.formData
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });
}

async function seedTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Settings School ${unique}`,
      slug: `set-${unique.toLowerCase()}`,
      code: `ST-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `st-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Ananya ${tag}`,
    email: `st-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `st-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieFor = async (u: typeof admin | typeof teacherUser) => {
    const s = await sessionService.createSession({ ...(u as typeof admin), school });
    return `${getSessionCookieName()}=${s.token}`;
  };

  return {
    school,
    adminCookie: await cookieFor(admin),
    teacherCookie: await cookieFor(teacherUser),
    studentCookie: await cookieFor(studentUser),
  };
}

describe("App Settings API — Preferences, Security, Storage & Isolation", () => {
  it("persists self-scoped settings, enforces password rules, stores avatars, and isolates users/tenants", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    // 1. Unauthenticated -> 401
    expect(
      (await SET_GET(makeReq("http://localhost:3000/api/school/app-settings"))).status,
    ).toBe(401);

    // 2. Teacher updates preferences, notifications, 2FA, device revoke, cache, rating
    const pRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          action: "UPDATE_PREFERENCES",
          theme: "dark",
          language: "hi",
          textSize: "large",
          autoDownload: false,
        },
      }),
    );
    expect(pRes.status).toBe(200);
    const pJson = await pRes.json();
    expect(pJson.preferences.theme).toBe("dark");
    expect(pJson.preferences.language).toBe("hi");
    expect(pJson.preferences.textSize).toBe("large");
    expect(pJson.preferences.autoDownload).toBe(false);

    const nRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "UPDATE_NOTIFICATIONS", push: false, exams: false },
      }),
    );
    expect((await nRes.json()).notifications.push).toBe(false);

    const tfaRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "UPDATE_2FA", enabled: true, method: "Authenticator App" },
      }),
    );
    expect((await tfaRes.json()).security.twoFactorEnabled).toBe(true);

    const revRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "REVOKE_DEVICE", deviceId: "dev_web" },
      }),
    );
    expect((await revRes.json()).security.devices.some((d: { id: string }) => d.id === "dev_web")).toBe(false);

    const cacheRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "CLEAR_CACHE" },
      }),
    );
    expect((await cacheRes.json()).preferences.cacheSizeMb).toBe(0);

    const rateRes = await SET_POST(
      makeReq("http://localhost:3000/api/school/app-settings", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "SUBMIT_RATING", rating: 5, feedback: "Smooth experience!" },
      }),
    );
    expect((await rateRes.json()).about.lastRating.rating).toBe(5);

    // 3. Password change validates strength
    expect(
      (
        await SET_POST(
          makeReq("http://localhost:3000/api/school/app-settings", {
            method: "POST",
            cookie: a.teacherCookie,
            body: {
              action: "CHANGE_PASSWORD",
              currentPassword: "old-password",
              newPassword: "weak",
            },
          }),
        )
      ).status,
    ).toBe(400);

    // 4. Student settings remain isolated from Teacher's changes
    const sJson = await (
      await SET_GET(
        makeReq("http://localhost:3000/api/school/app-settings", { cookie: a.studentCookie }),
      )
    ).json();
    expect(sJson.preferences.theme).toBe("system");
    expect(sJson.preferences.language).toBe("en");
    expect(sJson.security.twoFactorEnabled).toBe(false);

    // 5. Avatar upload via pluggable storage; School B cross-tenant blocked (403)
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const form = new FormData();
    form.append("file", new File([pngBytes], "avatar.png", { type: "image/png" }));
    const upRes = await SET_UPLOAD(
      makeReq("http://localhost:3000/api/school/app-settings/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: form,
      }),
    );
    expect(upRes.status).toBe(201);
    const asset = (await upRes.json()).asset;
    expect(asset.storageProvider).toBe("memory");

    const assetUrl = `http://localhost:3000${asset.previewUrl}`;
    expect((await SET_ASSET(makeReq(assetUrl, { cookie: a.teacherCookie }))).status).toBe(200);
    expect((await SET_ASSET(makeReq(assetUrl, { cookie: b.adminCookie }))).status).toBe(403);
  });
});
