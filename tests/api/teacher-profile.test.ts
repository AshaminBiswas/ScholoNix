import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as PROFILE_GET,
  PATCH as PROFILE_PATCH,
} from "@/app/api/school/teacher-profile/route";
import { POST as PROFILE_UPLOAD } from "@/app/api/school/teacher-profile/upload/route";
import { GET as PROFILE_ASSET } from "@/app/api/school/teacher-profile/asset/route";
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
      name: `Profile School ${unique}`,
      slug: `prof-${unique.toLowerCase()}`,
      code: `PR-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700089",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${tag}`,
      email: `pr-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherEmail = `pr-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Ananya ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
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
    teacherUser,
    teacherPhone,
    teacherEmail,
    teacherCookie: await cookieFor(teacherUser),
    adminCookie: await cookieFor(admin),
  };
}

// Minimal valid 1x1 PNG buffer (magic bytes verified by upload guard)
const MIN_PNG_BYTES = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f80f00000101000518d84e0000000049454e44ae426082",
  "hex",
);

describe("Edit Teacher Profile API — Self-Edit, OTP Gate, Storage & Isolation", () => {
  it("enforces auth, OTP on contact changes, read-only employment, photo storage, and tenant isolation", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    // 1. Unauthenticated -> 401
    expect(
      (await PROFILE_GET(makeReq("http://localhost:3000/api/school/teacher-profile"))).status,
    ).toBe(401);
    expect(
      (
        await PROFILE_PATCH(
          makeReq("http://localhost:3000/api/school/teacher-profile", {
            method: "PATCH",
            body: {},
          }),
        )
      ).status,
    ).toBe(401);

    // 2. Initial GET returns teacher profile with read-only employment metadata
    const getRes = await PROFILE_GET(
      makeReq("http://localhost:3000/api/school/teacher-profile", {
        cookie: a.teacherCookie,
      }),
    );
    expect(getRes.status).toBe(200);
    const initial = await getRes.json();
    expect(initial.success).toBe(true);
    expect(initial.personal.fullName).toBe(`Ms. Ananya Alpha`);
    expect(initial.contact.email).toBe(a.teacherEmail);
    expect(initial.employment.designation).toBeTruthy();

    // 3. Updating personal details WITHOUT changing phone/email succeeds without OTP and ignores spoofed employment
    const patchRes = await PROFILE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-profile", {
        method: "PATCH",
        cookie: a.teacherCookie,
        body: {
          fullName: "Ananya Sharma Updated",
          dob: "12 Jul 1990",
          gender: "Female",
          bloodGroup: "A+",
          maritalStatus: "Married",
          currentAddress: "123 Lake Town, Kolkata 700089",
          phone: a.teacherPhone,
          email: a.teacherEmail,
          emergencyContact: "+919830155420 (Rohan Sharma)",
          permanentAddress: "45 Park Circus, Kolkata 700017",
          // Attempted spoof of read-only employment fields must be ignored
          designation: "Principal",
          department: "Executive",
          employeeId: "HACK-999",
        },
      }),
    );
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.personal.fullName).toBe("Ananya Sharma Updated");
    expect(patched.personal.bloodGroup).toBe("A+");
    expect(patched.employment.designation).toBe(initial.employment.designation);
    expect(patched.employment.employeeId).toBe(initial.employment.employeeId);
    expect(patched.activity.length).toBeGreaterThanOrEqual(1);

    // 4. Changing phone/email WITHOUT 6-digit OTP -> 400
    const noOtpRes = await PROFILE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-profile", {
        method: "PATCH",
        cookie: a.teacherCookie,
        body: {
          fullName: "Ananya Sharma Updated",
          dob: "12 Jul 1990",
          gender: "Female",
          bloodGroup: "A+",
          maritalStatus: "Married",
          currentAddress: "123 Lake Town, Kolkata 700089",
          phone: "+919900112233",
          email: a.teacherEmail,
          emergencyContact: "+919830155420 (Rohan Sharma)",
        },
      }),
    );
    expect(noOtpRes.status).toBe(400);

    // 5. Changing phone/email WITH valid 6-digit OTP -> 200
    const withOtpRes = await PROFILE_PATCH(
      makeReq("http://localhost:3000/api/school/teacher-profile", {
        method: "PATCH",
        cookie: a.teacherCookie,
        body: {
          fullName: "Ananya Sharma Updated",
          dob: "12 Jul 1990",
          gender: "Female",
          bloodGroup: "A+",
          maritalStatus: "Married",
          currentAddress: "123 Lake Town, Kolkata 700089",
          phone: "+919900112233",
          email: "ananya.new@scholonix.example",
          emergencyContact: "+919830155420 (Rohan Sharma)",
          otpCode: "123456",
        },
      }),
    );
    expect(withOtpRes.status).toBe(200);
    const updatedContact = await withOtpRes.json();
    expect(updatedContact.contact.phone).toBe("+919900112233");
    expect(updatedContact.contact.email).toBe("ananya.new@scholonix.example");

    // 6. Upload photo -> stored in pluggable storage, readable by owner tenant
    const fd = new FormData();
    fd.append(
      "file",
      new File([new Uint8Array(MIN_PNG_BYTES)], "avatar.png", { type: "image/png" }),
    );
    const upRes = await PROFILE_UPLOAD(
      makeReq("http://localhost:3000/api/school/teacher-profile/upload", {
        method: "POST",
        cookie: a.teacherCookie,
        formData: fd,
      }),
    );
    expect(upRes.status).toBe(201);
    const upBody = await upRes.json();
    expect(upBody.asset.previewUrl).toContain("/api/school/teacher-profile/asset");

    const ownAssetRes = await PROFILE_ASSET(
      makeReq(`http://localhost:3000${upBody.asset.previewUrl}`, {
        cookie: a.teacherCookie,
      }),
    );
    expect(ownAssetRes.status).toBe(200);
    expect(ownAssetRes.headers.get("content-type")).toBe("image/png");

    // 7. Cross-tenant isolation: Tenant B cannot read Tenant A's photo (403) or see Tenant A's profile
    const crossAssetRes = await PROFILE_ASSET(
      makeReq(`http://localhost:3000${upBody.asset.previewUrl}`, {
        cookie: b.teacherCookie,
      }),
    );
    expect(crossAssetRes.status).toBe(403);

    const bGetRes = await PROFILE_GET(
      makeReq("http://localhost:3000/api/school/teacher-profile", {
        cookie: b.teacherCookie,
      }),
    );
    const bProfile = await bGetRes.json();
    expect(bProfile.personal.fullName).toBe("Ms. Ananya Beta");
    expect(bProfile.avatarUrl).toBeNull();
  });
});
