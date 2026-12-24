import { describe, expect, it } from "vitest";
import type { CommsMessageDTO } from "@scholonix/comms-contracts";
import {
  WEB_CHAT_CACHE_WINDOW_MS,
  WEB_CHAT_THEMES,
  buildChatArtCssBg,
  filterWebMessages48h,
  getWebChatTheme,
} from "@/modules/communication/components/realtime/chat-cache";
import {
  CHAT_THEME_LIST,
  DEFAULT_CHAT_THEME_ID,
  getChatThemeDefinition,
  resolveChatThemeId,
} from "../../packages/mobile-ui/src/comms/messaging/config/chatThemeRegistry";

function makeMsg(id: string, createdAtIso: string): CommsMessageDTO {
  return {
    id,
    roomId: "room-1",
    schoolId: "school-1",
    senderId: "user-1",
    senderName: "Teacher",
    senderRole: "TEACHER",
    messageType: "TEXT",
    body: `Message ${id}`,
    clientTempId: null,
    replyToMessageId: null,
    replyToSnippet: null,
    attachmentId: null,
    attachment: null,
    metadata: null,
    reactions: [],
    receiptStatus: "SENT",
    deliveredCount: 0,
    readCount: 0,
    editedAt: null,
    deletedAt: null,
    createdAt: createdAtIso,
    updatedAt: createdAtIso,
  };
}

describe("5 canonical ScholoNix chatroom themes & 48h cache", () => {
  it("registers the exact 5 canonical themes with Classic Light default and exact hex tokens", () => {
    expect(DEFAULT_CHAT_THEME_ID).toBe("classic-light");
    expect(CHAT_THEME_LIST.map((t) => t.id)).toEqual([
      "classic-light",
      "purple-dream",
      "ocean-blue",
      "nature-green",
      "dark-mode",
    ]);
    expect(getChatThemeDefinition("classic-light")).toMatchObject({
      background: "#FFFFFF",
      incomingBubble: "#F0F0F5",
      outgoingBubble: "#6335E8",
      primaryText: "#171717",
      secondaryText: "#777777",
      inputBackground: "#F2F2F7",
      headerBackground: "#FFFFFF",
    });
    expect(getChatThemeDefinition("purple-dream")).toMatchObject({
      background: "#F3E6FF",
      outgoingBubble: "#6633CC",
      headerBackground: "#F8EDFF",
    });
    expect(getChatThemeDefinition("ocean-blue")).toMatchObject({
      background: "#DDF2FF",
      outgoingBubble: "#0756C9",
      headerBackground: "#EAF7FF",
    });
    expect(getChatThemeDefinition("nature-green")).toMatchObject({
      background: "#E6F5E9",
      outgoingBubble: "#07834D",
      headerBackground: "#F0FAF1",
    });
    expect(getChatThemeDefinition("dark-mode")).toMatchObject({
      background: "#101124",
      incomingBubble: "#292A40",
      outgoingBubble: "#7040E8",
      headerBackground: "#17182D",
    });
    // Legacy & unknown migration
    expect(resolveChatThemeId("violet")).toBe("purple-dream");
    expect(resolveChatThemeId("ocean")).toBe("ocean-blue");
    expect(resolveChatThemeId("emerald")).toBe("nature-green");
    expect(resolveChatThemeId("nonexistent")).toBe("classic-light");
    expect(resolveChatThemeId(null)).toBe("classic-light");
  });

  it("provides matching 5 web themes and unique SVG background art", () => {
    expect(WEB_CHAT_THEMES).toHaveLength(5);
    expect(getWebChatTheme("ocean-blue").id).toBe("ocean-blue");
    expect(getWebChatTheme("nonexistent").id).toBe("classic-light");
    const arts = new Set(WEB_CHAT_THEMES.map((t) => buildChatArtCssBg(t.id)));
    expect(arts.size).toBe(5);
    for (const art of arts) {
      expect(art).toContain("data:image/svg+xml,");
    }
  });

  it("keeps only messages from the last 48 hours in cache", () => {
    const now = Date.parse("2026-12-24T12:00:00.000Z");
    const olderThan48h = new Date(now - WEB_CHAT_CACHE_WINDOW_MS - 60_000).toISOString();
    const inside48h = new Date(now - WEB_CHAT_CACHE_WINDOW_MS + 60_000).toISOString();
    const fresh = new Date(now - 5_000).toISOString();

    const filtered = filterWebMessages48h(
      [
        makeMsg("old-1", olderThan48h),
        makeMsg("recent-1", inside48h),
        makeMsg("recent-2", fresh),
      ],
      now,
    );

    expect(filtered.map((m) => m.id)).toEqual(["recent-1", "recent-2"]);
  });
});
