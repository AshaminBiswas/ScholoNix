import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as NB_GET,
  POST as NB_POST,
} from "@/app/api/school/notice-board/route";
import { POST as NB_UPLOAD } from "@/app/api/school/notice-board/upload/route";
import { GET as NB_ASSET } from "@/app/api/school/notice-board/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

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
      name: `Notice School ${unique}`,
      slug: `nb-${unique.toLowerCase()}`,
      code: `NB-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `nb-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: `nb-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `nb-stu-${unique.toLowerCase()}@scholonix.example`;
  const studentPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Aarav Student ${tag}`,
    email: studentEmail,
    phone: studentPhone,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Aarav Student ${tag}`,
      admissionNumber: `ADM-NB-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-04-12",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `nb-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  return { school, adminCookie, teacherCookie, studentCookie };
}

describe("Notice Board API — RBAC, Attachments, Read/Unread, Tabs & Isolation", () => {
  it("enforces auth, admin-only publish/upload, tenant-scoped preview/download, read/unread toggle & tabs", async () => {
    const tA = await seedTenant("A");
    const tB = await seedTenant("B");

    // 1. Unauth -> 401
    expect((await NB_GET(makeReq("http://localhost:3000/api/school/notice-board"))).status).toBe(401);

    // 2. Teacher cannot create notice -> 403
    const teacherCreate = await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_NOTICE",
          title: "Unauthorized Teacher Notice",
          body: "Admin-published notices are read-only for teachers.",
          publishDate: "2026-12-22",
        },
      }),
    );
    expect(teacherCreate.status).toBe(403);

    // 3. Admin uploads attachment -> 201 and tenant-scoped storageKey
    const form = new FormData();
    form.append(
      "file",
      new File([Buffer.from("Annual exam timetable.\n", "utf8")], "exam-schedule.txt", {
        type: "text/plain",
      }),
    );
    const teacherUpload = await NB_UPLOAD(
      makeReq("http://localhost:3000/api/school/notice-board/upload", {
        method: "POST",
        cookie: tA.teacherCookie,
        formData: form,
      }),
    );
    expect(teacherUpload.status).toBe(403);

    const adminUpload = await NB_UPLOAD(
      makeReq("http://localhost:3000/api/school/notice-board/upload", {
        method: "POST",
        cookie: tA.adminCookie,
        formData: form,
      }),
    );
    expect(adminUpload.status).toBe(201);
    const uploadJson = (await adminUpload.json()) as {
      asset: { storageKey: string; storageProvider: string; previewUrl: string; fileName: string; mimeType: string; sizeKb: number };
    };
    expect(uploadJson.asset.storageKey.startsWith(`${tA.school.id}/notice-board/`)).toBe(true);

    // 4. Cross-tenant asset read -> 403; teacher/student inline preview & download -> 200 + nosniff
    const crossRead = await NB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/notice-board/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossRead.status).toBe(403);

    const previewRes = await NB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/notice-board/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(previewRes.headers.get("content-disposition")).toContain("inline");

    const downloadRes = await NB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/notice-board/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}&download=1`,
        { cookie: tA.studentCookie },
      ),
    );
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("content-disposition")).toContain("attachment");

    // 5. Admin publishes notice -> visible to Teacher & Student
    const createdRes = await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.adminCookie,
        body: {
          action: "CREATE_NOTICE",
          title: "Annual Examination Schedule",
          body: "Timetable for Classes VI to X is now published.",
          category: "EXAM",
          priority: "IMPORTANT",
          targetScope: "WHOLE_SCHOOL",
          audienceRoles: ["ALL"],
          publishDate: "2026-12-22",
          expiryDate: "2026-12-25",
          attachments: [
            {
              name: uploadJson.asset.fileName,
              fileUrl: uploadJson.asset.previewUrl,
              mimeType: uploadJson.asset.mimeType,
              sizeKb: uploadJson.asset.sizeKb,
            },
          ],
        },
      }),
    );
    expect(createdRes.status).toBe(201);
    const createdJson = (await createdRes.json()) as { notice: { id: string } };
    const noticeId = createdJson.notice.id;

    const teacherWs1 = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=all", { cookie: tA.teacherCookie }))
    ).json()) as {
      stats: { total: number; unreadCount: number; expiringSoon: number };
      notices: Array<{ id: string; isReadByMe: boolean; attachments: Array<{ previewUrl: string | null }> }>;
    };
    expect(teacherWs1.stats.total).toBeGreaterThanOrEqual(1);
    expect(teacherWs1.notices.some((n) => n.id === noticeId)).toBe(true);
    expect(teacherWs1.notices.find((n) => n.id === noticeId)?.attachments[0]?.previewUrl).toContain(
      "/api/school/notice-board/asset",
    );

    const studentWs = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=all", { cookie: tA.studentCookie }))
    ).json()) as { notices: Array<{ id: string }> };
    expect(studentWs.notices.some((n) => n.id === noticeId)).toBe(true);

    // 6. Teacher marks notice read -> unread toggle works cleanly
    await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "MARK_READ", noticeId },
      }),
    );
    const afterRead = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=all", { cookie: tA.teacherCookie }))
    ).json()) as { notices: Array<{ id: string; isReadByMe: boolean }> };
    expect(afterRead.notices.find((n) => n.id === noticeId)?.isReadByMe).toBe(true);

    await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "MARK_UNREAD", noticeId },
      }),
    );
    const afterUnread = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=all", { cookie: tA.teacherCookie }))
    ).json()) as { notices: Array<{ id: string; isReadByMe: boolean }> };
    expect(afterUnread.notices.find((n) => n.id === noticeId)?.isReadByMe).toBe(false);

    // 7. Important & Archive tabs
    await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "TOGGLE_IMPORTANT", noticeId, important: true },
      }),
    );
    const impWs = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=important", { cookie: tA.teacherCookie }))
    ).json()) as { notices: Array<{ id: string }> };
    expect(impWs.notices.some((n) => n.id === noticeId)).toBe(true);

    await NB_POST(
      makeReq("http://localhost:3000/api/school/notice-board", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "TOGGLE_ARCHIVE", noticeId, archived: true },
      }),
    );
    const archWs = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=archived", { cookie: tA.teacherCookie }))
    ).json()) as { notices: Array<{ id: string }> };
    expect(archWs.notices.some((n) => n.id === noticeId)).toBe(true);

    const allAfterArch = (await (
      await NB_GET(makeReq("http://localhost:3000/api/school/notice-board?tab=all", { cookie: tA.teacherCookie }))
    ).json()) as { notices: Array<{ id: string }> };
    expect(allAfterArch.notices.some((n) => n.id === noticeId)).toBe(false);
  });
});
