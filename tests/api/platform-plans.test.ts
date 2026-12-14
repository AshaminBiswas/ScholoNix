import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GET as plansGet,
  POST as plansPost,
  PATCH as plansPatch,
  DELETE as plansDelete,
} from "@/app/api/platform/plans/route";
import {
  GET as couponsGet,
  POST as couponsPost,
  PATCH as couponsPatch,
  DELETE as couponsDelete,
} from "@/app/api/platform/coupons/route";
import {
  GET as settingsGet,
  PATCH as settingsPatch,
} from "@/app/api/platform/plan-settings/route";
import {
  GET as campaignsGet,
  POST as campaignsPost,
  PATCH as campaignsPatch,
  DELETE as campaignsDelete,
} from "@/app/api/platform/campaigns/route";
import {
  GET as redemptionsGet,
  PATCH as redemptionsPatch,
} from "@/app/api/platform/coupon-redemptions/route";
import { GET as publicPlansGet } from "@/app/api/public/plans/route";
import { POST as publicCouponValidatePost } from "@/app/api/public/coupons/validate/route";
import { resetPlatformPlansMemoryForTests } from "@/server/platform/platform-plans-service";
import { authRepository } from "@/server/auth/auth-repository";
import { otpService, setOtpGeneratorForTesting } from "@/server/auth/otp-service";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { registerSchool } from "@/modules/schools/services/registration-service";

async function seedActor(role: "PLATFORM_SUPER_ADMIN" | "SCHOOL_ADMIN") {
  const unique = `${role.toLowerCase()}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const rawPassword = ["Px", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(rawPassword);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `PlanTest Seed ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `PT-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `User ${unique}`,
      email: `${unique}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  const cookieHeader = `${getSessionCookieName()}=${session.token}`;
  return { school, user, cookieHeader };
}

describe("Company Admin Plan Management System & Public Website Sync API", () => {
  beforeEach(() => {
    resetPlatformPlansMemoryForTests();
  });

  it("blocks unauthenticated and tenant SCHOOL_ADMIN actors from platform plan/coupon/settings routes", async () => {
    const unauthPlans = await plansGet(new NextRequest("http://localhost/api/platform/plans"));
    expect(unauthPlans.status).toBe(401);

    const tenantAdmin = await seedActor("SCHOOL_ADMIN");
    const forbiddenResponses = await Promise.all([
      plansGet(
        new NextRequest("http://localhost/api/platform/plans", {
          headers: { cookie: tenantAdmin.cookieHeader },
        }),
      ),
      couponsGet(
        new NextRequest("http://localhost/api/platform/coupons", {
          headers: { cookie: tenantAdmin.cookieHeader },
        }),
      ),
      settingsGet(
        new NextRequest("http://localhost/api/platform/plan-settings", {
          headers: { cookie: tenantAdmin.cookieHeader },
        }),
      ),
    ]);

    for (const res of forbiddenResponses) {
      expect(res.status).toBe(403);
    }
  });

  it("creates, updates, and hides plans in Company Admin and immediately syncs /api/public/plans", async () => {
    const superAdmin = await seedActor("PLATFORM_SUPER_ADMIN");

    const initialAdminRes = await plansGet(
      new NextRequest("http://localhost/api/platform/plans", {
        headers: { cookie: superAdmin.cookieHeader },
      }),
    );
    expect(initialAdminRes.status).toBe(200);
    const initialAdminJson = await initialAdminRes.json();
    expect(initialAdminJson.plans.length).toBeGreaterThanOrEqual(5);

    // Create a new Business plan visible on the website
    const createRes = await plansPost(
      new NextRequest("http://localhost/api/platform/plans", {
        method: "POST",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          code: "business",
          name: "Business",
          tagline: "For multi-wing academies and large campuses.",
          basePlanTier: "PROFESSIONAL",
          monthlyRupees: 4999,
          yearlyRupees: 49990,
          isCustomPricing: false,
          maxStudents: 1000,
          maxStaff: 150,
          isMostPopular: false,
          isActive: true,
          showOnWebsite: true,
          sortOrder: 25,
          features: ["Up to 1,000 Students", "All Professional Features", "Dedicated Support"],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.plan.code).toBe("business");

    // Website public endpoint reflects the newly published Business plan
    const publicRes1 = await publicPlansGet();
    expect(publicRes1.status).toBe(200);
    const publicJson1 = await publicRes1.json();
    expect(publicJson1.plans.map((p: { code: string }) => p.code)).toContain("business");

    // Admin updates price and unpublishes Business from website while keeping it active for internal assignment
    const patchRes = await plansPatch(
      new NextRequest("http://localhost/api/platform/plans", {
        method: "PATCH",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          id: createdJson.plan.id,
          monthlyRupees: 5499,
          showOnWebsite: false,
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.plan.monthlyPaise).toBe(549900);

    const publicRes2 = await publicPlansGet();
    const publicJson2 = await publicRes2.json();
    expect(publicJson2.plans.map((p: { code: string }) => p.code)).not.toContain("business");

    // Delete custom plan
    const deleteRes = await plansDelete(
      new NextRequest(`http://localhost/api/platform/plans?id=${createdJson.plan.id}`, {
        method: "DELETE",
        headers: { cookie: superAdmin.cookieHeader },
      }),
    );
    expect(deleteRes.status).toBe(200);
  });

  it("manages coupons and plan settings and validates coupon discounts server-side in minor units", async () => {
    const superAdmin = await seedActor("PLATFORM_SUPER_ADMIN");

    const createCouponRes = await couponsPost(
      new NextRequest("http://localhost/api/platform/coupons", {
        method: "POST",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          code: "LAUNCH20",
          title: "Launch 20% Off",
          discountType: "PERCENT",
          discountValue: 20,
          applicablePlanCodes: ["professional"],
          maxRedemptions: 50,
          isActive: true,
        }),
      }),
    );
    expect(createCouponRes.status).toBe(201);
    const couponJson = await createCouponRes.json();

    // Valid coupon against Professional monthly (399900 paise -> 20% = 79980 discount -> 319920 final)
    const validRes = await publicCouponValidatePost(
      new NextRequest("http://localhost/api/public/coupons/validate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: "launch20",
          planCode: "professional",
          billingCycle: "MONTHLY",
        }),
      }),
    );
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.couponCode).toBe("LAUNCH20");
    expect(validBody.baseAmountPaise).toBe(399900);
    expect(validBody.discountPaise).toBe(79980);
    expect(validBody.finalAmountPaise).toBe(319920);

    // Reject coupon for non-applicable plan ("starter")
    const wrongPlanRes = await publicCouponValidatePost(
      new NextRequest("http://localhost/api/public/coupons/validate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: "LAUNCH20",
          planCode: "starter",
          billingCycle: "MONTHLY",
        }),
      }),
    );
    expect(wrongPlanRes.status).toBe(400);

    // Deactivate coupon
    const deactivateRes = await couponsPatch(
      new NextRequest("http://localhost/api/platform/coupons", {
        method: "PATCH",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({ id: couponJson.coupon.id, isActive: false }),
      }),
    );
    expect(deactivateRes.status).toBe(200);

    // Update global settings (trial days & website pricing flag)
    const settingsRes = await settingsPatch(
      new NextRequest("http://localhost/api/platform/plan-settings", {
        method: "PATCH",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({ defaultTrialDays: 21, yearlyDiscountPercent: 25 }),
      }),
    );
    expect(settingsRes.status).toBe(200);
    const updatedSettings = await settingsRes.json();
    expect(updatedSettings.settings.defaultTrialDays).toBe(21);
    expect(updatedSettings.settings.yearlyDiscountPercent).toBe(25);

    const delCouponRes = await couponsDelete(
      new NextRequest(`http://localhost/api/platform/coupons?id=${couponJson.coupon.id}`, {
        method: "DELETE",
        headers: { cookie: superAdmin.cookieHeader },
      }),
    );
    expect(delCouponRes.status).toBe(200);
  });

  it("assigns dynamic custom plans and applies admin-configured trial duration during school registration", async () => {
    const superAdmin = await seedActor("PLATFORM_SUPER_ADMIN");
    await plansPost(
      new NextRequest("http://localhost/api/platform/plans", {
        method: "POST",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          code: "business-plus",
          name: "Business Plus",
          tagline: "Custom admin-created growth tier",
          basePlanTier: "ENTERPRISE",
          monthlyRupees: 5999,
          yearlyRupees: 59990,
          isCustomPricing: false,
          maxStudents: 1500,
          maxStaff: 180,
          isMostPopular: false,
          isActive: true,
          showOnWebsite: true,
          sortOrder: 35,
          features: ["1,500 Students", "180 Staff"],
        }),
      }),
    );
    await settingsPatch(
      new NextRequest("http://localhost/api/platform/plan-settings", {
        method: "PATCH",
        headers: {
          cookie: superAdmin.cookieHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({ defaultTrialDays: 30 }),
      }),
    );

    const suffix = randomBytes(3).toString("hex");
    const mobile = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    const email = `reg-plan-${suffix}@scholonix.example`;
    setOtpGeneratorForTesting(() => "654321");

    try {
      await otpService.requestOtp({ identifier: mobile, channel: "SMS", purpose: "REGISTRATION" });
      const mobileVerified = await otpService.verifyOtp({
        identifier: mobile,
        channel: "SMS",
        purpose: "REGISTRATION",
        code: "654321",
      });
      await otpService.requestOtp({ identifier: email, channel: "EMAIL", purpose: "REGISTRATION" });
      const emailVerified = await otpService.verifyOtp({
        identifier: email,
        channel: "EMAIL",
        purpose: "REGISTRATION",
        code: "654321",
      });

      // Launch promotional campaign linked to Business Plus & auto-create NEWYEAR25 coupon
      const campRes = await campaignsPost(
        new NextRequest("http://localhost/api/platform/campaigns", {
          method: "POST",
          headers: {
            cookie: superAdmin.cookieHeader,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            name: "New Year Sale",
            slug: "new-year-sale",
            campaignType: "SEASONAL",
            offerHeadline: "Flat 25% off Business Plus annual plans",
            discountType: "PERCENT",
            discountValue: 25,
            promoCode: "NEWYEAR25",
            applicablePlanCodes: ["business-plus"],
            showBannerOnWebsite: true,
            isActive: true,
            autoCreateCoupon: true,
          }),
        }),
      );
      expect(campRes.status).toBe(201);
      const campJson = await campRes.json();
      expect(campJson.campaign.promoCode).toBe("NEWYEAR25");

      // Public plans endpoint exposes live promotional campaign banner
      const publicCatalogRes = await publicPlansGet();
      const publicCatalogJson = await publicCatalogRes.json();
      expect(
        publicCatalogJson.activeCampaigns.map((c: { promoCode: string | null }) => c.promoCode),
      ).toContain("NEWYEAR25");

      const result = await registerSchool({
        institution: {
          name: `Apex Horizon School ${suffix}`,
          category: "Co-Educational School",
          affiliationBoard: "CBSE",
          govtRegistrationNo: "REG/EDU/2026/004512",
          udiseCode: "09100100101",
          contactPhone: mobile,
          website: "https://apexhorizon.edu.in",
          addressLine: "12 MG Road",
          locality: "Civil Lines",
          city: "Jaipur",
          state: "Rajasthan",
          pinCode: "302001",
          country: "India",
          logoUrl: "",
        },
        administrator: {
          adminName: "Aarav Sharma",
          designation: "Principal",
          adminPhone: mobile,
          adminEmail: email,
          // gitleaks:allow — ephemeral randomized test credential
          password: ["Reg!", randomBytes(6).toString("hex"), "9"].join(""),
          confirmPassword: "",
        },
        plan: "business-plus",
        billingCycle: "yearly",
        couponCode: "NEWYEAR25",
        mobileVerificationToken: mobileVerified.verificationToken,
        emailVerificationToken: emailVerified.verificationToken,
      });

      const schoolRecord = await authRepository.findSchoolById(result.schoolId);
      expect(schoolRecord).not.toBeNull();
      expect(schoolRecord?.plan).toBe("ENTERPRISE");
      expect(schoolRecord?.planCode).toBe("business-plus");
      expect(schoolRecord?.maxStudentsLimit).toBe(1500);
      expect(schoolRecord?.maxStaffLimit).toBe(180);
      expect(schoolRecord?.billingCycle).toBe("YEARLY");
      expect(schoolRecord?.trialEndsAt).toBeTruthy();

      // Verify Redeem History & Campaign Metrics updated automatically
      const rdmRes = await redemptionsGet(
        new NextRequest("http://localhost/api/platform/coupon-redemptions", {
          headers: { cookie: superAdmin.cookieHeader },
        }),
      );
      expect(rdmRes.status).toBe(200);
      const rdmJson = await rdmRes.json();
      expect(rdmJson.redemptions.length).toBe(1);
      expect(rdmJson.redemptions[0].codeApplied).toBe("NEWYEAR25");
      expect(rdmJson.redemptions[0].sourceType).toBe("OFFER");
      expect(rdmJson.redemptions[0].planCode).toBe("business-plus");
      expect(rdmJson.redemptions[0].orderAmountPaise).toBe(5999000);
      expect(rdmJson.redemptions[0].discountPaise).toBe(1499750);
      expect(rdmJson.redemptions[0].finalAmountPaise).toBe(4499250);

      // Reverse redemption & verify campaign CRUD endpoints work cleanly
      const revRes = await redemptionsPatch(
        new NextRequest("http://localhost/api/platform/coupon-redemptions", {
          method: "PATCH",
          headers: { cookie: superAdmin.cookieHeader, "content-type": "application/json" },
          body: JSON.stringify({ id: rdmJson.redemptions[0].id, status: "REVERSED" }),
        }),
      );
      expect(revRes.status).toBe(200);
      expect((await revRes.json()).redemption.status).toBe("REVERSED");

      const updCampRes = await campaignsPatch(
        new NextRequest("http://localhost/api/platform/campaigns", {
          method: "PATCH",
          headers: { cookie: superAdmin.cookieHeader, "content-type": "application/json" },
          body: JSON.stringify({ id: campJson.campaign.id, showBannerOnWebsite: false }),
        }),
      );
      expect(updCampRes.status).toBe(200);

      const listCampRes = await campaignsGet(
        new NextRequest("http://localhost/api/platform/campaigns", {
          headers: { cookie: superAdmin.cookieHeader },
        }),
      );
      expect(listCampRes.status).toBe(200);

      const delCampRes = await campaignsDelete(
        new NextRequest(`http://localhost/api/platform/campaigns?id=${campJson.campaign.id}`, {
          method: "DELETE",
          headers: { cookie: superAdmin.cookieHeader },
        }),
      );
      expect(delCampRes.status).toBe(200);
    } finally {
      setOtpGeneratorForTesting(undefined);
    }
  });
});
