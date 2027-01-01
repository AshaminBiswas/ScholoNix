// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import { DEFAULT_WEBSITE_CONFIG } from "@/config/website-themes";
import { FaqsPage } from "@/modules/marketing/components/faqs-page";
import { HelpPage } from "@/modules/marketing/components/help-page";
import { BlogPage } from "@/modules/marketing/components/blog-page";
import { GuidesPage } from "@/modules/marketing/components/guides-page";
import { ContactPage } from "@/modules/marketing/components/contact-page";
import { ForSchoolsPage } from "@/modules/marketing/components/for-schools-page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("Redesigned Marketing & CMS-Backed Pages", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders redesigned Help, FAQ, Blog, Guides, Contact, and ForSchools pages using current theme hero and unified footer", () => {
    const pages = [
      <FaqsPage key="faqs" />,
      <HelpPage key="help" />,
      <BlogPage key="blog" />,
      <GuidesPage key="guides" />,
      <ContactPage key="contact" />,
      <ForSchoolsPage key="schools" />,
    ];

    for (const pageNode of pages) {
      const { container, unmount } = render(
        <ThemeProvider>
          <WebsiteConfigProvider config={DEFAULT_WEBSITE_CONFIG}>
            {pageNode}
          </WebsiteConfigProvider>
        </ThemeProvider>,
      );

      expect(container.querySelector("header")).toBeTruthy();
      expect(container.querySelector("footer")).toBeTruthy();
      expect(container.querySelector(".ek-hero-bg")).toBeTruthy();
      expect(container.querySelectorAll('a[href="#"]').length).toBe(0);
      unmount();
    }
  });

  it("filters FAQs and searches live from CMS items", () => {
    render(
      <ThemeProvider>
        <WebsiteConfigProvider config={DEFAULT_WEBSITE_CONFIG}>
          <FaqsPage
            items={[
              {
                id: "faq-a",
                slug: "faq-a",
                categoryId: "billing",
                categoryName: "Billing",
                question: "How does GST invoicing work?",
                answer: "GST invoices are generated automatically in exact minor units.",
                isPublished: true,
                sortOrder: 1,
                updatedAt: "2027-01-01T00:00:00.000Z",
              },
              {
                id: "faq-b",
                slug: "faq-b",
                categoryId: "security",
                categoryName: "Security",
                question: "How is tenant data isolated?",
                answer: "Every school row uses PostgreSQL Row-Level Security.",
                isPublished: true,
                sortOrder: 2,
                updatedAt: "2027-01-01T00:00:00.000Z",
              },
            ]}
          />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText("How does GST invoicing work?")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search FAQs"), {
      target: { value: "tenant" },
    });
    expect(screen.queryByText("How does GST invoicing work?")).toBeNull();
    expect(screen.getByText("How is tenant data isolated?")).toBeTruthy();
  });
});
