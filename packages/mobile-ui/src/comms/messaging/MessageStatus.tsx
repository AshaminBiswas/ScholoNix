import React from "react";
import { AlertCircle, Check, CheckCheck, Clock } from "lucide-react-native";
import type { CommsReceiptStatus } from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";
import type { LocalDeliveryState } from "./types";

export function MessageStatus({
  localState,
  receiptStatus,
  palette,
}: {
  localState?: LocalDeliveryState;
  receiptStatus: CommsReceiptStatus;
  palette: MessagingPalette;
}) {
  if (localState === "FAILED") {
    return <AlertCircle size={13} color="#FCA5A5" accessibilityLabel="Failed to send" />;
  }
  if (localState === "SENDING") {
    return <Clock size={12} color={palette.sentMeta} accessibilityLabel="Sending" />;
  }
  if (receiptStatus === "READ") {
    return (
      <CheckCheck
        size={14}
        strokeWidth={2.5}
        color={palette.readTick}
        accessibilityLabel="Read"
      />
    );
  }
  if (receiptStatus === "DELIVERED") {
    return <CheckCheck size={14} color={palette.sentMeta} accessibilityLabel="Delivered" />;
  }
  return <Check size={13} color={palette.sentMeta} accessibilityLabel="Sent" />;
}
