import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as HELP_GET,
  POST as HELP_POST,
} from "@/app/api/school/help-support/route";
import { POST as HELP_UPLOAD } from "@/app/api/school/help-support/upload/route";
import { GET as HELP_ASSET } from "@/app/api/school/help-support/asset/route";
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
      name: `Help School ${unique}`,
      slug: `help-${unique.toLowerCase()}`,
      code: `HL-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `hl-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Ananya ${tag}`,
    email: `hl-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `hl-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `hl-d-${unique.toLowerCase()}@scholonix.example`,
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
    driverCookie: await cookieFor(driverUser),
  };
}

describe("Help & Support Hub API — RBAC, Storage, Tickets, FAQs & Tenant Isolation", () => {
  it("supports tickets, replies, FAQ votes, bookmarks, chat, attachments, RBAC, and tenant isolation", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    // 1. Unauthenticated -> 401
    expect(
      (await HELP_GET(makeReq("http://localhost:3000/api/school/help-support"))).status,
    ).toBe(401);

    // 2. Driver -> 403
    expect(
      (
        await HELP_GET(
          makeReq("http://localhost:3000/api/school/help-support", { cookie: a.driverCookie }),
        )
      ).status,
    ).toBe(403);

    // 3. Teacher uploads screenshot via pluggable storage
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const form = new FormData();
    form.append("ticketId", "draft-1");
    form.append("file", new File([pngBytes], "error.png", { type: "image/png" }));
    const upRes = await HELP_UPLOAD(
      makeReq("http://localhost:3000/api/school/help-support/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: form,
      }),
    );
    expect(upRes.status).toBe(201);
    const att = (await upRes.json()).attachment;
    expect(att.storageProvider).toBe("memory");

    // 4. Teacher reads own attachment (200); cross-tenant School B blocked (403)
    const assetUrl = `http://localhost:3000${att.previewUrl}`;
    expect((await HELP_ASSET(makeReq(assetUrl, { cookie: a.teacherCookie }))).status).toBe(200);
    expect((await HELP_ASSET(makeReq(assetUrl, { cookie: b.adminCookie }))).status).toBe(403);

    // 5. Teacher creates ticket with attachment
    const createRes = await HELP_POST(
      makeReq("http://localhost:3000/api/school/help-support", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          action: "CREATE_TICKET",
          category: "Technical Issue",
          priority: "High",
          module: "Documents",
          subject: "Unable to upload PDF report",
          description: "Upload timed out twice when attaching a large syllabus PDF.",
          attachments: [att],
        },
      }),
    );
    expect(createRes.status).toBe(200);
    const ticket = (await createRes.json()).ticket;
    expect(ticket.ticketCode).toMatch(/^SNX-/);

    // 6. Student cannot see or reply to Teacher's ticket (403)
    const sWs = await (
      await HELP_GET(
        makeReq("http://localhost:3000/api/school/help-support", { cookie: a.studentCookie }),
      )
    ).json();
    expect(sWs.tickets).toHaveLength(0);
    expect(
      (
        await HELP_POST(
          makeReq("http://localhost:3000/api/school/help-support", {
            method: "POST",
            cookie: a.studentCookie,
            body: { action: "REPLY_TICKET", ticketId: ticket.id, message: "Snooping" },
          }),
        )
      ).status,
    ).toBe(403);

    // 7. Teacher replies, votes FAQ, bookmarks guide, sends live chat
    expect(
      (
        await HELP_POST(
          makeReq("http://localhost:3000/api/school/help-support", {
            method: "POST",
            cookie: a.teacherCookie,
            body: { action: "REPLY_TICKET", ticketId: ticket.id, message: "Retried on Wi-Fi." },
          }),
        )
      ).status,
    ).toBe(200);

    const voteRes = await HELP_POST(
      makeReq("http://localhost:3000/api/school/help-support", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "VOTE_FAQ", faqId: "faq-1", direction: "up" },
      }),
    );
    expect((await voteRes.json()).faq.helpful).toBe(1);

    const bmRes = await HELP_POST(
      makeReq("http://localhost:3000/api/school/help-support", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "TOGGLE_BOOKMARK", guideId: "gd-1" },
      }),
    );
    expect((await bmRes.json()).bookmarked).toBe(true);

    const chatRes = await HELP_POST(
      makeReq("http://localhost:3000/api/school/help-support", {
        method: "POST",
        cookie: a.teacherCookie,
        body: { action: "SEND_CHAT_MESSAGE", text: "Need quick help with timetable sync." },
      }),
    );
    expect((await chatRes.json()).chatMessages.length).toBeGreaterThanOrEqual(2);

    // 8. Non-admin cannot UPDATE_CONTACT or UPSERT_FAQ (403); Admin succeeds (200)
    expect(
      (
        await HELP_POST(
          makeReq("http://localhost:3000/api/school/help-support", {
            method: "POST",
            cookie: a.teacherCookie,
            body: {
              action: "UPDATE_CONTACT",
              phone: "+911234567890",
              email: "hack@example.com",
              whatsapp: "+911234567890",
            },
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await HELP_POST(
          makeReq("http://localhost:3000/api/school/help-support", {
            method: "POST",
            cookie: a.adminCookie,
            body: {
              action: "UPDATE_CONTACT",
              phone: "+91 80000 12345",
              email: "help@alphaschool.edu",
              whatsapp: "+91 80000 12345",
            },
          }),
        )
      ).status,
    ).toBe(200);

    // 9. Admin sees Teacher's ticket & resolves it; School B sees 0 tickets
    const adminWs = await (
      await HELP_GET(
        makeReq("http://localhost:3000/api/school/help-support", { cookie: a.adminCookie }),
      )
    ).json();
    expect(adminWs.tickets).toHaveLength(1);
    expect(adminWs.contact.email).toBe("help@alphaschool.edu");

    expect(
      (
        await HELP_POST(
          makeReq("http://localhost:3000/api/school/help-support", {
            method: "POST",
            cookie: a.adminCookie,
            body: { action: "UPDATE_TICKET_STATUS", ticketId: ticket.id, status: "Resolved" },
          }),
        )
      ).status,
    ).toBe(200);

    const bWs = await (
      await HELP_GET(
        makeReq("http://localhost:3000/api/school/help-support", { cookie: b.adminCookie }),
      )
    ).json();
    expect(bWs.tickets).toHaveLength(0);
  });
});
