// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
    replace: vi.fn(),
  }),
}));

import { SchoolLoginPage } from "@/modules/authentication/components/school-login-page";

describe("SchoolLoginPage role options (app.scholonix.com)", () => {
  afterEach(() => {
    cleanup();
  });

  it("exposes only Teacher and Admin login options and removes Student and Parent tabs", () => {
    render(<SchoolLoginPage />);

    const teacherTab = screen.getByRole("tab", { name: "Teacher" });
    const adminTab = screen.getByRole("tab", { name: "Admin" });

    expect(teacherTab).toBeTruthy();
    expect(adminTab).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /student/i })).toBeNull();
    expect(screen.queryByRole("tab", { name: /parent/i })).toBeNull();
    expect(screen.queryByText("Student Sign In")).toBeNull();
    expect(screen.queryByText("Parent Sign In")).toBeNull();

    // Default Teacher title shown
    expect(screen.getByRole("heading", { name: "Teacher Sign In" })).toBeTruthy();

    // Switching to Admin updates heading cleanly
    fireEvent.click(adminTab);
    expect(screen.getByRole("heading", { name: "Admin Sign In" })).toBeTruthy();
  });
});
