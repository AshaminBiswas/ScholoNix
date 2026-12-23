import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as LEAVE_GET,
  PATCH as LEAVE_PATCH,
  POST as LEAVE_POST,
} from "@/app/api/school/teacher-leave/route";
import { POST as LEAVE_UPLOAD } from "@/app/api/school/teacher-leave/upload/route";
import { GET as LEAVE_ASSET } from "@/app/api/school/teacher-leave/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { teacherRepository } from "@/server/school/teacher-repository";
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
      name: `Teacher Leave School ${unique}`,
      slug: `tl-${unique.toLowerCase()}`,
      code: `TL-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `tl-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `tl-t1-${unique.toLowerCase()}@scholonix.example`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Anita ${tag}`,
    email: teacherEmail,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  await teacherRepository.createTeacher(school.id, {
    fullName: teacherUser.name,
    phone: teacherUser.phone || "+919700000001",
    email: teacherEmail,
    department: "Mathematics",
    designation: "Senior Teacher",
    experienceYears: 5,
    weeklyLoadPeriods: 24,
    allocations: [],
    subjects: ["Mathematics"],
  });

  const teacher2Email = `tl-t2-${unique.toLowerCase()}@scholonix.example`;
  const teacher2User = await platformRepository.createSchoolUser(school.id, {
    name: `Mr. Rohan ${tag}`,
    email: teacher2Email,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  await teacherRepository.createTeacher(school.id, {
    fullName: teacher2User.name,
    phone: teacher2User.phone || "+919500000002",
    email: teacher2Email,
    department: "Science",
    designation: "Teacher",
    experienceYears: 3,
    weeklyLoadPeriods: 22,
    allocations: [],
    subjects: ["Science"],
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `tl-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `tl-p-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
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
    teacher2Cookie: await makeCookie(teacher2User.id),
    studentCookie: await makeCookie(studentUser.id),
    parentCookie: await makeCookie(parentUser.id),
  };
}

describe("Dedicated Teacher Leave API (/api/school/teacher-leave)", () => {
  it("enforces strict teacher-only & leadership routing, attachments, filters, pagination, approval & tenant isolation", async () => {
    const a = await seedTenant("A");
    const b = await seedTenant("B");

    // 1. Students & Parents are strictly forbidden from teacher leave endpoints
    for (const deniedCookie of [a.studentCookie, a.parentCookie]) {
      const getDenied = await LEAVE_GET(
        makeReq("http://localhost:3000/api/school/teacher-leave", { cookie: deniedCookie }),
      );
      expect(getDenied.status).toBe(403);

      const postDenied = await LEAVE_POST(
        makeReq("http://localhost:3000/api/school/teacher-leave", {
          method: "POST",
          cookie: deniedCookie,
          body: {
            leaveType: "CASUAL",
            durationOption: "FULL_DAY",
            fromDate: "2026-12-26",
            toDate: "2026-12-26",
            reason: "Should fail",
          },
        }),
      );
      expect(postDenied.status).toBe(403);
    }

    // 2. Upload valid PDF attachment (<= 5 MB)
    const pdfBytes = Buffer.from("%PDF-1.4\n% Test leave certificate\n");
    const form = new FormData();
    form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "medical-note.pdf");
    const uploadRes = await LEAVE_UPLOAD(
      makeReq("http://localhost:3000/api/school/teacher-leave/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = await uploadRes.json();
    expect(uploadJson.asset.fileName).toContain("medical-note");
    expect(uploadJson.asset.storageProvider).toBe("memory");

    // Reject unsupported extension
    const badForm = new FormData();
    badForm.append(
      "file",
      new Blob([Buffer.from("MZbad")], { type: "application/x-msdownload" }),
      "virus.exe",
    );
    const badUpload = await LEAVE_UPLOAD(
      makeReq("http://localhost:3000/api/school/teacher-leave/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: badForm,
      }),
    );
    expect(badUpload.status).toBeGreaterThanOrEqual(400);

    // 3. Submit invalid date range -> 400
    const badDates = await LEAVE_POST(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          leaveType: "CASUAL",
          durationOption: "MULTIPLE_DAYS",
          fromDate: "2026-12-30",
          toDate: "2026-12-26",
          reason: "Invalid dates",
        },
      }),
    );
    expect(badDates.status).toBe(400);

    // 4. Teacher submits a leave request with attachment
    const createRes = await LEAVE_POST(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          leaveType: "MEDICAL",
          durationOption: "MULTIPLE_DAYS",
          fromDate: "2026-12-26",
          toDate: "2026-12-27",
          reason: "Seasonal fever and rest advised by physician.",
          attachments: [
            {
              id: uploadJson.asset.id,
              fileName: uploadJson.asset.fileName,
              fileSizeBytes: uploadJson.asset.fileSizeBytes,
              mimeType: uploadJson.asset.mimeType,
              storageKey: uploadJson.asset.storageKey,
              storageProvider: uploadJson.asset.storageProvider,
            },
          ],
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const requestId: string = createdJson.leaveRequest.id;
    expect(createdJson.leaveRequest.status).toBe("PENDING");
    expect(createdJson.leaveRequest.daysCount).toBe(2);
    expect(createdJson.leaveRequest.resolvedAttachments[0].previewUrl).toContain(
      "/api/school/teacher-leave/asset",
    );

    // 5. Submit a half-day emergency leave
    const halfRes = await LEAVE_POST(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "POST",
        cookie: a.teacherCookie,
        body: {
          leaveType: "EMERGENCY",
          durationOption: "HALF_DAY_FIRST",
          fromDate: "2026-12-29",
          toDate: "2026-12-29",
          reason: "Urgent family errand in morning.",
        },
      }),
    );
    expect(halfRes.status).toBe(201);
    const halfJson = await halfRes.json();
    expect(halfJson.leaveRequest.daysCount).toBe(0.5);
    expect(halfJson.leaveRequest.durationLabel).toContain("First Half");

    // 6. Another teacher cannot withdraw teacher 1's request or access her attachment
    const otherWithdraw = await LEAVE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "PATCH",
        cookie: a.teacher2Cookie,
        body: { action: "WITHDRAW", requestId },
      }),
    );
    expect(otherWithdraw.status).toBe(403);

    const otherAsset = await LEAVE_ASSET(
      makeReq(
        `http://localhost:3000${createdJson.leaveRequest.resolvedAttachments[0].previewUrl}`,
        { cookie: a.teacher2Cookie },
      ),
    );
    expect(otherAsset.status).toBe(403);

    // 7. Teacher cannot self-approve
    const selfApprove = await LEAVE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "PATCH",
        cookie: a.teacherCookie,
        body: { action: "REVIEW", requestId, status: "APPROVED" },
      }),
    );
    expect(selfApprove.status).toBe(403);

    // 8. Principal / Admin sees pending leave in approval queue & downloads attachment
    const adminQueue = await LEAVE_GET(
      makeReq("http://localhost:3000/api/school/teacher-leave?scope=approvals&pageSize=5", {
        cookie: a.adminCookie,
      }),
    );
    expect(adminQueue.status).toBe(200);
    const adminQueueJson = await adminQueue.json();
    expect(adminQueueJson.scope).toBe("LEADERSHIP");
    expect(adminQueueJson.pendingApprovalsCount).toBeGreaterThanOrEqual(2);

    const adminAsset = await LEAVE_ASSET(
      makeReq(
        `http://localhost:3000${createdJson.leaveRequest.resolvedAttachments[0].previewUrl}`,
        { cookie: a.adminCookie },
      ),
    );
    expect(adminAsset.status).toBe(200);

    // 9. Principal approves medical leave with substitute teacher
    const approveRes = await LEAVE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-leave", {
        method: "PATCH",
        cookie: a.adminCookie,
        body: {
          action: "REVIEW",
          requestId,
          status: "APPROVED",
          reviewerNote: "Get well soon.",
          substituteTeacherName: "Mr. Rohan",
        },
      }),
    );
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json();
    expect(approveJson.leaveRequest.status).toBe("APPROVED");
    expect(approveJson.leaveRequest.substituteTeacherName).toBe("Mr. Rohan");

    // 10. Teacher sees updated KPIs & server-side filters (status=APPROVED, leaveType=MEDICAL)
    const filteredRes = await LEAVE_GET(
      makeReq(
        "http://localhost:3000/api/school/teacher-leave?leaveType=MEDICAL&status=APPROVED&session=current&page=1&pageSize=5",
        { cookie: a.teacherCookie },
      ),
    );
    expect(filteredRes.status).toBe(200);
    const filteredJson = await filteredRes.json();
    expect(filteredJson.items).toHaveLength(1);
    expect(filteredJson.kpis.availed).toBeGreaterThanOrEqual(2);
    expect(filteredJson.pagination.total).toBe(1);

    // 11. Cross-tenant isolation: School B admin cannot see School A requests
    const bQueue = await LEAVE_GET(
      makeReq("http://localhost:3000/api/school/teacher-leave?scope=approvals", {
        cookie: b.adminCookie,
      }),
    );
    expect(bQueue.status).toBe(200);
    const bQueueJson = await bQueue.json();
    expect(bQueueJson.items).toHaveLength(0);
  });
});
