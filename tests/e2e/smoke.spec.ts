import { test, expect } from "@playwright/test";

test.describe("Platform Smoke & Corporate Landing Page Tests", () => {
  test("health endpoint is responsive", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    expect(data.status).toBe("ok");
    expect(data.service).toBe("school-management-saas");
  });

  test("corporate landing page renders all key sections without fake metrics", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");

    // 1. Title & Header
    await expect(page).toHaveTitle(/ScholoNix/);
    const header = page.locator("header").first();
    if (isMobile) {
      await expect(
        header.getByRole("button", { name: "Toggle Navigation Menu" }),
      ).toBeVisible();
    } else {
      await expect(header.getByRole("link", { name: "Features" })).toBeVisible();
      await expect(header.getByRole("link", { name: "For Schools" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Pricing" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Security" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Sign In" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Start Free Trial" })).toBeVisible();
    }

    // 2. Hero Section
    const h1 = page.locator("h1");
    await expect(h1).toContainText("Run Your School");
    await expect(h1).toContainText("Connected Platform");
    await expect(page.locator("#hero-register-btn")).toBeVisible();
    await expect(page.locator("#hero-demo-btn")).toBeVisible();

    // 3. Honest Board Readiness & Capability Strip
    await expect(page.getByText("Curriculum & Board Ready")).toBeVisible();
    await expect(page.getByText("CBSE", { exact: true })).toBeVisible();
    await expect(page.getByText("Dedicated Portals")).toBeVisible();
    await expect(page.getByText("Report Card Themes", { exact: true })).toBeVisible();

    // 4. Problem vs Unified OS
    await expect(
      page.getByRole("heading", { name: "Replace 5 Disconnected Apps With One Unified System" }),
    ).toBeVisible();

    // 5. Role-Based Showcase Tabs
    await expect(
      page.getByRole("heading", { name: "One Platform, Tailored for Every Role" }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Teachers" }).click();
    await expect(page.getByText("Teacher Exams & Class Hub")).toBeVisible();

    // 6. Core Platform Modules Bento Grid
    await expect(
      page.getByRole("heading", { name: "Everything Your School Needs" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Examinations & 12-Theme Report Card Studio" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "P2P & Group Calling with 100 MB Secure Chat" }),
    ).toBeVisible();

    // 7. Mobile Apps, ROI Calculator, Security, Pricing, Onboarding & FAQs
    await expect(
      page.getByRole("heading", { name: "Two Focused Mobile Apps. Four Built-In Languages." }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Estimate Your School's Annual Time Savings" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Built to Protect Every Student Record and Fee Ledger" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Simple & Transparent Pricing" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "From Sign-Up to Live Campus in 4 Steps" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Frequently Asked Questions" }),
    ).toBeVisible();

    // 8. Footer contains zero dead "#" links
    const deadLinks = await page.locator('footer a[href^="#"]').count();
    expect(deadLinks).toBe(0);
    await expect(page.locator("footer").getByRole("link", { name: "Privacy Policy" })).toBeVisible();
    await expect(page.locator("footer").getByRole("link", { name: "Terms of Service" })).toBeVisible();
  });

  test("landing page primary CTA navigates to registration wizard", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const heroCta = page.locator("#hero-register-btn");
    await heroCta.scrollIntoViewIfNeeded();
    await heroCta.click();
    await expect(page).toHaveURL(/\/register/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Register Your School", level: 1 }),
    ).toBeVisible();
  });

  test("landing page demo button navigates to /contact", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const demoBtn = page.locator("#hero-demo-btn");
    await demoBtn.scrollIntoViewIfNeeded();
    await demoBtn.click();
    await expect(page).toHaveURL(/\/contact/, { timeout: 15000 });
  });

  test("landing page is responsive on mobile with zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const hamburger = page.getByRole("button", { name: "Toggle Navigation Menu" });
    await expect(hamburger).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    await hamburger.click();
    const mobileDrawer = page.locator("#marketing-mobile-nav");
    await expect(mobileDrawer.getByRole("link", { name: "Features" })).toBeVisible();
    await expect(mobileDrawer.getByRole("link", { name: "Security" })).toBeVisible();
    await expect(mobileDrawer.getByRole("link", { name: "Sign In" })).toBeVisible();
    await expect(mobileDrawer.getByRole("link", { name: "Start Free Trial →" })).toBeVisible();

    await hamburger.click();
    await expect(mobileDrawer).toBeHidden();
  });

  test("hero dashboard preview switches tabs and replays animation cleanly", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByText("Good Morning, Principal 👋")).toBeVisible();
    await expect(page.getByText("Live Campus")).toBeVisible();
    await expect(page.getByText("1,248")).toBeVisible();
    await expect(page.getByText("₹5,48,000")).toBeVisible();
    await expect(page.getByText("96.4%")).toBeVisible();

    await expect(page.locator("svg circle[stroke='#16B84E']")).toBeVisible();
    await expect(page.getByText("Fee Collection Trend")).toBeVisible();

    // Switch preview tabs
    await page.getByRole("tab", { name: "12 Report Themes" }).click();
    await expect(page.getByText("Report Card Theme Studio")).toBeVisible();
    await page.getByRole("tab", { name: "Live Comms" }).click();
    await expect(page.getByText("Encrypted School Calling & Chat")).toBeVisible();
    await page.getByRole("tab", { name: "Principal View" }).click();

    await page.getByRole("button", { name: "Replay live dashboard animations" }).click();
    await expect(page.getByText("1,248")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("96.4%")).toBeVisible({ timeout: 10000 });
  });
});
