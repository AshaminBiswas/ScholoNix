import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as HUB_GET,
  POST as HUB_POST,
} from "@/app/api/school/communication-hub/route";
import { GET as ROOM_DETAIL_GET } from "@/app/api/school/communication-hub/rooms/[roomId]/route";
import { POST as HUB_UPLOAD } from "@/app/api/school/communication-hub/upload/route";
import { GET as HUB_ASSET } from "@/app/api/school/communication-hub/asset/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { chatVideoRepository } from "@/server/school/chat-video-repository";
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
      name: `Comm School ${unique}`,
      slug: `comm-${unique.toLowerCase()}`,
      code: `CH-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `ch-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `ch-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `ch-stu-${unique.toLowerCase()}@scholonix.example`;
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

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-CH-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: `Ms. Teacher ${tag}`,
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class 10",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Aarav Student ${tag}`,
      admissionNumber: `ADM-CH-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-04-12",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `ch-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  return { school, teacherCookie, studentCookie, teacherUser, studentUser };
}

describe("Communication Hub API — Circulars, Attachments, RSVP, Broadcast & Isolation", () => {
  it("enforces auth, RBAC, storage isolation, circular download counts, event RSVP, message rooms & cross-tenant delete", async () => {
    const tA = await seedTenant("A");
    const tB = await seedTenant("B");

    // 1. Unauthenticated -> 401
    const unauth = await HUB_GET(makeReq("http://localhost:3000/api/school/communication-hub"));
    expect(unauth.status).toBe(401);

    // 2. Student cannot publish circular -> 403
    const forbiddenCirc = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.studentCookie,
        body: {
          action: "CREATE_CIRCULAR",
          circularNumber: "CIR/2027/999",
          title: "Unauthorized Circular",
          body: "Should be blocked",
          department: "Admin",
          applicableTo: "All",
        },
      }),
    );
    expect(forbiddenCirc.status).toBe(403);

    // 3. Upload valid .txt attachment for circular -> 201 and tenant-scoped key
    const form = new FormData();
    form.append(
      "file",
      new File([Buffer.from("Term 2 Exam Guidelines.\n", "utf8")], "term2.txt", {
        type: "text/plain",
      }),
    );
    form.append("scope", "CIRCULAR");
    const uploadRes = await HUB_UPLOAD(
      makeReq("http://localhost:3000/api/school/communication-hub/upload", {
        method: "POST",
        cookie: tA.teacherCookie,
        formData: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      attachment: { id: string; storageKey: string; storageProvider: string };
    };
    expect(
      uploadJson.attachment.storageKey.startsWith(`${tA.school.id}/communication/circular/`),
    ).toBe(true);

    // 4. Owner reads asset (200), cross-tenant blocked (403)
    const ownAsset = await HUB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/communication-hub/asset?key=${encodeURIComponent(uploadJson.attachment.storageKey)}&provider=${encodeURIComponent(uploadJson.attachment.storageProvider)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(ownAsset.status).toBe(200);
    expect(ownAsset.headers.get("x-content-type-options")).toBe("nosniff");

    const crossAsset = await HUB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/communication-hub/asset?key=${encodeURIComponent(uploadJson.attachment.storageKey)}&provider=${encodeURIComponent(uploadJson.attachment.storageProvider)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossAsset.status).toBe(403);

    // 5. Teacher publishes circular -> visible to student
    const createCirc = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_CIRCULAR",
          circularNumber: "CIR/2027/041",
          title: "Term-2 Examination Guidelines",
          body: "Submit question papers before 5 February 2027.",
          department: "Examination Cell",
          applicableTo: "All Faculty & Students",
          pageCount: 8,
          audienceRoles: ["ALL"],
          attachmentId: uploadJson.attachment.id,
        },
      }),
    );
    expect(createCirc.status).toBe(201);
    const circJson = (await createCirc.json()) as { circular: { id: string } };

    const studentWs = await HUB_GET(
      makeReq("http://localhost:3000/api/school/communication-hub", { cookie: tA.studentCookie }),
    );
    expect(studentWs.status).toBe(200);
    const studentWsJson = (await studentWs.json()) as {
      circulars: Array<{ id: string; downloadCount: number }>;
    };
    expect(studentWsJson.circulars.some((c) => c.id === circJson.circular.id)).toBe(true);

    // 6. Download increments circular downloadCount (0 -> 1)
    const dlRes = await HUB_ASSET(
      makeReq(
        `http://localhost:3000/api/school/communication-hub/asset?key=${encodeURIComponent(uploadJson.attachment.storageKey)}&provider=${encodeURIComponent(uploadJson.attachment.storageProvider)}&download=1`,
        { cookie: tA.studentCookie },
      ),
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-disposition")).toContain("attachment");

    const afterDl = await HUB_GET(
      makeReq("http://localhost:3000/api/school/communication-hub", { cookie: tA.teacherCookie }),
    );
    const afterDlJson = (await afterDl.json()) as {
      circulars: Array<{ id: string; downloadCount: number }>;
    };
    expect(afterDlJson.circulars.find((c) => c.id === circJson.circular.id)?.downloadCount).toBe(1);

    // 7. Event RSVP toggle (on -> off)
    const rsvpOn = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "TOGGLE_EVENT_RSVP", eventId: "evt-science-fair" },
      }),
    );
    expect(rsvpOn.status).toBe(200);
    const rsvpOnJson = (await rsvpOn.json()) as { isRsvpedByMe: boolean; rsvpCount: number };
    expect(rsvpOnJson.isRsvpedByMe).toBe(true);
    expect(rsvpOnJson.rsvpCount).toBe(1);

    const rsvpOff = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "TOGGLE_EVENT_RSVP", eventId: "evt-science-fair" },
      }),
    );
    const rsvpOffJson = (await rsvpOff.json()) as { isRsvpedByMe: boolean; rsvpCount: number };
    expect(rsvpOffJson.isRsvpedByMe).toBe(false);
    expect(rsvpOffJson.rsvpCount).toBe(0);

    // 8. Teacher creates class group room and broadcasts with attachment -> persisted in room detail
    const room = await chatVideoRepository.createGroupRoom(tA.school.id, {
      title: "Class 10 – A (Students)",
      createdByUserId: tA.teacherUser.id,
    });
    await chatVideoRepository.upsertMember(tA.school.id, {
      roomId: room.id,
      userId: tA.teacherUser.id,
      userName: "Ms. Teacher A",
      role: "TEACHER",
    });
    await chatVideoRepository.upsertMember(tA.school.id, {
      roomId: room.id,
      userId: tA.studentUser.id,
      userName: "Aarav Student A",
      role: "STUDENT",
    });

    const broadcastRes = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "COMPOSE_BROADCAST",
          recipients: [{ targetType: "ROOM", roomId: room.id, label: room.title }],
          subject: "Revision Reminder",
          body: "Please revise Chapter 4 before tomorrow.",
          attachmentId: uploadJson.attachment.id,
        },
      }),
    );
    expect(broadcastRes.status).toBe(201);
    const bJson = (await broadcastRes.json()) as { roomIds: string[]; deliveredCount: number };
    expect(bJson.deliveredCount).toBe(1);
    const roomId = bJson.roomIds[0]!;

    const roomDetailRes = await ROOM_DETAIL_GET(
      makeReq(`http://localhost:3000/api/school/communication-hub/rooms/${encodeURIComponent(roomId)}`, {
        cookie: tA.studentCookie,
      }),
      { params: Promise.resolve({ roomId }) },
    );
    expect(roomDetailRes.status).toBe(200);
    const roomDetailJson = (await roomDetailRes.json()) as {
      messages: Array<{ body: string; attachment: { id: string } | null }>;
    };
    expect(roomDetailJson.messages.length).toBeGreaterThanOrEqual(1);
    expect(roomDetailJson.messages[0]?.attachment?.id).toBe(uploadJson.attachment.id);

    // 9. Cross-tenant delete circular -> 404; owner delete -> 200
    const crossDel = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tB.teacherCookie,
        body: { action: "DELETE_CIRCULAR", circularId: circJson.circular.id },
      }),
    );
    expect(crossDel.status).toBe(404);

    const ownerDel = await HUB_POST(
      makeReq("http://localhost:3000/api/school/communication-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "DELETE_CIRCULAR", circularId: circJson.circular.id },
      }),
    );
    expect(ownerDel.status).toBe(200);
  });
});
