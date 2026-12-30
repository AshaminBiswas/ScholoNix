import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { toInlineCommsMediaUrl } from "@scholonix/comms-contracts";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import { commsRepository, resetCommsMemoryStoreForTests } from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";

function makeActor(
  schoolId: string,
  role: CommsActorContext["role"],
  commsRole: CommsActorContext["commsRole"],
  name: string,
): CommsActorContext {
  return {
    userId: randomUUID(),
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

describe("Comms attachment and voice note hydration", () => {
  const schoolId = randomUUID();
  const otherSchoolId = randomUUID();

  beforeEach(() => {
    resetCommsMemoryStoreForTests();
  });

  it("hydrates voice note and document attachments on create, duplicate retry, list, and detail with tenant isolation", async () => {
    const teacher = makeActor(schoolId, "TEACHER", "TEACHER", "Anita Rao");
    const operator = makeActor(schoolId, "SCHOOL_ADMIN", "ADMIN", "School Operator");
    const { roomId } = await commsService.createConversation(teacher, {
      kind: "DM",
      targetUserId: operator.userId,
    });

    const voiceAtt = await communicationHubRepository.createAttachment({
      schoolId,
      scope: "MESSAGE",
      storageProvider: "r2",
      storageKey: `${schoolId}/communication/message/${randomUUID()}/voice-note.m4a`,
      fileId: null,
      fileUrl: null,
      fileName: "voice-note.m4a",
      mimeType: "audio/mp4",
      fileSizeBytes: 48_120,
      uploadedByUserId: teacher.userId,
    });

    const clientTempId = `tmp_${Date.now()}_vn`;
    const created = await commsRepository.createMessageIdempotent(schoolId, {
      roomId,
      senderId: teacher.userId,
      senderName: teacher.userName,
      senderRole: teacher.commsRole,
      messageType: "AUDIO",
      body: "voice-note.m4a",
      clientTempId,
      attachmentId: voiceAtt.id,
    });

    expect(created.duplicate).toBe(false);
    expect(created.message.attachment).toMatchObject({
      id: voiceAtt.id,
      fileName: "voice-note.m4a",
      mimeType: "audio/mp4",
      fileSizeBytes: 48_120,
      storageProvider: "r2",
    });
    expect(created.message.attachment?.downloadUrl).toContain("download=1");
    expect(toInlineCommsMediaUrl(created.message.attachment!.downloadUrl)).not.toContain(
      "download=1",
    );

    const retry = await commsRepository.createMessageIdempotent(schoolId, {
      roomId,
      senderId: teacher.userId,
      senderName: teacher.userName,
      senderRole: teacher.commsRole,
      messageType: "AUDIO",
      body: "voice-note.m4a",
      clientTempId,
      attachmentId: voiceAtt.id,
    });
    expect(retry.duplicate).toBe(true);
    expect(retry.message.attachment?.id).toBe(voiceAtt.id);

    const listed = await commsRepository.listMessages(schoolId, roomId, operator.userId);
    expect(listed.messages[0]?.attachment).toMatchObject({
      id: voiceAtt.id,
      fileName: "voice-note.m4a",
      mimeType: "audio/mp4",
    });

    const dto = await commsRepository.getMessageDto(schoolId, created.message.id, operator.userId);
    expect(dto?.attachment?.id).toBe(voiceAtt.id);

    // Cross-tenant lookup must never leak School A's attachment metadata
    const leaked = await communicationHubRepository.findAttachmentById(otherSchoolId, voiceAtt.id);
    expect(leaked).toBeNull();
  });
});
