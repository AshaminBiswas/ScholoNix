import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as EV_GET,
  PATCH as EV_PATCH,
  POST as EV_POST,
} from "@/app/api/school/calendar-events/route";
import { POST as EV_UPLOAD } from "@/app/api/school/calendar-events/upload/route";
import { GET as EV_ASSET } from "@/app/api/school/calendar-events/asset/route";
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
      name: `Calendar Events School ${unique}`,
      slug: `ce-${unique.toLowerCase()}`,
      code: `CE-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `ce-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: `ce-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `ce-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `ce-p-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `ce-d-${unique.toLowerCase()}@scholonix.example`,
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
    adminCookie: await makeCookie(admin.id),
    teacherCookie: await makeCookie(teacherUser.id),
    studentCookie: await makeCookie(studentUser.id),
    parentCookie: await makeCookie(parentUser.id),
    driverCookie: await makeCookie(driverUser.id),
  };
}

describe("Calendar & Events API (Teacher RW, Student/Parent/Driver Read-Only)", () => {
  it("allows teacher create/update with attachments, enforces read-only for student/parent/driver, filters & isolates tenants", async () => {
    const a = await seedTenant("A");
    const b = await seedTenant("B");

    // 1. Read-only roles CANNOT upload attachments or create/update events -> 403
    for (const roCookie of [a.studentCookie, a.parentCookie, a.driverCookie]) {
      const postDenied = await EV_POST(
        makeReq("http://localhost:3000/api/school/calendar-events", {
          method: "POST",
          cookie: roCookie,
          body: {
            title: "Unauthorized Event",
            categoryName: "Academic",
            startDate: "2027-01-22",
            endDate: "2027-01-22",
          },
        }),
      );
      expect(postDenied.status).toBe(403);

      const form = new FormData();
      form.append("file", new Blob([Buffer.from("hi")], { type: "text/plain" }), "note.txt");
      const upDenied = await EV_UPLOAD(
        makeReq("http://localhost:3000/api/school/calendar-events/upload", {
          method: "POST",
          cookie: roCookie,
          formData: form,
        }),
      );
      expect(upDenied.status).toBe(403);
    }

    // 2. Teacher uploads PDF attachment -> 201
    const upForm = new FormData();
    upForm.append(
      "file",
      new Blob([Buffer.from("%PDF-1.4\n% Roster\n")], { type: "application/pdf" }),
      "invigilation-roster.pdf",
    );
    const upRes = await EV_UPLOAD(
      makeReq("http://localhost:3000/api/school/calendar-events/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: upForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = await upRes.json();
    expect(upJson.asset.storageProvider).toBe("memory");

    // 3. Teacher creates event with attachment -> 201
    const createRes = await EV_POST(
      makeReq("http://localhost:3000/api/school/calendar-events", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          title: "Unit Test – Mathematics",
          description: "Term II Unit Test covering Quadratic Equations.",
          categoryName: "Academic",
          status: "UPCOMING",
          startDate: "2027-01-22",
          endDate: "2027-01-22",
          startTime: "09:00",
          endTime: "11:00",
          isAllDay: false,
          venueName: "Academic Block B",
          organizerName: "Examination Cell",
          classScope: "Class IX & X",
          attachments: [
            {
              id: upJson.asset.id,
              fileName: upJson.asset.fileName,
              mimeType: upJson.asset.mimeType,
              fileSizeBytes: upJson.asset.fileSizeBytes,
              storageKey: upJson.asset.storageKey,
              storageProvider: upJson.asset.storageProvider,
            },
          ],
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const eventId: string = createdJson.event.id;
    expect(createdJson.event.attachments).toHaveLength(1);

    // 4. Teacher updates event -> 200
    const patchRes = await EV_PATCH(
      makeReq("http://localhost:3000/api/school/calendar-events", {
        method: "PATCH",
        cookie: a.teacherCookie,
        body: {
          id: eventId,
          title: "Unit Test – Mathematics (Updated)",
          description: "Room shifted to Block C.",
          categoryName: "Examination",
          status: "UPCOMING",
          startDate: "2027-01-22",
          endDate: "2027-01-22",
          startTime: "09:30",
          endTime: "11:30",
          isAllDay: false,
          venueName: "Academic Block C",
        },
      }),
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.event.title).toContain("Updated");
    expect(patchJson.event.categoryKey).toBe("examination");

    // 5. Read-only roles CANNOT PATCH -> 403
    const patchDenied = await EV_PATCH(
      makeReq("http://localhost:3000/api/school/calendar-events", {
        method: "PATCH",
        cookie: a.driverCookie,
        body: {
          id: eventId,
          title: "Driver edit blocked",
          categoryName: "Academic",
          startDate: "2027-01-22",
          endDate: "2027-01-22",
        },
      }),
    );
    expect(patchDenied.status).toBe(403);

    // 6. Student, Parent, and Driver can READ workspace (canWrite: false) and preview attachment (200)
    for (const roCookie of [a.studentCookie, a.parentCookie, a.driverCookie]) {
      const readRes = await EV_GET(
        makeReq(
          "http://localhost:3000/api/school/calendar-events?status=upcoming&category=examination&search=Mathematics&page=1&pageSize=5",
          { cookie: roCookie },
        ),
      );
      expect(readRes.status).toBe(200);
      const readJson = await readRes.json();
      expect(readJson.canWrite).toBe(false);
      expect(readJson.allFilteredEvents).toHaveLength(1);

      const assetRes = await EV_ASSET(
        makeReq(`http://localhost:3000${createdJson.event.attachments[0].previewUrl}`, {
          cookie: roCookie,
        }),
      );
      expect(assetRes.status).toBe(200);
    }

    // 7. Cross-tenant isolation: School B cannot see School A event or read its attachment
    const bRead = await EV_GET(
      makeReq("http://localhost:3000/api/school/calendar-events?search=Mathematics", {
        cookie: b.teacherCookie,
      }),
    );
    expect(bRead.status).toBe(200);
    const bJson = await bRead.json();
    expect(bJson.allFilteredEvents).toHaveLength(0);

    const bAsset = await EV_ASSET(
      makeReq(`http://localhost:3000${createdJson.event.attachments[0].previewUrl}`, {
        cookie: b.teacherCookie,
      }),
    );
    expect(bAsset.status).toBe(403);
  });
});
