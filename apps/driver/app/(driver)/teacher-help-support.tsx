import React, { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type HelpTicketPriority,
  type HelpTicketStatus,
} from "@scholonix/mobile-shared";
import { TeacherHelpSupportView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherHelpSupportScreen() {
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const queryKey = ["teacher-help-support", token];
  const query = useQuery({
    queryKey,
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getHelpSupportWorkspace(),
  });

  const runAction = useCallback(
    async (
      fn: () => Promise<unknown>,
      successMsg?: string,
    ): Promise<boolean> => {
      setBusy(true);
      setBanner(null);
      try {
        await fn();
        await queryClient.invalidateQueries({ queryKey: ["teacher-help-support"] });
        if (successMsg) setBanner({ ok: true, text: successMsg });
        return true;
      } catch (err) {
        setBanner({
          ok: false,
          text: err instanceof Error ? err.message : "Action failed. Please retry.",
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [queryClient],
  );

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherHelpSupportView
      mode={mode}
      workspace={query.data ?? null}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      busy={busy}
      errorMessage={query.error instanceof Error ? query.error.message : null}
      banner={banner}
      onRefresh={() => void query.refetch()}
      onCreateTicket={(input: {
        category: string;
        priority: HelpTicketPriority;
        module: string;
        subject: string;
        description: string;
      }) =>
        runAction(
          () => getClient().mutateHelpSupport({ action: "CREATE_TICKET", ...input }),
          "Support ticket submitted successfully.",
        )
      }
      onReplyTicket={(ticketId: string, message: string) =>
        runAction(
          () => getClient().mutateHelpSupport({ action: "REPLY_TICKET", ticketId, message }),
          "Reply sent.",
        )
      }
      onUpdateTicketStatus={(ticketId: string, status: HelpTicketStatus) =>
        runAction(
          () =>
            getClient().mutateHelpSupport({
              action: "UPDATE_TICKET_STATUS",
              ticketId,
              status,
            }),
          `Ticket marked ${status}.`,
        )
      }
      onVoteFaq={(faqId: string, direction: "up" | "down") =>
        void runAction(() =>
          getClient().mutateHelpSupport({ action: "VOTE_FAQ", faqId, direction }),
        )
      }
      onToggleBookmark={(guideId: string) =>
        void runAction(() =>
          getClient().mutateHelpSupport({ action: "TOGGLE_BOOKMARK", guideId }),
        )
      }
      onSendChatMessage={(text: string) =>
        runAction(() => getClient().mutateHelpSupport({ action: "SEND_CHAT_MESSAGE", text }))
      }
      resolveAssetUrl={(url) => getClient().resolveHelpSupportAssetUrl(url)}
    />
  );
}
