import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  CHAT_KEYBOARD_LANGUAGES,
  getLanguageSuggestions,
  replaceLastWord,
  resolveChatKeyboardLanguage,
} from "@scholonix/comms-contracts";
import { resetCommsMemoryStoreForTests } from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";

function makeActor(
  schoolId: string,
  role: CommsActorContext["role"],
  commsRole: CommsActorContext["commsRole"],
  name: string,
  userId = randomUUID(),
): CommsActorContext {
  return {
    userId,
    sessionId: randomUUID(),
    userName: name,
    userEmail: `${name.toLowerCase().replace(/\s+/g, ".")}@example.test`,
    userPhone: null,
    role,
    commsRole,
    portal: commsRole === "DRIVER" ? "driver" : "admin",
    schoolId,
    schoolSlug: `school-${schoolId.slice(0, 6)}`,
    schoolName: `School ${schoolId.slice(0, 6)}`,
    ipAddress: "127.0.0.1",
    userAgent: "vitest",
  };
}

describe("Chat delete/clear & multilingual keyboard", () => {
  const schoolA = randomUUID();
  const schoolB = randomUUID();

  beforeEach(() => {
    resetCommsMemoryStoreForTests();
  });

  it("provides 8 languages with RTL flags for Urdu/Arabic and offline phonetic suggestions", () => {
    expect(CHAT_KEYBOARD_LANGUAGES.length).toBe(8);
    expect(resolveChatKeyboardLanguage("ur-PK").dir).toBe("rtl");
    expect(resolveChatKeyboardLanguage("ar-SA").dir).toBe("rtl");
    expect(resolveChatKeyboardLanguage("hi-IN").dir).toBe("ltr");
    expect(resolveChatKeyboardLanguage("unknown").code).toBe("en-IN");

    expect(getLanguageSuggestions("hi-IN", "hello namaste")).toContain("नमस्ते");
    expect(getLanguageSuggestions("bn-IN", "bhalo")).toContain("ভালো");
    expect(getLanguageSuggestions("ur-PK", "shukriya")).toContain("شکریہ");
    expect(getLanguageSuggestions("ar-SA", "shukran")).toContain("شكراً");
    expect(getLanguageSuggestions("en-IN", "hello")).toEqual([]);
    expect(getLanguageSuggestions("hi-IN", "namaste ").length).toBe(0);

    // Fallback phonetic Devanagari generation for non-dictionary word
    const generated = getLanguageSuggestions("hi-IN", "kamal");
    expect(generated.length).toBeGreaterThan(0);

    expect(replaceLastWord("good namaste", "नमस्ते")).toBe("good नमस्ते ");
    expect(replaceLastWord("namaste", "नमस्ते")).toBe("नमस्ते ");
  });

  it("removes a DM only for the caller with mode='me' and enforces tenant isolation", async () => {
    const teacher = makeActor(schoolA, "TEACHER", "TEACHER", "Teacher A");
    const student = makeActor(schoolA, "STUDENT", "STUDENT", "Student A");
    const outsider = makeActor(schoolB, "SCHOOL_ADMIN", "ADMIN", "Admin B");

    const { roomId } = await commsService.createConversation(teacher, {
      kind: "DM",
      targetUserId: student.userId,
    });
    await commsService.sendMessage(teacher, roomId, { body: "Hello student" });

    await expect(
      commsService.deleteConversation(outsider, roomId, "me"),
    ).rejects.toThrow();

    const del = await commsService.deleteConversation(teacher, roomId, "me");
    expect(del).toEqual({ deleted: true, mode: "me" });

    const teacherInbox = await commsService.listConversations(teacher);
    const studentInbox = await commsService.listConversations(student);
    expect(teacherInbox.conversations.some((c) => c.id === roomId)).toBe(false);
    expect(studentInbox.conversations.some((c) => c.id === roomId)).toBe(true);
  });

  it("clears DM messages, blocks students from clearing groups, and safely re-opens deleted DMs", async () => {
    const teacher = makeActor(schoolA, "TEACHER", "TEACHER", "Teacher A");
    const student = makeActor(schoolA, "STUDENT", "STUDENT", "Student A");

    const dm = await commsService.createConversation(teacher, {
      kind: "DM",
      targetUserId: student.userId,
    });
    await commsService.sendMessage(teacher, dm.roomId, { body: "Msg 1" });
    await commsService.sendMessage(student, dm.roomId, { body: "Msg 2" });

    const cleared = await commsService.deleteConversation(student, dm.roomId, "clear");
    expect(cleared.mode).toBe("clear");
    expect(cleared.clearedCount).toBe(2);

    const afterClear = await commsService.listMessages(teacher, dm.roomId);
    expect(afterClear.messages.every((m) => Boolean(m.deletedAt))).toBe(true);

    const group = await commsService.createConversation(teacher, {
      kind: "GROUP",
      title: "Math Class",
      memberUserIds: [student.userId],
    });
    await expect(
      commsService.deleteConversation(student, group.roomId, "clear"),
    ).rejects.toThrow();
    await expect(
      commsService.deleteConversation(student, group.roomId, "everyone"),
    ).rejects.toThrow();

    const deletedAll = await commsService.deleteConversation(teacher, dm.roomId, "everyone");
    expect(deletedAll.mode).toBe("everyone");

    // Re-opening the same DM unarchives, unlocks, and keeps both members with no duplicate error
    const reopened = await commsService.createConversation(teacher, {
      kind: "DM",
      targetUserId: student.userId,
    });
    expect(reopened.roomId).toBe(dm.roomId);
    const detail = await commsService.getConversationDetail(teacher, reopened.roomId);
    expect(detail.room.isLocked).toBe(false);
    expect(detail.room.archivedAt).toBeNull();
  });
});
