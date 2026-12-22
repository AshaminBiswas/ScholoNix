import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as CIRC_GET,
  POST as CIRC_POST,
} from "@/app/api/school/circulars/route";
import { POST as CIRC_UPLOAD } from "@/app/api/school/circulars/upload/route";
import { GET as CIRC_ASSET } from "@/app/api/school/circulars/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

function makeReq(
  url: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    formData?: FormData;
  } = {},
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
      name: `Circulars School ${unique}`,
      slug: `circ-${unique.toLowerCase()}`,
      code: `CR-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `cr-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: `cr-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Aarav Student ${tag}`,
    email: `cr-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  return { school, teacherCookie, studentCookie };
}

describe("Circulars API — Pagination, Attachments, Acknowledgements, RBAC & Isolation", () => {
  it("enforces auth, student write block, tenant-scoped preview/download, pagination, department filter, ack & cross-tenant delete", async () => {
    const tA = await seedTenant("A");
    const tB = await seedTenant("B");

    // 1. Unauth -> 401
    expect((await CIRC_GET(makeReq("http://localhost:3000/api/school/circulars"))).status).toBe(401);

    // 2. Student cannot create or upload circular -> 403
    expect(
      (
        await CIRC_POST(
          makeReq("http://localhost:3000/api/school/circulars", {
            method: "POST",
            cookie: tA.studentCookie,
            body: {
              action: "CREATE_CIRCULAR",
              circularNumber: "CIR/2027/999",
              title: "Blocked Circular",
              body: "Students cannot publish circulars.",
            },
          }),
        )
      ).status,
    ).toBe(403);

    // 3. Teacher uploads attachment -> 201 and tenant-scoped key
    const form = new FormData();
    form.append(
      "file",
      new File([Buffer.from("Term II Fee Schedule.\n", "utf8")], "fee-schedule.txt", {
        type: "text/plain",
      }),
    );
    const upRes = await CIRC_UPLOAD(
      makeReq("http://localhost:3000/api/school/circulars/upload", {
        method: "POST",
        cookie: tA.teacherCookie,
        formData: form,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as {
      asset: {
        storageKey: string;
        storageProvider: string;
        fileUrl: string;
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
      };
    };
    expect(upJson.asset.storageKey.startsWith(`${tA.school.id}/circulars/`)).toBe(true);

    // 4. Cross-tenant read blocked (403), owner preview (inline) & student download (attachment)
    expect(
      (
        await CIRC_ASSET(
          makeReq(
            `http://localhost:3000/api/school/circulars/asset?key=${encodeURIComponent(upJson.asset.storageKey)}&provider=${encodeURIComponent(upJson.asset.storageProvider)}`,
            { cookie: tB.teacherCookie },
          ),
        )
      ).status,
    ).toBe(403);

    const preview = await CIRC_ASSET(
      makeReq(
        `http://localhost:3000/api/school/circulars/asset?key=${encodeURIComponent(upJson.asset.storageKey)}&provider=${encodeURIComponent(upJson.asset.storageProvider)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(preview.status).toBe(200);
    expect(preview.headers.get("x-content-type-options")).toBe("nosniff");
    expect(preview.headers.get("content-disposition")).toContain("inline");

    // 5. Publish 2 circulars (different departments) -> test department filter & pagination
    const c1 = await CIRC_POST(
      makeReq("http://localhost:3000/api/school/circulars", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_CIRCULAR",
          circularNumber: "CIR/2027/045",
          title: "Fee Submission Update",
          body: "Revised fee submission schedule for Term II.",
          department: "Accounts",
          applicableTo: "All Faculty & Parents",
          pageCount: 3,
          audienceRoles: ["ALL"],
          storageProvider: upJson.asset.storageProvider,
          storageKey: upJson.asset.storageKey,
          fileUrl: upJson.asset.fileUrl,
          fileName: upJson.asset.fileName,
          mimeType: upJson.asset.mimeType,
          fileSizeBytes: upJson.asset.fileSizeBytes,
        },
      }),
    );
    expect(c1.status).toBe(201);
    const c1Id = ((await c1.json()) as { circular: { id: string } }).circular.id;

    const c2 = await CIRC_POST(
      makeReq("http://localhost:3000/api/school/circulars", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_CIRCULAR",
          circularNumber: "CIR/2027/043",
          title: "Transport Route Change",
          body: "Changes in Bus Route No. 3 and 5.",
          department: "Transport",
          applicableTo: "Parents",
          audienceRoles: ["ALL"],
        },
      }),
    );
    expect(c2.status).toBe(201);

    const paged1 = (await (
      await CIRC_GET(
        makeReq("http://localhost:3000/api/school/circulars?page=1&pageSize=1", {
          cookie: tA.studentCookie,
        }),
      )
    ).json()) as {
      stats: { total: number };
      pagination: { total: number; totalPages: number; page: number };
      circulars: Array<{ id: string }>;
    };
    expect(paged1.stats.total).toBe(2);
    expect(paged1.pagination.totalPages).toBe(2);
    expect(paged1.circulars.length).toBe(1);

    const accountsOnly = (await (
      await CIRC_GET(
        makeReq("http://localhost:3000/api/school/circulars?department=Accounts", {
          cookie: tA.teacherCookie,
        }),
      )
    ).json()) as { circulars: Array<{ id: string; department: string }> };
    expect(accountsOnly.circulars.length).toBe(1);
    expect(accountsOnly.circulars[0]?.department).toBe("Accounts");

    // 6. Download increments downloadCount (0 -> 1)
    await CIRC_ASSET(
      makeReq(
        `http://localhost:3000/api/school/circulars/asset?key=${encodeURIComponent(upJson.asset.storageKey)}&provider=${encodeURIComponent(upJson.asset.storageProvider)}&download=1`,
        { cookie: tA.studentCookie },
      ),
    );
    const afterDl = (await (
      await CIRC_GET(
        makeReq("http://localhost:3000/api/school/circulars?department=Accounts", {
          cookie: tA.teacherCookie,
        }),
      )
    ).json()) as { circulars: Array<{ id: string; downloadCount: number }> };
    expect(afterDl.circulars[0]?.downloadCount).toBe(1);

    // 7. Acknowledge circular -> isAcknowledgedByMe === true
    await CIRC_POST(
      makeReq("http://localhost:3000/api/school/circulars", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "ACKNOWLEDGE", circularId: c1Id },
      }),
    );
    const afterAck = (await (
      await CIRC_GET(
        makeReq("http://localhost:3000/api/school/circulars?department=Accounts", {
          cookie: tA.teacherCookie,
        }),
      )
    ).json()) as { circulars: Array<{ isAcknowledgedByMe: boolean; isReadByMe: boolean }> };
    expect(afterAck.circulars[0]?.isAcknowledgedByMe).toBe(true);
    expect(afterAck.circulars[0]?.isReadByMe).toBe(true);

    // 8. Cross-tenant delete -> 404; owner delete -> 200
    expect(
      (
        await CIRC_POST(
          makeReq("http://localhost:3000/api/school/circulars", {
            method: "POST",
            cookie: tB.teacherCookie,
            body: { action: "DELETE_CIRCULAR", circularId: c1Id },
          }),
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await CIRC_POST(
          makeReq("http://localhost:3000/api/school/circulars", {
            method: "POST",
            cookie: tA.teacherCookie,
            body: { action: "DELETE_CIRCULAR", circularId: c1Id },
          }),
        )
      ).status,
    ).toBe(200);
  });
});
