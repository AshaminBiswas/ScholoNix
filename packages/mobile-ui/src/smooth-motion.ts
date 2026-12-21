import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from "react-native";

export const USE_NATIVE_DRIVER = Platform.OS !== "web";

/**
 * Triggers a smooth layout transition on native platforms while avoiding
 * synchronous DOM layout thrashing on React Native Web.
 */
export function configureSmoothLayout() {
  if (Platform.OS !== "web") {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }
}

let tabBarVisibleState = true;
const tabBarVisibilityListeners = new Set<(visible: boolean) => void>();

/**
 * Sets global visibility of the floating bottom tab bar across active Campus screens.
 */
export function setBottomTabBarVisible(visible: boolean) {
  if (tabBarVisibleState === visible) return;
  tabBarVisibleState = visible;
  for (const listener of tabBarVisibilityListeners) {
    listener(visible);
  }
}

/**
 * Subscribes a component (such as FloatingTabBar) to shared scroll-driven visibility.
 */
export function useBottomTabBarVisible(): boolean {
  const [visible, setVisible] = useState(tabBarVisibleState);

  useEffect(() => {
    setVisible(tabBarVisibleState);
    const handler = (next: boolean) => setVisible(next);
    tabBarVisibilityListeners.add(handler);
    return () => {
      tabBarVisibilityListeners.delete(handler);
    };
  }, []);

  return visible;
}

/**
 * Returns an `onScroll` callback that hides the floating bottom tab bar immediately
 * when scrolling down and smoothly shows it when scrolling up or returning to the top.
 */
export function useTabBarScrollVisibility(isFocused = true) {
  const lastYRef = useRef(0);
  const anchorYRef = useRef(0);
  const dirRef = useRef<"up" | "down" | null>(null);

  useEffect(() => {
    if (isFocused) {
      lastYRef.current = 0;
      anchorYRef.current = 0;
      dirRef.current = null;
      setBottomTabBarVisible(true);
    }
  }, [isFocused]);

  return useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const y = Math.max(0, contentOffset.y);
    const dy = y - lastYRef.current;

    if (y <= 16) {
      lastYRef.current = y;
      anchorYRef.current = y;
      dirRef.current = null;
      setBottomTabBarVisible(true);
      return;
    }

    const maxScrollY = Math.max(
      0,
      (contentSize?.height ?? 0) - (layoutMeasurement?.height ?? 0),
    );
    const atBottomOverscroll = maxScrollY > 0 && y >= maxScrollY - 2;

    if (dy > 0.5) {
      if (dirRef.current !== "down") {
        dirRef.current = "down";
        anchorYRef.current = lastYRef.current;
      }
      if (y > 24 && y - anchorYRef.current > 8) {
        setBottomTabBarVisible(false);
      }
    } else if (dy < -0.5) {
      if (dirRef.current !== "up") {
        dirRef.current = "up";
        anchorYRef.current = lastYRef.current;
      }
      if (!atBottomOverscroll && anchorYRef.current - y > 6) {
        setBottomTabBarVisible(true);
      }
    }

    lastYRef.current = y;
  }, []);
}

const WEB_ENTRANCE_ACTIVE = {
  opacity: 1,
  transform: [{ translateY: 0 }],
  transitionProperty: "opacity, transform",
  transitionDuration: "180ms",
  transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
} as unknown as ViewStyle;

const WEB_ENTRANCE_IDLE = {
  opacity: 1,
  transform: [{ translateY: 0 }],
  transitionProperty: "opacity, transform",
  transitionDuration: "140ms",
  transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
} as unknown as ViewStyle;

const WEB_STATIC_PANEL = {
  opacity: 1,
  transform: [{ translateY: 0 }],
} as const;

/**
 * Provides a silky cubic fade + subtle lift entrance whenever a screen or tab
 * becomes focused. On Web, delegates to GPU CSS transitions instead of JS timer loops.
 */
export function useSmoothFocusEntrance(isFocused = true) {
  const opacity = useRef(new Animated.Value(isFocused ? 1 : 0.72)).current;
  const translateY = useRef(new Animated.Value(isFocused ? 0 : 8)).current;
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      opacity.setValue(0.6);
      translateY.setValue(8);
    }
    if (isFocused) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      opacity.setValue(0.65);
      translateY.setValue(8);
    }
  }, [isFocused, opacity, translateY]);

  return useMemo(
    () =>
      Platform.OS === "web"
        ? isFocused
          ? WEB_ENTRANCE_ACTIVE
          : WEB_ENTRANCE_IDLE
        : {
            opacity,
            transform: [{ translateY }],
          },
    [isFocused, opacity, translateY],
  );
}

/**
 * Animates an inline panel or mode switch cleanly whenever `keyOrFlag` changes.
 * Runs via native driver on iOS/Android and avoids JS-frame overhead on Web.
 */
export function useSmoothKeyTransition(keyOrFlag: string | number | boolean, offsetY = 6) {
  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const initializedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      return;
    }
    opacity.setValue(0.35);
    translateY.setValue(offsetY);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [keyOrFlag, offsetY, opacity, translateY]);

  return useMemo(
    () =>
      Platform.OS === "web"
        ? WEB_STATIC_PANEL
        : {
            opacity,
            transform: [{ translateY }],
          },
    [opacity, translateY],
  );
}

/**
 * Staggered slide-up + fade entrance matching cubic-bezier(0.2, 0, 0, 1) (220ms)
 * for list cards and categorized grid sections on screen focus.
 */
export function useStaggeredEntrance(index: number, isFocused = true) {
  const opacity = useRef(new Animated.Value(isFocused ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(isFocused ? 0 : 12)).current;
  const mountedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const delay = Math.min(index, 8) * 45;
    if (!mountedRef.current) {
      mountedRef.current = true;
      opacity.setValue(0.05);
      translateY.setValue(12);
    }
    if (isFocused) {
      const anim = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          delay,
          easing: Easing.bezier(0.2, 0, 0, 1),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 240,
          delay,
          easing: Easing.bezier(0.2, 0, 0, 1),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]);
      anim.start();
      return () => anim.stop();
    }
    opacity.setValue(0.05);
    translateY.setValue(12);
    return undefined;
  }, [index, isFocused, opacity, translateY]);

  return useMemo(
    () =>
      Platform.OS === "web"
        ? ({
            opacity: index <= 1 ? 1 : isFocused ? 1 : 0.96,
            transform: [{ translateY: index <= 1 || isFocused ? 0 : 8 }],
            transitionProperty: "opacity, transform",
            transitionDuration: index <= 1 ? "120ms" : "200ms",
            transitionDelay: index <= 1 ? "0ms" : `${Math.min(index, 8) * 35}ms`,
            transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
          } as unknown as ViewStyle)
        : {
            opacity,
            transform: [{ translateY }],
          },
    [index, isFocused, opacity, translateY],
  );
}

/**
 * Tactile 120ms spring press-scale feedback for interactive tiles and buttons.
 */
export function useSmoothPressScale(pressedScale = 0.96) {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = useCallback(() => {
    if (Platform.OS === "web") return;
    Animated.timing(scale, {
      toValue: pressedScale,
      duration: 110,
      easing: Easing.out(Easing.ease),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [pressedScale, scale]);

  const onPressOut = useCallback(() => {
    if (Platform.OS === "web") return;
    Animated.spring(scale, {
      toValue: 1,
      damping: 16,
      stiffness: 260,
      mass: 0.7,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [scale]);

  const animatedStyle = useMemo(
    () =>
      Platform.OS === "web"
        ? ({
            transitionProperty: "transform",
            transitionDuration: "120ms",
            transitionTimingFunction: "ease-out",
          } as unknown as ViewStyle)
        : { transform: [{ scale }] },
    [scale],
  );

  return { onPressIn, onPressOut, animatedStyle };
}
