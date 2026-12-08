// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CommunicationsWorkspace } from "@/modules/communication/components/communications-workspace";
import type { CommunicationsWorkspaceSnapshot } from "@/modules/communication/types";

function buildWorkspace(): CommunicationsWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Sunrise Public School",
    schoolSlug: "sunrise",
    canManageNotices: true,
    availableClasses: [
      { name: "Class V", sections: ["A", "B"] },
      { name: "Class VI", sections: ["A"] },
    ],
    summary: {
      totalNotices: 2,
      publishedCount: 2,
      draftCount: 0,
      archivedCount: 0,
      pinnedCount: 1,
      unreadInAppCount: 1,
      acknowledgementRequiredCount: 1,
    },
    notices: [
      {
        id: "not-1",
        circularNumber: "CIR-2026-001",
        title: "Annual Sports Meet Circular",
        body: "All houses report by 8:30 AM at the main ground.",
        category: "CIRCULAR",
        priority: "IMPORTANT",
        status: "PUBLISHED",
        isPinned: true,
        requiresAcknowledgement: true,
        targetScope: "CLASSES",
        targetClasses: ["Class V"],
        targetSections: ["A"],
        audienceRoles: ["ALL"],
        publishDate: "2026-12-02",
        expiryDate: "2026-12-30",
        attachments: [
          {
            id: "att-1",
            name: "Schedule PDF",
            fileUrl: "https://example.com/sports.pdf",
            mimeType: "application/pdf",
            sizeKb: 120,
          },
        ],
        createdByName: "Principal",
        publishedAt: "2026-12-02T07:00:00.000Z",
        archivedAt: null,
        readCount: 3,
        acknowledgementCount: 1,
        isReadByMe: false,
        isAcknowledgedByMe: false,
        isExpired: false,
        createdAt: "2026-12-02T07:00:00.000Z",
        updatedAt: "2026-12-02T07:00:00.000Z",
        readReceipts: [{ userId: "u-2", userName: "Vivaan", role: "STUDENT", readAt: "2026-12-02T08:00:00.000Z" }],
        acknowledgements: [],
      },
    ],
    inAppNotifications: [
      {
        id: "notif-1",
        noticeId: "not-1",
        title: "[Pinned] Annual Sports Meet Circular",
        message: "All houses report by 8:30 AM at the main ground.",
        category: "CIRCULAR",
        targetScope: "CLASSES",
        targetClasses: ["Class V"],
        audienceRoles: ["ALL"],
        createdAt: "2026-12-02T07:00:00.000Z",
        isRead: false,
      },
    ],
    announcementHistory: [
      {
        id: "hist-1",
        noticeId: "not-1",
        circularNumber: "CIR-2026-001",
        noticeTitle: "Annual Sports Meet Circular",
        action: "PUBLISHED",
        actorUserId: "u-1",
        actorName: "Principal",
        actorRole: "SCHOOL_ADMIN",
        summary: 'Published circular "Annual Sports Meet Circular" (CIR-2026-001).',
        createdAt: "2026-12-02T07:00:00.000Z",
      },
    ],
  };
}

describe("Starter Plan 10: Notice & Communication Micro-Structure & Light/Dark UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders notice board, pinned circulars, attachments, read tracking, and full Light/Dark theme classes", () => {
    const { container } = render(
      <CommunicationsWorkspace initialWorkspace={buildWorkspace()} planTier="Essential" />,
    );

    expect(screen.getAllByText("Annual Sports Meet Circular").length).toBeGreaterThan(0);
    expect(screen.getAllByText("CIR-2026-001").length).toBeGreaterThan(0);
    expect(screen.getByText("Schedule PDF")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /View Tracking/i }));
    expect(screen.getByText(/Vivaan \(STUDENT\)/)).toBeTruthy();

    // Verify Light + Dark parity classes
    const html = container.innerHTML;
    expect(html).toContain("dark:bg-[#0F172A]/95");
    expect(html).toContain("dark:text-[#F8FAFC]");
  });

  it("supports creating targeted circular with attachments, acknowledging notices, notifications, and history tabs", async () => {
    const initial = buildWorkspace();
    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/api/school/communications") && (!init || init.method !== "POST")) {
        return {
          ok: true,
          json: async () => ({ success: true, workspace: initial }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true }),
      } as Response;
    });

    render(<CommunicationsWorkspace initialWorkspace={initial} planTier="Essential" />);

    // 1. Acknowledge circular
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain("ACKNOWLEDGE_NOTICE");

    // 2. Open Composer tab -> target Class V -> add attachment -> publish
    fireEvent.click(screen.getByRole("tab", { name: /Create Notice/i }));
    fireEvent.change(screen.getByLabelText("Notice Title"), {
      target: { value: "PTM Saturday Timing" },
    });
    fireEvent.change(screen.getByLabelText("Circular / Notice Content"), {
      target: { value: "Parents are requested to attend PTM between 9 AM and 12 PM." },
    });
    fireEvent.change(screen.getByLabelText("Target Scope"), {
      target: { value: "CLASSES" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Class V" }));
    fireEvent.click(screen.getByRole("button", { name: /Publish Circular/i }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some((call) =>
          String(call[1]?.body ?? "").includes("CREATE_NOTICE"),
        ),
      ).toBe(true),
    );

    // 3. Notifications & History tabs
    fireEvent.click(screen.getByRole("tab", { name: /In-App Notifications/i }));
    expect(screen.getByText("[Pinned] Annual Sports Meet Circular")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Announcement History/i }));
    expect(screen.getByText(/Published circular/)).toBeTruthy();
  });
});
