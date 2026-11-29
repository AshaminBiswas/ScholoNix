// @vitest-environment jsdom
import { randomBytes } from "node:crypto";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ForgotPasswordWizard } from "@/modules/authentication/components/forgot-password-wizard";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const RESET_STATE_STORAGE_KEY = "scholonix_password_reset_state";

describe("ForgotPasswordWizard verification session guard on reset-password", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/reset-password");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows Verification Required instead of claiming verified when no OTP verification session exists", async () => {
    render(<ForgotPasswordWizard initialStep={3} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Verification Required", level: 2 })).toBeTruthy();
    });

    expect(screen.queryByText(/Your account is verified/i)).toBeNull();
    expect(screen.queryByLabelText(/New Password/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Create New Password/i })).toBeNull();

    const recoverLink = screen.getByRole("link", { name: /Verify Your Account/i });
    expect(recoverLink.getAttribute("href")).toBe("/forgot-password?step=1");
  });

  it("shows password creation form when a valid OTP verification session exists, and clears verified state if token expires on submit", async () => {
    const syntheticSessionProof = randomBytes(16).toString("hex");
    window.sessionStorage.setItem(
      RESET_STATE_STORAGE_KEY,
      JSON.stringify({
        channel: "email",
        countryDialCode: "+91",
        phoneDigits: "",
        phone: "",
        email: "synthetic.admin@e2etest.edu.in",
        verificationToken: syntheticSessionProof,
      }),
    );

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "VERIFICATION_EXPIRED",
            message:
              "Your verification session has expired or was already used. Please request a new OTP.",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<ForgotPasswordWizard initialStep={3} />);

    await waitFor(() => {
      expect(screen.getByText(/Your account is verified\. Now set a new password\./i)).toBeTruthy();
    });

    const newPwInput = screen.getByPlaceholderText("Enter new password");
    const confirmPwInput = screen.getByPlaceholderText("Confirm new password");
    fireEvent.change(newPwInput, { target: { value: "Testpass1!" } });
    fireEvent.change(confirmPwInput, { target: { value: "Testpass1!" } });

    const submitBtn = screen.getByRole("button", { name: /Create New Password/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(/Your verification session has expired or was already used/i),
      ).toBeTruthy();
      expect(screen.getByRole("heading", { name: "Verification Required", level: 2 })).toBeTruthy();
    });

    expect(screen.queryByText(/Your account is verified/i)).toBeNull();
  });
});
