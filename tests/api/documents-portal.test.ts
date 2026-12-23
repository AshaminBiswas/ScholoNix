import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as DOCS_GET,
  POST as DOCS_POST,
} from "@/app/api/school/documents-portal/route";
import { POST as DOCS_UPLOAD } from "@/app/api/school/documents-portal/upload/route";
import { GET as DOCS_ASSET } from "@/app/api/school/documents-portal/asset/route";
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
      name: `Docs School ${unique}`,
      slug: `docs-${unique.toLowerCase()}`,
      code: `DC-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `dc-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Ananya ${tag}`,
    email: `dc-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `dc-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `dc-p-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `dc-d-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as never,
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
    parentCookie: await cookieFor(parentUser),
    driverCookie: await cookieFor(driverUser),
  };
}

describe("Documents Portal API — RBAC, Storage, Audience & Tenant Isolation", () => {
  it("enforces read-only access for teachers/students/parents, denies drivers, and isolates tenants", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    // 1. Unauthenticated -> 401
    expect(
      (await DOCS_GET(makeReq("http://localhost:3000/api/school/documents-portal"))).status,
    ).toBe(401);

    // 2. Driver -> 403
    expect(
      (
        await DOCS_GET(
          makeReq("http://localhost:3000/api/school/documents-portal", { cookie: a.driverCookie }),
        )
      ).status,
    ).toBe(403);

    // 3. Admin creates folder & uploads shared PDF
    const folderRes = await DOCS_POST(
      makeReq("http://localhost:3000/api/school/documents-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: { action: "CREATE_FOLDER", name: "Annual Reports", iconKey: "assignment", tone: "lavender" },
      }),
    );
    expect(folderRes.status).toBe(200);
    const folderId = (await folderRes.json()).folder.id;

    const pdfBytes = Buffer.from("%PDF-1.4\n% ScholoNix Test PDF\n");
    const upForm = new FormData();
    upForm.append("folderId", folderId);
    upForm.append("name", "Academic Calendar 2026-27.pdf");
    upForm.append("shared", "true");
    upForm.append("permission", "Download");
    upForm.append("audienceRoles", "TEACHER,STUDENT,PARENT");
    upForm.append("file", new File([pdfBytes], "calendar.pdf", { type: "application/pdf" }));
    const upRes = await DOCS_UPLOAD(
      makeReq("http://localhost:3000/api/school/documents-portal/upload", {
        method: "POST",
        cookie: a.adminCookie,
        formData: upForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = await upRes.json();
    expect(upJson.asset.storageProvider).toBe("memory");

    // 4. Admin creates a Private doc — must NOT appear to Teachers/Students/Parents
    const privRes = await DOCS_POST(
      makeReq("http://localhost:3000/api/school/documents-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: {
          action: "CREATE_DOCUMENT",
          name: "Confidential Board Minutes.pdf",
          folderId,
          shared: false,
          permission: "Private",
        },
      }),
    );
    expect(privRes.status).toBe(200);

    // 5. Teacher, Student, Parent -> 200 read-only, see only shared doc
    for (const cookie of [a.teacherCookie, a.studentCookie, a.parentCookie]) {
      const r = await DOCS_GET(
        makeReq("http://localhost:3000/api/school/documents-portal", { cookie }),
      );
      expect(r.status).toBe(200);
      const j = await r.json();
      expect(j.canManageDocuments).toBe(false);
      expect(j.documents).toHaveLength(1);
      expect(j.documents[0].name).toBe("Academic Calendar 2026-27.pdf");
    }

    // 6. Teacher, Student, Parent, Driver -> 403 on write & upload
    for (const cookie of [a.teacherCookie, a.studentCookie, a.parentCookie, a.driverCookie]) {
      expect(
        (
          await DOCS_POST(
            makeReq("http://localhost:3000/api/school/documents-portal", {
              method: "POST",
              cookie,
              body: { action: "CREATE_FOLDER", name: "Unauthorized" },
            }),
          )
        ).status,
      ).toBe(403);

      const tForm = new FormData();
      tForm.append("folderId", folderId);
      tForm.append("file", new File([pdfBytes], "unauth.pdf", { type: "application/pdf" }));
      expect(
        (
          await DOCS_UPLOAD(
            makeReq("http://localhost:3000/api/school/documents-portal/upload", {
              method: "POST",
              cookie,
              formData: tForm,
            }),
          )
        ).status,
      ).toBe(403);
    }

    // 7. Teacher can read/download uploaded PDF (200); cross-tenant School B blocked (403)
    const assetUrl = `http://localhost:3000${upJson.asset.previewUrl}`;
    expect((await DOCS_ASSET(makeReq(assetUrl, { cookie: a.teacherCookie }))).status).toBe(200);
    expect((await DOCS_ASSET(makeReq(assetUrl, { cookie: b.adminCookie }))).status).toBe(403);

    // 8. Admin updates (stars) doc -> Teacher sees starred count = 1
    const starRes = await DOCS_POST(
      makeReq("http://localhost:3000/api/school/documents-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: { action: "UPDATE_DOCUMENT", documentId: upJson.document.id, starred: true },
      }),
    );
    expect(starRes.status).toBe(200);

    const starredRes = await DOCS_GET(
      makeReq("http://localhost:3000/api/school/documents-portal?tab=starred", {
        cookie: a.teacherCookie,
      }),
    );
    expect(starredRes.status).toBe(200);
    const starredJson = await starredRes.json();
    expect(starredJson.stats.starred).toBe(1);
    expect(starredJson.documents).toHaveLength(1);

    // 9. School B sees 0 documents (strict tenant isolation)
    const bRes = await DOCS_GET(
      makeReq("http://localhost:3000/api/school/documents-portal", { cookie: b.teacherCookie }),
    );
    expect(bRes.status).toBe(200);
    expect((await bRes.json()).documents).toHaveLength(0);
  });
});
