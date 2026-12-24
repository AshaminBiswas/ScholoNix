/**
 * Tracks whether `MessagingScreen` is actively mounted so `<GlobalCommsNotifier />`
 * pauses its own socket while `MessagingScreen` owns the connection.
 * Guarantees strictly 1 WebSocket per phone with zero duplicate banners or chimes.
 */
let messagingMountCount = 0;
const listeners = new Set<(mounted: boolean) => void>();

export function setMessagingScreenMounted(mounted: boolean): void {
  messagingMountCount = Math.max(0, messagingMountCount + (mounted ? 1 : -1));
  const active = messagingMountCount > 0;
  for (const fn of listeners) {
    try {
      fn(active);
    } catch {
      // Isolate listener errors
    }
  }
}

export function isMessagingScreenMounted(): boolean {
  return messagingMountCount > 0;
}

export function subscribeMessagingScreenMounted(
  listener: (mounted: boolean) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
