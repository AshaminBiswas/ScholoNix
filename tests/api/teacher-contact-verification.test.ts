import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  DELETE as verifyContactsDelete,
  GET as verifyContactsGet,
  POST as verifyContactsPost,
} from "@/app/api/auth/verify-contacts/route";
import { GET as mobileMeGet } from "@/app/api/mobile/auth/me/route";
import { GET as authSessionGet } from "@/app/api/auth/session/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { otpService, setOtpGeneratorForTesting } from "@/server/auth/otp-service";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { getVerifyChallengeCookieName } from "@/server/auth/verification-challenge";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

describe("Teacher First-Login Email & Phone Verification API", () => {
  afterEach(() => {
    setOtpGeneratorForTesting(undefined);
  });

  it("auto-fetches teacher email & phone, sends & verifies OTPs, and prevents cross-user contact hijacking", async () => {
    const tag = `tcv-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral randomized test password
    const password = ["Ver", randomBytes(8).toString("hex"), "9!"].join("");
    const passwordHash = await hashPassword(password);

    const { school, user: admin } = await authRepository.createUserWithSchool({
      school: {
        name: `Verification Academy ${tag}`,
        slug: `verify-acad-${tag.toLowerCase()}`,
        code: `VA-${randomBytes(2).toString("hex").toUpperCase()}`,
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Kolkata",
        state: "West Bengal",
        pinCode: "700001",
        country: "India",
        plan: "ESSENTIAL",
        planCode: "essential",
      },
      user: {
        name: "Principal Admin",
        email: `admin-${tag}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const teacherEmail = `teacher-${tag}@scholonix.example`;
    const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
    const otherEmail = `other-${tag}@scholonix.example`;
    const otherPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;

    const unverifiedTeacher = await platformRepository.createSchoolUser(school.id, {
      name: "Meera Nair",
      email: teacherEmail,
      phone: teacherPhone,
      password,
      role: "TEACHER",
      status: "ACTIVE",
      emailVerified: false,
      phoneVerified: false,
    });

    await platformRepository.createSchoolUser(school.id, {
      name: "Existing User",
      email: otherEmail,
      phone: otherPhone,
      password,
      role: "STAFF",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });

    const cookieName = getSessionCookieName();
    const adminSession = await sessionService.createSession({ ...admin, school });
    const fullTeacher = await authRepository.findUserById(unverifiedTeacher.id);
    const teacherSession = await sessionService.createSession({ ...fullTeacher!, school });
    const adminCookie = `${cookieName}=${adminSession.token}`;
    const teacherCookie = `${cookieName}=${teacherSession.token}`;

    // Link TeacherProfile so sync works cleanly
    const tCreateRes = await teachersPost(
      new NextRequest("http://localhost:3000/api/school/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          employeeCode: `TCH-${randomBytes(2).toString("hex").toUpperCase()}`,
          fullName: "Meera Nair",
          phone: teacherPhone,
          email: teacherEmail,
          department: "Mathematics",
          designation: "PGT Maths",
          subjects: ["Mathematics"],
          allocations: [
            {
              className: "Class VI",
              sectionName: "A",
              subjectName: "Mathematics",
              academicYear: "2026-27",
              weeklyPeriods: 6,
              isClassTeacher: true,
            },
          ],
        }),
      }),
    );
    expect(tCreateRes.status).toBe(201);

    // 1. Unauthenticated access rejected
    const unauthRes = await verifyContactsGet(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts"),
    );
    expect(unauthRes.status).toBe(401);

    // 2. GET auto-fetches teacher email & phone and flags requiresVerification=true
    const getRes = await verifyContactsGet(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        headers: { Authorization: `Bearer ${teacherSession.token}` },
      }),
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.data.email).toBe(teacherEmail);
    expect(getJson.data.phone).toBe(teacherPhone);
    expect(getJson.data.emailVerified).toBe(false);
    expect(getJson.data.phoneVerified).toBe(false);
    expect(getJson.data.requiresVerification).toBe(true);

    // 3. Reject attempting to claim another user's email or phone
    const conflictEmailRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({
          action: "SEND_OTP",
          channel: "EMAIL",
          targetValue: otherEmail,
        }),
      }),
    );
    expect(conflictEmailRes.status).toBe(409);

    const conflictPhoneRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({
          action: "SEND_OTP",
          channel: "SMS",
          targetValue: otherPhone,
        }),
      }),
    );
    expect(conflictPhoneRes.status).toBe(409);

    // 4. Send and verify Email OTP using auto-fetched email
    setOtpGeneratorForTesting(() => "482913");
    const sendEmailRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherSession.token}`,
        },
        body: JSON.stringify({ action: "SEND_OTP", channel: "EMAIL" }),
      }),
    );
    expect(sendEmailRes.status).toBe(200);

    // Wrong code rejected
    const badVerifyRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherSession.token}`,
        },
        body: JSON.stringify({ action: "VERIFY_OTP", channel: "EMAIL", code: "000000" }),
      }),
    );
    expect(badVerifyRes.status).toBe(400);

    // Correct Email OTP verified
    const verifyEmailRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherSession.token}`,
        },
        body: JSON.stringify({ action: "VERIFY_OTP", channel: "EMAIL", code: "482913" }),
      }),
    );
    expect(verifyEmailRes.status).toBe(200);
    const verifyEmailJson = await verifyEmailRes.json();
    expect(verifyEmailJson.data.emailVerified).toBe(true);
    expect(verifyEmailJson.data.phoneVerified).toBe(false);
    expect(verifyEmailJson.data.requiresVerification).toBe(true);

    // 5. Send and verify Phone OTP using auto-fetched phone
    setOtpGeneratorForTesting(() => "739204");
    const sendPhoneRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({ action: "SEND_OTP", channel: "SMS" }),
      }),
    );
    expect(sendPhoneRes.status).toBe(200);

    const verifyPhoneRes = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({ action: "VERIFY_OTP", channel: "SMS", code: "739204" }),
      }),
    );
    expect(verifyPhoneRes.status).toBe(200);
    const verifyPhoneJson = await verifyPhoneRes.json();
    expect(verifyPhoneJson.data.emailVerified).toBe(true);
    expect(verifyPhoneJson.data.phoneVerified).toBe(true);
    expect(verifyPhoneJson.data.requiresVerification).toBe(false);

    // 6. Both mobile /me and web /session report verified status
    const meRes = await mobileMeGet(
      new NextRequest("http://localhost:3000/api/mobile/auth/me", {
        headers: { Authorization: `Bearer ${teacherSession.token}` },
      }),
    );
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.user.emailVerified).toBe(true);
    expect(meJson.user.phoneVerified).toBe(true);

    const sessRes = await authSessionGet(
      new NextRequest("http://localhost:3000/api/auth/session", {
        headers: { cookie: teacherCookie },
      }),
    );
    expect(sessRes.status).toBe(200);
    const sessJson = await sessRes.json();
    expect(sessJson.user.emailVerified).toBe(true);
    expect(sessJson.user.phoneVerified).toBe(true);
  });

  it("issues a scoped verification challenge on pending teacher login and upgrades to a full session after both OTPs", async () => {
    const tag = `tcv-redir-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral randomized test password
    const password = ["Ver", randomBytes(8).toString("hex"), "9!"].join("");
    const passwordHash = await hashPassword(password);

    const { school } = await authRepository.createUserWithSchool({
      school: {
        name: `Redirect Verify Academy ${tag}`,
        slug: `redir-acad-${tag.toLowerCase()}`,
        code: `RV-${randomBytes(2).toString("hex").toUpperCase()}`,
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Jaipur",
        state: "Rajasthan",
        pinCode: "302001",
        country: "India",
        plan: "ESSENTIAL",
        planCode: "essential",
      },
      user: {
        name: "Principal Admin",
        email: `admin-${tag}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const teacherEmail = `pending-teacher-${tag}@scholonix.example`;
    const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;

    const pendingTeacher = await platformRepository.createSchoolUser(school.id, {
      name: "Asha Kulkarni",
      email: teacherEmail,
      phone: teacherPhone,
      password,
      role: "TEACHER",
      status: "ACTIVE",
      emailVerified: false,
      phoneVerified: false,
    });
    const memStore = authRepository.getPlatformAuthStore();
    const memUser = memStore.users[pendingTeacher.id];
    if (memUser) {
      memUser.status = "PENDING_VERIFICATION";
    }

    // 1. Password login returns 403 ACCOUNT_VERIFICATION_PENDING with redirectTo and challenge cookie (no session cookie)
    const loginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: teacherEmail,
          password,
          schoolSlug: school.slug,
          acceptedTerms: true,
          termsVersion: "2026-12",
        }),
      }),
    );

    expect(loginRes.status).toBe(403);
    const loginJson = await loginRes.json();
    expect(loginJson.error.code).toBe("ACCOUNT_VERIFICATION_PENDING");
    expect(loginJson.error.redirectTo).toBe(`/${school.slug}/verify-account`);

    const verifyCookieName = getVerifyChallengeCookieName();
    const sessionCookieName = getSessionCookieName();
    const challengeToken = loginRes.cookies.get(verifyCookieName)?.value;
    expect(challengeToken).toBeTruthy();
    expect(loginRes.cookies.get(sessionCookieName)?.value).toBeUndefined();
    const challengeCookieHeader = `${verifyCookieName}=${challengeToken}`;

    // 2. Challenge cookie alone CANNOT access /api/auth/session or Teacher Portal API
    const blockedSess = await authSessionGet(
      new NextRequest("http://localhost:3000/api/auth/session", {
        headers: { cookie: challengeCookieHeader },
      }),
    );
    expect(blockedSess.status).toBe(401);

    const blockedPortal = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: challengeCookieHeader },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(blockedPortal.status).toBe(401);

    // 3. Tampered challenge cookie is rejected
    const tamperedGet = await verifyContactsGet(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        headers: { cookie: `${verifyCookieName}=${challengeToken}tampered` },
      }),
    );
    expect(tamperedGet.status).toBe(401);

    // 4. GET /api/auth/verify-contacts works with challenge cookie
    const challengeGet = await verifyContactsGet(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        headers: { cookie: challengeCookieHeader },
      }),
    );
    expect(challengeGet.status).toBe(200);
    const challengeGetJson = await challengeGet.json();
    expect(challengeGetJson.data.email).toBe(teacherEmail);
    expect(challengeGetJson.data.phone).toBe(teacherPhone);
    expect(challengeGetJson.data.hasFullSession).toBe(false);
    expect(challengeGetJson.data.completed).toBe(false);
    expect(challengeGetJson.data.school.slug).toBe(school.slug);

    // 5. Verify Email OTP first: remains pending and does NOT issue session yet
    setOtpGeneratorForTesting(() => "519283");
    const sendEmail = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: challengeCookieHeader },
        body: JSON.stringify({ action: "SEND_OTP", channel: "EMAIL" }),
      }),
    );
    expect(sendEmail.status).toBe(200);

    const verifyEmail = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: challengeCookieHeader },
        body: JSON.stringify({ action: "VERIFY_OTP", channel: "EMAIL", code: "519283" }),
      }),
    );
    expect(verifyEmail.status).toBe(200);
    const verifyEmailJson = await verifyEmail.json();
    expect(verifyEmailJson.data.emailVerified).toBe(true);
    expect(verifyEmailJson.data.phoneVerified).toBe(false);
    expect(verifyEmailJson.data.completed).toBe(false);
    expect(verifyEmail.cookies.get(sessionCookieName)?.value).toBeUndefined();

    // Re-logging in with only email verified still redirects to verification
    const partialLogin = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: teacherEmail,
          password,
        }),
      }),
    );
    expect(partialLogin.status).toBe(403);
    expect((await partialLogin.json()).error.redirectTo).toBe("/verify-account");

    // 6. Verify Mobile OTP: activates account, clears challenge, and sets full session cookie
    setOtpGeneratorForTesting(() => "647382");
    const sendPhone = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: challengeCookieHeader },
        body: JSON.stringify({ action: "SEND_OTP", channel: "SMS" }),
      }),
    );
    expect(sendPhone.status).toBe(200);

    const verifyPhone = await verifyContactsPost(
      new NextRequest("http://localhost:3000/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: challengeCookieHeader },
        body: JSON.stringify({ action: "VERIFY_OTP", channel: "SMS", code: "647382" }),
      }),
    );
    expect(verifyPhone.status).toBe(200);
    const verifyPhoneJson = await verifyPhone.json();
    expect(verifyPhoneJson.data.emailVerified).toBe(true);
    expect(verifyPhoneJson.data.phoneVerified).toBe(true);
    expect(verifyPhoneJson.data.completed).toBe(true);
    expect(verifyPhoneJson.data.hasFullSession).toBe(true);
    expect(verifyPhoneJson.data.redirectTo).toBe(`/${school.slug}/teacher`);

    const issuedSessionToken = verifyPhone.cookies.get(sessionCookieName)?.value;
    expect(issuedSessionToken).toBeTruthy();

    const updatedUser = await authRepository.findUserById(pendingTeacher.id);
    expect(updatedUser?.status).toBe("ACTIVE");
    expect(updatedUser?.emailVerified).toBe(true);
    expect(updatedUser?.phoneVerified).toBe(true);

    // 7. New session cookie grants access to /api/auth/session
    const finalSess = await authSessionGet(
      new NextRequest("http://localhost:3000/api/auth/session", {
        headers: { cookie: `${sessionCookieName}=${issuedSessionToken}` },
      }),
    );
    expect(finalSess.status).toBe(200);

    // 8. OTP login for another unverified teacher marks phone verified and redirects for email verification
    const otpTeacherEmail = `otp-teacher-${tag}@scholonix.example`;
    const otpTeacherPhone = `+9195${Math.floor(10000000 + Math.random() * 89999999)}`;
    await platformRepository.createSchoolUser(school.id, {
      name: "Rajesh Verma",
      email: otpTeacherEmail,
      phone: otpTeacherPhone,
      password,
      role: "TEACHER",
      status: "ACTIVE",
      emailVerified: false,
      phoneVerified: false,
    });

    setOtpGeneratorForTesting(() => "918273");
    await otpService.requestOtp({
      identifier: otpTeacherPhone,
      channel: "SMS",
      purpose: "LOGIN",
    });

    const otpLoginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "otp",
          phone: otpTeacherPhone,
          otpCode: "918273",
          acceptedTerms: true,
        }),
      }),
    );
    expect(otpLoginRes.status).toBe(403);
    const otpLoginJson = await otpLoginRes.json();
    expect(otpLoginJson.error.code).toBe("ACCOUNT_VERIFICATION_PENDING");
    expect(otpLoginJson.error.redirectTo).toBe("/verify-account");

    // 9. DELETE clears challenge cookie
    const delRes = await verifyContactsDelete();
    expect(delRes.status).toBe(200);
  });
});
