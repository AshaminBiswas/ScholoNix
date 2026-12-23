import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  DELETE as DUTY_DELETE,
  GET as DUTY_GET,
  PATCH as DUTY_PATCH,
  POST as DUTY_POST,
} from "@/app/api/school/duty-roster/route";
import { POST as DUTY_UPLOAD } from "@/app/api/school/duty-roster/upload/route";
import { GET as DUTY_ASSET } from "@/app/api/school/duty-roster/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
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
      name: `Duty Roster School ${unique}`,
      slug: `dr-${unique.toLowerCase()}`,
      code: `DR-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `dr-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Ananya ${tag}`,
    email: `dr-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `dr-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `dr-d-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as never,
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const makeCookie = async (userId: string) => {
    const found = await authRepository.findUserById(userId);
    const s = await sessionService.createSession({ ...found!, school });
    return `${cookieName}=${s.token}`;
  };

  return {
    school,
    teacherUser,
    adminCookie: await makeCookie(admin.id),
    teacherCookie: await makeCookie(teacherUser.id),
    studentCookie: await makeCookie(studentUser.id),
    driverCookie: await makeCookie(driverUser.id),
  };
}

describe("Duty Roster API (Teacher Read-Only, Admin RW, Tenant-Isolated)", () => {
  it("enforces admin-only writes, teacher read-only access, student/driver 403, filters, pagination & tenant isolation", async () => {
    const a = await seedTenant("A");
    const b = await seedTenant("B");
    const today = new Date().toISOString().slice(0, 10);

    // 1. Students & Drivers are blocked from reading duty roster -> 403
    for (const deniedCookie of [a.studentCookie, a.driverCookie]) {
      const r = await DUTY_GET(
        makeReq("http://localhost:3000/api/school/duty-roster", { cookie: deniedCookie }),
      );
      expect(r.status).toBe(403);
    }

    // 2. Teacher CANNOT create, update, delete, or upload duty roster -> 403
    expect(
      (
        await DUTY_POST(
          makeReq("http://localhost:3000/api/school/duty-roster", {
            method: "POST",
            cookie: a.teacherCookie,
            body: {
              title: "Blocked",
              teacherName: a.teacherUser.name,
              dutyDate: today,
              startTime: "08:00 AM",
              endTime: "09:00 AM",
              location: "Gate",
            },
          }),
        )
      ).status,
    ).toBe(403);

    const upForm = new FormData();
    upForm.append("file", new Blob([Buffer.from("%PDF-1.4\n% Duty\n")], { type: "application/pdf" }), "roster.pdf");
    expect(
      (
        await DUTY_UPLOAD(
          makeReq("http://localhost:3000/api/school/duty-roster/upload", {
            method: "POST",
            cookie: a.teacherCookie,
            formData: upForm,
          }),
        )
      ).status,
    ).toBe(403);

    // 3. Admin uploads PDF roster attachment -> 201
    const adminForm = new FormData();
    adminForm.append("file", new Blob([Buffer.from("%PDF-1.4\n% Duty\n")], { type: "application/pdf" }), "roster.pdf");
    const upRes = await DUTY_UPLOAD(
      makeReq("http://localhost:3000/api/school/duty-roster/upload", {
        method: "POST",
        cookie: a.adminCookie,
        formData: adminForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = await upRes.json();

    // 4. Admin creates duty assigned to teacher -> 201
    const createRes = await DUTY_POST(
      makeReq("http://localhost:3000/api/school/duty-roster", {
        method: "POST",
        cookie: a.adminCookie,
        body: {
          title: "Campus Supervision",
          category: "Campus Supervision",
          teacherUserId: a.teacherUser.id,
          teacherName: a.teacherUser.name,
          assignedByName: "Principal A",
          dutyDate: today,
          startTime: "09:00 AM",
          endTime: "11:00 AM",
          location: "Main Gate",
          locationDetail: "Main Gate – Entry Security Post 1",
          status: "In Progress",
          instructions: "Monitor student arrival and verify ID cards.",
          storageProvider: upJson.asset.storageProvider,
          storageKey: upJson.asset.storageKey,
          fileName: upJson.asset.fileName,
          mimeType: upJson.asset.mimeType,
          fileSizeBytes: upJson.asset.fileSizeBytes,
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const dutyId: string = createdJson.duty.id;

    // 5. Teacher reads workspace (canManage: false) + sees todayDuty + opens attachment -> 200
    const tRead = await DUTY_GET(
      makeReq("http://localhost:3000/api/school/duty-roster?range=this-week&page=1&pageSize=7", {
        cookie: a.teacherCookie,
      }),
    );
    expect(tRead.status).toBe(200);
    const tJson = await tRead.json();
    expect(tJson.canManage).toBe(false);
    expect(tJson.todayDuties).toHaveLength(1);
    expect(tJson.allDuties).toHaveLength(1);

    const tAsset = await DUTY_ASSET(
      makeReq(`http://localhost:3000${createdJson.duty.attachment.previewUrl}`, {
        cookie: a.teacherCookie,
      }),
    );
    expect(tAsset.status).toBe(200);

    // 6. Teacher CANNOT PATCH or DELETE -> 403
    expect(
      (
        await DUTY_PATCH(
          makeReq("http://localhost:3000/api/school/duty-roster", {
            method: "PATCH",
            cookie: a.teacherCookie,
            body: { id: dutyId, status: "Completed" },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await DUTY_DELETE(
          makeReq(`http://localhost:3000/api/school/duty-roster?id=${dutyId}`, {
            method: "DELETE",
            cookie: a.teacherCookie,
          }),
        )
      ).status,
    ).toBe(403);

    // 7. Admin updates duty status -> 200
    const patchRes = await DUTY_PATCH(
      makeReq("http://localhost:3000/api/school/duty-roster", {
        method: "PATCH",
        cookie: a.adminCookie,
        body: { id: dutyId, status: "Completed" },
      }),
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).duty.status).toBe("Completed");

    // 8. Cross-tenant isolation: School B teacher sees 0 duties & gets 403 on attachment
    const bRead = await DUTY_GET(
      makeReq("http://localhost:3000/api/school/duty-roster", { cookie: b.teacherCookie }),
    );
    expect(bRead.status).toBe(200);
    expect((await bRead.json()).allDuties).toHaveLength(0);

    const bAsset = await DUTY_ASSET(
      makeReq(`http://localhost:3000${createdJson.duty.attachment.previewUrl}`, {
        cookie: b.teacherCookie,
      }),
    );
    expect(bAsset.status).toBe(403);
  });
});
