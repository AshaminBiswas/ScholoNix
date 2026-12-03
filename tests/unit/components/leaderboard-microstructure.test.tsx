// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LeaderboardWorkspace } from "@/modules/leaderboard/components/leaderboard-workspace";
import type { LeaderboardWorkspaceSnapshot } from "@/modules/leaderboard/types";

function buildLeaderboardWorkspace(overrides?: Partial<LeaderboardWorkspaceSnapshot>): LeaderboardWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Merit Academy",
    schoolSlug: "merit",
    canAwardRecognition: true,
    canConfigureSettings: true,
    canModerateProfiles: true,
    viewerUserId: "adm-1",
    viewerClassName: null,
    isHiddenByPolicy: false,
    hiddenReason: null,
    settings: {
      enabled: true,
      visibilityMode: "SCHOOL_AND_CLASS",
      allowParentVisibility: true,
      periodType: "TERM",
      activePeriodLabel: "Term 1 · 2026",
      periodStartDate: "2026-01-01",
      periodEndDate: null,
      maxDisplayCount: 25,
      updatedAt: "2026-12-02T08:00:00.000Z",
    },
    availableClasses: [
      { name: "Class V", sections: ["A"] },
      { name: "Class VI", sections: ["A"] },
    ],
    schoolLeaderboard: [
      {
        studentId: "stu-1",
        rank: 1,
        displayName: "Captain Aarav",
        avatarPreset: "ROCKET",
        approvedAvatarUrl: null,
        className: "Class V",
        sectionName: "A",
        totalPoints: 75,
        badgeCount: 2,
        badges: [
          { code: "STEAM_INNOVATOR", title: "STEM Innovator", points: 50, awardDate: "2026-12-01" },
        ],
      },
    ],
    classLeaderboard: [
      {
        studentId: "stu-1",
        rank: 1,
        displayName: "Captain Aarav",
        avatarPreset: "ROCKET",
        approvedAvatarUrl: null,
        className: "Class V",
        sectionName: "A",
        totalPoints: 75,
        badgeCount: 2,
        badges: [
          { code: "STEAM_INNOVATOR", title: "STEM Innovator", points: 50, awardDate: "2026-12-01" },
        ],
      },
    ],
    selectedClassName: "Class V",
    myStanding: null,
    recentAchievements: [
      {
        id: "ach-1",
        studentId: "stu-1",
        displayName: "Captain Aarav",
        className: "Class V",
        sectionName: "A",
        title: "Science Fair Winner",
        badgeCode: "STEAM_INNOVATOR",
        badgeTitle: "STEM Innovator",
        points: 50,
        reason: "Solar model",
        awardDate: "2026-12-01",
        awardedByUserId: "adm-1",
        awardedByName: "Principal",
        status: "ACTIVE",
      },
    ],
    rosterOptions: [
      {
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        safeDisplayName: "Aarav S.",
        className: "Class V",
        sectionName: "A",
        publishedDisplayName: "Captain Aarav",
        displayApproved: true,
        avatarPreset: "ROCKET",
        avatarApproved: true,
      },
    ],
    ...overrides,
  };
}

describe("Starter Plan 12: Leaderboard & Student Recognition Micro-Structure & Light/Dark UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders ranked entries with approved display names/badges and Light/Dark classes", () => {
    const { container } = render(
      <LeaderboardWorkspace initialWorkspace={buildLeaderboardWorkspace()} planTier="Essential" />,
    );

    expect(screen.getAllByText("Captain Aarav").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("#1")).toBeTruthy();
    expect(screen.getAllByText("75 pts").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("STEM Innovator")).toBeTruthy();

    const html = container.innerHTML;
    expect(html).toContain("dark:bg-[#0F172A]/95");
    expect(html).toContain("dark:text-[#F8FAFC]");
  });

  it("supports awarding recognition, moderating display/avatar profiles, and updating visibility settings", async () => {
    const initial = buildLeaderboardWorkspace();
    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/api/school/leaderboard") && (!init || init.method !== "POST")) {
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

    render(<LeaderboardWorkspace initialWorkspace={initial} planTier="Essential" />);

    // 1. Award Badges & Points tab
    fireEvent.click(screen.getByRole("tab", { name: /Award Badges/i }));
    fireEvent.change(screen.getByLabelText("Achievement Title"), {
      target: { value: "Quiz Championship" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Award Points/i }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some((c) =>
          String(c[1]?.body ?? "").includes("AWARD_RECOGNITION"),
        ),
      ).toBe(true),
    );

    // 2. Display & Avatars tab
    fireEvent.click(screen.getByRole("tab", { name: /Display & Avatars/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Public Display Profile/i }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some((c) =>
          String(c[1]?.body ?? "").includes("UPDATE_PUBLIC_PROFILE"),
        ),
      ).toBe(true),
    );

    // 3. Visibility & Period tab
    fireEvent.click(screen.getByRole("tab", { name: /Visibility & Period/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Visibility/i }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some((c) =>
          String(c[1]?.body ?? "").includes("UPDATE_SETTINGS"),
        ),
      ).toBe(true),
    );
  });

  it("renders policy-hidden fallback when visibility is restricted for students", () => {
    render(
      <LeaderboardWorkspace
        initialWorkspace={buildLeaderboardWorkspace({
          canAwardRecognition: false,
          canConfigureSettings: false,
          canModerateProfiles: false,
          isHiddenByPolicy: true,
          hiddenReason: "Student leaderboard is currently visible to faculty and administrators only.",
        })}
        planTier="Essential"
      />,
    );

    expect(screen.getByText("Leaderboard Visibility Restricted")).toBeTruthy();
  });
});
