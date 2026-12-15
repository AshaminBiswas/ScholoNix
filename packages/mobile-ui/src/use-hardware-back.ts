import { useEffect, useRef } from "react";
import { BackHandler, Platform } from "react-native";

/**
 * Attaches an Android hardware back-press listener while `enabled` is true.
 * Returning `true` from `onBackPress` handles the event (closes modal, steps back,
 * or triggers `onBack`); returning `false` lets the navigator or OS handle it.
 */
export function useHardwareBack(onBackPress: () => boolean, enabled = true): void {
  const handlerRef = useRef(onBackPress);
  handlerRef.current = onBackPress;

  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () =>
      handlerRef.current(),
    );
    return () => {
      subscription.remove();
    };
  }, [enabled]);
}
