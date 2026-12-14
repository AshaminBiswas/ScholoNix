import { createHmac, randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as billingGet, POST as billingPost } from "@/app/api/school/billing/route";
import { GET as studentsGet } from "@/app/api/school/students/route";
import { GET as studentsExportGet } from "@/app/api/school/students/export/route";
import { GET as liveBusGet } from "@/app/api/school/transport/live/route";
import { POST as razorpayWebhookPost } from "@/app/api/webhooks/razorpay/route";
import { POST as stripeWebhookPost } from "@/app/api/webhooks/stripe/route";
import { POST as lifecycleRunPost } from "@/app/api/platform/billing/lifecycle/run/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { billingLifecycleRepository } from "@/server/platform/billing-lifecycle-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedBillingSchool(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Bill", randomBytes(8).toString("hex"), "7!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Billing School ${unique}`,
      slug: `bill-school-${unique.toLowerCase()}`,
      code: `BL-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Admin ${tag}`,
      email: `bill-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const { user: superAdmin } = await authRepository.createUserWithSchool({
    school: {
      name: `Platform Root ${unique}`,
      slug: `plat-root-${unique.toLowerCase()}`,
      code: `PR-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Platform Super ${tag}`,
      email: `plat-super-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9199${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "PLATFORM_SUPER_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const superAdminCookie = `${cookieName}=${(await sessionService.createSession(superAdmin)).token}`;

  const invoice = await platformRepository.createInvoice(admin.id, {
    schoolId: school.id,
    idempotencyKey: `inv-${unique}`,
    plan: "ESSENTIAL",
    billingCycle: "MONTHLY",
    amountRupees: 2999,
    periodStart: new Date().toISOString(),
    periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });

  const paidAddonInvoice = await platformRepository.createInvoice(superAdmin.id, {
    schoolId: school.id,
    idempotencyKey: `inv-addon-${unique}`,
    plan: "ESSENTIAL",
    billingCycle: "MONTHLY",
    amountRupees: 999,
    periodStart: new Date().toISOString(),
    periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });
  await platformRepository.updateInvoice({
    invoiceId: paidAddonInvoice.id,
    status: "PAID",
    paymentMode: "RAZORPAY",
    paymentReference: `pay_addon_${unique}`,
  });

  return { school, admin, adminCookie, superAdminCookie, invoice, paidAddonInvoice };
}

describe("Billing & Entitlement Lifecycle Automation", () => {
  it("supports Addon unlocks, TenantUsageCounter sync, Razorpay/Stripe webhooks, GRACE_PERIOD -> SUSPENDED sweep, and rejects self-declared school billing bypasses", async () => {
    // gitleaks:allow — ephemeral randomized test secrets
    process.env.RAZORPAY_WEBHOOK_SECRET = randomBytes(16).toString("hex");
    process.env.STRIPE_WEBHOOK_SECRET = randomBytes(16).toString("hex");
    process.env.CRON_SECRET = randomBytes(16).toString("hex");

    const { school, adminCookie, superAdminCookie, invoice, paidAddonInvoice } =
      await seedBillingSchool("Auto");

    // 1. ESSENTIAL school initially blocked from transportLiveGps (403)
    const beforeAddon = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(beforeAddon.status).toBe(403);

    // 2. Unverified school self-assign without paid invoice & usage override are rejected (403)
    const unverifiedAddon = await billingPost(
      new NextRequest("http://localhost/api/school/billing", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "ASSIGN_ADDON",
          addonCode: "LIVE_GPS_ADDON",
          quantity: 1,
        }),
      }),
    );
    expect(unverifiedAddon.status).toBe(403);

    const selfSyncUsage = await billingPost(
      new NextRequest("http://localhost/api/school/billing", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SYNC_USAGE",
          metricKey: "students",
          periodKey: "LIFETIME",
          currentValue: 412,
          softLimit: 900,
          hardLimit: 1000,
        }),
      }),
    );
    expect(selfSyncUsage.status).toBe(403);

    // 3. Assign LIVE_GPS_ADDON with verified paid invoice + EXTRA_STUDENTS_250 by Platform Admin
    const assignGps = await billingPost(
      new NextRequest("http://localhost/api/school/billing", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "ASSIGN_ADDON",
          addonCode: "LIVE_GPS_ADDON",
          quantity: 1,
          invoiceId: paidAddonInvoice.id,
        }),
      }),
    );
    expect(assignGps.status).toBe(200);

    const assignCap = await billingPost(
      new NextRequest(`http://localhost/api/school/billing?schoolId=${school.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: superAdminCookie },
        body: JSON.stringify({
          action: "ASSIGN_ADDON",
          addonCode: "EXTRA_STUDENTS_250",
          quantity: 2,
        }),
      }),
    );
    expect(assignCap.status).toBe(200);

    const syncUsage = await billingPost(
      new NextRequest(`http://localhost/api/school/billing?schoolId=${school.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: superAdminCookie },
        body: JSON.stringify({
          action: "SYNC_USAGE",
          metricKey: "students",
          periodKey: "LIFETIME",
          currentValue: 412,
          softLimit: 900,
          hardLimit: 1000,
        }),
      }),
    );
    expect(syncUsage.status).toBe(200);

    // Add-on unlocked transportLiveGps and boosted maxStudents by 500 (500 + 500 = 1000)
    const afterAddon = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(afterAddon.status).toBe(200);

    const overviewRes = await billingGet(
      new NextRequest("http://localhost/api/school/billing", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(overviewRes.status).toBe(200);
    const overviewJson = await overviewRes.json();
    expect(overviewJson.overview.entitlements.limits.maxStudents).toBeGreaterThanOrEqual(1000);
    expect(overviewJson.overview.usageCounters).toHaveLength(1);

    // 4. Invalid webhook signatures and stale Stripe timestamps rejected with 401
    const badRzp = await razorpayWebhookPost(
      new NextRequest("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: { "x-razorpay-signature": "invalid-sig" },
        body: JSON.stringify({ event: "payment.captured" }),
      }),
    );
    expect(badRzp.status).toBe(401);

    const staleBody = JSON.stringify({ id: "evt_stale", type: "invoice.payment_succeeded" });
    const staleTs = "1700000000";
    const staleStripeSig = `t=${staleTs},v1=${createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(`${staleTs}.${staleBody}`)
      .digest("hex")}`;
    const staleStripe = await stripeWebhookPost(
      new NextRequest("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": staleStripeSig },
        body: staleBody,
      }),
    );
    expect(staleStripe.status).toBe(401);

    // 5. Razorpay payment.failed transitions school -> GRACE_PERIOD + idempotent replay
    const rzpFailBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_fail_001",
            amount: 299900,
            currency: "INR",
            notes: { schoolId: school.id, invoiceId: invoice.id },
          },
        },
      },
    });
    const rzpFailSig = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rzpFailBody)
      .digest("hex");

    const rzpFailRes = await razorpayWebhookPost(
      new NextRequest("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": rzpFailSig,
          "x-razorpay-event-id": "evt_rzp_fail_001",
        },
        body: rzpFailBody,
      }),
    );
    expect(rzpFailRes.status).toBe(200);
    const rzpFailJson = await rzpFailRes.json();
    expect(rzpFailJson.processed).toBe(true);

    // Duplicate delivery is idempotent
    const rzpDupRes = await razorpayWebhookPost(
      new NextRequest("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": rzpFailSig,
          "x-razorpay-event-id": "evt_rzp_fail_001",
        },
        body: rzpFailBody,
      }),
    );
    expect(rzpDupRes.status).toBe(200);
    expect((await rzpDupRes.json()).duplicate).toBe(true);

    // 6. Simulate expired gracePeriodEndsAt and run automated lifecycle sweep -> SUSPENDED
    await billingLifecycleRepository.updateSchoolLifecycleState(school.id, {
      subscriptionStatus: "GRACE_PERIOD",
      gracePeriodEndsAt: new Date(Date.now() - 60_000),
    });

    const sweepRes = await lifecycleRunPost(
      new NextRequest("http://localhost/api/platform/billing/lifecycle/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-cron-secret": process.env.CRON_SECRET,
        },
        body: JSON.stringify({}),
      }),
    );
    expect(sweepRes.status).toBe(200);
    const sweepJson = await sweepRes.json();
    expect(sweepJson.result.transitionedToSuspended).toBeGreaterThanOrEqual(1);

    // 7. While SUSPENDED: operational routes blocked (403 SCHOOL_SUSPENDED), export-only allowed, and self-declared PAY_INVOICE rejected (403)
    const blockedStudents = await studentsGet(
      new NextRequest("http://localhost/api/school/students", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(blockedStudents.status).toBe(403);
    const blockedJson = await blockedStudents.json();
    expect(blockedJson.error.code).toBe("SCHOOL_SUSPENDED");
    expect(blockedJson.error.exportAllowed).toBe(true);

    const exportAllowed = await studentsExportGet(
      new NextRequest("http://localhost/api/school/students/export", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(exportAllowed.status).toBe(200);

    const selfPayAttempt = await billingPost(
      new NextRequest("http://localhost/api/school/billing", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "PAY_INVOICE",
          invoiceId: invoice.id,
          paymentMode: "RAZORPAY",
          paymentReference: "fake_self_pay_001",
        }),
      }),
    );
    expect(selfPayAttempt.status).toBe(403);

    // 8. Stripe webhook with amount mismatch fails validation (400)
    const stripeMismatchBody = JSON.stringify({
      id: "evt_stripe_mismatch_001",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: "in_mismatch",
          amount_paid: 1000,
          currency: "inr",
          metadata: { schoolId: school.id, invoiceId: invoice.id },
        },
      },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const stripeMismatchSig = `t=${ts},v1=${createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(`${ts}.${stripeMismatchBody}`)
      .digest("hex")}`;

    const mismatchRes = await stripeWebhookPost(
      new NextRequest("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": stripeMismatchSig },
        body: stripeMismatchBody,
      }),
    );
    expect(mismatchRes.status).toBe(400);

    // 9. Signed Stripe webhook settles overdue invoice -> reactivates school!
    const stripePaidBody = JSON.stringify({
      id: "evt_stripe_paid_001",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: "in_paid_001",
          payment_intent: "pi_settled_001",
          amount_paid: 299900,
          currency: "inr",
          metadata: { schoolId: school.id, invoiceId: invoice.id },
        },
      },
    });
    const tsPaid = String(Math.floor(Date.now() / 1000));
    const stripePaidSig = `t=${tsPaid},v1=${createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(`${tsPaid}.${stripePaidBody}`)
      .digest("hex")}`;
    const stripePaidRes = await stripeWebhookPost(
      new NextRequest("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": stripePaidSig },
        body: stripePaidBody,
      }),
    );
    expect(stripePaidRes.status).toBe(200);
    expect((await stripePaidRes.json()).processed).toBe(true);

    // Operational access restored immediately
    const restoredStudents = await studentsGet(
      new NextRequest("http://localhost/api/school/students", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(restoredStudents.status).toBe(200);
  });
});
