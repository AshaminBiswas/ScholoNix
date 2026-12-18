// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const pushMock = vi.fn();
const prefetchMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    prefetch: prefetchMock,
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(""),
}));

import { SchoolLoginPage } from "@/modules/authentication/components/school-login-page";
import { AccountVerificationWizard } from "@/modules/authentication/components/account-verification-wizard";

describe("Teacher Verification Auto-Redirect & Verification Page", () => {
  beforeEach(() => {
    pushMock.mockReset();
    prefetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("automatically redirects teacher to verification page when login returns ACCOUNT_VERIFICATION_PENDING", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "ACCOUNT_VERIFICATION_PENDING",
            message:
              "Account verification is pending. Both email and mobile verification must be completed.",
            redirectTo: "/sunriseschool/verify-account",
          },
          data: {
            requiresVerification: true,
            redirectTo: "/sunriseschool/verify-account",
          },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<SchoolLoginPage lockedSchoolSlug="sunriseschool" />);

    fireEvent.click(screen.getByRole("button", { name: /password/i }));
    fireEvent.change(screen.getByPlaceholderText(/teacher@sunriseis\.edu\.in or Teacher ID/i), {
      target: { value: "asha@sunriseschool.edu" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "SecretPass123!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/sunriseschool/verify-account");
    });
  });

  it("guides teacher through verifying both email and mobile OTPs and redirects to Teacher Portal", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      // 1. Initial GET /api/auth/verify-contacts
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              userId: "u-1",
              name: "Asha Kulkarni",
              role: "TEACHER",
              email: "asha@sunriseschool.edu",
              phone: "+919876543210",
              emailVerified: false,
              phoneVerified: false,
              requiresEmailVerification: true,
              requiresPhoneVerification: true,
              requiresVerification: true,
              hasFullSession: false,
              completed: false,
              school: { id: "s-1", name: "Sunrise School", slug: "sunriseschool" },
              redirectTo: "/sunriseschool/teacher",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // 2. SEND_OTP EMAIL
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { destinationMasked: "a***a@sunriseschool.edu", cooldownSeconds: 60 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // 3. VERIFY_OTP EMAIL
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              email: "asha@sunriseschool.edu",
              phone: "+919876543210",
              emailVerified: true,
              phoneVerified: false,
              requiresEmailVerification: false,
              requiresPhoneVerification: true,
              requiresVerification: true,
              hasFullSession: false,
              completed: false,
              redirectTo: "/sunriseschool/teacher",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // 4. SEND_OTP SMS
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { destinationMasked: "+91 98*** **210", cooldownSeconds: 60 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // 5. VERIFY_OTP SMS
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              email: "asha@sunriseschool.edu",
              phone: "+919876543210",
              emailVerified: true,
              phoneVerified: true,
              requiresEmailVerification: false,
              requiresPhoneVerification: false,
              requiresVerification: false,
              hasFullSession: true,
              completed: true,
              school: { id: "s-1", name: "Sunrise School", slug: "sunriseschool" },
              redirectTo: "/sunriseschool/teacher",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    render(<AccountVerificationWizard lockedSchoolSlug="sunriseschool" schoolName="Sunrise School" />);

    await waitFor(() => {
      expect(screen.getByText("0/2 verified")).toBeTruthy();
    });

    expect((screen.getByLabelText("Email Address") as HTMLInputElement).value).toBe(
      "asha@sunriseschool.edu",
    );
    expect((screen.getByLabelText("Mobile Number") as HTMLInputElement).value).toBe(
      "+919876543210",
    );

    // Send & verify Email OTP
    fireEvent.click(screen.getByRole("button", { name: /send email otp/i }));
    await waitFor(() => {
      expect(screen.getByLabelText("Email 6-digit OTP")).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Email 6-digit OTP"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify email/i }));

    await waitFor(() => {
      expect(screen.getByText("1/2 verified")).toBeTruthy();
    });

    // Send & verify Mobile OTP
    fireEvent.click(screen.getByRole("button", { name: /send sms otp/i }));
    await waitFor(() => {
      expect(screen.getByLabelText("Mobile 6-digit OTP")).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Mobile 6-digit OTP"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify mobile/i }));

    await waitFor(() => {
      expect(screen.getByText("2/2 verified")).toBeTruthy();
      expect(screen.getByText("Account Verified!")).toBeTruthy();
    });

    await waitFor(
      () => {
        expect(pushMock).toHaveBeenCalledWith("/sunriseschool/teacher");
      },
      { timeout: 2500 },
    );

    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
