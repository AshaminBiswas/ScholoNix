import React, { useCallback, useState } from "react";
import { Linking, Modal, Platform, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CommHubAttachmentDTO,
  CommHubMessageDTO,
  CommHubTabKey,
} from "@scholonix/mobile-shared";
import { MobileCommsView, TeacherCommunicationHubView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

function pickWebFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0] ?? null;
      resolve(file);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

function downloadTextOnWeb(filename: string, content: string) {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TeacherMessagesScreen() {
  const { mode } = useAppTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const baseUrl = useDriverStore((s) => s.baseUrl);
  const user = useDriverStore((s) => s.user);
  const getClient = useDriverStore((s) => s.getClient);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [liveCommsOpen, setLiveCommsOpen] = useState(false);

  const initialTab: CommHubTabKey =
    params.tab === "notices" ||
    params.tab === "circulars" ||
    params.tab === "events" ||
    params.tab === "messages"
      ? params.tab
      : "messages";

  const hubQuery = useQuery({
    queryKey: ["comm-hub-workspace", token],
    enabled: Boolean(token),
    queryFn: () => getClient().getCommunicationHub(),
    staleTime: 20_000,
  });

  const roomQuery = useQuery({
    queryKey: ["comm-hub-room", token, selectedRoomId],
    enabled: Boolean(token && selectedRoomId),
    queryFn: () => getClient().getCommunicationRoomDetail(selectedRoomId!),
    staleTime: 10_000,
  });

  const refreshAll = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["comm-hub-workspace"] });
    if (selectedRoomId) {
      await queryClient.invalidateQueries({ queryKey: ["comm-hub-room", token, selectedRoomId] });
    }
  }, [queryClient, selectedRoomId, token]);

  const handleUploadAttachment = useCallback(
    async (scope: "MESSAGE" | "CIRCULAR"): Promise<CommHubAttachmentDTO | null> => {
      const file = await pickWebFile(".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt");
      if (!file) return null;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("scope", scope);
      const res = await getClient().uploadCommunicationAttachment(formData);
      return res.attachment;
    },
    [getClient],
  );

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveCommHubAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  const handleExportChatSummary = useCallback((title: string, messages: CommHubMessageDTO[]) => {
    const safeTitle = title.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 40) || "chat";
    const lines = [
      `ScholoNix Chat Summary — ${title}`,
      `Exported: ${new Date().toISOString()}`,
      `Messages: ${messages.length}`,
      "",
      ...messages.map(
        (m) => `[${m.createdAt}] ${m.senderName} (${m.senderRole}): ${m.body}`,
      ),
    ];
    downloadTextOnWeb(`${safeTitle}_summary.txt`, lines.join("\n"));
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <TeacherCommunicationHubView
        mode={mode}
        workspace={hubQuery.data ?? null}
        roomDetail={roomQuery.data ?? null}
        roomLoading={roomQuery.isLoading}
        loading={hubQuery.isLoading}
        initialTab={initialTab}
        errorText={hubQuery.error instanceof Error ? hubQuery.error.message : null}
        onRefresh={() => void refreshAll()}
        onLoadRoom={(roomId) => setSelectedRoomId(roomId)}
        onSendRoomMessage={async (payload) => {
          await getClient().mutateCommunicationHub({
            action: "SEND_ROOM_MESSAGE",
            ...payload,
          });
          await refreshAll();
        }}
        onComposeBroadcast={async (payload) => {
          await getClient().mutateCommunicationHub({
            action: "COMPOSE_BROADCAST",
            ...payload,
          });
          await refreshAll();
        }}
        onToggleMuteRoom={async (roomId, muted) => {
          await getClient().mutateCommunicationHub({
            action: "TOGGLE_MUTE_ROOM",
            roomId,
            muted,
          });
          await refreshAll();
        }}
        onAckNotice={async (noticeId) => {
          await getClient().mutateCommunicationHub({ action: "ACK_NOTICE", noticeId });
          await refreshAll();
        }}
        onMarkNoticeRead={async (noticeId) => {
          await getClient().mutateCommunicationHub({ action: "MARK_NOTICE_READ", noticeId });
          await queryClient.invalidateQueries({ queryKey: ["comm-hub-workspace"] });
        }}
        onToggleEventRsvp={async (eventId) => {
          const res = (await getClient().mutateCommunicationHub({
            action: "TOGGLE_EVENT_RSVP",
            eventId,
          })) as { success: true; isRsvpedByMe: boolean; rsvpCount: number };
          await queryClient.invalidateQueries({ queryKey: ["comm-hub-workspace"] });
          return {
            isRsvpedByMe: Boolean(res.isRsvpedByMe),
            rsvpCount: Number(res.rsvpCount ?? 0),
          };
        }}
        onCreateCircular={async (payload) => {
          await getClient().mutateCommunicationHub({
            action: "CREATE_CIRCULAR",
            ...payload,
          });
          await refreshAll();
        }}
        onDeleteCircular={async (circularId) => {
          await getClient().mutateCommunicationHub({
            action: "DELETE_CIRCULAR",
            circularId,
          });
          await refreshAll();
        }}
        onUploadAttachment={handleUploadAttachment}
        onOpenAssetUrl={handleOpenAssetUrl}
        onExportChatSummary={handleExportChatSummary}
      />

      <Pressable
        onPress={() => setLiveCommsOpen(true)}
        style={{
          position: "absolute",
          right: 16,
          bottom: 92,
          borderRadius: 999,
          backgroundColor: "#6815F5",
          paddingHorizontal: 14,
          paddingVertical: 10,
          elevation: 6,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "800" }}>
          Live Chat &amp; Calls
        </Text>
      </Pressable>

      <Modal visible={liveCommsOpen} animationType="slide">
        <MobileCommsView
          mode={mode}
          baseUrl={baseUrl}
          authToken={token ?? ""}
          currentUserId={user?.id ?? ""}
          currentUserName={user?.name ?? "Teacher"}
          currentUserRole="TEACHER"
          onClose={() => setLiveCommsOpen(false)}
        />
      </Modal>
    </View>
  );
}
