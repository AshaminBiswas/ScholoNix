import type { CommsCallIncomingPayload } from "@scholonix/comms-contracts";

export interface PendingIncomingCallHandoff {
  payload: CommsCallIncomingPayload;
  autoAccept: boolean;
  stashedAtMs: number;
}

const HANDOFF_TTL_MS = 60_000;
let pendingHandoff: PendingIncomingCallHandoff | null = null;
const listeners = new Set<(handoff: PendingIncomingCallHandoff | null) => void>();

/**
 * Hands off a live incoming call received by `<GlobalCommsNotifier />` to `<MessagingScreen />`
 * when the user taps Accept or the incoming-call banner from outside the Messages tab.
 */
export function setPendingIncomingCall(
  payload: CommsCallIncomingPayload,
  autoAccept: boolean,
): void {
  pendingHandoff = { payload, autoAccept, stashedAtMs: Date.now() };
  for (const fn of listeners) {
    try {
      fn(pendingHandoff);
    } catch {
      // Isolate listener errors
    }
  }
}

export function consumePendingIncomingCall(): PendingIncomingCallHandoff | null {
  const cur = pendingHandoff;
  pendingHandoff = null;
  if (!cur) return null;
  if (Date.now() - cur.stashedAtMs > HANDOFF_TTL_MS) return null;
  return cur;
}

export function clearPendingIncomingCall(callId?: string): void {
  if (!pendingHandoff) return;
  if (callId && pendingHandoff.payload.callId !== callId) return;
  pendingHandoff = null;
}

export function subscribePendingIncomingCall(
  listener: (handoff: PendingIncomingCallHandoff | null) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
