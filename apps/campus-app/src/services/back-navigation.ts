import { useEffect, useRef } from "react";
import { BackHandler, Platform } from "react-native";

type BackListener = {
  id: number;
  fn: () => boolean;
};

let nextListenerId = 1;
const stack: BackListener[] = [];
let globalBound = false;

function ensureGlobalBackListener() {
  if (globalBound || Platform.OS === "web") return;
  globalBound = true;
  BackHandler.addEventListener("hardwareBackPress", () => {
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      try {
        if (stack[i].fn()) {
          return true;
        }
      } catch {
        // Ignore handler error and continue down stack
      }
    }
    return false;
  });
}

/**
 * Registers a hardware back handler on a LIFO stack so the deepest mounted
 * workflow screen intercepts Android's hardware back button before parent shells.
 * Return `true` when the back press was handled, `false` to bubble up.
 */
export function useHardwareBack(handler: () => boolean) {
  const fnRef = useRef(handler);
  fnRef.current = handler;

  useEffect(() => {
    ensureGlobalBackListener();
    const id = nextListenerId++;
    stack.push({ id, fn: () => fnRef.current() });
    return () => {
      const idx = stack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        stack.splice(idx, 1);
      }
    };
  }, []);
}
