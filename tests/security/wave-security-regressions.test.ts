import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "@/middleware";
import { GET as mobileTransportGet } from "@/app/api/mobile/transport/route";
import { POST as mobileFeesPayPost } from "@/app/api/mobile/fees/pay/route";
import { POST as mobilePhotoPost } from "@/app/api/mobile/student/photo/route";
import { POST as billingUpiPayPost } from "@/app/api/school/billing/upipay/route";
import { POST as upiPayWebhookPost } from "@/app/api/webhooks/upipay/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as enquiriesPost } from "@/app/api/school/admissions/enquiries/route";
import { POST as enquiryCommsPost } from "@/app/api/school/admissions/enquiries/[enquiryId]/communications/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedTenant(tag: string, plan: "ESSENTIAL" | "PROFESSIONAL") {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`.toLowerCase();
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Security Reg School ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `SR-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
      plan,
      planCode: plan.toLowerCase(),
    },
    user: {
      name: `Admin ${tag}`,
      email: `sec-admin-${unique}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const adminCookie = `${cookieName}=${adminSess.token}`;

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `sec-parent-${unique}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });
  const parentSess = await sessionService.createSession({
    ...(await authRepository.findUserById(parentUser.id))!,
    school,
  });
  const parentCookie = `${cookieName}=${parentSess.token}`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `sec-teacher-${unique}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });
  const teacherSess = await sessionService.createSession({
    ...(await authRepository.findUserById(teacherUser.id))!,
    school,
  });
  const teacherCookie = `${cookieName}=${teacherSess.token}`;

  return { school, adminCookie, parentCookie, teacherCookie, unique };
}

describe("Wave 1-3 Security Regressions", () => {
  it("blocks parent/student IDOR on mobile transport (403) and mobile fees/pay (403)", async () => {
    const tenant = await seedTenant("idor", "PROFESSIONAL");

    const stuRes = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          studentName: "Unlinked Synthetic Child",
          email: `unlinked-${tenant.unique}@scholonix.example`,
          grade: "Class IV",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Other Guardian",
          guardianRelation: "Father",
          guardianPhone: "+919111222333",
          guardianEmail: `other-guardian-${tenant.unique}@scholonix.example`,
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const otherStudentId = (await stuRes.json()).student.id as string;

    const transportRes = await mobileTransportGet(
      new NextRequest(
        `http://localhost/api/mobile/transport?studentId=${encodeURIComponent(otherStudentId)}`,
        { headers: { cookie: tenant.parentCookie } },
      ),
    );
    expect(transportRes.status).toBe(403);

    const payRes = await mobileFeesPayPost(
      new NextRequest("http://localhost/api/mobile/fees/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          studentId: otherStudentId,
          feeLabels: ["Tuition Fee"],
          amount: 500,
          paymentMethod: "UPI",
        }),
      }),
    );
    expect(payRes.status).toBe(403);
  });

  it("enforces RBAC (403) and pre-upload tenant isolation (404) on enquiry communications attachments", async () => {
    const tenantA = await seedTenant("commA", "ESSENTIAL");
    const tenantB = await seedTenant("commB", "ESSENTIAL");

    const enqRes = await enquiriesPost(
      new NextRequest(
        `http://localhost/api/school/admissions/enquiries?schoolSlug=${tenantA.school.slug}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
          body: JSON.stringify({
            studentName: "Prospect Synthetic",
            guardianName: "Guardian Synthetic",
            guardianPhone: "+919800011223",
            gradeApplied: "Class I",
            academicYear: "2026-27",
            source: "Walk-in",
          }),
        },
      ),
    );
    expect(enqRes.status).toBe(201);
    const enquiryId = (await enqRes.json()).enquiry.id as string;

    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
    const makeForm = () => {
      const fd = new FormData();
      fd.append("channel", "Email");
      fd.append("recipient", "guardian@scholonix.example");
      fd.append("subject", "Test");
      fd.append("message", "Attachment test");
      fd.append("files", new File([pdfBytes], "doc.pdf", { type: "application/pdf" }));
      return fd;
    };

    // Teacher lacking admissions:write must receive 403 before parsing multipart attachments
    const teacherRes = await enquiryCommsPost(
      new NextRequest(
        `http://localhost/api/school/admissions/enquiries/${enquiryId}/communications?schoolSlug=${tenantA.school.slug}`,
        {
          method: "POST",
          headers: { cookie: tenantA.teacherCookie },
          body: makeForm(),
        },
      ),
      { params: Promise.resolve({ enquiryId }) },
    );
    expect(teacherRes.status).toBe(403);

    // Tenant B admin targeting Tenant A enquiry must receive 404 before writing to storage
    const crossTenantRes = await enquiryCommsPost(
      new NextRequest(
        `http://localhost/api/school/admissions/enquiries/${enquiryId}/communications?schoolSlug=${tenantB.school.slug}`,
        {
          method: "POST",
          headers: { cookie: tenantB.adminCookie },
          body: makeForm(),
        },
      ),
      { params: Promise.resolve({ enquiryId }) },
    );
    expect(crossTenantRes.status).toBe(404);
  });

  it("blocks unverified UPIPay activation with 402 and rejects forged UPIPay webhooks with 401", async () => {
    const tenant = await seedTenant("upipay", "ESSENTIAL");

    const createRes = await billingUpiPayPost(
      new NextRequest("http://localhost/api/school/billing/upipay", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_CHECKOUT",
          planCode: "essential",
          billingCycle: "MONTHLY",
        }),
      }),
    );
    expect(createRes.status).toBe(200);
    const createdJson = await createRes.json();
    const invoiceId = createdJson.invoice.id as string;
    const orderId = createdJson.checkout.orderId as string;

    const verifyRes = await billingUpiPayPost(
      new NextRequest("http://localhost/api/school/billing/upipay", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "VERIFY_PAYMENT",
          orderId,
          invoiceId,
          planCode: "essential",
        }),
      }),
    );
    expect(verifyRes.status).toBe(402);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.status).toBe("PENDING_VERIFICATION");

    const prevSecret = process.env.UPIPAY_WEBHOOK_SECRET;
    process.env.UPIPAY_WEBHOOK_SECRET = `test_secret_${randomBytes(8).toString("hex")}`;
    try {
      const forgedWebhook = await upiPayWebhookPost(
        new NextRequest("http://localhost/api/webhooks/upipay", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-upipay-signature": "forged_invalid_signature",
          },
          body: JSON.stringify({
            schoolId: tenant.school.id,
            invoiceId,
            orderId,
            status: "SUCCESS",
          }),
        }),
      );
      expect(forgedWebhook.status).toBe(401);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.UPIPAY_WEBHOOK_SECRET;
      } else {
        process.env.UPIPAY_WEBHOOK_SECRET = prevSecret;
      }
    }
  });

  it("enforces CORS origin allowlist on /api/mobile preflight and rejects spoofed image uploads", async () => {
    const blockedCors = await middleware(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
    );
    expect(blockedCors.status).toBe(204);
    expect(blockedCors.headers.get("access-control-allow-origin")).toBeNull();

    const allowedCors = await middleware(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "OPTIONS",
        headers: { origin: "https://app.scholonix.com" },
      }),
    );
    expect(allowedCors.status).toBe(204);
    expect(allowedCors.headers.get("access-control-allow-origin")).toBe(
      "https://app.scholonix.com",
    );

    const blockedResCors = await middleware(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
    );
    expect(blockedResCors.status).toBe(204);
    expect(blockedResCors.headers.get("access-control-allow-origin")).toBeNull();

    const allowedResCors = await middleware(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "OPTIONS",
        headers: { origin: "http://localhost:8081" },
      }),
    );
    expect(allowedResCors.status).toBe(204);
    expect(allowedResCors.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:8081",
    );

    const tenant = await seedTenant("photo", "ESSENTIAL");
    const spoofedPhotoRes = await mobilePhotoPost(
      new NextRequest("http://localhost/api/mobile/student/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.parentCookie },
        body: JSON.stringify({
          fileName: "avatar.svg",
          mimeType: "image/svg+xml",
          contentBase64: Buffer.from("<svg><script>alert(1)</script></svg>").toString(
            "base64",
          ),
        }),
      }),
    );
    expect(spoofedPhotoRes.status).toBe(400);
  });
});
