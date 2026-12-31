// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteMotionShell } from "@/components/motion/site-motion-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/features",
}));

describe("SiteMotionShell", () => {
  const scrollToMock = vi.fn();

  beforeEach(() => {
    scrollToMock.mockClear();
    Object.defineProperty(window, "scrollTo", {
      writable: true,
      value: scrollToMock,
    });
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: "",
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 2000,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 0,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("reveals the scroll-to-top button after scrolling past threshold and scrolls smoothly to top", async () => {
    render(<SiteMotionShell />);
    const btn = screen.getByTestId("scroll-to-top");
    expect(btn.getAttribute("aria-hidden")).toBe("true");

    act(() => {
      window.scrollY = 600;
      window.dispatchEvent(new Event("scroll"));
    });

    await waitFor(() => {
      expect(btn.getAttribute("aria-hidden")).toBe("false");
    });

    fireEvent.click(btn);
    expect(scrollToMock).toHaveBeenCalledWith({
      top: 0,
      behavior: "smooth",
    });
  });

  it("smooth-scrolls same-page hash anchor links", () => {
    const section = document.createElement("section");
    section.id = "target-section";
    const scrollIntoViewMock = vi.fn();
    section.scrollIntoView = scrollIntoViewMock;
    document.body.appendChild(section);

    const anchor = document.createElement("a");
    anchor.href = "#target-section";
    document.body.appendChild(anchor);

    render(<SiteMotionShell />);
    fireEvent.click(anchor);

    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });

    anchor.remove();
    section.remove();
  });
});
