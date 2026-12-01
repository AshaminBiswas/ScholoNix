import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

test.describe("ScholoNix SaaS Core E2E Workflows", () => {
  test("health endpoint reports healthy service status", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("school-management-saas");
  });

  test("landing page loads cleanly and persists light/dark theme toggle", async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");

    await expect(page).toHaveTitle(/ScholoNix/i);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const header = page.locator("header").first();
    await expect(header).toBeVisible();

    if (isMobile) {
      await expect(header.getByRole("button", { name: "Toggle Navigation Menu" })).toBeVisible();
    } else {
      await expect(header.getByRole("link", { name: /Sign In/i })).toBeVisible();
      await expect(header.getByRole("link", { name: /Register/i })).toBeVisible();
    }

    const themeToggle = page.getByTestId("theme-toggle").first();
    await expect(themeToggle).toBeVisible();
    await expect(themeToggle).toHaveAttribute("aria-label", /Switch to (dark|light) mode/);

    const html = page.locator("html");
    const initialTheme = await html.getAttribute("data-theme");
    await themeToggle.click();

    const toggledTheme = initialTheme === "dark" ? "light" : "dark";
    await expect(html).toHaveAttribute("data-theme", toggledTheme);

    await page.reload();
    await expect(page.getByTestId("theme-toggle").first()).toHaveAttribute(
      "aria-label",
      /Switch to (dark|light) mode/,
    );
    await expect(html).toHaveAttribute("data-theme", toggledTheme);

    // Restore initial preference to keep browser state clean
    await page.getByTestId("theme-toggle").first().click();
    await expect(html).toHaveAttribute("data-theme", initialTheme ?? "light");

    expect(pageErrors).toEqual([]);
  });

  test("public SaaS pages (/features, /pricing, /for-schools) render without runtime errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    for (const route of ["/features", "/pricing", "/for-schools"]) {
      const response = await page.goto(route);
      expect(response?.status()).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15000 });
    }

    expect(pageErrors).toEqual([]);
  });

  test("school login page supports Email OTP workflow with mocked auth boundary", async ({
    page,
  }) => {
    const syntheticEmail = `principal.${Date.now()}@e2etest.edu.in`;

    await page.route("**/api/auth/otp", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { cooldownSeconds: 60 },
        }),
      });
    });

    await page.route("**/api/auth/login", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { message: "Invalid OTP code for synthetic test" },
        }),
      });
    });

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "School Login", level: 1 })).toBeVisible();
    await expect(page.getByTestId("theme-toggle").first()).toHaveAttribute(
      "aria-label",
      /Switch to (dark|light) mode/,
    );

    await page.getByRole("button", { name: "Email", exact: true }).click();
    const emailInput = page.locator("#login-email-input");
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await expect(emailInput).toHaveValue("");
    await emailInput.fill(syntheticEmail);

    await page.locator("#send-email-otp-btn").click();
    await expect(page.getByRole("heading", { name: "OTP Verification", level: 2 })).toBeVisible();
    for (let i = 0; i < 6; i++) {
      await page.locator(`#otp-box-${i}`).fill(String(i + 1));
    }
    await page.getByRole("button", { name: "Verify & Sign In" }).click();

    await expect(page.getByText(/Invalid OTP code for synthetic test/i)).toBeVisible();
  });

  test("school registration wizard validates steps 1 through 3 with synthetic institution data", async ({
    page,
  }) => {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const email = `admin.${Date.now()}@e2etest.edu.in`;
    const passphrase = `Test!${randomBytes(6).toString("hex")}9`;

    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/step=1/);

    await page.locator("input[placeholder*='Sunrise']").fill(`Synthetic Academy ${suffix}`);
    await page.locator("#register-govt-reg-no").fill(`REG/EDU/2026/${suffix}`);
    await page.locator("#register-udise-code").fill("29200100101");
    await page.locator("input[placeholder*='98765 43210']").first().fill(phone);
    await page.locator("input[placeholder*='Green Valley Road']").fill("Plot 12, Sector 4");
    await page.locator("input[placeholder*='Noida']").fill("Bengaluru");

    const stateSelect = page.locator("select").nth(2);
    if (await stateSelect.isVisible()) {
      await stateSelect.selectOption("Karnataka");
    }

    await page.locator("input[placeholder*='201301']").fill("560001");
    await page.locator("#continue-to-admin-btn").click();

    await expect(page).toHaveURL(/step=2/);
    await expect(page.getByRole("heading", { name: "Administrator Details", level: 2 })).toBeVisible();

    await page.locator("input[placeholder*='Rohan Mehta']").fill("Synthetic Admin");
    await page.locator("input[placeholder*='98765 43210']").fill(phone);
    await page.locator("input[placeholder*='principal@sunrise']").fill(email);
    await page.locator("input[type='password']").first().fill(passphrase);
    await page.locator("input[type='password']").nth(1).fill(passphrase);
    await page.locator("#continue-to-verify-mobile-btn").click();

    await expect(page).toHaveURL(/step=3/);
    await expect(page.getByRole("heading", { name: "Verify & Confirm", level: 2 })).toBeVisible();
  });

  test("unauthenticated users and API callers are blocked from tenant workspaces", async ({
    page,
    request,
  }) => {
    await page.context().clearCookies();
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });

    await page.goto("/dashboard?demo=true", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });

    for (const endpoint of [
      "/api/school/dashboard",
      "/api/school/schools",
      "/api/school/admissions/overview",
    ]) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
    }
  });
});
